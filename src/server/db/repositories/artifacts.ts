import crypto from 'node:crypto';
import type { Artifact, ArtifactKind, ArtifactStatus, Role, Stage } from '../../../shared/types';
import { all, get, now, run } from '../client';

interface ArtifactRow {
  id: string;
  project_id: string;
  stage: Stage;
  kind: ArtifactKind;
  title: string;
  version: number;
  status: ArtifactStatus;
  content: string;
  run_id: string | null;
  created_by: Role | 'model';
  created_at: string;
  approved_by: Role | null;
  approved_at: string | null;
}

function mapArtifact(row: ArtifactRow): Artifact {
  return {
    id: row.id,
    projectId: row.project_id,
    stage: row.stage,
    kind: row.kind,
    title: row.title,
    version: row.version,
    status: row.status,
    content: row.content,
    runId: row.run_id,
    createdBy: row.created_by,
    createdAt: row.created_at,
    approvedBy: row.approved_by,
    approvedAt: row.approved_at,
  };
}

export interface NewArtifact {
  projectId: string;
  stage: Stage;
  kind: ArtifactKind;
  title: string;
  content: string;
  status?: ArtifactStatus;
  runId?: string | null;
  createdBy?: Role | 'model';
}

export function nextVersion(projectId: string, kind: ArtifactKind): number {
  return (
    get<{ v: number }>(
      'SELECT COALESCE(MAX(version), 0) AS v FROM artifacts WHERE project_id = ? AND kind = ?',
      projectId,
      kind,
    )?.v ?? 0
  ) + 1;
}

export function insertArtifact(input: NewArtifact): Artifact {
  const id = crypto.randomUUID();
  const version = nextVersion(input.projectId, input.kind);
  run(
    `INSERT INTO artifacts (
      id, project_id, stage, kind, title, version, status, content, run_id, created_by, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    id,
    input.projectId,
    input.stage,
    input.kind,
    input.title,
    version,
    input.status ?? 'draft',
    input.content,
    input.runId ?? null,
    input.createdBy ?? 'model',
    now(),
  );
  return getArtifact(id)!;
}

export function listArtifacts(projectId: string): Artifact[] {
  return all<ArtifactRow>(
    'SELECT * FROM artifacts WHERE project_id = ? ORDER BY created_at DESC',
    projectId,
  ).map(mapArtifact);
}

export function getArtifact(id: string): Artifact | undefined {
  const row = get<ArtifactRow>('SELECT * FROM artifacts WHERE id = ?', id);
  return row ? mapArtifact(row) : undefined;
}

export function latestArtifact(projectId: string, kind: ArtifactKind): Artifact | undefined {
  const row = get<ArtifactRow>(
    'SELECT * FROM artifacts WHERE project_id = ? AND kind = ? ORDER BY version DESC LIMIT 1',
    projectId,
    kind,
  );
  return row ? mapArtifact(row) : undefined;
}

export function latestArtifactsByKind(projectId: string): Map<ArtifactKind, Artifact> {
  const artifacts = listArtifacts(projectId);
  const map = new Map<ArtifactKind, Artifact>();
  for (const artifact of artifacts) {
    if (!map.has(artifact.kind)) map.set(artifact.kind, artifact);
  }
  return map;
}

export function approveArtifact(id: string, role: Role): Artifact | undefined {
  run(
    "UPDATE artifacts SET status = 'approved', approved_by = ?, approved_at = ? WHERE id = ?",
    role,
    now(),
    id,
  );
  return getArtifact(id);
}

export function setArtifactStatus(
  id: string,
  status: ArtifactStatus,
  role?: Role,
): Artifact | undefined {
  if (status === 'approved' && role) {
    return approveArtifact(id, role);
  }
  run('UPDATE artifacts SET status = ? WHERE id = ?', status, id);
  return getArtifact(id);
}

export function supersedeKind(projectId: string, kind: ArtifactKind): void {
  run(
    "UPDATE artifacts SET status = 'superseded' WHERE project_id = ? AND kind = ? AND status IN ('draft', 'in_review', 'approved')",
    projectId,
    kind,
  );
}

export function supersedeStage(projectId: string, stage: Stage): void {
  run(
    "UPDATE artifacts SET status = 'superseded' WHERE project_id = ? AND stage = ? AND status IN ('draft', 'in_review', 'approved')",
    projectId,
    stage,
  );
}

export function findArtifactByRun(runId: string): Artifact | undefined {
  const row = get<ArtifactRow>('SELECT * FROM artifacts WHERE run_id = ? LIMIT 1', runId);
  return row ? mapArtifact(row) : undefined;
}
