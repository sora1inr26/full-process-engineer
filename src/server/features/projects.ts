import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import type { Context } from 'hono';
import type { Role } from '../../shared/types';
import { STAGES } from '../../shared/constants';
import { createProjectSchema, updateProjectSchema } from '../../shared/schemas';
import type { Dashboard, ProjectDetail, ProjectSummary } from '../../shared/types';
import { config, ensureProjectDirs, paths, projectRoot } from '../config';
import { listArtifacts } from '../db/repositories/artifacts';
import { listDocuments, insertDocument, getDocumentRow, deleteDocument } from '../db/repositories/documents';
import { countOpenDefects, listDefects, listDeployments, listTestRuns } from '../db/repositories/delivery';
import { listEvents, logEvent, recentEvents } from '../db/repositories/events';
import { publicModelRoutes } from '../ai/settings';
import {
  countLessons,
  lessonsForProject,
  listChangeRequests,
  listOpsRequests,
  recentLessons,
} from '../db/repositories/operations';
import {
  archiveProject,
  completeProject,
  deleteProjectRow,
  findProject,
  insertProject,
  listProjects,
  projectCounts,
  updateProject,
} from '../db/repositories/projects';
import { listReviews } from '../db/repositories/reviews';
import { listOpsAssets, listOpsRuns } from '../db/repositories/ops-assets';
import { listOpsReminders } from '../db/repositories/ops-reminders';
import { listRuns } from '../db/repositories/runs';
import { requireRole } from '../domain/permissions';
import { badRequest, conflict, notFound } from '../http/errors';
import { hasActiveRun } from '../workflow/queue';
import { extractText } from '../services/extract';
import { publish } from '../services/events';
import { workspaceStats } from '../services/workspace';

export function ensureProject(id: string) {
  const project = findProject(id);
  if (!project) notFound('项目不存在');
  return project;
}

export function projectDetail(id: string): ProjectDetail {
  const project = ensureProject(id);
  return {
    project,
    documents: listDocuments(id),
    artifacts: listArtifacts(id),
    runs: listRuns(id, 80),
    reviews: listReviews(id),
    defects: listDefects(id),
    testRuns: listTestRuns(id),
    deployments: listDeployments(id),
    opsRequests: listOpsRequests(id),
    opsAssets: listOpsAssets(id),
    opsRuns: listOpsRuns(id),
    opsReminders: listOpsReminders(id),
    changeRequests: listChangeRequests(id),
    lessons: lessonsForProject(id),
    events: listEvents(id, 120),
    modelRoutes: publicModelRoutes(id),
  };
}

export function projectSummaries(): ProjectSummary[] {
  return listProjects().map((project) => {
    const runs = listRuns(project.id, 1);
    return {
      project,
      documentCount: listDocuments(project.id).length,
      openDefects: countOpenDefects(project.id),
      latestRun: runs[0] ?? null,
    };
  });
}

export function dashboard(): Dashboard {
  const counts = projectCounts();
  const events = recentEvents(12);
  const projects = projectSummaries();
  const lessons = recentLessons(5);
  return {
    stats: {
      activeProjects: counts.active,
      requirementsApproved: counts.requirementsApproved,
      inDevelopment: counts.inDevelopment,
      awaitingReview: counts.awaitingReview,
      openDefects: countOpenDefects(),
      completedProjects: counts.completed,
      lessons: countLessons(),
    },
    projects,
    recentEvents: events,
    recentLessons: lessons,
  };
}

