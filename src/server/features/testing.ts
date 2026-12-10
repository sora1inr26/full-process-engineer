import type { Role } from '../../shared/types';
import type { ManualFailInput, ReviewInput, TestRunInput } from '../../shared/schemas';
import {
  approveArtifact,
  latestArtifact,
  setArtifactStatus,
  supersedeKind,
} from '../db/repositories/artifacts';
import {
  finishTestRun,
  getDefect,
  insertDefect,
  insertTestRun,
  openDefects,
  resolveDefectsForProject,
  setDefectStatus,
} from '../db/repositories/delivery';
import { logEvent } from '../db/repositories/events';
import { findProject, setStagePhase } from '../db/repositories/projects';
import { insertReview } from '../db/repositories/reviews';
import { hasActiveRun, enqueueTask } from '../workflow/queue';
import { requireRole } from '../domain/permissions';
import { conflict, notFound } from '../http/errors';
import { publish } from '../services/events';
import { runCommand } from '../services/process';
import { workspaceRoot } from '../services/workspace';

function requireProject(projectId: string) {
  const project = findProject(projectId);
  if (!project) notFound('项目不存在');
  return project;
}

export function generateTestCases(
  role: Role,
  projectId: string,
  input: { feedback?: string },
) {
  requireRole(role, 'testing:cases');
  const project = requireProject(projectId);
  if (project.stages.requirements.phase !== 'approved') {
    conflict('需求基线尚未通过，不能生成测试用例。');
  }
  if (!['cases_generating', 'cases_review', 'cases_approved'].includes(project.stages.testing.phase)) {
    conflict('当前测试阶段不能生成测试用例。');
  }
  if (hasActiveRun(projectId, 'test_cases')) conflict('测试用例正在生成。');
  supersedeKind(projectId, 'test_cases');
  supersedeKind(projectId, 'test_validation');
  setStagePhase(projectId, 'testing', 'cases_generating', '正在生成测试用例。');
  logEvent({
    projectId,
    type: 'testing.cases.generate',
    actorRole: role,
    summary: '启动测试用例生成。',
    payload: { feedback: (input.feedback ?? '').slice(0, 500) },
  });
  const run = enqueueTask({
    projectId,
    task: 'test_cases',
    feedback: input.feedback,
  });
  publish('testing.cases.generating', { projectId, runId: run.id }, projectId);
  return { run, project: requireProject(projectId) };
}

export function reviewTestCases(role: Role, projectId: string, input: ReviewInput) {
  requireRole(role, 'testing:cases-review');
  const project = requireProject(projectId);
  if (project.stages.testing.phase !== 'cases_review') {
    conflict('当前没有待审核的测试用例。');
  }
  const cases = latestArtifact(projectId, 'test_cases');
  if (!cases || cases.status !== 'in_review') conflict('没有可审核的测试用例。');
  insertReview({
    projectId,
    stage: 'testing',
    targetType: 'test_cases',
    targetId: cases.id,
    role,
    decision: input.decision,
    feedback: input.feedback,
  });
  if (input.decision === 'rejected') {
    setArtifactStatus(cases.id, 'rejected');
    setStagePhase(
      projectId,
      'testing',
      'cases_generating',
      'QA 驳回测试用例，正在结合意见重新生成。',
    );
    logEvent({
      projectId,
      type: 'testing.cases.rejected',
      actorRole: role,
      summary: 'QA 驳回测试用例，已重新生成。',
      payload: { artifactId: cases.id, feedback: input.feedback },
    });
    const run = enqueueTask({ projectId, task: 'test_cases', feedback: input.feedback });
    publish('testing.cases.rejected', { projectId, artifactId: cases.id }, projectId);
    return { project: requireProject(projectId), artifact: cases, run };
  }
  approveArtifact(cases.id, role);
  const validation = latestArtifact(projectId, 'test_validation');
  if (validation) approveArtifact(validation.id, role);
  setStagePhase(projectId, 'testing', 'cases_approved', '测试用例已通过 QA 审核。');
  logEvent({
    projectId,
    type: 'testing.cases.approved',
    actorRole: role,
    summary: 'QA 批准测试用例。',
    payload: { artifactId: cases.id },
  });
  publish('testing.cases.approved', { projectId, artifactId: cases.id }, projectId);
  return { project: requireProject(projectId), artifact: cases };
}

function recordTestOutcome(projectId: string, testRunId: string, passed: boolean, trigger: string) {
  if (passed) {
    resolveDefectsForProject(projectId);
    setStagePhase(projectId, 'testing', 'passed', '测试通过，部署区已解锁。');
    setStagePhase(projectId, 'deployment', 'ready', '测试已通过，可以生成部署计划。');
    logEvent({
      projectId,
      type: 'testing.passed',
      actorRole: 'system',
      summary: '测试通过（' + trigger + '）。',
      payload: { testRunId },
    });
    publish('testing.passed', { projectId, testRunId }, projectId);
    enqueueTask({ projectId, task: 'test_report', testRunId });
  } else {
    setStagePhase(projectId, 'testing', 'failed', '测试未通过，正在生成缺陷清单。');
    setStagePhase(projectId, 'development', 'changes_requested', '测试失败，等待 DEV 修复。');
    setStagePhase(projectId, 'deployment', 'locked', '测试未通过，部署已暂停。');
    logEvent({
      projectId,
      type: 'testing.failed',
      actorRole: 'system',
      summary: '测试未通过（' + trigger + '），正在生成缺陷。',
      payload: { testRunId },
    });
    publish('testing.failed', { projectId, testRunId }, projectId);
    enqueueTask({ projectId, task: 'test_analysis', testRunId });
  }
}

