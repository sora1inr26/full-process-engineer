import crypto from 'node:crypto';
import type { EventLog, Role } from '../../../shared/types';
import { all, now, run } from '../client';

interface EventRow {
  id: string;
  project_id: string | null;
  type: string;
  actor_role: Role | 'system';
  summary: string;
  payload: string;
  created_at: string;
}

function mapEvent(row: EventRow): EventLog {
  let payload: Record<string, unknown> = {};
  try {
    payload = JSON.parse(row.payload) as Record<string, unknown>;
  } catch {
    payload = {};
  }
  return {
    id: row.id,
    projectId: row.project_id,
    type: row.type,
    actorRole: row.actor_role,
    summary: row.summary,
    payload,
    createdAt: row.created_at,
  };
}

export function logEvent(input: {
  projectId?: string | null;
  type: string;
  actorRole: Role | 'system';
  summary: string;
  payload?: Record<string, unknown>;
}): EventLog {
  const id = crypto.randomUUID();
  run(
    'INSERT INTO events (id, project_id, type, actor_role, summary, payload, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
    id,
    input.projectId ?? null,
    input.type,
    input.actorRole,
    input.summary,
    JSON.stringify(input.payload ?? {}),
    now(),
  );
  return listEvents(input.projectId ?? undefined, 1)[0]!;
}

export function listEvents(projectId?: string, limit = 80): EventLog[] {
  const rows = projectId
    ? all<EventRow>(
        'SELECT * FROM events WHERE project_id = ? ORDER BY created_at DESC LIMIT ?',
        projectId,
        limit,
      )
    : all<EventRow>('SELECT * FROM events ORDER BY created_at DESC LIMIT ?', limit);
  return rows.map(mapEvent);
}

export function recentEvents(limit = 20): EventLog[] {
  return listEvents(undefined, limit);
}
