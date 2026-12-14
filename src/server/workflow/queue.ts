import type { AiTask, PromptContext } from '../ai/types';
import { buildPrompt, taskRole } from '../ai/prompts';
import { complete } from '../ai/provider';
import { resolveRoute } from '../ai/settings';
import { insertArtifact } from '../db/repositories/artifacts';
import { logEvent } from '../db/repositories/events';
import {
  failInterruptedRuns,
  getRun,
  getRunRaw,
  hasActiveRun,
  insertRun,
  markFailed,
  markRunning,
  markSucceeded,
  queuedRuns,
} from '../db/repositories/runs';
import { findProject } from '../db/repositories/projects';
import { conflict, notFound } from '../http/errors';
import { publish } from '../services/events';
import { collectContext } from './context';

export { hasActiveRun } from '../db/repositories/runs';
import type { WorkflowOptions } from './options';

export interface EnqueueInput extends WorkflowOptions {
  task: AiTask;
  force?: boolean;
}

interface RunMetadata {
  system: string;
  options: WorkflowOptions;
  task: AiTask;
}

const pending: string[] = [];
const active = new Set<string>();
let scheduled = false;
const MAX_CONCURRENCY = 2;

function schedule() {
  if (scheduled) return;
  scheduled = true;
  setImmediate(() => {
    scheduled = false;
    drain();
  });
}

function drain() {
  while (active.size < MAX_CONCURRENCY && pending.length > 0) {
    const id = pending.shift();
    if (!id || active.has(id)) continue;
    active.add(id);
    void processRun(id).finally(() => {
      active.delete(id);
      schedule();
    });
  }
}

export function enqueueRun(runId: string) {
  if (!pending.includes(runId) && !active.has(runId)) pending.push(runId);
  schedule();
}

export function enqueueTask(input: EnqueueInput) {
  const project = findProject(input.projectId);
  if (!project) notFound('项目不存在');
  if (!input.force && hasActiveRun(project.id, input.task)) {
    conflict('该步骤已有任务在执行，请等待完成。');
  }
  const role = taskRole(input.task);
  const route = resolveRoute(role, project.id);
  const options: WorkflowOptions = {
    projectId: project.id,
    feedback: input.feedback ?? '',
    notes: input.notes ?? '',
    documentIds: input.documentIds,
    testRunId: input.testRunId,
    defectIds: input.defectIds,
    changeRequestId: input.changeRequestId,
    opsRequestId: input.opsRequestId,
    opsQuestion: input.opsQuestion,
    allowSecrets: input.allowSecrets,
    chatHistory: input.chatHistory,
    chatMessage: input.chatMessage,
  };
  const context = collectContext(options);
  const prompt = buildPrompt(input.task, context);
  const metadata: RunMetadata = {
    system: prompt.system,
    options,
    task: input.task,
  };
  const run = insertRun({
    projectId: project.id,
    stage: input.task === 'chat' ? project.currentStage : stageForTask(input.task),
    step: input.task,
    modelRole: role,
    provider: route.provider,
    model: route.model,
    input: prompt.user,
    metadata: metadata as unknown as Record<string, unknown>,
  });
  logEvent({
    projectId: project.id,
    type: 'run.queued',
    actorRole: 'system',
    summary: `排队执行「${input.task}」，模型 ${route.provider}/${route.model}。`,
    payload: { runId: run.id, task: input.task, modelRole: role },
  });
  publish('run.queued', { runId: run.id, task: input.task, modelRole: role }, project.id);
  enqueueRun(run.id);
  return run;
}

export function stageForTask(task: AiTask) {
  switch (task) {
    case 'requirements_spec':
    case 'requirements_review':
    case 'requirements_prd':
    case 'change_analysis':
      return 'requirements' as const;
    case 'development_plan':
    case 'code_generate':
    case 'completion_audit':
    case 'fix_defects':
      return 'development' as const;
    case 'test_cases':
    case 'test_validation':
    case 'test_report':
    case 'test_analysis':
      return 'testing' as const;
    case 'deployment_plan':
    case 'deployment_report':
      return 'deployment' as const;
    case 'ops_plan':
    case 'ops_advice':
    case 'retro':
      return 'operations' as const;
    case 'chat':
      return 'requirements' as const;
  }
}