async function executeTest(projectId: string, testRunId: string, command: string, trigger: string) {
  const result = await runCommand(command, workspaceRoot(projectId), 180_000);
  const passed = result.exitCode === 0 && !result.timedOut;
  const status = result.timedOut ? 'error' : passed ? 'passed' : 'failed';
  const output =
    result.output +
    (result.timedOut ? '\n[测试命令超时，已终止]' : '') +
    '\n[exit code: ' + String(result.exitCode) + ']';
  finishTestRun(testRunId, {
    status,
    exitCode: result.exitCode,
    output,
    durationMs: result.durationMs,
  });
  recordTestOutcome(projectId, testRunId, passed, trigger);
}

export function startTestExecution(projectId: string, command: string, trigger: string) {
  const resolved = command.trim() || 'npm test';
  const testRun = insertTestRun(projectId, resolved);
  setStagePhase(projectId, 'testing', 'running', '正在执行测试：' + resolved);
  publish('testing.running', { projectId, testRunId: testRun.id }, projectId);
  void executeTest(projectId, testRun.id, resolved, trigger).catch((error) => {
    finishTestRun(testRun.id, {
      status: 'error',
      exitCode: null,
      output: '测试执行器错误：' + (error instanceof Error ? error.message : String(error)),
      durationMs: 0,
    });
    recordTestOutcome(projectId, testRun.id, false, trigger);
  });
  return testRun;
}

export function manualFail(role: Role, projectId: string, input: ManualFailInput) {
  requireRole(role, 'testing:manual-fail');
  const project = requireProject(projectId);
  if (project.stages.testing.phase === 'running') conflict('测试正在执行，请等待结果。');
  if (!['cases_approved', 'passed', 'failed'].includes(project.stages.testing.phase)) {
    conflict('当前测试阶段不能做人工判定。');
  }
  const defect = insertDefect({
    projectId,
    title: '人工判定不通过',
    description: input.reason,
    severity: input.severity,
    source: 'manual',
  });
  setStagePhase(projectId, 'testing', 'failed', 'QA 人工判定不通过，已创建缺陷。');
  setStagePhase(projectId, 'development', 'changes_requested', 'QA 人工判定不通过，等待 DEV 修复。');
  setStagePhase(projectId, 'deployment', 'locked', '测试未通过，部署已暂停。');
  logEvent({
    projectId,
    type: 'testing.manual.failed',
    actorRole: role,
    summary: 'QA 人工判定测试不通过，已创建缺陷。',
    payload: { defectId: defect.id, severity: input.severity },
  });
  publish('testing.manual.failed', { projectId, defectId: defect.id }, projectId);
  return { defect, project: requireProject(projectId) };
}

export function runTests(role: Role, projectId: string, input: TestRunInput) {
  requireRole(role, 'testing:run');
  const project = requireProject(projectId);
  if (project.stages.testing.phase === 'running') conflict('测试正在执行。');
  if (!['cases_approved', 'passed', 'failed'].includes(project.stages.testing.phase)) {
    conflict('测试用例尚未就绪，不能执行测试。');
  }
  const testRun = startTestExecution(
    projectId,
    input.command ?? project.testCommand,
    'QA 手动执行',
  );
  return { testRun, project: requireProject(projectId) };
}

export function fixDefects(role: Role, projectId: string, defectId: string) {
  requireRole(role, 'testing:fix');
  const project = requireProject(projectId);
  const defect = getDefect(defectId);
  if (!defect || defect.projectId !== projectId) notFound('缺陷不存在');
  if (['verified', 'closed'].includes(defect.status)) conflict('该缺陷已经关闭。');
  if (hasActiveRun(projectId, 'fix_defects')) conflict('自动修复任务正在执行。');
  const selected = openDefects(projectId);
  if (selected.length === 0) conflict('没有待修复缺陷。');
  for (const item of selected) setDefectStatus(item.id, 'fixing');
  setStagePhase(
    projectId,
    'development',
    'changes_requested',
    '正在根据测试反馈生成修复。',
  );
  logEvent({
    projectId,
    type: 'testing.fix.started',
    actorRole: role,
    summary: 'DEV 启动缺陷修复，共 ' + selected.length + ' 个缺陷。',
    payload: { defectIds: selected.map((item) => item.id) },
  });
  const run = enqueueTask({
    projectId,
    task: 'fix_defects',
    defectIds: selected.map((item) => item.id),
  });
  publish('testing.fix.started', { projectId, runId: run.id }, projectId);
  return { run, project: requireProject(projectId) };
}

export function closeDefect(role: Role, projectId: string, defectId: string) {
  requireRole(role, 'testing:defect-close');
  requireProject(projectId);
  const defect = getDefect(defectId);
  if (!defect || defect.projectId !== projectId) notFound('缺陷不存在');
  setDefectStatus(defectId, 'closed');
  logEvent({
    projectId,
    type: 'testing.defect.closed',
    actorRole: role,
    summary: 'QA 关闭缺陷「' + defect.title + '」。',
    payload: { defectId },
  });
  publish('testing.defect.closed', { projectId, defectId }, projectId);
  return { project: requireProject(projectId) };
}
