import crypto from 'node:crypto';
import type { OpsAsset, OpsAssetKind, OpsEnvironment, OpsRun } from '../../../shared/types';
import { all, get, now, run } from '../client';
import { decryptSecret, encryptSecret } from '../../security/secrets';

interface AssetRow {
  id: string;
  project_id: string;
  kind: OpsAssetKind;
  name: string;
  category: string;
  environment: OpsEnvironment;
  env_name: string;
  value_enc: string;
  text_enc: string;
  mime_type: string;
  original_name: string;
  size: number;
  text_length: number;
  is_secret: number;
  notes: string;
  created_at: string;
  updated_at: string;
}

function preview(text: string, max: number): string {
  return text.replace(/\s+/g, ' ').trim().slice(0, max);
}

function mapAsset(row: AssetRow): OpsAsset {
  const secret = row.is_secret === 1;
  let valuePreview = '';
  if (row.kind === 'config' && row.value_enc) {
    valuePreview = secret ? '••••••（已加密）' : preview(decryptSecret(row.value_enc), 90);
  }
  if (row.kind === 'document') {
    const text = row.text_enc && !secret ? decryptSecret(row.text_enc) : '';
    valuePreview = secret ? '••••••（加密文档）' : preview(text, 160) || '（二进制文档）';
  }
  return {
    id: row.id,
    projectId: row.project_id,
    kind: row.kind,
    name: row.name,
    category: row.category,
    environment: row.environment,
    envName: row.env_name,
    isSecret: secret,
    hasValue: Boolean(row.value_enc),
    valuePreview,
    mimeType: row.mime_type,
    originalName: row.original_name,
    size: row.size,
    textLength: row.text_length,
    notes: row.notes,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function listOpsAssets(projectId: string): OpsAsset[] {
  return all<AssetRow>(
    `SELECT * FROM ops_assets WHERE project_id = ?
     ORDER BY CASE kind WHEN 'config' THEN 0 ELSE 1 END, created_at DESC`,
    projectId,
  ).map(mapAsset);
}

export function getOpsAsset(projectId: string, assetId: string): OpsAsset | undefined {
  const row = get<AssetRow>(
    'SELECT * FROM ops_assets WHERE id = ? AND project_id = ?',
    assetId,
    projectId,
  );
  return row ? mapAsset(row) : undefined;
}

export function getOpsAssetRow(assetId: string): AssetRow | undefined {
  return get<AssetRow>('SELECT * FROM ops_assets WHERE id = ?', assetId);
}

export function createOpsConfig(input: {
  projectId: string;
  name: string;
  category: string;
  environment: OpsEnvironment;
  envName: string;
  value: string;
  isSecret: boolean;
  notes: string;
}): OpsAsset {
  const id = crypto.randomUUID();
  const timestamp = now();
  run(
    `INSERT INTO ops_assets (
      id, project_id, kind, name, category, environment, env_name, value_enc, text_enc,
      mime_type, original_name, size, text_length, is_secret, notes, created_at, updated_at
    ) VALUES (?, ?, 'config', ?, ?, ?, ?, ?, '', '', '', 0, 0, ?, ?, ?, ?)`,
    id,
    input.projectId,
    input.name,
    input.category,
    input.environment,
    input.envName,
    input.value ? encryptSecret(input.value) : '',
    input.isSecret ? 1 : 0,
    input.notes,
    timestamp,
    timestamp,
  );
  return getOpsAsset(input.projectId, id)!;
}

export function createOpsDocument(input: {
  projectId: string;
  name: string;
  category: string;
  environment: OpsEnvironment;
  originalName: string;
  mimeType: string;
  buffer: Buffer;
  text: string;
  isSecret: boolean;
  notes: string;
}): OpsAsset {
  const id = crypto.randomUUID();
  const timestamp = now();
  run(
    `INSERT INTO ops_assets (
      id, project_id, kind, name, category, environment, env_name, value_enc, text_enc,
      mime_type, original_name, size, text_length, is_secret, notes, created_at, updated_at
    ) VALUES (?, ?, 'document', ?, ?, ?, '', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    id,
    input.projectId,
    input.name,
    input.category,
    input.environment,
    encryptSecret(input.buffer.toString('base64')),
    encryptSecret(input.text),
    input.mimeType,
    input.originalName,
    input.buffer.length,
    input.text.length,
    input.isSecret ? 1 : 0,
    input.notes,
    timestamp,
    timestamp,
  );
  return getOpsAsset(input.projectId, id)!;
}

export function updateOpsAsset(
  projectId: string,
  assetId: string,
  patch: {
    name?: string;
    category?: string;
    environment?: OpsEnvironment;
    envName?: string;
    value?: string;
    isSecret?: boolean;
    notes?: string;
  },
): OpsAsset | undefined {
  const row = getOpsAssetRow(assetId);
  if (!row || row.project_id !== projectId) return undefined;
  const fields: string[] = [];
  const values: Array<string | number> = [];
  if (patch.name !== undefined) {
    fields.push('name = ?');
    values.push(patch.name);
  }
  if (patch.category !== undefined) {
    fields.push('category = ?');
    values.push(patch.category);
  }
  if (patch.environment !== undefined) {
    fields.push('environment = ?');
    values.push(patch.environment);
  }
  if (patch.envName !== undefined) {
    fields.push('env_name = ?');
    values.push(patch.envName);
  }
  if (patch.value !== undefined && row.kind === 'config') {
    fields.push('value_enc = ?');
    values.push(patch.value ? encryptSecret(patch.value) : '');
  }
  if (patch.isSecret !== undefined) {
    fields.push('is_secret = ?');
    values.push(patch.isSecret ? 1 : 0);
  }
  if (patch.notes !== undefined) {
    fields.push('notes = ?');
    values.push(patch.notes);
  }
  if (fields.length > 0) {
    fields.push('updated_at = ?');
    values.push(now());
    values.push(assetId);
    run(`UPDATE ops_assets SET ${fields.join(', ')} WHERE id = ?`, ...values);
  }
  return getOpsAsset(projectId, assetId);
}

export function deleteOpsAsset(projectId: string, assetId: string): boolean {
  const row = getOpsAssetRow(assetId);
  if (!row || row.project_id !== projectId) return false;
  run('DELETE FROM ops_assets WHERE id = ?', assetId);
  return true;
}

export function revealOpsAsset(projectId: string, assetId: string) {
  const row = getOpsAssetRow(assetId);
  if (!row || row.project_id !== projectId) return null;
  return {
    id: row.id,
    kind: row.kind,
    name: row.name,
    isSecret: row.is_secret === 1,
    value: row.value_enc ? decryptSecret(row.value_enc) : '',
    text: row.text_enc ? decryptSecret(row.text_enc) : '',
  };
}

export function getOpsDocumentContent(projectId: string, assetId: string) {
  const row = getOpsAssetRow(assetId);
  if (!row || row.project_id !== projectId || row.kind !== 'document') return null;
  return {
    buffer: Buffer.from(decryptSecret(row.value_enc), 'base64'),
    mimeType: row.mime_type || 'application/octet-stream',
    originalName: row.original_name || row.name,
  };
}

export function listOpsConfigsForAutomation(projectId: string, ids: string[]): Array<{
  id: string;
  name: string;
  envName: string;
  value: string;
  isSecret: boolean;
}> {
  const assets = all<AssetRow>(
    'SELECT * FROM ops_assets WHERE project_id = ? AND kind = \'config\'',
    projectId,
  );
  return assets
    .filter((row) => ids.includes(row.id))
    .map((row) => ({
      id: row.id,
      name: row.name,
      envName: row.env_name,
      value: row.value_enc ? decryptSecret(row.value_enc) : '',
      isSecret: row.is_secret === 1,
    }));
}

interface OpsRunRow {
  id: string;
  project_id: string;
  request_id: string | null;
  command: string;
  status: OpsRun['status'];
  exit_code: number | null;
  output: string;
  duration_ms: number;
  created_at: string;
  finished_at: string | null;
}

function mapOpsRun(row: OpsRunRow): OpsRun {
  return {
    id: row.id,
    projectId: row.project_id,
    requestId: row.request_id,
    command: row.command,
    status: row.status,
    exitCode: row.exit_code,
    output: row.output,
    durationMs: row.duration_ms,
    createdAt: row.created_at,
    finishedAt: row.finished_at,
  };
}

export function insertOpsRun(input: {
  projectId: string;
  requestId?: string | null;
  command: string;
}): OpsRun {
  const id = crypto.randomUUID();
  run(
    `INSERT INTO ops_runs (id, project_id, request_id, command, status, output, duration_ms, created_at)
     VALUES (?, ?, ?, ?, 'running', '', 0, ?)`,
    id,
    input.projectId,
    input.requestId ?? null,
    input.command,
    now(),
  );
  return getOpsRun(id)!;
}

export function finishOpsRun(
  id: string,
  input: { status: OpsRun['status']; exitCode: number | null; output: string; durationMs: number },
): OpsRun | undefined {
  run(
    'UPDATE ops_runs SET status = ?, exit_code = ?, output = ?, duration_ms = ?, finished_at = ? WHERE id = ?',
    input.status,
    input.exitCode,
    input.output,
    input.durationMs,
    now(),
    id,
  );
  return getOpsRun(id);
}

export function getOpsRun(id: string): OpsRun | undefined {
  const row = get<OpsRunRow>('SELECT * FROM ops_runs WHERE id = ?', id);
  return row ? mapOpsRun(row) : undefined;
}

export function listOpsRuns(projectId: string, limit = 30): OpsRun[] {
  return all<OpsRunRow>(
    'SELECT * FROM ops_runs WHERE project_id = ? ORDER BY created_at DESC LIMIT ?',
    projectId,
    limit,
  ).map(mapOpsRun);
}

export function hasRunningOpsRun(projectId: string): boolean {
  return Boolean(
    get<{ n: number }>(
      "SELECT COUNT(*) AS n FROM ops_runs WHERE project_id = ? AND status = 'running'",
      projectId,
    )?.n,
  );
}
