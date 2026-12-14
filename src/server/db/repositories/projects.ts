import crypto from 'node:crypto';
import type { Project, Stage, StageSnapshot } from '../../../shared/types';
import { STAGES } from '../../../shared/constants';
import { all, get, now, run, transaction } from '../client';

interface ProjectRow {
  id: string;
  name: string;
  slug: string;
  client: string;
  description: string;
  status: Project['status'];
  current_stage: Stage;
  tech_stack: string;
  test_command: string;
  deploy_command: string;
  deploy_url: string;
  health_url: string;
  preview_command: string;
  preview_port: number | null;
  maintenance_mode: string;
  maintenance_start_date: string | null;
  maintenance_end_date: string | null;
  maintenance_note: string;
  workspace_path: string;
  created_at: string;
  updated_at: string;
  archived_at: string | null;
}

interface StageRow {
  stage: Stage;
  phase: string;
  note: string;
  updated_at: string;
}

const defaultPhases: Record<Stage, { phase: string; note: string }> = {
  requirements: { phase: 'collecting', note: '上传客户材料后开始生成需求。' },
  development: { phase: 'locked', note: '等待需求基线通过。' },
  testing: { phase: 'locked', note: '等待需求基线通过。' },
  deployment: { phase: 'locked', note: '等待测试通过。' },
  operations: { phase: 'locked', note: '等待部署完成。' },
};

function slugify(name: string): string {
  const base = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return base ? `${base}-${crypto.randomUUID().slice(0, 6)}` : `project-${crypto.randomUUID().slice(0, 8)}`;
}

export function getStages(projectId: string): Record<Stage, StageSnapshot> {
  const rows = all<StageRow>(
    'SELECT stage, phase, note, updated_at FROM project_stages WHERE project_id = ?',
    projectId,
  );
  const record = {} as Record<Stage, StageSnapshot>;
  for (const stage of STAGES) {
    const row = rows.find((item) => item.stage === stage);
    const fallback = defaultPhases[stage];
    record[stage] = {
      stage,
      phase: row?.phase ?? fallback.phase,
      note: row?.note ?? fallback.note,
      updatedAt: row?.updated_at ?? now(),
    };
  }
  return record;
}

function localDate(): string {
  const date = new Date();
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return year + '-' + month + '-' + day;
}

function dayDiff(fromDate: string, toDate: string): number {
  const from = Date.parse(fromDate + 'T00:00:00');
  const to = Date.parse(toDate + 'T00:00:00');
  return Math.round((to - from) / 86_400_000);
}

function mapProject(row: ProjectRow): Project {
  const today = localDate();
  const mode = row.maintenance_mode === 'until' ? 'until' : 'long_term';
  const endDate = row.maintenance_end_date;
  const expired = mode === 'until' && Boolean(endDate) && endDate! < today;
  const daysLeft = mode === 'until' && endDate ? dayDiff(today, endDate) : null;
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    client: row.client,
    description: row.description,
    status: row.status,
    currentStage: row.current_stage,
    techStack: row.tech_stack,
    testCommand: row.test_command,
    deployCommand: row.deploy_command,
    deployUrl: row.deploy_url,
    healthUrl: row.health_url,
    previewCommand: row.preview_command ?? '',
    previewPort: row.preview_port ?? null,
    maintenanceMode: mode,
    maintenanceStartDate: row.maintenance_start_date,
    maintenanceEndDate: endDate,
    maintenanceNote: row.maintenance_note,
    maintenanceStatus: expired ? 'expired' : 'active',
    maintenanceDaysLeft: daysLeft,
    workspacePath: row.workspace_path,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    archivedAt: row.archived_at,
    stages: getStages(row.id),
  };
}

export function findProject(id: string): Project | undefined {
  const row = get<ProjectRow>('SELECT * FROM projects WHERE id = ?', id);
  return row ? mapProject(row) : undefined;
}

export function findProjectBySlug(slug: string): Project | undefined {
  const row = get<ProjectRow>('SELECT * FROM projects WHERE slug = ?', slug);
  return row ? mapProject(row) : undefined;
}

export function listProjects(): Project[] {
  return all<ProjectRow>('SELECT * FROM projects ORDER BY updated_at DESC').map(mapProject);
}

export function listActiveProjects(): Project[] {
  return all<ProjectRow>(
    "SELECT * FROM projects WHERE status = 'active' ORDER BY updated_at DESC",
  ).map(mapProject);
}

export interface CreateProjectRecord {
  id?: string;
  name: string;
  client: string;
  description: string;
  techStack: string;
  testCommand: string;
  deployCommand: string;
  deployUrl: string;
  healthUrl: string;
  previewCommand?: string;
  previewPort?: number | null;
  workspacePath: string;
}

export function insertProject(input: CreateProjectRecord): Project {
  const id = input.id ?? crypto.randomUUID();
  const timestamp = now();
  const slug = slugify(input.name);
  transaction(() => {
    run(
      `INSERT INTO projects (
        id, name, slug, client, description, status, current_stage, tech_stack,
        test_command, deploy_command, deploy_url, health_url, preview_command, preview_port,
        workspace_path, created_at, updated_at, archived_at
      ) VALUES (?, ?, ?, ?, ?, 'active', 'requirements', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL)`,
      id,
      input.name,
      slug,
      input.client,
      input.description,
      input.techStack,
      input.testCommand,
      input.deployCommand,
      input.deployUrl,
      input.healthUrl,
      input.previewCommand ?? '',
      input.previewPort ?? null,
      input.workspacePath,
      timestamp,
      timestamp,
    );
    for (const stage of STAGES) {
      const defaults = defaultPhases[stage];
      run(
        `INSERT INTO project_stages (project_id, stage, phase, note, updated_at)
         VALUES (?, ?, ?, ?, ?)`,
        id,
        stage,
        defaults.phase,
        defaults.note,
        timestamp,
      );
    }
  });
  return findProject(id)!;
}

