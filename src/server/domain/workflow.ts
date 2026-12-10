import type { Artifact, Project, Stage } from '../../shared/types';
import { latestArtifactsByKind, supersedeStage } from '../db/repositories/artifacts';
import { setStagePhase } from '../db/repositories/projects';
import { conflict } from '../http/errors';

export function assertPhase(project: Project, stage: Stage, allowed: string[]): void {
  const phase = project.stages[stage].phase;
  if (!allowed.includes(phase)) {
    conflict(
      `当前「${stage}」阶段状态为 ${phase}，不能执行该操作。允许状态：${allowed.join(', ')}。`,
    );
  }
}

export function setPhase(projectId: string, stage: Stage, phase: string, note: string): void {
  setStagePhase(projectId, stage, phase, note);
}

export function unlockDevelopment(projectId: string): void {
  setStagePhase(projectId, 'development', 'ready', '需求基线已通过，可以生成开发计划。');
}

export function lockDownstream(projectId: string, reason: string): void {
  for (const stage of ['development', 'testing', 'deployment', 'operations'] as Stage[]) {
    setStagePhase(projectId, stage, 'locked', reason);
    supersedeStage(projectId, stage);
  }
}

export function supersedeRequirements(projectId: string): void {
  for (const kind of ['requirements_spec', 'requirements_review', 'requirements_prd'] as const) {
    // Superseding is done by stage, which covers all three requirement artifact kinds.
    void kind;
  }
  supersedeStage(projectId, 'requirements');
}

export function latestArtifactMap(projectId: string): Map<string, Artifact> {
  return latestArtifactsByKind(projectId) as Map<string, Artifact>;
}

export function getArtifactContent(artifacts: Map<string, Artifact>, kind: string): string {
  return artifacts.get(kind)?.content ?? '';
}

export function assertArtifactApproved(artifacts: Map<string, Artifact>, kind: string, label: string) {
  const artifact = artifacts.get(kind);
  if (!artifact || artifact.status !== 'approved') {
    conflict(`${label}尚未通过审核，不能进入下一步。`);
  }
  return artifact;
}

export const stageLabels: Record<Stage, string> = {
  requirements: '需求',
  development: '开发',
  testing: '测试',
  deployment: '部署',
  operations: '运维',
};
