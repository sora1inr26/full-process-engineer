import type { PromptContext } from '../ai/types';
import { getChangeRequest, getOpsRequest } from '../db/repositories/operations';
import { documentsForContext } from '../db/repositories/documents';
import { getDefect } from '../db/repositories/delivery';
import { listOpsAssets, revealOpsAsset } from '../db/repositories/ops-assets';
import { listOpsReminders } from '../db/repositories/ops-reminders';
import { getTestRun } from '../db/repositories/delivery';
import { latestArtifactsByKind } from '../db/repositories/artifacts';
import { findProject } from '../db/repositories/projects';
import { searchRelevantLessons } from '../db/repositories/operations';
import { notFound } from '../http/errors';
import { workspaceContext } from '../services/workspace';
import type { WorkflowOptions } from './options';

export function collectContext(options: WorkflowOptions): PromptContext {
  const project = findProject(options.projectId);
  if (!project) notFound('项目不存在');
  const artifacts = latestArtifactsByKind(project.id);
  const artifactContents: Record<string, string> = {};
  for (const [kind, artifact] of artifacts.entries()) {
    artifactContents[kind] = artifact.content;
  }
  const defects = (options.defectIds ?? [])
    .map((id) => getDefect(id))
    .filter((defect): defect is NonNullable<typeof defect> => Boolean(defect));
  const testRun = options.testRunId ? getTestRun(options.testRunId) : undefined;
  const changeRequest = options.changeRequestId
    ? getChangeRequest(options.changeRequestId)
    : undefined;
  const opsRequest = options.opsRequestId ? getOpsRequest(options.opsRequestId) : undefined;
  const opsAssets = listOpsAssets(project.id);
  const opsAssetValues: Record<string, string> = {};
  for (const asset of opsAssets) {
    if (asset.isSecret && !options.allowSecrets) continue;
    const revealed = revealOpsAsset(project.id, asset.id);
    if (!revealed) continue;
    opsAssetValues[asset.id] = asset.kind === 'config' ? revealed.value : revealed.text;
  }
  return {
    project,
    documents: documentsForContext(project.id, options.documentIds),
    artifacts: artifactContents,
    feedback: options.feedback ?? '',
    notes: options.notes,
    lessons: searchRelevantLessons(project.id, 4),
    workspace: workspaceContext(project.id),
    testRun,
    defects,
    changeRequest,
    opsRequest,
    opsAssets,
    opsAssetValues,
    opsReminders: listOpsReminders(project.id),
    opsQuestion: options.opsQuestion,
    allowSecrets: options.allowSecrets ?? false,
    chatHistory: options.chatHistory,
    chatMessage: options.chatMessage,
  };
}
