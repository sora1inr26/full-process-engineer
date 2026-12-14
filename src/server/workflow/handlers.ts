import type { ArtifactKind, TestRun } from '../../shared/types';
import { MODEL_ROLE_META } from '../../shared/constants';
import {
  getArtifact,
  insertArtifact,
  latestArtifact,
  setArtifactStatus,
  supersedeKind,
} from '../db/repositories/artifacts';
import {
  getDefect,
  insertDefect,
  setDefectStatus,
} from '../db/repositories/delivery';
import { logEvent } from '../db/repositories/events';
import { insertChatMessage } from '../db/repositories/chat';
import {
  getChangeRequest,
  getOpsRequest,
  insertLesson,
  updateChangeRequest,
  updateOpsRequest,
} from '../db/repositories/operations';
import { findProject, setStagePhase, updateProject } from '../db/repositories/projects';
import { getRun } from '../db/repositories/runs';
import { badRequest } from '../http/errors';
import { applyGeneratedFiles } from '../services/workspace';
import { writeRequirementsBaseline } from '../services/artifact-files';
import { publish } from '../services/events';
import { stripFence } from './json';
import { codegenSchema, defectAnalysisSchema, parseChatReply, parseJsonObject, parseOpsTasks, retroSchema } from './json';
import { enqueueTask } from './queue';
import type { WorkflowOptions } from './options';
import type { AiTask, ModelRoute } from '../ai/types';
import type { PromptContext } from '../ai/types';
import type { Run } from '../../shared/types';

interface HandleInput {
  run: Run;
  text: string;
  context: PromptContext;
  route: ModelRoute;
}

interface HandleResult {
  artifactId?: string | null;
  output?: string;
}

function optionsFor(run: Run): WorkflowOptions {
  const metadata = run.metadata as { options?: WorkflowOptions };
  if (!metadata.options) throw badRequest('任务缺少执行上下文');
  return metadata.options;
}

function createArtifact(input: {
  run: Run;
  kind: ArtifactKind;
  title: string;
  content: string;
  status?: 'draft' | 'in_review' | 'approved';
  supersede?: boolean;
}) {
  if (input.supersede) supersedeKind(input.run.projectId, input.kind);
  return insertArtifact({
    projectId: input.run.projectId,
    stage: input.run.stage,
    kind: input.kind,
    title: input.title,
    content: input.content,
    status: input.status ?? 'draft',
    runId: input.run.id,
  });
}

function phase(projectId: string, stage: Run['stage'], value: string, note: string) {
  setStagePhase(projectId, stage, value, note);
  publish('project.updated', { stage, phase: value }, projectId);
}

function log(run: Run, summary: string, payload?: Record<string, unknown>) {
  logEvent({
    projectId: run.projectId,
    type: 'workflow.' + run.step,
    actorRole: 'system',
    summary,
    payload: payload ?? { runId: run.id },
  });
}

function markdownReportFromFailures(text: string, testRun?: TestRun): string {
  return [
    '# 测试执行报告',
    '',
    '> 命令：' + (testRun?.command ?? 'N/A'),
    '> 退出码：' + (testRun?.exitCode ?? 'N/A'),
    '> 结论：**未通过**',
    '',
    '## 模型分析',
    '',
    stripFence(text),
    '',
    '## 原始输出',
    '',
    '~~~',
    (testRun?.output ?? '').slice(0, 12000),
    '~~~',
  ].join('\n');
}

