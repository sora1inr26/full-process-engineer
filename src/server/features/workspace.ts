import type { Role } from '../../shared/types';
import type { WorkspaceFileInput } from '../../shared/schemas';
import { workspaceFileSchema } from '../../shared/schemas';
import { logEvent } from '../db/repositories/events';
import { findProject } from '../db/repositories/projects';
import { requireRole } from '../domain/permissions';
import { notFound } from '../http/errors';
import { publish } from '../services/events';
import { listTree, readWorkspaceFile, writeWorkspaceFile } from '../services/workspace';

export function getWorkspace(projectId: string) {
  const project = findProject(projectId);
  if (!project) notFound('项目不存在');
  return { project, tree: listTree(projectId) };
}

export function getWorkspaceFile(projectId: string, filePath: string) {
  const project = findProject(projectId);
  if (!project) notFound('项目不存在');
  return { path: filePath, content: readWorkspaceFile(projectId, filePath) };
}

export function saveWorkspaceFile(role: Role, projectId: string, body: unknown) {
  requireRole(role, 'workspace:edit');
  const project = findProject(projectId);
  if (!project) notFound('项目不存在');
  const input: WorkspaceFileInput = workspaceFileSchema.parse(body);
  writeWorkspaceFile(projectId, input.path, input.content);
  logEvent({
    projectId,
    type: 'workspace.file.saved',
    actorRole: role,
    summary: 'DEV 手动编辑工作区文件「' + input.path + '」。',
    payload: { path: input.path },
  });
  publish('workspace.saved', { projectId, path: input.path }, projectId);
  return { path: input.path, saved: true };
}
