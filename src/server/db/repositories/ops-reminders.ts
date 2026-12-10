import crypto from 'node:crypto';
import type { OpsReminder, OpsReminderCategory } from '../../../shared/types';
import { all, get, now, run } from '../client';

interface ReminderRow {
  id: string;
  project_id: string;
  title: string;
  category: OpsReminderCategory;
  due_date: string;
  notes: string;
  status: 'active' | 'done';
  created_at: string;
  updated_at: string;
  completed_at: string | null;
}

function localDate(): string {
  const date = new Date();
  return (
    date.getFullYear() +
    '-' +
    String(date.getMonth() + 1).padStart(2, '0') +
    '-' +
    String(date.getDate()).padStart(2, '0')
  );
}

function dayDiff(fromDate: string, toDate: string): number {
  const from = Date.parse(fromDate + 'T00:00:00');
  const to = Date.parse(toDate + 'T00:00:00');
  return Math.round((to - from) / 86_400_000);
}

function mapReminder(row: ReminderRow): OpsReminder {
  return {
    id: row.id,
    projectId: row.project_id,
    title: row.title,
    category: row.category,
    dueDate: row.due_date,
    notes: row.notes,
    status: row.status,
    daysLeft: dayDiff(localDate(), row.due_date),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    completedAt: row.completed_at,
  };
}

export function listOpsReminders(projectId: string): OpsReminder[] {
  return all<ReminderRow>(
    `SELECT * FROM ops_reminders WHERE project_id = ?
     ORDER BY CASE status WHEN 'active' THEN 0 ELSE 1 END, due_date ASC, created_at DESC`,
    projectId,
  ).map(mapReminder);
}

export function getOpsReminder(projectId: string, reminderId: string): OpsReminder | undefined {
  const row = get<ReminderRow>(
    'SELECT * FROM ops_reminders WHERE id = ? AND project_id = ?',
    reminderId,
    projectId,
  );
  return row ? mapReminder(row) : undefined;
}

export function createOpsReminder(input: {
  projectId: string;
  title: string;
  category: OpsReminderCategory;
  dueDate: string;
  notes: string;
}): OpsReminder {
  const id = crypto.randomUUID();
  const timestamp = now();
  run(
    `INSERT INTO ops_reminders (id, project_id, title, category, due_date, notes, status, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, 'active', ?, ?)`,
    id,
    input.projectId,
    input.title,
    input.category,
    input.dueDate,
    input.notes,
    timestamp,
    timestamp,
  );
  return getOpsReminder(input.projectId, id)!;
}

export function setOpsReminderStatus(
  projectId: string,
  reminderId: string,
  status: 'active' | 'done',
): OpsReminder | undefined {
  run(
    'UPDATE ops_reminders SET status = ?, completed_at = ?, updated_at = ? WHERE id = ? AND project_id = ?',
    status,
    status === 'done' ? now() : null,
    now(),
    reminderId,
    projectId,
  );
  return getOpsReminder(projectId, reminderId);
}

export function deleteOpsReminder(projectId: string, reminderId: string): boolean {
  const row = get<ReminderRow>(
    'SELECT * FROM ops_reminders WHERE id = ? AND project_id = ?',
    reminderId,
    projectId,
  );
  if (!row) return false;
  run('DELETE FROM ops_reminders WHERE id = ?', reminderId);
  return true;
}
