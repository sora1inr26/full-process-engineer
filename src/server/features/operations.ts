import type { Context } from 'hono';
import type { OpsEnvironment, Role } from '../../shared/types';
import type {
  OpsAdviceInput,
  OpsAssetUpdateInput,
  OpsAutomationInput,
  OpsConfigInput,
  OpsPlanInput,
  OpsReminderInput,
  MaintenanceSettingsInput,
  OpsRequestInput,
  ReviewInput,
} from '../../shared/schemas';
import {
  approveArtifact,
  insertArtifact,
  latestArtifact,
} from '../db/repositories/artifacts';
import { logEvent } from '../db/repositories/events';
import {
  getOpsRequest,
  insertOpsRequest,
  listOpsRequests,
  updateOpsRequest,
} from '../db/repositories/operations';
import { findProject, setStagePhase, updateMaintenanceRecord } from '../db/repositories/projects';
import { insertReview } from '../db/repositories/reviews';
import {
  createOpsReminder as createReminderRecord,
  deleteOpsReminder as deleteReminderRecord,
  getOpsReminder,
  listOpsReminders,
  setOpsReminderStatus,
} from '../db/repositories/ops-reminders';
import {
  createOpsConfig,
  createOpsDocument,
  deleteOpsAsset,
  finishOpsRun,
  getOpsAsset,
  getOpsDocumentContent,
  hasRunningOpsRun,
  insertOpsRun,
  listOpsAssets,
  listOpsConfigsForAutomation,
  listOpsRuns,
  revealOpsAsset as revealOpsAssetRecord,
  updateOpsAsset,
} from '../db/repositories/ops-assets';
import { enqueueTask, hasActiveRun } from '../workflow/queue';
import { requireRole } from '../domain/permissions';
import { badRequest, conflict, notFound } from '../http/errors';
import { publish } from '../services/events';
import { config } from '../config';
import { extractText } from '../services/extract';
import { runCommand } from '../services/process';
import { workspaceRoot } from '../services/workspace';

function requireProject(projectId: string) {
  const project = findProject(projectId);
  if (!project) notFound('项目不存在');
  return project;
}

function assertMaintenanceActive(project: { maintenanceStatus: string; maintenanceEndDate: string | null }) {
  if (project.maintenanceStatus === 'expired') {
    conflict(
      '维护周期已于 ' +
        (project.maintenanceEndDate ?? '此前') +
        ' 结束。请先延长维护周期，再新建运维请求或执行自动化。',
    );
  }
}

function requireRequest(projectId: string, requestId: string) {
  const request = getOpsRequest(requestId);
  if (!request || request.projectId !== projectId) notFound('运维请求不存在');
  return request;
}

export function createOpsReminder(role: Role, projectId: string, input: OpsReminderInput) {
  requireRole(role, 'operations:reminders');
  requireProject(projectId);
  const reminder = createReminderRecord({
    projectId,
    title: input.title,
    category: input.category,
    dueDate: input.dueDate,
    notes: input.notes,
  });
  logEvent({
    projectId,
    type: 'operations.reminder.created',
    actorRole: role,
    summary: '新增到期提醒「' + reminder.title + '」，截止 ' + reminder.dueDate + '。',
    payload: { reminderId: reminder.id, category: reminder.category },
  });
  publish('operations.reminder.created', { projectId, reminderId: reminder.id }, projectId);
  return { reminder, reminders: listOpsReminders(projectId) };
}

export function completeOpsReminder(
  role: Role,
  projectId: string,
  reminderId: string,
  done: boolean,
) {
  requireRole(role, 'operations:reminders');
  requireProject(projectId);
  const existing = getOpsReminder(projectId, reminderId);
  if (!existing) notFound('到期提醒不存在');
  const reminder = setOpsReminderStatus(projectId, reminderId, done ? 'done' : 'active');
  logEvent({
    projectId,
    type: 'operations.reminder.updated',
    actorRole: role,
    summary: (done ? '完成' : '重新打开') + '到期提醒「' + existing.title + '」。',
    payload: { reminderId },
  });
  publish('operations.reminder.updated', { projectId, reminderId }, projectId);
  return { reminder, reminders: listOpsReminders(projectId) };
}

