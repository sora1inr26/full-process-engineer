import type { ModelRole } from '../../../shared/constants';
import { MODEL_ROLES } from '../../../shared/constants';
import { all, get, now, run } from '../client';

export interface ProjectRouteOverride {
  provider: 'mock' | 'openai';
  model: string;
  baseUrl: string;
  temperature: number;
  apiKeyEnc?: string;
  updatedAt: string;
}

interface Row {
  project_id: string;
  role: ModelRole;
  provider: 'mock' | 'openai';
  model: string;
  base_url: string;
  temperature: number;
  api_key_enc: string | null;
  updated_at: string;
}

export function getProjectRouteOverrides(
  projectId: string,
): Partial<Record<ModelRole, ProjectRouteOverride>> {
  const rows = all<Row>('SELECT * FROM project_model_routes WHERE project_id = ?', projectId);
  const routes: Partial<Record<ModelRole, ProjectRouteOverride>> = {};
  for (const row of rows) {
    routes[row.role] = {
      provider: row.provider,
      model: row.model,
      baseUrl: row.base_url,
      temperature: row.temperature,
      ...(row.api_key_enc ? { apiKeyEnc: row.api_key_enc } : {}),
      updatedAt: row.updated_at,
    };
  }
  return routes;
}

export function countProjectOverrides(projectId: string): number {
  return (
    get<{ n: number }>(
      'SELECT COUNT(*) AS n FROM project_model_routes WHERE project_id = ?',
      projectId,
    )?.n ?? 0
  );
}

export function upsertProjectRoute(
  projectId: string,
  role: ModelRole,
  route: {
    provider: 'mock' | 'openai';
    model: string;
    baseUrl: string;
    temperature: number;
    apiKeyEnc?: string | null;
  },
): void {
  run(
    `INSERT INTO project_model_routes (
      project_id, role, provider, model, base_url, temperature, api_key_enc, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(project_id, role) DO UPDATE SET
      provider = excluded.provider,
      model = excluded.model,
      base_url = excluded.base_url,
      temperature = excluded.temperature,
      api_key_enc = excluded.api_key_enc,
      updated_at = excluded.updated_at`,
    projectId,
    role,
    route.provider,
    route.model,
    route.baseUrl,
    route.temperature,
    route.apiKeyEnc ?? null,
    now(),
  );
}

export function deleteProjectRoute(projectId: string, role: ModelRole): void {
  run('DELETE FROM project_model_routes WHERE project_id = ? AND role = ?', projectId, role);
}

export function listProjectOverrides(projectId: string) {
  const overrides = getProjectRouteOverrides(projectId);
  return MODEL_ROLES.filter((role) => Boolean(overrides[role])).map((role) => ({
    role,
    ...overrides[role],
  }));
}
