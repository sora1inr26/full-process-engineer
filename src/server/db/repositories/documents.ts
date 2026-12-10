import crypto from 'node:crypto';
import type { DocumentDetail, DocumentKind, ProjectDocument } from '../../../shared/types';
import { all, get, now, run } from '../client';

interface DocumentRow {
  id: string;
  project_id: string;
  original_name: string;
  stored_name: string;
  mime_type: string;
  size: number;
  kind: DocumentKind;
  storage_path: string;
  extracted_text: string;
  created_at: string;
}

function mapDocument(row: DocumentRow): ProjectDocument {
  return {
    id: row.id,
    projectId: row.project_id,
    originalName: row.original_name,
    storedName: row.stored_name,
    mimeType: row.mime_type,
    size: row.size,
    kind: row.kind,
    textPreview: row.extracted_text.slice(0, 360),
    textLength: row.extracted_text.length,
    createdAt: row.created_at,
  };
}

export interface NewDocument {
  projectId: string;
  originalName: string;
  storedName: string;
  mimeType: string;
  size: number;
  kind: DocumentKind;
  storagePath: string;
  extractedText: string;
}

export function insertDocument(input: NewDocument): ProjectDocument {
  const id = crypto.randomUUID();
  run(
    `INSERT INTO documents (
      id, project_id, original_name, stored_name, mime_type, size, kind, storage_path, extracted_text, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    id,
    input.projectId,
    input.originalName,
    input.storedName,
    input.mimeType,
    input.size,
    input.kind,
    input.storagePath,
    input.extractedText,
    now(),
  );
  return getDocument(id)!;
}

export function listDocuments(projectId: string): ProjectDocument[] {
  return all<DocumentRow>(
    'SELECT * FROM documents WHERE project_id = ? ORDER BY created_at DESC',
    projectId,
  ).map(mapDocument);
}

export function getDocument(id: string): ProjectDocument | undefined {
  const row = get<DocumentRow>('SELECT * FROM documents WHERE id = ?', id);
  return row ? mapDocument(row) : undefined;
}

export function getDocumentDetail(id: string): DocumentDetail | undefined {
  const row = get<DocumentRow>('SELECT * FROM documents WHERE id = ?', id);
  if (!row) return undefined;
  return { ...mapDocument(row), extractedText: row.extracted_text };
}

export function getDocumentRow(id: string): DocumentRow | undefined {
  return get<DocumentRow>('SELECT * FROM documents WHERE id = ?', id);
}

export function deleteDocument(id: string): void {
  run('DELETE FROM documents WHERE id = ?', id);
}

export function documentsForContext(projectId: string, ids?: string[]): DocumentDetail[] {
  const rows = all<DocumentRow>(
    'SELECT * FROM documents WHERE project_id = ? ORDER BY created_at ASC',
    projectId,
  );
  const selected = ids && ids.length > 0 ? rows.filter((row) => ids.includes(row.id)) : rows;
  return selected.map((row) => ({ ...mapDocument(row), extractedText: row.extracted_text }));
}

export function countDocuments(projectId: string): number {
  return (
    get<{ n: number }>('SELECT COUNT(*) AS n FROM documents WHERE project_id = ?', projectId)?.n ?? 0
  );
}
