import type { Role } from '../../shared/types';
import type { GenerateCodeInput, GeneratePlanInput, ReviewInput } from '../../shared/schemas';
import {
  approveArtifact,
  latestArtifact,
  setArtifactStatus,
  supersedeKind,
} from '../db/repositories/artifacts';
import { logEvent } from '../db/repositories/events';
import { findProject } from '../db/repositories/projects';
import { insertReview } from '../db/repositories/reviews';
import { hasActiveRun, enqueueTask } from '../workflow/queue';
import { requireRole } from '../domain/permissions';
import { assertArtifactApproved } from '../domain/workflow';
import { conflict, notFound } from '../http/errors';
import { publish } from '../services/events';
import { setStagePhase } from '../db/repositories/projects';
import { startTestExecution } from './testing';

function requireProject(projectId: string) {
  const project = findProject(projectId);
  if (!project) notFound('项目不存在');
  return project;
}

export function generateDevelopmentPlan(
  role: Role,
  projectId: string,
  input: GeneratePlanInput,
) {
  requireRole(role, 'development:plan');
  const project = requireProject(projectId);
  if (project.stages.requirements.phase !== 'approved') {
    conflict('需求基线尚未通过，不能生成开发计划。');
  }
  if (!['ready', 'plan_review'].includes(project.stages.development.phase)) {
    conflict('当前开发阶段状态不能生成计划。');
  }
  if (hasActiveRun(projectId, 'development_plan')) {
    conflict('开发计划正在生成，请等待完成。');
  }
  supersedeKind(projectId, 'development_plan');
  setStagePhase(projectId, 'development', 'planning', '正在生成代码生成计划。');
  logEvent({
    projectId,
    type: 'development.plan.generate',
    actorRole: role,
    summary: '启动开发计划生成。',
    payload: { feedback: input.feedback.slice(0, 500) },
  });
  const run = enqueueTask({
    projectId,
    task: 'development_plan',
    feedback: input.feedback,
  });
  publish('development.planning', { projectId, runId: run.id }, projectId);
  return { run, project: requireProject(projectId) };
}

export function reviewDevelopmentPlan(role: Role, projectId: string, input: ReviewInput) {
  requireRole(role, 'development:plan-review');
  const project = requireProject(projectId);
  if (project.stages.development.phase !== 'plan_review') {
    conflict('当前没有待审核的开发计划。');
  }
  const plan = latestArtifact(projectId, 'development_plan');
  if (!plan || plan.status !== 'in_review') conflict('没有可审核的开发计划。');
  insertReview({
    projectId,
    stage: 'development',
    targetType: 'development_plan',
    targetId: plan.id,
    role,
    decision: input.decision,
    feedback: input.feedback,
  });
  if (input.decision === 'rejected') {
    setArtifactStatus(plan.id, 'rejected');
    setStagePhase(
      projectId,
      'development',
      'planning',
      'DEV 驳回计划，正在结合意见重新生成。',
    );
    logEvent({
      projectId,
      type: 'development.plan.rejected',
      actorRole: role,
      summary: 'DEV 驳回开发计划，已重新生成。',
      payload: { artifactId: plan.id, feedback: input.feedback },
    });
    const run = enqueueTask({
      projectId,
      task: 'development_plan',
      feedback: input.feedback,
    });
    publish('development.plan.rejected', { projectId, artifactId: plan.id }, projectId);
    return { project: requireProject(projectId), artifact: plan, run };
  }
  approveArtifact(plan.id, role);
  setStagePhase(projectId, 'development', 'plan_approved', '开发计划已通过 DEV 审核。');
  logEvent({
    projectId,
    type: 'development.plan.approved',
    actorRole: role,
    summary: 'DEV 批准开发计划，可以生成代码。',
    payload: { artifactId: plan.id },
  });
  publish('development.plan.approved', { projectId, artifactId: plan.id }, projectId);
  return { project: requireProject(projectId), artifact: plan };
}

