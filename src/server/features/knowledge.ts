import type { Role } from '../../shared/types';
import type { CreateLessonInput } from '../../shared/schemas';
import { createLessonSchema } from '../../shared/schemas';
import { logEvent } from '../db/repositories/events';
import { insertLesson, listLessons, recentLessons } from '../db/repositories/operations';
import { findProject } from '../db/repositories/projects';
import { enqueueTask, hasActiveRun } from '../workflow/queue';
import { requireRole } from '../domain/permissions';
import { conflict, notFound } from '../http/errors';
import { publish } from '../services/events';

export function knowledge(query = '') {
  return { lessons: listLessons(query, 200), recent: recentLessons(4) };
}

export function createLesson(role: Role, body: unknown) {
  requireRole(role, 'retro:generate');
  const input: CreateLessonInput = createLessonSchema.parse(body);
  const project = input.projectId ? findProject(input.projectId) : undefined;
  if (input.projectId && !project) notFound('关联项目不存在');
  const lesson = insertLesson({
    projectId: project?.id ?? null,
    projectName: project?.name ?? '跨项目',
    title: input.title,
    summary: input.summary,
    content: input.content,
    tags: input.tags,
    source: 'manual',
  });
  if (project) {
    logEvent({
      projectId: project.id,
      type: 'knowledge.lesson.created',
      actorRole: role,
      summary: '手动沉淀经验「' + lesson.title + '」。',
      payload: { lessonId: lesson.id },
    });
  }
  publish('knowledge.created', { lessonId: lesson.id }, project?.id);
  return lesson;
}

export function generateRetro(role: Role, projectId: string) {
  requireRole(role, 'retro:generate');
  const project = findProject(projectId);
  if (!project) notFound('项目不存在');
  if (project.stages.requirements.phase !== 'approved') {
    conflict('需求基线尚未通过，暂不能生成经验总结。');
  }
  if (hasActiveRun(projectId, 'retro')) conflict('经验总结正在生成。');
  logEvent({
    projectId,
    type: 'retro.started',
    actorRole: role,
    summary: '启动项目经验总结。',
  });
  const run = enqueueTask({ projectId, task: 'retro' });
  publish('retro.started', { projectId, runId: run.id }, projectId);
  return { run, project };
}