export function removeOpsReminder(role: Role, projectId: string, reminderId: string) {
  requireRole(role, 'operations:reminders');
  requireProject(projectId);
  const existing = getOpsReminder(projectId, reminderId);
  if (!existing) notFound('到期提醒不存在');
  deleteReminderRecord(projectId, reminderId);
  logEvent({
    projectId,
    type: 'operations.reminder.deleted',
    actorRole: role,
    summary: '删除到期提醒「' + existing.title + '」。',
    payload: { reminderId },
  });
  publish('operations.reminder.deleted', { projectId, reminderId }, projectId);
  return { deleted: true, reminders: listOpsReminders(projectId) };
}

export function updateOpsMaintenance(role: Role, projectId: string, input: MaintenanceSettingsInput) {
  requireRole(role, 'operations:maintenance');
  const project = requireProject(projectId);
  if (input.mode === 'until' && !input.endDate) {
    badRequest('请选择维护结束日期。');
  }
  const updated = updateMaintenanceRecord(projectId, {
    mode: input.mode,
    endDate: input.mode === 'until' ? input.endDate : null,
    note: input.note,
  });
  logEvent({
    projectId,
    type: 'operations.maintenance.updated',
    actorRole: role,
    summary:
      input.mode === 'long_term'
        ? '维护周期设置为长期维护。'
        : '维护周期设置为截止 ' + input.endDate + '。',
    payload: { mode: input.mode, endDate: input.endDate ?? null, note: input.note },
  });
  publish('operations.maintenance.updated', { projectId, project: updated }, projectId);
  return { project: updated, maintenance: { mode: input.mode, endDate: input.endDate ?? null } };
}

export function createOpsRequest(role: Role, projectId: string, input: OpsRequestInput) {
  requireRole(role, 'operations:request');
  const project = requireProject(projectId);
  if (project.stages.operations.phase === 'locked') {
    conflict('部署尚未完成，运维区还未解锁。');
  }
  assertMaintenanceActive(project);
  const request = insertOpsRequest({
    projectId,
    title: input.title,
    description: input.description,
    priority: input.priority,
  });
  logEvent({
    projectId,
    type: 'operations.request.created',
    actorRole: role,
    summary: 'RUN 发起运维请求「' + input.title + '」。',
    payload: { requestId: request.id },
  });
  publish('operations.request.created', { projectId, requestId: request.id }, projectId);
  return { request, project: requireProject(projectId) };
}

export function planOpsRequest(
  role: Role,
  projectId: string,
  requestId: string,
  input: OpsPlanInput,
) {
  requireRole(role, 'operations:plan');
  const project = requireProject(projectId);
  assertMaintenanceActive(project);
  const request = requireRequest(projectId, requestId);
  if (hasActiveRun(projectId, 'ops_plan')) conflict('运维计划正在生成。');
  if (request.status === 'active') conflict('该运维请求已进入执行中。');
  updateOpsRequest(request.id, { status: 'planning' });
  setStagePhase(projectId, 'operations', 'planning', '正在生成运维计划。');
  logEvent({
    projectId,
    type: 'operations.plan.generate',
    actorRole: role,
    summary: '启动运维计划生成「' + request.title + '」。',
    payload: { requestId },
  });
  const run = enqueueTask({
    projectId,
    task: 'ops_plan',
    opsRequestId: requestId,
    feedback: input.feedback,
  });
  publish('operations.planning', { projectId, requestId, runId: run.id }, projectId);
  return { run, request: getOpsRequest(requestId), project: requireProject(projectId) };
}