export function generateCode(role: Role, projectId: string, input: GenerateCodeInput) {
  requireRole(role, 'development:code');
  const project = requireProject(projectId);
  if (project.stages.development.phase !== 'plan_approved') {
    conflict('开发计划尚未通过，不能生成代码。');
  }
  const plan = latestArtifact(projectId, 'development_plan');
  if (!plan) conflict('没有已批准的开发计划。');
  assertArtifactApproved(new Map([['development_plan', plan]]), 'development_plan', '开发计划');
  if (hasActiveRun(projectId, 'code_generate')) conflict('代码生成任务正在执行。');
  setStagePhase(projectId, 'development', 'coding', '正在按已批准的计划生成代码。');
  logEvent({
    projectId,
    type: 'development.code.generate',
    actorRole: role,
    summary: '启动代码生成。',
    payload: { notes: input.notes.slice(0, 500) },
  });
  const run = enqueueTask({
    projectId,
    task: 'code_generate',
    notes: input.notes,
  });
  publish('development.coding', { projectId, runId: run.id }, projectId);
  return { run, project: requireProject(projectId) };
}

export function retryCompletionAudit(role: Role, projectId: string) {
  requireRole(role, 'development:audit');
  const project = requireProject(projectId);
  if (project.stages.development.phase !== 'code_review') {
    conflict('当前不在代码审核阶段，不能重试完成度审计。');
  }
  if (hasActiveRun(projectId, 'completion_audit')) conflict('审计任务正在执行。');
  supersedeKind(projectId, 'completion_audit');
  setStagePhase(projectId, 'development', 'auditing', '正在重新执行完成度审计。');
  logEvent({
    projectId,
    type: 'development.audit.retry',
    actorRole: role,
    summary: 'DEV 请求重新执行完成度审计。',
  });
  const run = enqueueTask({ projectId, task: 'completion_audit' });
  publish('development.auditing', { projectId, runId: run.id }, projectId);
  return { run, project: requireProject(projectId) };
}

export function submitToTesting(
  role: Role,
  projectId: string,
  input: { feedback?: string; command?: string },
) {
  requireRole(role, 'development:submit');
  const project = requireProject(projectId);
  if (!['code_review', 'changes_requested'].includes(project.stages.development.phase)) {
    conflict('当前开发阶段不能提交测试。请先完成代码生成与 DEV 审核。');
  }
  if (hasActiveRun(projectId)) conflict('还有模型任务在执行，请等待完成后再提交测试。');
  const testCases = latestArtifact(projectId, 'test_cases');
  if (!testCases || testCases.status !== 'approved') {
    conflict('测试用例尚未通过 QA 审核，暂不能提交测试。请 QA 先完成用例审核。');
  }
  const audit = latestArtifact(projectId, 'completion_audit');
  if (!audit) conflict('缺少完成度审计，不能提交测试。请先重新执行审计。');
  if (project.stages.testing.phase === 'running') conflict('测试正在执行。');
  approveArtifact(audit.id, role);
  insertReview({
    projectId,
    stage: 'development',
    targetType: 'completion_audit',
    targetId: audit.id,
    role,
    decision: 'approved',
    feedback: input.feedback ?? 'DEV 验收通过，提交测试。',
  });
  setStagePhase(projectId, 'development', 'ready_to_test', 'DEV 验收通过，已提交测试区。');
  setStagePhase(projectId, 'testing', 'running', '开发成果已提交，正在执行测试。');
  logEvent({
    projectId,
    type: 'development.submitted',
    actorRole: role,
    summary: 'DEV 验收通过并提交测试区。',
    payload: { auditId: audit.id, testCasesId: testCases.id },
  });
  publish('development.submitted', { projectId }, projectId);
  const testRun = startTestExecution(projectId, input.command ?? project.testCommand, 'dev-submit');
  return { project: requireProject(projectId), testRun };
}