export function createProject(role: Role, body: unknown) {
  requireRole(role, 'project:create');
  const input = createProjectSchema.parse(body);
  const id = crypto.randomUUID();
  const dirs = ensureProjectDirs(id);
  const project = insertProject({
    id,
    name: input.name,
    client: input.client,
    description: input.description,
    techStack: input.techStack,
    testCommand: input.testCommand,
    deployCommand: input.deployCommand,
    deployUrl: input.deployUrl,
    healthUrl: input.healthUrl,
    previewCommand: input.previewCommand,
    previewPort: input.previewPort ?? null,
    workspacePath: dirs.workspace,
  });
  logEvent({
    projectId: project.id,
    type: 'project.created',
    actorRole: role,
    summary: '创建项目「' + project.name + '」。',
    payload: { projectId: project.id },
  });
  publish('project.created', { projectId: project.id }, project.id);
  return project;
}

export function patchProject(role: Role, id: string, body: unknown) {
  requireRole(role, 'project:update');
  ensureProject(id);
  const input = updateProjectSchema.parse(body);
  const project = updateProject(id, input);
  logEvent({
    projectId: id,
    type: 'project.updated',
    actorRole: role,
    summary: '更新项目设置。',
    payload: { fields: Object.keys(input) },
  });
  publish('project.updated', { projectId: id }, id);
  return project;
}

export function archive(role: Role, id: string) {
  requireRole(role, 'project:archive');
  ensureProject(id);
  archiveProject(id);
  logEvent({
    projectId: id,
    type: 'project.archived',
    actorRole: role,
    summary: '项目已归档。',
  });
  publish('project.archived', { projectId: id }, id);
  return ensureProject(id);
}

export function deleteProject(role: Role, id: string) {
  requireRole(role, 'project:delete');
  const project = ensureProject(id);
  if (hasActiveRun(id)) {
    conflict('项目还有模型任务在执行，不能删除。请等待任务完成后再试。');
  }
  const runningTest = listTestRuns(id, 1)[0];
  if (runningTest?.status === 'running') {
    conflict('项目正在执行测试，不能删除。请等待测试结束。');
  }
  const activeDeployment = listDeployments(id, 1)[0];
  if (activeDeployment?.status === 'deploying') {
    conflict('项目正在部署，不能删除。请等待部署结束。');
  }
  const projectsRoot = path.resolve(paths.projects) + path.sep;
  const workspaceRoot = path.resolve(path.dirname(project.workspacePath));
  const fallbackRoot = path.resolve(projectRoot(id));
  const root = workspaceRoot.startsWith(projectsRoot) ? workspaceRoot : fallbackRoot;
  if (!root.startsWith(projectsRoot)) {
    badRequest('项目目录校验失败，已阻止删除。');
  }
  deleteProjectRow(id);
  let filesDeleted = true;
  try {
    fs.rmSync(root, { recursive: true, force: true });
  } catch (error) {
    filesDeleted = false;
    console.error('[projects] failed to remove workspace for deleted project', error);
  }
  logEvent({
    projectId: null,
    type: 'project.deleted',
    actorRole: role,
    summary: '超级管理员删除项目「' + project.name + '」及其工作区。',
    payload: { projectId: id, projectName: project.name, filesDeleted },
  });
  publish('project.deleted', { projectId: id, name: project.name, filesDeleted });
  return { deleted: true, id, name: project.name, filesDeleted };
}

export function complete(role: Role, id: string, body: { note?: string }) {
  requireRole(role, 'project:complete');
  const project = ensureProject(id);
  completeProject(id);
  logEvent({
    projectId: id,
    type: 'project.completed',
    actorRole: role,
    summary: '项目已标记完成。' + (body?.note ? ' ' + body.note : ''),
  });
  publish('project.completed', { projectId: id }, id);
  return ensureProject(id);
}

function safeFileName(name: string): string {
  const ext = path.extname(name).slice(0, 12);
  const base = path
    .basename(name, path.extname(name))
    .replace(/[^a-zA-Z0-9\u4e00-\u9fa5._-]+/g, '-')
    .slice(0, 60);
  return (base || 'document') + ext;
}

