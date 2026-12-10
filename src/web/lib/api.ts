import type { Role } from '../../shared/types';

const ROLE_KEY = 'fpe.role';
let currentRole: Role = 'admin';

export function initApiRole() {
  const stored = localStorage.getItem(ROLE_KEY);
  if (stored) currentRole = stored as Role;
  return currentRole;
}

export function setApiRole(role: Role) {
  currentRole = role;
  localStorage.setItem(ROLE_KEY, role);
}

export class ApiError extends Error {
  readonly code: string;
  readonly status: number;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

interface RequestOptions {
  method?: string;
  body?: unknown;
  formData?: FormData;
  signal?: AbortSignal;
}

export async function api<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const headers: Record<string, string> = { 'x-fpe-role': currentRole };
  let body: BodyInit | undefined;
  if (options.formData) {
    body = options.formData;
  } else if (options.body !== undefined) {
    headers['content-type'] = 'application/json';
    body = JSON.stringify(options.body);
  }
  const response = await fetch('/api' + path, {
    method: options.method ?? (body ? 'POST' : 'GET'),
    headers,
    body,
    signal: options.signal,
  });
  const text = await response.text();
  let payload: unknown = null;
  try {
    payload = text ? JSON.parse(text) : null;
  } catch {
    payload = { error: { message: text } };
  }
  if (!response.ok) {
    const error = (payload as { error?: { code?: string; message?: string } }).error;
    throw new ApiError(
      response.status,
      error?.code ?? 'request_failed',
      error?.message ?? '请求失败',
    );
  }
  return payload as T;
}

export function uploadDocuments(projectId: string, files: File[]) {
  const form = new FormData();
  for (const file of files) form.append('file', file);
  return api<{ documents: unknown[] }>('/projects/' + projectId + '/documents', {
    method: 'POST',
    formData: form,
  });
}

export function downloadUrl(projectId: string, documentId: string) {
  return '/api/projects/' + projectId + '/documents/' + documentId + '/download';
}
