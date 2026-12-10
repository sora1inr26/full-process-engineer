import type { Role } from '../../shared/types';
import type {
  DeploymentExecuteInput,
  DeploymentVerifyInput,
  ReviewInput,
} from '../../shared/schemas';
import {
  approveArtifact,
  insertArtifact,
  latestArtifact,
  setArtifactStatus,
  supersedeKind,
} from '../db/repositories/artifacts';
import {
  insertDeployment,
  listDeployments,
  updateDeployment,
} from '../db/repositories/delivery';
import { logEvent } from '../db/repositories/events';
import { ensureMaintenanceStarted, findProject, setStagePhase } from '../db/repositories/projects';
import { insertReview } from '../db/repositories/reviews';
import { enqueueTask, hasActiveRun } from '../workflow/queue';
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

export function generateDeploymentPlan(role: Role, projectId: string) {
  requireRole(role, 'deployment:plan');
  const project = requireProject(projectId);
  if (project.stages.testing.phase !== 'passed' && project.stages.deployment.phase !== 'plan_review') {
    conflict('测试尚未通过，不能生成部署计划。');
  }
  if (!['ready', 'plan_review'].includes(project.stages.deployment.phase)) {
    conflict('当前部署阶段不能生成计划。');
  }
  if (hasActiveRun(projectId, 'deployment_plan')) conflict('部署计划正在生成。');
  supersedeKind(projectId, 'deployment_plan');
  setStagePhase(projectId, 'deployment', 'planning', '正在生成部署与回滚计划。');
  logEvent({
    projectId,
    type: 'deployment.plan.generate',
    actorRole: role,
    summary: '启动部署计划生成。',
  });
  const run = enqueueTask({ projectId, task: 'deployment_plan' });
  publish('deployment.planning', { projectId, runId: run.id }, projectId);
  return { run, project: requireProject(projectId) };
}

export function reviewDeploymentPlan(role: Role, projectId: string, input: ReviewInput) {
  requireRole(role, 'deployment:review');
  const project = requireProject(projectId);
  if (project.stages.deployment.phase !== 'plan_review') {
    conflict('当前没有待审核的部署计划。');
  }
  const plan = latestArtifact(projectId, 'deployment_plan');
  if (!plan || plan.status !== 'in_review') conflict('没有可审核的部署计划。');
  insertReview({
    projectId,
    stage: 'deployment',
    targetType: 'deployment_plan',
    targetId: plan.id,
    role,
    decision: input.decision,
    feedback: input.feedback,
  });
  if (input.decision === 'rejected') {
    setArtifactStatus(plan.id, 'rejected');
    setStagePhase(projectId, 'deployment', 'planning', 'DEP 驳回部署计划，正在重新生成。');
    const run = enqueueTask({ projectId, task: 'deployment_plan', feedback: input.feedback });
    logEvent({
      projectId,
      type: 'deployment.plan.rejected',
      actorRole: role,
      summary: 'DEP 驳回部署计划。',
      payload: { artifactId: plan.id, feedback: input.feedback },
    });
    publish('deployment.plan.rejected', { projectId, artifactId: plan.id }, projectId);
    return { project: requireProject(projectId), artifact: plan, run };
  }
  approveArtifact(plan.id, role);
  setStagePhase(projectId, 'deployment', 'plan_approved', '部署计划已通过 DEP 审核。');
  logEvent({
    projectId,
    type: 'deployment.plan.approved',
    actorRole: role,
    summary: 'DEP 批准部署计划。',
    payload: { artifactId: plan.id },
  });
  publish('deployment.plan.approved', { projectId, artifactId: plan.id }, projectId);
  return { project: requireProject(projectId), artifact: plan };
}

async function executeDeploymentCommand(
  projectId: string,
  deploymentId: string,
  command: string,
) {
  const result = await runCommand(command, workspaceRoot(projectId), 300_000);
  const passed = result.exitCode === 0 && !result.timedOut;
  const output =
    result.output +
    (result.timedOut ? '\n[部署命令超时，已终止]' : '') +
    '\n[exit code: ' + String(result.exitCode) + ']';
  if (passed) {
    updateDeployment(deploymentId, {
      status: 'deployed',
      output,
      finishedAt: new Date().toISOString(),
    });
    setStagePhase(projectId, 'deployment', 'verifying', '部署命令执行成功，等待健康验证。');
    logEvent({
      projectId,
      type: 'deployment.executed',
      actorRole: 'system',
      summary: '部署命令执行成功。',
      payload: { deploymentId },
    });
    publish('deployment.deployed', { projectId, deploymentId }, projectId);
  } else {
    updateDeployment(deploymentId, {
      status: 'failed',
      output,
      finishedAt: new Date().toISOString(),
    });
    setStagePhase(
      projectId,
      'deployment',
      'failed',
      '部署命令失败，请查看日志后重试。',
    );
    logEvent({
      projectId,
      type: 'deployment.failed',
      actorRole: 'system',
      summary: '部署命令执行失败。',
      payload: { deploymentId },
    });
    publish('deployment.failed', { projectId, deploymentId }, projectId);
  }
}

