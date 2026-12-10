import type { Role } from '../../shared/types';
import type {
  ChangeRequestInput,
  ChangeReviewInput,
} from '../../shared/schemas';
import { supersedeStage } from '../db/repositories/artifacts';
import { logEvent } from '../db/repositories/events';
import {
  getChangeRequest,
  insertChangeRequest,
  updateChangeRequest,
} from '../db/repositories/operations';
import { findProject, setStagePhase } from '../db/repositories/projects';
import { insertReview } from '../db/repositories/reviews';
import { enqueueTask, hasActiveRun } from '../workflow/queue';
import { lockDownstream } from '../domain/workflow';
import { requireRole } from '../domain/permissions';
import { conflict, notFound } from '../http/errors';
import { publish } from '../services/events';

function requireProject(projectId: string) {
  const project = findProject(projectId);
  if (!project) notFound('项目不存在');
  return project;
}

function requireChange(projectId: string, changeId: string) {
  const change = getChangeRequest(changeId);
  if (!change || change.projectId !== projectId) notFound('变更请求不存在');
  return change;
}

export function createChangeRequest(role: Role, projectId: string, input: ChangeRequestInput) {
  requireRole(role, 'change:create');
  const project = requireProject(projectId);
  if (project.status === 'archived') conflict('归档项目不能发起变更。');
  const change = insertChangeRequest({
    projectId,
    title: input.title,
    description: input.description,
    priority: input.priority,
  });
  logEvent({
    projectId,
    type: 'change.created',
    actorRole: role,
    summary: role + ' 发起需求变更「' + input.title + '」。',
    payload: { changeId: change.id },
  });
  publish('change.created', { projectId, changeId: change.id }, projectId);
  return { change, project: requireProject(projectId) };
}

export function analyzeChange(role: Role, projectId: string, changeId: string) {
  requireRole(role, 'change:analyze');
  requireProject(projectId);
  const change = requireChange(projectId, changeId);
  if (['applied', 'rejected'].includes(change.status)) {
    conflict('该变更已关闭，不能重新分析。');
  }
  if (hasActiveRun(projectId, 'change_analysis')) conflict('变更分析正在执行。');
  updateChangeRequest(change.id, { status: 'analyzing', analysis: '' });
  logEvent({
    projectId,
    type: 'change.analysis.started',
    actorRole: role,
    summary: '启动变更影响分析「' + change.title + '」。',
    payload: { changeId },
  });
  const run = enqueueTask({
    projectId,
    task: 'change_analysis',
    changeRequestId: changeId,
  });
  publish('change.analyzing', { projectId, changeId, runId: run.id }, projectId);
  return { run, change: getChangeRequest(changeId), project: requireProject(projectId) };
}

export function reviewChange(
  role: Role,
  projectId: string,
  changeId: string,
  input: ChangeReviewInput,
) {
  requireRole(role, 'change:review');
  const project = requireProject(projectId);
  const change = requireChange(projectId, changeId);
  if (change.status !== 'in_review') conflict('该变更不在待审核状态。');
  insertReview({
    projectId,
    stage: 'requirements',
    targetType: 'change_request',
    targetId: change.id,
    role,
    decision: input.decision,
    feedback: input.feedback,
  });
  if (input.decision === 'rejected') {
    updateChangeRequest(change.id, {
      status: 'rejected',
      resolvedAt: new Date().toISOString(),
    });
    logEvent({
      projectId,
      type: 'change.rejected',
      actorRole: role,
      summary: 'PM 拒绝变更「' + change.title + '」。',
      payload: { changeId, feedback: input.feedback },
    });
    publish('change.rejected', { projectId, changeId }, projectId);
    return { change: getChangeRequest(changeId), project: requireProject(projectId) };
  }

  updateChangeRequest(change.id, {
    status: 'approved',
    resolvedAt: new Date().toISOString(),
  });
  supersedeStage(projectId, 'requirements');
  lockDownstream(projectId, '需求变更「' + change.title + '」已批准，需重新建立需求基线。');
  setStagePhase(
    projectId,
    'requirements',
    'changes_requested',
    '变更已批准，请结合变更重新生成需求基线。',
  );
  logEvent({
    projectId,
    type: 'change.approved',
    actorRole: role,
    summary: 'PM 批准变更「' + change.title + '」，下游阶段已失效。',
    payload: { changeId, feedback: input.feedback },
  });
  publish('change.approved', { projectId, changeId }, projectId);
  return { change: getChangeRequest(changeId), project: project ? requireProject(projectId) : null };
}