export function reviewOpsPlan(
  role: Role,
  projectId: string,
  requestId: string,
  input: ReviewInput,
) {
  requireRole(role, 'operations:review');
  requireProject(projectId);
  const request = requireRequest(projectId, requestId);
  if (request.status !== 'in_review') conflict('该运维计划不在待审核状态。');
  const plan = latestArtifact(projectId, 'ops_plan');
  if (!plan || plan.status !== 'in_review') conflict('没有可审核的运维计划。');
  insertReview({
    projectId,
    stage: 'operations',
    targetType: 'ops_plan',
    targetId: plan.id,
    role,
    decision: input.decision,
    feedback: input.feedback,
  });
  if (input.decision === 'rejected') {
    updateOpsRequest(request.id, { status: 'draft' });
    setStagePhase(projectId, 'operations', 'ready', 'RUN 驳回运维计划，可以补充意见后重新生成。');
    logEvent({
      projectId,
      type: 'operations.plan.rejected',
      actorRole: role,
      summary: 'RUN 驳回运维计划「' + request.title + '」。',
      payload: { requestId, feedback: input.feedback },
    });
    publish('operations.plan.rejected', { projectId, requestId }, projectId);
    return { project: requireProject(projectId), request: getOpsRequest(requestId), artifact: plan };
  }
  approveArtifact(plan.id, role);
  updateOpsRequest(request.id, { status: 'active' });
  setStagePhase(projectId, 'operations', 'active', '运维计划已批准，维护执行中。');
  logEvent({
    projectId,
    type: 'operations.plan.approved',
    actorRole: role,
    summary: 'RUN 批准运维计划「' + request.title + '」。',
    payload: { requestId, artifactId: plan.id },
  });
  publish('operations.plan.approved', { projectId, requestId }, projectId);
  return { project: requireProject(projectId), request: getOpsRequest(requestId), artifact: plan };
}

export function toggleOpsTask(
  role: Role,
  projectId: string,
  requestId: string,
  taskId: string,
  done: boolean,
) {
  requireRole(role, 'operations:task');
  requireProject(projectId);
  const request = requireRequest(projectId, requestId);
  const tasks = request.tasks.map((task) => (task.id === taskId ? { ...task, done } : task));
  const updated = updateOpsRequest(request.id, { tasks });
  const allDone = tasks.length > 0 && tasks.every((task) => task.done);
  if (allDone) {
    updateOpsRequest(request.id, { status: 'done' });
    setStagePhase(projectId, 'operations', 'done', '本轮运维任务全部完成。');
  }
  logEvent({
    projectId,
    type: 'operations.task.updated',
    actorRole: role,
    summary: (done ? '完成' : '重新打开') + '运维任务。',
    payload: { requestId, taskId, allDone },
  });
  publish('operations.task.updated', { projectId, requestId, taskId }, projectId);
  return { request: updated, project: requireProject(projectId) };
}

export async function checkOpsHealth(role: Role, projectId: string, requestId: string) {
  requireRole(role, 'operations:task');
  const project = requireProject(projectId);
  const request = requireRequest(projectId, requestId);
  const url = project.healthUrl;
  if (!url) conflict('项目未配置健康检查 URL。');
  let ok = false;
  let detail = '';
  try {
    const started = Date.now();
    const response = await fetch(url, { signal: AbortSignal.timeout(15_000) });
    ok = response.ok;
    detail =
      '健康检查 ' + url + ' · HTTP ' + response.status + ' · ' + (Date.now() - started) + 'ms';
  } catch (error) {
    detail = '健康检查失败：' + (error instanceof Error ? error.message : String(error));
  }
  const report = [
    '# 运维巡检报告',
    '',
    '> 请求：' + request.title,
    '> 时间：' + new Date().toISOString(),
    '> 结论：**' + (ok ? '健康' : '异常') + '**',
    '',
    '## 结果',
    '',
    detail,
    '',
    '## 后续',
    '',
    ok
      ? '服务可访问。继续执行运维计划中的其余任务。'
      : '服务异常。请检查日志、进程与依赖，必要时执行回滚。',
  ].join('\n');
  const artifact = insertArtifact({
    projectId,
    stage: 'operations',
    kind: 'ops_report',
    title: '运维巡检报告 · ' + request.title,
    content: report,
    status: ok ? 'approved' : 'in_review',
    createdBy: role,
  });
  logEvent({
    projectId,
    type: 'operations.health.checked',
    actorRole: role,
    summary: detail,
    payload: { requestId, artifactId: artifact.id, ok },
  });
  publish('operations.health.checked', { projectId, requestId, ok }, projectId);
  return { ok, detail, artifact, project: requireProject(projectId) };
}