export function executeDeployment(
  role: Role,
  projectId: string,
  input: DeploymentExecuteInput,
) {
  requireRole(role, 'deployment:execute');
  const project = requireProject(projectId);
  if (project.stages.deployment.phase !== 'plan_approved') {
    conflict('部署计划尚未通过，不能执行部署。');
  }
  const plan = latestArtifact(projectId, 'deployment_plan');
  if (!plan || plan.status !== 'approved') conflict('没有已批准的部署计划。');
  const command = (input.command ?? project.deployCommand).trim();
  const deployment = insertDeployment({
    projectId,
    command,
    url: input.url ?? project.deployUrl,
    planArtifactId: plan.id,
  });
  setStagePhase(projectId, 'deployment', 'deploying', '正在执行部署。');
  logEvent({
    projectId,
    type: 'deployment.started',
    actorRole: role,
    summary: command ? 'DEP 执行部署命令。' : 'DEP 记录手动部署（未配置命令）。',
    payload: { deploymentId: deployment.id, command: command.slice(0, 300) },
  });
  publish('deployment.started', { projectId, deploymentId: deployment.id }, projectId);
  if (command) {
    void executeDeploymentCommand(projectId, deployment.id, command).catch((error) => {
      updateDeployment(deployment.id, {
        status: 'failed',
        output: '部署执行器错误：' + (error instanceof Error ? error.message : String(error)),
        finishedAt: new Date().toISOString(),
      });
      setStagePhase(projectId, 'deployment', 'failed', '部署执行器错误。');
    });
  } else {
    updateDeployment(deployment.id, {
      status: 'deployed',
      output: '未配置部署命令。已记录为手动部署，请配置健康检查 URL 后执行验证。',
      finishedAt: new Date().toISOString(),
    });
    setStagePhase(projectId, 'deployment', 'verifying', '已记录手动部署，等待验证。');
    publish('deployment.deployed', { projectId, deploymentId: deployment.id }, projectId);
  }
  return { deployment, project: requireProject(projectId) };
}

export function verifyDeployment(
  role: Role,
  projectId: string,
  input: DeploymentVerifyInput,
) {
  requireRole(role, 'deployment:verify');
  const project = requireProject(projectId);
  if (!['verifying', 'failed'].includes(project.stages.deployment.phase)) {
    conflict('当前部署状态不能执行验证。');
  }
  const deployments = listDeployments(projectId, 1);
  const deployment = deployments[0];
  if (!deployment) conflict('没有可验证的部署记录。');
  const targetUrl = project.healthUrl || deployment.url || project.deployUrl;
  const finish = async () => {
    if (input.manual) {
      updateDeployment(deployment.id, {
        status: 'verified',
        verifiedAt: new Date().toISOString(),
        output: deployment.output + '\n[人工确认验证通过] ' + input.note,
      });
      return { ok: true, detail: '人工确认验证通过。' + (input.note ? ' ' + input.note : '') };
    }
    if (!targetUrl) {
      conflict('未配置健康检查 URL。请在项目设置中补充，或使用人工确认。');
    }
    try {
      const response = await fetch(targetUrl, { signal: AbortSignal.timeout(15_000) });
      const detail = '健康检查 ' + targetUrl + ' 返回 HTTP ' + response.status;
      if (response.ok) {
        updateDeployment(deployment.id, {
          status: 'verified',
          verifiedAt: new Date().toISOString(),
          url: targetUrl,
          output: deployment.output + '\n' + detail,
        });
        return { ok: true, detail };
      }
      updateDeployment(deployment.id, {
        status: 'failed',
        url: targetUrl,
        output: deployment.output + '\n' + detail,
      });
      return { ok: false, detail };
    } catch (error) {
      const detail =
        '健康检查失败：' +
        targetUrl +
        ' · ' +
        (error instanceof Error ? error.message : String(error));
      updateDeployment(deployment.id, {
        status: 'failed',
        url: targetUrl,
        output: deployment.output + '\n' + detail,
      });
      return { ok: false, detail };
    }
  };

  return finish().then((result) => {
    if (!result.ok) {
      setStagePhase(projectId, 'deployment', 'failed', result.detail);
      logEvent({
        projectId,
        type: 'deployment.verification.failed',
        actorRole: role,
        summary: result.detail,
        payload: { deploymentId: deployment.id },
      });
      publish('deployment.verify.failed', { projectId, deploymentId: deployment.id }, projectId);
      return {
        verified: false,
        detail: result.detail,
        project: requireProject(projectId),
        deployment: listDeployments(projectId, 1)[0],
      };
    }
    setStagePhase(projectId, 'deployment', 'done', '部署已验证，运维区已解锁。');
    setStagePhase(projectId, 'operations', 'ready', '服务已上线，可以发起运维请求。');
    ensureMaintenanceStarted(projectId);
    const report = [
      '# 部署验证报告',
      '',
      '> 项目：' + project.name,
      '> 部署记录：' + deployment.id,
      '> URL：' + (targetUrl || '未配置'),
      '> 结论：**通过**',
      '',
      '## 验证结果',
      '',
      result.detail,
      '',
      '## 部署输出',
      '',
      '~~~',
      (deployment.output || '（无输出）').slice(0, 12000),
      '~~~',
      '',
      '## 后续',
      '',
      '运维区已解锁。请 RUN 建立维护计划，并确认回滚路径可用。',
    ].join('\n');
    insertArtifact({
      projectId,
      stage: 'deployment',
      kind: 'deployment_report',
      title: '部署验证报告',
      content: report,
      status: 'approved',
      createdBy: role,
    });
    logEvent({
      projectId,
      type: 'deployment.verified',
      actorRole: role,
      summary: '部署验证通过，运维区已解锁。',
      payload: { deploymentId: deployment.id, url: targetUrl },
    });
    publish('deployment.verified', { projectId, deploymentId: deployment.id }, projectId);
    return {
      verified: true,
      detail: result.detail,
      project: requireProject(projectId),
      deployment: listDeployments(projectId, 1)[0],
    };
  });
}