export async function uploadDocuments(c: Context, role: Role, projectId: string) {
  requireRole(role, 'document:upload');
  const project = ensureProject(projectId);
  const dirs = ensureProjectDirs(projectId);
  const body = await c.req.parseBody({ all: true });
  const raw = body['file'];
  const files = (Array.isArray(raw) ? raw : [raw]).filter((item): item is File => item instanceof File);
  if (files.length === 0) badRequest('请选择至少一个文件');
  if (files.length > 10) badRequest('单次最多上传 10 个文件');
  const created = [];
  for (const file of files) {
    if (file.size > config.maxUploadBytes) {
      badRequest(`文件「${file.name}」超过 25 MB 上限`);
    }
    const buffer = Buffer.from(await file.arrayBuffer());
    const storedName = crypto.randomUUID() + '-' + safeFileName(file.name);
    const storagePath = path.join(dirs.documents, storedName);
    fs.writeFileSync(storagePath, buffer);
    const extracted = await extractText(file.name, file.type || 'application/octet-stream', buffer);
    const document = insertDocument({
      projectId,
      originalName: file.name,
      storedName,
      mimeType: file.type || 'application/octet-stream',
      size: file.size,
      kind: extracted.kind,
      storagePath,
      extractedText: extracted.text,
    });
    created.push(document);
    logEvent({
      projectId,
      type: 'document.uploaded',
      actorRole: role,
      summary: '上传材料「' + file.name + '」。',
      payload: { documentId: document.id, kind: document.kind, textLength: document.textLength },
    });
  }
  if (project.stages.requirements.phase === 'collecting') {
    logEvent({
      projectId,
      type: 'requirements.ready',
      actorRole: role,
      summary: '需求材料已就绪，可以开始 M1 → M2 生成。',
    });
  }
  publish('document.uploaded', { projectId, count: created.length }, projectId);
  return created;
}

export function removeDocument(role: Role, projectId: string, documentId: string) {
  requireRole(role, 'document:delete');
  ensureProject(projectId);
  const row = getDocumentRow(documentId);
  if (!row || row.project_id !== projectId) notFound('文档不存在');
  try {
    fs.rmSync(row.storage_path, { force: true });
  } catch {
    // The metadata is still removed if the file is already gone.
  }
  deleteDocument(documentId);
  logEvent({
    projectId,
    type: 'document.deleted',
    actorRole: role,
    summary: '删除材料「' + row.original_name + '」。',
    payload: { documentId },
  });
  publish('document.deleted', { projectId, documentId }, projectId);
}

export function downloadRequirements(c: Context, projectId: string) {
  ensureProject(projectId);
  const file = path.join(ensureProjectDirs(projectId).artifacts, 'Requirements.md');
  if (!fs.existsSync(file)) notFound('需求基线文件尚未生成');
  const buffer = fs.readFileSync(file);
  return c.body(new Uint8Array(buffer), 200, {
    'content-type': 'text/markdown; charset=utf-8',
    'content-disposition': 'attachment; filename="Requirements.md"',
    'content-length': String(buffer.length),
  });
}

export function downloadDocument(c: Context, projectId: string, documentId: string) {
  ensureProject(projectId);
  const row = getDocumentRow(documentId);
  if (!row || row.project_id !== projectId) notFound('文档不存在');
  const buffer = fs.readFileSync(row.storage_path);
  return c.body(new Uint8Array(buffer), 200, {
    'content-type': row.mime_type || 'application/octet-stream',
    'content-disposition': 'attachment; filename="' + encodeURIComponent(row.original_name) + '"',
    'content-length': String(buffer.length),
  });
}

export function projectWorkspaceInfo(projectId: string) {
  ensureProject(projectId);
  return workspaceStats(projectId);
}

export function projectConfig(projectId: string) {
  const project = ensureProject(projectId);
  return {
    id: project.id,
    name: project.name,
    techStack: project.techStack,
    testCommand: project.testCommand,
    deployCommand: project.deployCommand,
    deployUrl: project.deployUrl,
    healthUrl: project.healthUrl,
    stageOrder: STAGES,
  };
}
