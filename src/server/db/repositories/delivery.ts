import crypto from 'node:crypto';
import type { Defect, DefectStatus, Deployment, Severity, TestRun } from '../../../shared/types';
import { all, get, now, run } from '../client';

interface DefectRow {
  id: string;
  project_id: string;
  test_run_id: string | null;
  title: string;
  description: string;
  severity: Severity;
  status: DefectStatus;
  source: 'test' | 'manual';
  created_at: string;
  resolved_at: string | null;
}

function mapDefect(row: DefectRow): Defect {
  return {
    id: row.id,
    projectId: row.project_id,
    testRunId: row.test_run_id,
    title: row.title,
    description: row.description,
    severity: row.severity,
    status: row.status,
    source: row.source,
    createdAt: row.created_at,
    resolvedAt: row.resolved_at,
  };
}

export interface NewDefect {
  projectId: string;
  testRunId?: string | null;
  title: string;
  description: string;
  severity?: Severity;
  source?: 'test' | 'manual';
}

export function insertDefect(input: NewDefect): Defect {
  const id = crypto.randomUUID();
  run(
    `INSERT INTO defects (id, project_id, test_run_id, title, description, severity, status, source, created_at)
     VALUES (?, ?, ?, ?, ?, ?, 'open', ?, ?)`,
    id,
    input.projectId,
    input.testRunId ?? null,
    input.title,
    input.description,
    input.severity ?? 'medium',
    input.source ?? 'test',
    now(),
  );
  return getDefect(id)!;
}

export function getDefect(id: string): Defect | undefined {
  const row = get<DefectRow>('SELECT * FROM defects WHERE id = ?', id);
  return row ? mapDefect(row) : undefined;
}

export function listDefects(projectId: string): Defect[] {
  return all<DefectRow>(
    'SELECT * FROM defects WHERE project_id = ? ORDER BY created_at DESC',
    projectId,
  ).map(mapDefect);
}

export function openDefects(projectId: string): Defect[] {
  return all<DefectRow>(
    "SELECT * FROM defects WHERE project_id = ? AND status IN ('open','fixing','fixed') ORDER BY created_at ASC",
    projectId,
  ).map(mapDefect);
}

export function setDefectStatus(id: string, status: DefectStatus): Defect | undefined {
  run(
    'UPDATE defects SET status = ?, resolved_at = ? WHERE id = ?',
    status,
    status === 'closed' || status === 'verified' ? now() : null,
    id,
  );
  return getDefect(id);
}

export function resolveDefectsForProject(projectId: string): void {
  run(
    "UPDATE defects SET status = 'verified', resolved_at = ? WHERE project_id = ? AND status IN ('open','fixing','fixed')",
    now(),
    projectId,
  );
}

export function countOpenDefects(projectId?: string): number {
  const row = projectId
    ? get<{ n: number }>(
        "SELECT COUNT(*) AS n FROM defects WHERE project_id = ? AND status NOT IN ('verified','closed')",
        projectId,
      )
    : get<{ n: number }>(
        "SELECT COUNT(*) AS n FROM defects WHERE status NOT IN ('verified','closed')",
      );
  return row?.n ?? 0;
}

interface TestRunRow {
  id: string;
  project_id: string;
  status: TestRun['status'];
  command: string;
  exit_code: number | null;
  output: string;
  duration_ms: number;
  created_at: string;
  finished_at: string | null;
}

function mapTestRun(row: TestRunRow): TestRun {
  return {
    id: row.id,
    projectId: row.project_id,
    status: row.status,
    command: row.command,
    exitCode: row.exit_code,
    output: row.output,
    durationMs: row.duration_ms,
    createdAt: row.created_at,
    finishedAt: row.finished_at,
  };
}

export function insertTestRun(projectId: string, command: string): TestRun {
  const id = crypto.randomUUID();
  run(
    `INSERT INTO test_runs (id, project_id, status, command, output, duration_ms, created_at)
     VALUES (?, ?, 'running', ?, '', 0, ?)`,
    id,
    projectId,
    command,
    now(),
  );
  return getTestRun(id)!;
}

export function finishTestRun(
  id: string,
  input: { status: TestRun['status']; exitCode: number | null; output: string; durationMs: number },
): TestRun | undefined {
  run(
    'UPDATE test_runs SET status = ?, exit_code = ?, output = ?, duration_ms = ?, finished_at = ? WHERE id = ?',
    input.status,
    input.exitCode,
    input.output,
    input.durationMs,
    now(),
    id,
  );
  return getTestRun(id);
}

export function getTestRun(id: string): TestRun | undefined {
  const row = get<TestRunRow>('SELECT * FROM test_runs WHERE id = ?', id);
  return row ? mapTestRun(row) : undefined;
}

export function listTestRuns(projectId: string, limit = 30): TestRun[] {
  return all<TestRunRow>(
    'SELECT * FROM test_runs WHERE project_id = ? ORDER BY created_at DESC LIMIT ?',
    projectId,
    limit,
  ).map(mapTestRun);
}

interface DeploymentRow {
  id: string;
  project_id: string;
  environment: string;
  status: Deployment['status'];
  command: string;
  output: string;
  url: string;
  plan_artifact_id: string | null;
  created_at: string;
  finished_at: string | null;
  verified_at: string | null;
}

function mapDeployment(row: DeploymentRow): Deployment {
  return {
    id: row.id,
    projectId: row.project_id,
    environment: row.environment,
    status: row.status,
    command: row.command,
    output: row.output,
    url: row.url,
    planArtifactId: row.plan_artifact_id,
    createdAt: row.created_at,
    finishedAt: row.finished_at,
    verifiedAt: row.verified_at,
  };
}

export function insertDeployment(input: {
  projectId: string;
  command: string;
  url: string;
  planArtifactId?: string | null;
}): Deployment {
  const id = crypto.randomUUID();
  run(
    `INSERT INTO deployments (id, project_id, environment, status, command, output, url, plan_artifact_id, created_at)
     VALUES (?, ?, 'production', 'pending', ?, '', ?, ?, ?)`,
    id,
    input.projectId,
    input.command,
    input.url,
    input.planArtifactId ?? null,
    now(),
  );
  return getDeployment(id)!;
}

export function updateDeployment(
  id: string,
  patch: Partial<Pick<Deployment, 'status' | 'output' | 'url' | 'finishedAt' | 'verifiedAt'>>,
): Deployment | undefined {
  const columns: Record<string, string> = {
    status: 'status',
    output: 'output',
    url: 'url',
    finishedAt: 'finished_at',
    verifiedAt: 'verified_at',
  };
  const entries = Object.entries(patch).filter(([key, value]) => key in columns && value !== undefined);
  if (entries.length > 0) {
    const sets = entries.map(([key]) => `${columns[key]} = ?`);
    run(
      `UPDATE deployments SET ${sets.join(', ')} WHERE id = ?`,
      ...entries.map(([, value]) => value as string),
      id,
    );
  }
  return getDeployment(id);
}

export function getDeployment(id: string): Deployment | undefined {
  const row = get<DeploymentRow>('SELECT * FROM deployments WHERE id = ?', id);
  return row ? mapDeployment(row) : undefined;
}

export function listDeployments(projectId: string, limit = 20): Deployment[] {
  return all<DeploymentRow>(
    'SELECT * FROM deployments WHERE project_id = ? ORDER BY created_at DESC LIMIT ?',
    projectId,
    limit,
  ).map(mapDeployment);
}