export function getOpsRequestDetail(projectId: string, requestId: string) {
  requireProject(projectId);
  return { request: requireRequest(projectId, requestId), requests: listOpsRequests(projectId) };
}

function formValue(body: Record<string, string | File | Array<string | File>>, key: string): string {
  const value = body[key];
  if (Array.isArray(value)) return typeof value[0] === 'string' ? value[0] : '';
  return typeof value === 'string' ? value : '';
}

function normalizeEnvName(raw: string): string {
  const value = raw.trim().toUpperCase();
  if (value && !/^[A-Z_][A-Z0-9_]*$/.test(value)) {
    badRequest('环境变量名只能包含大写字母、数字和下划线，且不能以数字开头。');
  }
  return value;
}

function normalizeEnvironment(raw: string): OpsEnvironment {
  return ['production', 'staging', 'development', 'shared'].includes(raw)
    ? (raw as OpsEnvironment)
    : 'shared';
}

export function getOpsAssets(projectId: string) {
  requireProject(projectId);
  return { assets: listOpsAssets(projectId), runs: listOpsRuns(projectId) };
}

export function createOpsConfigAsset(role: Role, projectId: string, input: OpsConfigInput) {
  requireRole(role, 'operations:assets');
  requireProject(projectId);
  const envName = normalizeEnvName(input.envName);
  const asset = createOpsConfig({
    projectId,
    name: input.name,
    category: input.category || 'general',
    environment: input.environment,
    envName,
    value: input.value,
    isSecret: input.isSecret,
    notes: input.notes,
  });
  logEvent({
    projectId,
    type: 'operations.asset.config.created',
    actorRole: role,
    summary: '记录运维配置「' + asset.name + '」' + (asset.isSecret ? '（加密）' : '') + '。',
    payload: { assetId: asset.id, environment: asset.environment, category: asset.category },
  });
  publish('operations.asset.created', { projectId, assetId: asset.id }, projectId);
  return { asset, assets: listOpsAssets(projectId) };
}

export async function uploadOpsDocument(c: Context, role: Role, projectId: string) {
  requireRole(role, 'operations:assets');
  requireProject(projectId);
  const body = (await c.req.parseBody({ all: true })) as Record<
    string,
    string | File | Array<string | File>
  >;
  const rawFile = body['file'];
  const files = (Array.isArray(rawFile) ? rawFile : [rawFile]).filter(
    (item): item is File => item instanceof File,
  );
  const file = files[0];
  if (!file) badRequest('请选择一个资料文件');
  if (file.size > config.maxOpsDocumentBytes) {
    badRequest('运维资料文件不能超过 5 MB');
  }
  const buffer = Buffer.from(await file.arrayBuffer());
  const extracted = await extractText(file.name, file.type || 'application/octet-stream', buffer);
  const asset = createOpsDocument({
    projectId,
    name: formValue(body, 'name').trim() || file.name,
    category: formValue(body, 'category').trim() || 'general',
    environment: normalizeEnvironment(formValue(body, 'environment')),
    originalName: file.name,
    mimeType: file.type || 'application/octet-stream',
    buffer,
    text: extracted.text,
    isSecret: formValue(body, 'isSecret') === 'true',
    notes: formValue(body, 'notes').trim(),
  });
  logEvent({
    projectId,
    type: 'operations.asset.document.created',
    actorRole: role,
    summary: '上传运维资料「' + asset.name + '」' + (asset.isSecret ? '（加密）' : '') + '。',
    payload: { assetId: asset.id, size: asset.size, kind: extracted.kind },
  });
  publish('operations.asset.created', { projectId, assetId: asset.id }, projectId);
  return { asset, assets: listOpsAssets(projectId) };
}