export async function handleRun(input: HandleInput): Promise<HandleResult> {
  const { run, text, context } = input;
  const options = optionsFor(run);
  const project = findProject(run.projectId);
  if (!project) throw badRequest('项目不存在');

  switch (run.step as AiTask) {
    case 'requirements_spec': {
      const artifact = createArtifact({
        run,
        kind: 'requirements_spec',
        title: 'M1 · 面向代码模型的需求规格',
        content: stripFence(text),
        status: 'draft',
      });
      phase(run.projectId, 'requirements', 'analyzing', 'M1 规格已生成，M2 正在审查。');
      log(run, 'M1 需求规格已生成，自动进入 M2 审查。', { artifactId: artifact.id });
      enqueueTask({
        projectId: run.projectId,
        task: 'requirements_review',
        feedback: options.feedback,
      });
      return { artifactId: artifact.id };
    }

    case 'requirements_review': {
      const artifact = createArtifact({
        run,
        kind: 'requirements_review',
        title: 'M2 · 需求审查报告',
        content: stripFence(text),
        status: 'draft',
      });
      phase(run.projectId, 'requirements', 'analyzing', 'M2 审查完成，正在生成人类可读需求。');
      log(run, 'M2 审查完成，自动生成最终需求文档。', { artifactId: artifact.id });
      enqueueTask({
        projectId: run.projectId,
        task: 'requirements_prd',
        feedback: options.feedback,
      });
      return { artifactId: artifact.id };
    }

    case 'requirements_prd': {
      const content = stripFence(text);
      writeRequirementsBaseline(run.projectId, content);
      const artifact = createArtifact({
        run,
        kind: 'requirements_prd',
        title: '需求文档（待 PM 审核）',
        content,
        status: 'in_review',
      });
      phase(run.projectId, 'requirements', 'in_review', 'M1/M2 已完成，等待 PM 审核需求基线。');
      log(run, '最终需求文档已生成，等待 PM 审核。', { artifactId: artifact.id });
      return { artifactId: artifact.id };
    }

    case 'development_plan': {
      const artifact = createArtifact({
        run,
        kind: 'development_plan',
        title: '代码生成计划（待 DEV 审核）',
        content: stripFence(text),
        status: 'in_review',
      });
      phase(run.projectId, 'development', 'plan_review', '开发计划已生成，等待 DEV 审核。');
      log(run, '开发计划已生成，等待 DEV 审核。', { artifactId: artifact.id });
      return { artifactId: artifact.id };
    }

    case 'code_generate': {
      const parsed = codegenSchema.parse(parseJsonObject(text));
      const written = applyGeneratedFiles(run.projectId, parsed.files);
      if (parsed.testCommand) {
        updateProject(run.projectId, { testCommand: parsed.testCommand });
      }
      const summary = [
        '# 代码生成摘要',
        '',
        parsed.summary,
        '',
        '## 已写入文件',
        ...written.map((file) => '- ' + file),
        '',
        '## 测试命令',
        parsed.testCommand ?? project.testCommand,
        '',
        '## 模型备注',
        ...(parsed.notes ?? []).map((note) => '- ' + note),
      ].join('\n');
      const artifact = createArtifact({
        run,
        kind: 'codegen_summary',
        title: '代码生成摘要',
        content: summary,
        status: 'draft',
        supersede: true,
      });
      phase(run.projectId, 'development', 'auditing', '代码已写入工作区，完成度审计中。');
      log(run, '代码已生成并写入工作区，自动进入完成度审计。', {
        artifactId: artifact.id,
        files: written.length,
      });
      enqueueTask({
        projectId: run.projectId,
        task: 'completion_audit',
        feedback: options.feedback || options.notes,
      });
      return { artifactId: artifact.id, output: parsed.summary };
    }

    case 'completion_audit': {
      const artifact = createArtifact({
        run,
        kind: 'completion_audit',
        title: '需求完成度审计',
        content: stripFence(text),
        status: 'in_review',
      });
      phase(
        run.projectId,
        'development',
        'code_review',
        '完成度审计已生成，等待 DEV 验收并提交测试。',
      );
      log(run, '完成度审计已生成，等待 DEV 验收。', { artifactId: artifact.id });
      return { artifactId: artifact.id };
    }

    case 'test_cases': {
      const artifact = createArtifact({
        run,
        kind: 'test_cases',
        title: '测试用例（待 QA 审核）',
        content: stripFence(text),
        status: 'draft',
        supersede: true,
      });
      phase(run.projectId, 'testing', 'cases_validating', '测试用例已生成，正在校验覆盖度。');
      log(run, '测试用例已生成，自动进入用例校验。', { artifactId: artifact.id });
      enqueueTask({
        projectId: run.projectId,
        task: 'test_validation',
        feedback: options.feedback,
      });
      return { artifactId: artifact.id };
    }

    case 'test_validation': {
      const artifact = createArtifact({
        run,
        kind: 'test_validation',
        title: '测试用例校验报告',
        content: stripFence(text),
        status: 'draft',
      });
      const cases = latestArtifact(run.projectId, 'test_cases');
      if (cases) setArtifactStatus(cases.id, 'in_review');
      phase(run.projectId, 'testing', 'cases_review', '测试用例已校验，等待 QA 审核。');
      log(run, '测试用例校验完成，等待 QA 审核。', { artifactId: artifact.id });
      return { artifactId: artifact.id };
    }

    case 'test_report': {
      const artifact = createArtifact({
        run,
        kind: 'test_report',
        title: '测试执行报告',
        content: stripFence(text),
        status: 'approved',
      });
      if (context.testRun?.status === 'passed') {
        phase(run.projectId, 'testing', 'passed', '测试通过，部署区已解锁。');
        phase(run.projectId, 'deployment', 'ready', '测试已通过，可以生成部署计划。');
      }
      log(run, '测试执行报告已生成。', { artifactId: artifact.id });
      return { artifactId: artifact.id };
    }

    case 'test_analysis': {
      const parsed = defectAnalysisSchema.parse(parseJsonObject(text));
      const testRunId = options.testRunId ?? null;
      const created = parsed.defects.map((defect) =>
        insertDefect({
          projectId: run.projectId,
          testRunId,
          title: defect.title,
          description: defect.description,
          severity: defect.severity,
          source: 'test',
        }),
      );
      const artifact = createArtifact({
        run,
        kind: 'test_report',
        title: '测试失败报告',
        content: markdownReportFromFailures(text, context.testRun),
        status: 'approved',
      });
      phase(
        run.projectId,
        'testing',
        'failed',
        '测试未通过，已创建 ' + created.length + ' 个缺陷。',
      );
      phase(
        run.projectId,
        'development',
        'changes_requested',
        '测试反馈了 ' + created.length + ' 个缺陷，等待 DEV 修复。',
      );
      log(run, '测试失败，已创建 ' + created.length + ' 个缺陷并通知开发区。', {
        artifactId: artifact.id,
        defects: created.map((defect) => defect.id),
      });
      return { artifactId: artifact.id, output: parsed.summary || text };
    }

    case 'fix_defects': {
      const parsed = codegenSchema.parse(parseJsonObject(text));
      const written = applyGeneratedFiles(run.projectId, parsed.files);
      for (const defectId of options.defectIds ?? []) {
        setDefectStatus(defectId, 'fixed');
      }
      const artifact = createArtifact({
        run,
        kind: 'codegen_summary',
        title: '缺陷修复摘要',
        content: [
          '# 缺陷修复摘要',
          '',
          parsed.summary,
          '',
          '## 修改文件',
          ...written.map((file) => '- ' + file),
          '',
          '## 备注',
          ...(parsed.notes ?? []).map((note) => '- ' + note),
        ].join('\n'),
        status: 'draft',
      });
      phase(
        run.projectId,
        'development',
        'changes_requested',
        '修复已生成，请 DEV 审阅后重新提交测试。',
      );
      log(run, '缺陷修复已生成，等待 DEV 重新提交。', {
        artifactId: artifact.id,
        defects: options.defectIds ?? [],
      });
      return { artifactId: artifact.id, output: parsed.summary };
    }

    case 'deployment_plan': {
      const artifact = createArtifact({
        run,
        kind: 'deployment_plan',
        title: '部署计划（待 DEP 审核）',
        content: stripFence(text),
        status: 'in_review',
      });
      phase(run.projectId, 'deployment', 'plan_review', '部署计划已生成，等待 DEP 审核。');
      log(run, '部署计划已生成，等待 DEP 审核。', { artifactId: artifact.id });
      return { artifactId: artifact.id };
    }

    case 'deployment_report': {
      const artifact = createArtifact({
        run,
        kind: 'deployment_report',
        title: '部署验证报告',
        content: stripFence(text),
        status: 'approved',
      });
      log(run, '部署验证报告已生成。', { artifactId: artifact.id });
      return { artifactId: artifact.id };
    }

    case 'ops_plan': {
      const request = options.opsRequestId ? getOpsRequest(options.opsRequestId) : undefined;
      if (!request) throw badRequest('运维请求不存在');
      const tasks = parseOpsTasks(text).map((task, index) => ({
        id: 'task-' + (index + 1),
        title: task.title,
        detail: task.detail,
        done: task.done,
      }));
      updateOpsRequest(request.id, {
        plan: stripFence(text),
        tasks,
        status: 'in_review',
      });
      const artifact = createArtifact({
        run,
        kind: 'ops_plan',
        title: '运维计划 · ' + request.title,
        content: stripFence(text),
        status: 'in_review',
      });
      phase(run.projectId, 'operations', 'plan_review', '运维计划已生成，等待 RUN 审核。');
      log(run, '运维计划已生成，等待 RUN 审核。', {
        artifactId: artifact.id,
        tasks: tasks.length,
      });
      return { artifactId: artifact.id };
    }

    case 'ops_advice': {
      const artifact = createArtifact({
        run,
        kind: 'ops_advice',
        title: '运维助手 · ' + (context.opsQuestion ?? '自动化方案').slice(0, 60),
        content: stripFence(text),
        status: 'approved',
      });
      log(run, '运维助手已生成自动化建议。', { artifactId: artifact.id });
      return { artifactId: artifact.id };
    }

    case 'change_analysis': {
      const request = options.changeRequestId ? getChangeRequest(options.changeRequestId) : undefined;
      if (!request) throw badRequest('变更请求不存在');
      updateChangeRequest(request.id, {
        analysis: stripFence(text),
        status: 'in_review',
      });
      const artifact = createArtifact({
        run,
        kind: 'change_analysis',
        title: '变更影响分析 · ' + request.title,
        content: stripFence(text),
        status: 'in_review',
      });
      log(run, '变更影响分析已生成，等待 PM 决策。', { artifactId: artifact.id });
      return { artifactId: artifact.id };
    }

    case 'retro': {
      const parsed = retroSchema.parse(parseJsonObject(text));
      const artifact = createArtifact({
        run,
        kind: 'retro',
        title: parsed.title,
        content: parsed.content,
        status: 'approved',
      });
      const lesson = insertLesson({
        projectId: run.projectId,
        projectName: project.name,
        title: parsed.title,
        summary: parsed.summary,
        content: parsed.content,
        tags: parsed.tags,
        source: 'retro',
      });
      log(run, '项目经验已沉淀到跨项目知识库。', {
        artifactId: artifact.id,
        lessonId: lesson.id,
      });
      return { artifactId: artifact.id, output: parsed.summary };
    }

    case 'chat': {
      const parsed = parseChatReply(text);
      insertChatMessage({
        projectId: run.projectId,
        author: 'assistant',
        content: parsed.reply,
        questions: parsed.questions,
        runId: run.id,
      });
      log(run, '对话助手已回复。', { questions: parsed.questions.length });
      publish('chat.message', { projectId: run.projectId, runId: run.id }, run.projectId);
      return { output: parsed.reply };
    }

    default:
      throw badRequest('未知的模型步骤：' + run.step);
  }
}

