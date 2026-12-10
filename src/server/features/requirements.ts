import type { Role } from '../../shared/types';
import type { RequirementsGenerateInput, ReviewInput } from '../../shared/schemas';
import { approveArtifact, latestArtifact, setArtifactStatus, supersedeKind } from '../db/repositories/artifacts';
import { logEvent } from '../db/repositories/events';
import { listChangeRequests, updateChangeRequest } from '../db/repositories/operations';
import { findProject, setStagePhase } from '../db/repositories/projects';
import { insertReview } from '../db/repositories/reviews';
import { hasActiveRun, enqueueTask } from '../workflow/queue';
import { requireRole } from '../domain/permissions';
import { conflict, notFound } from '../http/errors';
import { publish } from '../services/events';
import { writeRequirementsBaseline } from '../services/artifact-files';

export function generateRequirements(
  role: Role,
  projectId: string,
  input: RequirementsGenerateInput,
) {
  requireRole(role, 'requirements:generate');
  const project = findProject(projectId);
  if (!project) notFound('项目不存在');
  const allowed = ['collecting', 'changes_requested', 'in_review'];
  if (!allowed.includes(project.stages.requirements.phase)) {
    conflict(
      '当前需求阶段为「' +
        project.stages.requirements.phase +
        '」，不能直接重新生成。已批准的需求请通过需求变更流程修改。',
    );
  }
  if (hasActiveRun(projectId, 'requirements_spec')) {
    conflict('需求生成任务正在执行，请等待完成。');
  }
  const approvedChanges = listChangeRequests(projectId).filter((change) => change.status === 'approved');
  const changeFeedback = approvedChanges
    .map((change) => '【已批准变更】' + change.title + '\n' + change.description)
    .join('\n\n');
  const feedback = [input.feedback, changeFeedback].filter(Boolean).join('\n\n');
  for (const kind of ['requirements_spec', 'requirements_review', 'requirements_prd'] as const) {
    supersedeKind(projectId, kind);
  }
  setStagePhase(
    projectId,
    'requirements',
    'generating',
    'M1 正在把客户材料转写为面向代码模型的需求规格。',
  );
  logEvent({
    projectId,
    type: 'requirements.generate',
    actorRole: role,
    summary: '启动 M1 → M2 需求生成。',
    payload: { feedback: input.feedback.slice(0, 500), changes: approvedChanges.length },
  });
  const run = enqueueTask({
    projectId,
    task: 'requirements_spec',
    feedback,
    documentIds: input.documentIds,
  });
  publish('requirements.generating', { projectId, runId: run.id }, projectId);
  return { run, project: findProject(projectId) };
}

export function reviewRequirements(role: Role, projectId: string, input: ReviewInput) {
  requireRole(role, 'requirements:review');
  const project = findProject(projectId);
  if (!project) notFound('项目不存在');
  if (project.stages.requirements.phase !== 'in_review') {
    conflict('当前需求不在待审核状态。');
  }
  const prd = latestArtifact(projectId, 'requirements_prd');
  if (!prd || prd.status !== 'in_review') {
    conflict('没有可审核的需求文档。');
  }
  insertReview({
    projectId,
    stage: 'requirements',
    targetType: 'requirements',
    targetId: prd.id,
    role,
    decision: input.decision,
    feedback: input.feedback,
  });

  if (input.decision === 'rejected') {
    setArtifactStatus(prd.id, 'rejected');
    setStagePhase(
      projectId,
      'requirements',
      'changes_requested',
      'PM 驳回需求。请补充理解后重新生成，反馈：' + input.feedback.slice(0, 200),
    );
    logEvent({
      projectId,
      type: 'requirements.rejected',
      actorRole: role,
      summary: 'PM 驳回需求基线。',
      payload: { artifactId: prd.id, feedback: input.feedback },
    });
    publish('requirements.rejected', { projectId, artifactId: prd.id }, projectId);
    return { project: findProject(projectId), artifact: prd };
  }

  approveArtifact(prd.id, role);
  writeRequirementsBaseline(projectId, prd.content);
  for (const kind of ['requirements_spec', 'requirements_review'] as const) {
    const artifact = latestArtifact(projectId, kind);
    if (artifact) approveArtifact(artifact.id, role);
  }
  setStagePhase(projectId, 'requirements', 'approved', '需求基线已通过 PM 审核。');
  setStagePhase(projectId, 'development', 'ready', '需求基线已通过，可以生成开发计划。');
  for (const change of listChangeRequests(projectId).filter((item) => item.status === 'approved')) {
    updateChangeRequest(change.id, { status: 'applied', resolvedAt: new Date().toISOString() });
  }
  logEvent({
    projectId,
    type: 'requirements.approved',
    actorRole: role,
    summary: 'PM 批准需求基线，开发区已解锁。',
    payload: { artifactId: prd.id },
  });
  publish('requirements.approved', { projectId, artifactId: prd.id }, projectId);

  // Test cases are generated as soon as the requirements baseline exists.
  if (!hasActiveRun(projectId, 'test_cases')) {
    for (const kind of ['test_cases', 'test_validation'] as const) {
      supersedeKind(projectId, kind);
    }
    setStagePhase(
      projectId,
      'testing',
      'cases_generating',
      '需求基线已确认，正在生成测试用例。',
    );
    enqueueTask({ projectId, task: 'test_cases' });
  }

  return { project: findProject(projectId), artifact: prd };
}

export function reopenRequirements(role: Role, projectId: string) {
  requireRole(role, 'requirements:reopen');
  const project = findProject(projectId);
  if (!project) notFound('项目不存在');
  if (project.status === 'archived') conflict('归档项目不能重新打开需求。');
  setStagePhase(
    projectId,
    'requirements',
    'in_review',
    'PM 重新打开了需求审核。修改后请重新批准或驳回。',
  );
  logEvent({
    projectId,
    type: 'requirements.reopened',
    actorRole: role,
    summary: 'PM 重新打开需求审核。',
  });
  publish('requirements.reopened', { projectId }, projectId);
  return { project: findProject(projectId) };
}