export function patchOpsAsset(
  role: Role,
  projectId: string,
  assetId: string,
  input: OpsAssetUpdateInput,
) {
  requireRole(role, 'operations:assets');
  requireProject(projectId);
  const existing = getOpsAsset(projectId, assetId);
  if (!existing) notFound('运维资料不存在');
  const patch = {
    ...input,
    ...(input.envName !== undefined ? { envName: normalizeEnvName(input.envName) } : {}),
  };
  const asset = updateOpsAsset(projectId, assetId, patch);
  logEvent({
    projectId,
    type: 'operations.asset.updated',
    actorRole: role,
    summary: '更新运维资料「' + existing.name + '」。',
    payload: { assetId },
  });
  publish('operations.asset.updated', { projectId, assetId }, projectId);
  return { asset, assets: listOpsAssets(projectId) };
}

export function removeOpsAsset(role: Role, projectId: string, assetId: string) {
  requireRole(role, 'operations:assets');
  requireProject(projectId);
  const existing = getOpsAsset(projectId, assetId);
  if (!existing) notFound('运维资料不存在');
  deleteOpsAsset(projectId, assetId);
  logEvent({
    projectId,
    type: 'operations.asset.deleted',
    actorRole: role,
    summary: '删除运维资料「' + existing.name + '」。',
    payload: { assetId, kind: existing.kind },
  });
  publish('operations.asset.deleted', { projectId, assetId }, projectId);
  return { deleted: true, assets: listOpsAssets(projectId) };
}

export function revealOpsAsset(role: Role, projectId: string, assetId: string) {
  requireRole(role, 'operations:assets');
  requireProject(projectId);
  const existing = getOpsAsset(projectId, assetId);
  if (!existing) notFound('运维资料不存在');
  const revealed = revealOpsAssetRecord(projectId, assetId);
  if (!revealed) notFound('运维资料不存在');
  logEvent({
    projectId,
    type: 'operations.asset.revealed',
    actorRole: role,
    summary: 'RUN 查看了运维资料「' + existing.name + '」的敏感内容。',
    payload: { assetId, kind: existing.kind },
  });
  return { asset: existing, value: revealed.value, text: revealed.text };
}

export function downloadOpsDocument(c: Context, role: Role, projectId: string, assetId: string) {
  requireRole(role, 'operations:assets');
  requireProject(projectId);
  const content = getOpsDocumentContent(projectId, assetId);
  if (!content) notFound('运维文档不存在');
  logEvent({
    projectId,
    type: 'operations.asset.downloaded',
    actorRole: role,
    summary: 'RUN 下载运维文档「' + content.originalName + '」。',
    payload: { assetId },
  });
  return c.body(new Uint8Array(content.buffer), 200, {
    'content-type': content.mimeType,
    'content-disposition': 'attachment; filename="' + encodeURIComponent(content.originalName) + '"',
    'content-length': String(content.buffer.length),
  });
}

