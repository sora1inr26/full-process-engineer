import crypto from 'node:crypto';
import type { ChangeRequest, ChangeStatus, Lesson, OpsRequest, OpsTask } from '../../../shared/types';
import { all, get, now, run } from '../client';

interface OpsRow {
  id: string;
  project_id: string;
  title: string;
  description: string;
  priority: OpsRequest['priority'];
  status: OpsRequest['status'];
  plan: string;
  tasks: string;
  created_at: string;
  updated_at: string;
}

function mapOps(row: OpsRow): OpsRequest {
  let tasks: OpsTask[] = [];
  try {
    tasks = JSON.parse(row.tasks) as OpsTask[];
  } catch {
    tasks = [];
  }
  return {
    id: row.id,
    projectId: row.project_id,
    title: row.title,
    description: row.description,
    priority: row.priority,
    status: row.status,
    plan: row.plan,
    tasks,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function insertOpsRequest(input: {
  projectId: string;
  title: string;
  description: string;
  priority: OpsRequest['priority'];
}): OpsRequest {
  const id = crypto.randomUUID();
  const timestamp = now();
  run(
    `INSERT INTO ops_requests (id, project_id, title, description, priority, status, plan, tasks, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, 'draft', '', '[]', ?, ?)`,
    id,
    input.projectId,
    input.title,
    input.description,
    input.priority,
    timestamp,
    timestamp,
  );
  return getOpsRequest(id)!;
}

export function getOpsRequest(id: string): OpsRequest | undefined {
  const row = get<OpsRow>('SELECT * FROM ops_requests WHERE id = ?', id);
  return row ? mapOps(row) : undefined;
}

export function listOpsRequests(projectId: string): OpsRequest[] {
  return all<OpsRow>(
    'SELECT * FROM ops_requests WHERE project_id = ? ORDER BY created_at DESC',
    projectId,
  ).map(mapOps);
}

export function updateOpsRequest(
  id: string,
  patch: Partial<{ status: OpsRequest['status']; plan: string; tasks: OpsTask[] }>,
): OpsRequest | undefined {
  const entries = Object.entries(patch).filter(([, value]) => value !== undefined);
  if (entries.length > 0) {
    const sets = entries.map(([key]) => `${key === 'tasks' ? 'tasks' : key} = ?`);
    const values = entries.map(([key, value]) =>
      key === 'tasks' ? JSON.stringify(value) : (value as string),
    );
    run(
      `UPDATE ops_requests SET ${sets.join(', ')}, updated_at = ? WHERE id = ?`,
      ...values,
      now(),
      id,
    );
  }
  return getOpsRequest(id);
}

interface ChangeRow {
  id: string;
  project_id: string;
  title: string;
  description: string;
  priority: ChangeRequest['priority'];
  status: ChangeStatus;
  analysis: string;
  created_at: string;
  updated_at: string;
  resolved_at: string | null;
}

function mapChange(row: ChangeRow): ChangeRequest {
  return {
    id: row.id,
    projectId: row.project_id,
    title: row.title,
    description: row.description,
    priority: row.priority,
    status: row.status,
    analysis: row.analysis,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    resolvedAt: row.resolved_at,
  };
}

export function insertChangeRequest(input: {
  projectId: string;
  title: string;
  description: string;
  priority: ChangeRequest['priority'];
}): ChangeRequest {
  const id = crypto.randomUUID();
  const timestamp = now();
  run(
    `INSERT INTO change_requests (id, project_id, title, description, priority, status, analysis, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, 'proposed', '', ?, ?)`,
    id,
    input.projectId,
    input.title,
    input.description,
    input.priority,
    timestamp,
    timestamp,
  );
  return getChangeRequest(id)!;
}

export function getChangeRequest(id: string): ChangeRequest | undefined {
  const row = get<ChangeRow>('SELECT * FROM change_requests WHERE id = ?', id);
  return row ? mapChange(row) : undefined;
}

export function listChangeRequests(projectId: string): ChangeRequest[] {
  return all<ChangeRow>(
    'SELECT * FROM change_requests WHERE project_id = ? ORDER BY created_at DESC',
    projectId,
  ).map(mapChange);
}

export function updateChangeRequest(
  id: string,
  patch: Partial<Pick<ChangeRequest, 'status' | 'analysis' | 'resolvedAt'>>,
): ChangeRequest | undefined {
  const columns: Record<string, string> = {
    status: 'status',
    analysis: 'analysis',
    resolvedAt: 'resolved_at',
  };
  const entries = Object.entries(patch).filter(([key, value]) => key in columns && value !== undefined);
  if (entries.length > 0) {
    const sets = entries.map(([key]) => `${columns[key]} = ?`);
    run(
      `UPDATE change_requests SET ${sets.join(', ')}, updated_at = ? WHERE id = ?`,
      ...entries.map(([, value]) => value as string),
      now(),
      id,
    );
  }
  return getChangeRequest(id);
}

interface LessonRow {
  id: string;
  project_id: string | null;
  project_name: string;
  title: string;
  summary: string;
  content: string;
  tags: string;
  source: Lesson['source'];
  created_at: string;
}

function mapLesson(row: LessonRow): Lesson {
  let tags: string[] = [];
  try {
    tags = JSON.parse(row.tags) as string[];
  } catch {
    tags = [];
  }
  return {
    id: row.id,
    projectId: row.project_id,
    projectName: row.project_name,
    title: row.title,
    summary: row.summary,
    content: row.content,
    tags,
    source: row.source,
    createdAt: row.created_at,
  };
}

export function insertLesson(input: {
  projectId?: string | null;
  projectName?: string;
  title: string;
  summary: string;
  content: string;
  tags: string[];
  source?: Lesson['source'];
}): Lesson {
  const id = crypto.randomUUID();
  run(
    `INSERT INTO lessons (id, project_id, project_name, title, summary, content, tags, source, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    id,
    input.projectId ?? null,
    input.projectName ?? '',
    input.title,
    input.summary,
    input.content,
    JSON.stringify(input.tags),
    input.source ?? 'manual',
    now(),
  );
  return getLesson(id)!;
}

export function getLesson(id: string): Lesson | undefined {
  const row = get<LessonRow>('SELECT * FROM lessons WHERE id = ?', id);
  return row ? mapLesson(row) : undefined;
}

export function listLessons(query = '', limit = 100): Lesson[] {
  const rows = all<LessonRow>('SELECT * FROM lessons ORDER BY created_at DESC LIMIT ?', limit);
  const q = query.trim().toLowerCase();
  const mapped = rows.map(mapLesson);
  if (!q) return mapped;
  return mapped.filter((lesson) =>
    [lesson.title, lesson.summary, lesson.content, lesson.projectName, ...lesson.tags]
      .join(' ')
      .toLowerCase()
      .includes(q),
  );
}

export function recentLessons(limit = 6): Lesson[] {
  return all<LessonRow>('SELECT * FROM lessons ORDER BY created_at DESC LIMIT ?', limit).map(mapLesson);
}

export function lessonsForProject(projectId: string): Lesson[] {
  return all<LessonRow>(
    'SELECT * FROM lessons WHERE project_id = ? ORDER BY created_at DESC',
    projectId,
  ).map(mapLesson);
}

export function countLessons(): number {
  return get<{ n: number }>('SELECT COUNT(*) AS n FROM lessons')?.n ?? 0;
}

export function searchRelevantLessons(projectId: string, limit = 5): Lesson[] {
  const project = get<{ tech_stack: string; name: string }>(
    'SELECT tech_stack, name FROM projects WHERE id = ?',
    projectId,
  );
  const terms = (project?.tech_stack ?? '')
    .toLowerCase()
    .split(/[,\s/]+/)
    .filter((term) => term.length > 1);
  const lessons = listLessons('', 100);
  return lessons
    .map((lesson) => {
      let score = 0;
      const haystack = `${lesson.title} ${lesson.summary} ${lesson.content} ${lesson.tags.join(' ')}`.toLowerCase();
      for (const term of terms) {
        if (haystack.includes(term)) score += 2;
      }
      if (lesson.projectId === projectId) score += 1;
      return { lesson, score };
    })
    .sort((a, b) => b.score - a.score || b.lesson.createdAt.localeCompare(a.lesson.createdAt))
    .slice(0, limit)
    .map((entry) => entry.lesson);
}