const mutableColumns = {
  name: 'name',
  client: 'client',
  description: 'description',
  techStack: 'tech_stack',
  testCommand: 'test_command',
  deployCommand: 'deploy_command',
  deployUrl: 'deploy_url',
  healthUrl: 'health_url',
  previewCommand: 'preview_command',
  previewPort: 'preview_port',
  status: 'status',
  currentStage: 'current_stage',
} as const;

export type ProjectPatch = Partial<Pick<Project, keyof typeof mutableColumns>>;

export function updateProject(id: string, patch: ProjectPatch): Project | undefined {
  const entries = Object.entries(patch).filter(([key, value]) => key in mutableColumns && value !== undefined);
  if (entries.length > 0) {
    const sets = entries.map(([key]) => `${mutableColumns[key as keyof typeof mutableColumns]} = ?`);
    const values = entries.map(([, value]) => value as string);
    run(
      `UPDATE projects SET ${sets.join(', ')}, updated_at = ? WHERE id = ?`,
      ...values,
      now(),
      id,
    );
  }
  return findProject(id);
}

export function setStagePhase(projectId: string, stage: Stage, phase: string, note = ''): void {
  const timestamp = now();
  run(
    `UPDATE project_stages SET phase = ?, note = ?, updated_at = ? WHERE project_id = ? AND stage = ?`,
    phase,
    note,
    timestamp,
    projectId,
    stage,
  );
  const project = get<{ current_stage: Stage; status: string }>(
    'SELECT current_stage, status FROM projects WHERE id = ?',
    projectId,
  );
  if (project && project.status === 'active' && phase !== 'locked') {
    run(
      'UPDATE projects SET current_stage = ?, updated_at = ? WHERE id = ?',
      stage,
      timestamp,
      projectId,
    );
  }
}

export function updateMaintenanceRecord(
  projectId: string,
  input: {
    mode: 'long_term' | 'until';
    startDate?: string | null;
    endDate?: string | null;
    note?: string;
  },
): Project | undefined {
  const timestamp = now();
  const current = get<{ maintenance_start_date: string | null }>(
    'SELECT maintenance_start_date FROM projects WHERE id = ?',
    projectId,
  );
  const startDate = input.startDate ?? current?.maintenance_start_date ?? localDate();
  run(
    'UPDATE projects SET maintenance_mode = ?, maintenance_start_date = ?, maintenance_end_date = ?, maintenance_note = ?, updated_at = ? WHERE id = ?',
    input.mode,
    startDate,
    input.mode === 'until' ? (input.endDate ?? null) : null,
    input.note ?? '',
    timestamp,
    projectId,
  );
  return findProject(projectId);
}

export function ensureMaintenanceStarted(projectId: string): void {
  const row = get<{ maintenance_start_date: string | null }>(
    'SELECT maintenance_start_date FROM projects WHERE id = ?',
    projectId,
  );
  if (row && !row.maintenance_start_date) {
    run(
      "UPDATE projects SET maintenance_start_date = ?, updated_at = ? WHERE id = ?",
      localDate(),
      now(),
      projectId,
    );
  }
}

export function touchProject(projectId: string): void {
  run('UPDATE projects SET updated_at = ? WHERE id = ?', now(), projectId);
}

export function archiveProject(projectId: string): void {
  run(
    "UPDATE projects SET status = 'archived', archived_at = ?, updated_at = ? WHERE id = ?",
    now(),
    now(),
    projectId,
  );
}

export function completeProject(projectId: string): void {
  run(
    "UPDATE projects SET status = 'completed', updated_at = ? WHERE id = ?",
    now(),
    projectId,
  );
}

export function deleteProjectRow(projectId: string): void {
  run('DELETE FROM projects WHERE id = ?', projectId);
}

export function reopenProject(projectId: string): void {
  run(
    "UPDATE projects SET status = 'active', archived_at = NULL, updated_at = ? WHERE id = ?",
    now(),
    projectId,
  );
}

export function projectCounts() {
  return {
    active: get<{ n: number }>("SELECT COUNT(*) AS n FROM projects WHERE status = 'active'")?.n ?? 0,
    completed:
      get<{ n: number }>("SELECT COUNT(*) AS n FROM projects WHERE status = 'completed'")?.n ?? 0,
    requirementsApproved:
      get<{ n: number }>(
        "SELECT COUNT(*) AS n FROM project_stages WHERE stage = 'requirements' AND phase = 'approved'",
      )?.n ?? 0,
    inDevelopment:
      get<{ n: number }>(
        "SELECT COUNT(*) AS n FROM project_stages WHERE stage = 'development' AND phase NOT IN ('locked', 'ready_to_test')",
      )?.n ?? 0,
    awaitingReview:
      get<{ n: number }>(
        "SELECT COUNT(*) AS n FROM project_stages WHERE phase IN ('in_review', 'plan_review', 'cases_review', 'code_review')",
      )?.n ?? 0,
  };
}