export function generateOpsAdvice(role: Role, projectId: string, input: OpsAdviceInput) {
  requireRole(role, 'operations:advice');
  const project = requireProject(projectId);
  if (project.stages.operations.phase === 'locked') {
    conflict('部署尚未完成，运维区还未解锁。');
  }
  assertMaintenanceActive(project);
  if (hasActiveRun(projectId, 'ops_advice')) conflict('运维助手正在分析，请等待完成。');
  if (listOpsAssets(projectId).length === 0) {
    conflict('还没有运维资料。请先记录配置项或上传发布配置文件。');
  }
  logEvent({
    projectId,
    type: 'operations.advice.requested',
    actorRole: role,
    summary: 'RUN 请求运维助手分析：' + input.question.slice(0, 100),
    payload: { allowSecrets: input.allowSecrets },
  });
  const run = enqueueTask({
    projectId,
    task: 'ops_advice',
    opsQuestion: input.question,
    allowSecrets: input.allowSecrets,
  });
  publish('operations.advice.queued', { projectId, runId: run.id }, projectId);
  return { run, project: requireProject(projectId) };
}

export function runOpsAutomation(role: Role, projectId: string, input: OpsAutomationInput) {
  requireRole(role, 'operations:automate');
  const project = requireProject(projectId);
  if (project.stages.operations.phase === 'locked') {
    conflict('部署尚未完成，运维区还未解锁。');
  }
  assertMaintenanceActive(project);
  if (hasRunningOpsRun(projectId)) conflict('已有自动化命令正在执行，请等待结束。');
  const request = input.requestId ? requireRequest(projectId, input.requestId) : null;
  const selected = listOpsConfigsForAutomation(projectId, input.configIds);
  if (input.configIds.length !== selected.length) {
    conflict('部分配置项不存在或不属于当前项目。');
  }
  const env: Record<string, string> = {};
  for (const item of selected) {
    if (!item.envName) {
      conflict('配置项「' + item.name + '」还没有设置环境变量名，无法注入。');
    }
    if (env[item.envName] !== undefined) {
      conflict('环境变量名重复：' + item.envName);
    }
    env[item.envName] = item.value;
  }
  const opsRun = insertOpsRun({
    projectId,
    requestId: request?.id ?? null,
    command: input.command,
  });
  logEvent({
    projectId,
    type: 'operations.automation.started',
    actorRole: role,
    summary: 'RUN 执行自动化命令：' + input.command.slice(0, 160),
    payload: {
      runId: opsRun.id,
      requestId: request?.id ?? null,
      configIds: input.configIds,
      envNames: Object.keys(env),
    },
  });
  publish('operations.automation.started', { projectId, runId: opsRun.id }, projectId);

  void runCommand(input.command, workspaceRoot(projectId), 300_000, env)
    .then((result) => {
      const status = result.timedOut ? 'error' : result.exitCode === 0 ? 'passed' : 'failed';
      const output =
        result.output +
        (result.timedOut ? '\n[自动化命令超时，已终止]' : '') +
        '\n[exit code: ' + String(result.exitCode) + ']';
      finishOpsRun(opsRun.id, {
        status,
        exitCode: result.exitCode,
        output,
        durationMs: result.durationMs,
      });
      logEvent({
        projectId,
        type: 'operations.automation.finished',
        actorRole: 'system',
        summary: '自动化命令执行' + (status === 'passed' ? '成功' : '失败') + '。',
        payload: { runId: opsRun.id, status, exitCode: result.exitCode },
      });
      publish('operations.automation.finished', { projectId, runId: opsRun.id, status }, projectId);
    })
    .catch((error) => {
      finishOpsRun(opsRun.id, {
        status: 'error',
        exitCode: null,
        output: '自动化执行器错误：' + (error instanceof Error ? error.message : String(error)),
        durationMs: 0,
      });
      logEvent({
        projectId,
        type: 'operations.automation.finished',
        actorRole: 'system',
        summary: '自动化命令执行器出错。',
        payload: { runId: opsRun.id },
      });
      publish('operations.automation.finished', { projectId, runId: opsRun.id, status: 'error' }, projectId);
    });

  return {
    run: opsRun,
    request,
    envNames: Object.keys(env),
    project: requireProject(projectId),
  };
}
