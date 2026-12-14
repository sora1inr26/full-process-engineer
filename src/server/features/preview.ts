import type { Role } from '../../shared/types';
import { findProject } from '../db/repositories/projects';
import { logEvent } from '../db/repositories/events';
import { requireRole } from '../domain/permissions';
import { notFound } from '../http/errors';
import { previewStatus, startPreview, stopPreview } from '../services/preview';

export function readPreview(projectId: string) {
  return previewStatus(projectId);
}

export function startProjectPreview(role: Role, projectId: string) {
  requireRole(role, 'workspace:edit');
  const project = findProject(projectId);
  if (!project) notFound('项目不存在');
  const status = startPreview(projectId);
  logEvent({
    projectId,
    type: 'preview.starting',
    actorRole: role,
    summary:
      '启动本地预览：`' + project.previewCommand + '`（端口 ' + project.previewPort + '）。',
    payload: { port: project.previewPort },
  });
  return status;
}

export function stopProjectPreview(role: Role, projectId: string) {
  requireRole(role, 'workspace:edit');
  const project = findProject(projectId);
  if (!project) notFound('项目不存在');
  const status = stopPreview(projectId);
  logEvent({
    projectId,
    type: 'preview.stopped',
    actorRole: role,
    summary: '停止本地预览。',
    payload: { port: project.previewPort },
  });
  return status;
}
