import crypto from 'node:crypto';
import type { ModelRole, Run, RunStatus, Stage } from '../../../shared/types';
import { all, get, now, run } from '../client';

interface RunRow {
  id: string;
  project_id: string;
  stage: Stage;
  step: string;
  model_role: ModelRole;
  provider: string;
  model: string;
  status: RunStatus;
  input: string;
  input_preview: string;
  output: string;
  error: string;
  artifact_id: string | null;
  created_at: string;
  started_at: string | null;
  finished_at: string | null;
  metadata: string;
}

function mapRun(row: RunRow): Run {
  let metadata: Record<string, unknown> = {};
  try {
    metadata = JSON.parse(row.metadata) as Record<string, unknown>;
  } catch {
    metadata = {};
  }
  return {
    id: row.id,
    projectId: row.project_id,
    stage: row.stage,
    step: row.step,
    modelRole: row.model_role,
    provider: row.provider,
    model: row.model,
    status: row.status,
    inputPreview: row.input_preview,
    output: row.output,
    error: row.error,
    artifactId: row.artifact_id,
    createdAt: row.created_at,
    startedAt: row.started_at,
    finishedAt: row.finished_at,
    metadata,
  };
}

export interface NewRun {
  projectId: string;
  stage: Stage;
  step: string;
  modelRole: ModelRole;
  provider: string;
  model: string;
  input: string;
  metadata?: Record<string, unknown>;
}

export function insertRun(input: NewRun): Run {
  const id = crypto.randomUUID();
  const preview = input.input.slice(0, 800);
  run(
    `INSERT INTO runs (
      id, project_id, stage, step, model_role, provider, model, status, input, input_preview, metadata, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, 'queued', ?, ?, ?, ?)`,
    id,
    input.projectId,
    input.stage,
    input.step,
    input.modelRole,
    input.provider,
    input.model,
    input.input,
    preview,
    JSON.stringify(input.metadata ?? {}),
    now(),
  );
  return getRun(id)!;
}

export function getRun(id: string): Run | undefined {
  const row = get<RunRow>('SELECT * FROM runs WHERE id = ?', id);
  return row ? mapRun(row) : undefined;
}

export function getRunRaw(id: string): RunRow | undefined {
  return get<RunRow>('SELECT * FROM runs WHERE id = ?', id);
}

export function listRuns(projectId: string, limit = 60): Run[] {
  return all<RunRow>(
    'SELECT * FROM runs WHERE project_id = ? ORDER BY created_at DESC LIMIT ?',
    projectId,
    limit,
  ).map(mapRun);
}

export function recentRuns(limit = 12): Run[] {
  return all<RunRow>('SELECT * FROM runs ORDER BY created_at DESC LIMIT ?', limit).map(mapRun);
}

export function queuedRuns(): Run[] {
  return all<RunRow>(
    "SELECT * FROM runs WHERE status = 'queued' ORDER BY created_at ASC",
  ).map(mapRun);
}

export function markRunning(id: string): void {
  run("UPDATE runs SET status = 'running', started_at = ? WHERE id = ?", now(), id);
}

export function markSucceeded(id: string, output: string, artifactId?: string | null): void {
  run(
    "UPDATE runs SET status = 'succeeded', output = ?, artifact_id = ?, finished_at = ? WHERE id = ?",
    output,
    artifactId ?? null,
    now(),
    id,
  );
}

export function markFailed(id: string, error: string): void {
  run(
    "UPDATE runs SET status = 'failed', error = ?, finished_at = ? WHERE id = ?",
    error,
    now(),
    id,
  );
}

export function cancelRun(id: string): void {
  run(
    "UPDATE runs SET status = 'cancelled', finished_at = ? WHERE id = ? AND status IN ('queued', 'running')",
    now(),
    id,
  );
}

export function failInterruptedRuns(): number {
  const result = run(
    "UPDATE runs SET status = 'failed', error = '服务重启，任务被中断。请重新发起。', finished_at = ? WHERE status = 'running'",
    now(),
  );
  return Number(result.changes);
}

export function hasActiveRun(projectId: string, step?: string): boolean {
  const row = step
    ? get<{ n: number }>(
        "SELECT COUNT(*) AS n FROM runs WHERE project_id = ? AND step = ? AND status IN ('queued','running')",
        projectId,
        step,
      )
    : get<{ n: number }>(
        "SELECT COUNT(*) AS n FROM runs WHERE project_id = ? AND status IN ('queued','running')",
        projectId,
      );
  return (row?.n ?? 0) > 0;
}

export function activeRunCount(): number {
  return (
    get<{ n: number }>("SELECT COUNT(*) AS n FROM runs WHERE status IN ('queued','running')")?.n ?? 0
  );
}

export function latestRunForStep(projectId: string, step: string): Run | undefined {
  const row = get<RunRow>(
    'SELECT * FROM runs WHERE project_id = ? AND step = ? ORDER BY created_at DESC LIMIT 1',
    projectId,
    step,
  );
  return row ? mapRun(row) : undefined;
}