function readMetadata(runId: string): RunMetadata | null {
  const run = getRun(runId);
  if (!run) return null;
  const metadata = run.metadata as Partial<RunMetadata>;
  if (!metadata.system || !metadata.options || !metadata.task) return null;
  return metadata as RunMetadata;
}

function chatMessages(metadata: RunMetadata) {
  const history = (metadata.options.chatHistory ?? []).slice(-12);
  const turns = history.map((turn) => ({
    role: (turn.author === 'user' ? 'user' : 'assistant') as 'user' | 'assistant',
    content: turn.content,
  }));
  const latest = metadata.options.chatMessage?.trim();
  return [
    { role: 'system' as const, content: metadata.system },
    ...turns,
    ...(latest ? [{ role: 'user' as const, content: latest }] : []),
  ];
}

async function processRun(runId: string) {
  const before = getRun(runId);
  if (!before || before.status !== 'queued') return;
  const metadata = readMetadata(runId);
  if (!metadata) {
    markFailed(runId, '任务元数据损坏，无法执行。');
    return;
  }
  markRunning(runId);
  publish('run.started', { runId }, before.projectId);
  try {
    const route = resolveRoute(before.modelRole, before.projectId);
    const context: PromptContext = collectContext(metadata.options);
    const raw = getRunRaw(runId);
    const result = await complete(route, {
      task: metadata.task,
      system: metadata.system,
      user: raw?.input ?? before.inputPreview,
      model: route.model,
      temperature: route.temperature,
      apiKey: route.apiKey,
      baseUrl: route.baseUrl,
      context,
      ...(metadata.task === 'chat' ? { messages: chatMessages(metadata) } : {}),
    });
    const handlers = await import('./handlers');
    const handled = await handlers.handleRun({
      run: before,
      text: result.text,
      context,
      route,
    });
    markSucceeded(runId, handled?.output ?? result.text, handled?.artifactId ?? null);
    logEvent({
      projectId: before.projectId,
      type: 'run.succeeded',
      actorRole: 'system',
      summary: `模型步骤「${before.step}」执行完成。`,
      payload: { runId, artifactId: handled?.artifactId ?? null },
    });
    publish('run.succeeded', { runId, step: before.step }, before.projectId);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    markFailed(runId, message);
    try {
      const handlers = await import('./handlers');
      await handlers.handleFailure(runId, message);
    } catch (failureError) {
      console.error('[queue] failure handler crashed', failureError);
    }
    logEvent({
      projectId: before.projectId,
      type: 'run.failed',
      actorRole: 'system',
      summary: `模型步骤「${before.step}」失败：${message.slice(0, 300)}`,
      payload: { runId },
    });
    publish('run.failed', { runId, step: before.step, message }, before.projectId);
    console.error(`[queue] run ${runId} failed:`, message);
  }
}

export function startQueue() {
  const interrupted = failInterruptedRuns();
  if (interrupted > 0) console.warn(`[queue] marked ${interrupted} interrupted run(s) as failed`);
  const queued = queuedRuns();
  for (const run of queued) enqueueRun(run.id);
  if (queued.length > 0) console.log(`[queue] recovered ${queued.length} queued run(s)`);
}

export function queueState() {
  return { pending: pending.length, active: active.size, concurrency: MAX_CONCURRENCY };
}

export async function waitForQueueIdle(timeoutMs = 20_000): Promise<void> {
  const started = Date.now();
  while (pending.length > 0 || active.size > 0) {
    if (Date.now() - started > timeoutMs) throw new Error('queue did not become idle');
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
}

export function createArtifactFromRun(input: {
  runId: string;
  projectId: string;
  stage: ReturnType<typeof stageForTask>;
  kind: Parameters<typeof insertArtifact>[0]['kind'];
  title: string;
  content: string;
  status?: Parameters<typeof insertArtifact>[0]['status'];
}) {
  return insertArtifact({
    projectId: input.projectId,
    stage: input.stage,
    kind: input.kind,
    title: input.title,
    content: input.content,
    status: input.status ?? 'draft',
    runId: input.runId,
  });
}