export async function handleFailure(runId: string, message: string): Promise<void> {
  const run = getRun(runId);
  if (!run) return;
  const project = findProject(run.projectId);
  if (!project) return;
  const short = message.slice(0, 240);
  switch (run.step as AiTask) {
    case 'chat':
      insertChatMessage({
        projectId: run.projectId,
        author: 'system',
        content: '这次回复失败了：' + short + '\n\n可以重新发送，或在设置里换一个模型。',
      });
      break;
    case 'requirements_spec':
    case 'requirements_review':
    case 'requirements_prd':
      phase(
        run.projectId,
        'requirements',
        'changes_requested',
        '需求生成失败：' + short,
      );
      break;
    case 'development_plan':
      phase(run.projectId, 'development', 'ready', '开发计划生成失败：' + short);
      break;
    case 'code_generate':
      phase(run.projectId, 'development', 'plan_approved', '代码生成失败：' + short);
      break;
    case 'completion_audit':
      phase(
        run.projectId,
        'development',
        'code_review',
        '完成度审计失败，可重试或由 DEV 人工审阅：' + short,
      );
      break;
    case 'test_cases':
      phase(run.projectId, 'testing', 'cases_generating', '测试用例生成失败，请重试：' + short);
      break;
    case 'test_validation':
      phase(
        run.projectId,
        'testing',
        'cases_review',
        '测试用例校验失败，可人工审核或重试校验：' + short,
      );
      break;
    case 'test_report':
      // The test result already established the phase. Keep it.
      break;
    case 'test_analysis': {
      const options = optionsFor(run);
      insertDefect({
        projectId: run.projectId,
        testRunId: options.testRunId ?? null,
        title: '测试失败（模型分析不可用）',
        description:
          '模型未能把失败输出拆成缺陷。请查看测试输出并手动修复。\n\n' +
          message +
          '\n\n' +
          (options.testRunId ? '测试运行：' + options.testRunId : ''),
        severity: 'high',
      });
      phase(run.projectId, 'testing', 'failed', '测试未通过，已创建兜底缺陷。');
      phase(run.projectId, 'development', 'changes_requested', '测试失败，等待 DEV 修复。');
      break;
    }
    case 'fix_defects':
      phase(run.projectId, 'development', 'changes_requested', '自动修复失败：' + short);
      break;
    case 'deployment_plan':
      phase(run.projectId, 'deployment', 'ready', '部署计划生成失败：' + short);
      break;
    case 'deployment_report':
      break;
    case 'ops_plan':
      phase(run.projectId, 'operations', 'ready', '运维计划生成失败：' + short);
      break;
    case 'ops_advice':
      break;
    case 'change_analysis': {
      const options = optionsFor(run);
      if (options.changeRequestId) {
        updateChangeRequest(options.changeRequestId, {
          status: 'proposed',
          analysis: '影响分析失败：' + message,
        });
      }
      break;
    }
    case 'retro':
      break;
  }
  logEvent({
    projectId: run.projectId,
    type: 'workflow.failed',
    actorRole: 'system',
    summary: '模型步骤「' + run.step + '」失败，流程已停在可重试状态。',
    payload: { runId, error: short },
  });
}
