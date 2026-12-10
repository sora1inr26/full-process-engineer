import fs from 'node:fs';
import path from 'node:path';
import type { WorkspaceFile, WorkspaceTree } from '../../shared/types';
import { config, ensureProjectDirs } from '../config';
import { badRequest } from '../http/errors';

const ignored = new Set(['node_modules', '.git', 'dist', '.next', 'coverage', '.turbo', '.cache']);
const important = [
  'package.json',
  'README.md',
  'requirements.md',
  'tsconfig.json',
  'vite.config.ts',
  'src/server.mjs',
  'src/app.mjs',
  'src/app.test.mjs',
  'index.html',
];

export function workspaceRoot(projectId: string): string {
  return ensureProjectDirs(projectId).workspace;
}

function safeResolve(projectId: string, relativePath: string): string {
  const root = workspaceRoot(projectId);
  const normalized = relativePath.replace(/\\/g, '/').replace(/^\/+/, '');
  if (normalized.includes('\0')) badRequest('文件路径包含非法字符');
  const resolved = path.resolve(root, normalized);
  if (resolved !== root && !resolved.startsWith(root + path.sep)) {
    badRequest('文件路径越出项目工作区');
  }
  return resolved;
}

export function listTree(projectId: string, maxEntries = 600): WorkspaceTree {
  const root = workspaceRoot(projectId);
  const files: WorkspaceFile[] = [];
  const walk = (dir: string, depth: number) => {
    if (files.length >= maxEntries || depth > 8) return;
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    for (const entry of entries) {
      if (files.length >= maxEntries) return;
      if (ignored.has(entry.name)) continue;
      const full = path.join(dir, entry.name);
      const rel = path.relative(root, full).split(path.sep).join('/');
      if (entry.isDirectory()) {
        files.push({ path: rel, type: 'directory', size: 0, updatedAt: statTime(full) });
        walk(full, depth + 1);
      } else if (entry.isFile()) {
        const stat = fs.statSync(full);
        files.push({ path: rel, type: 'file', size: stat.size, updatedAt: stat.mtime.toISOString() });
      }
    }
  };
  fs.mkdirSync(root, { recursive: true });
  walk(root, 0);
  return { root, files };
}

function statTime(full: string): string {
  try {
    return fs.statSync(full).mtime.toISOString();
  } catch {
    return new Date().toISOString();
  }
}

export function readWorkspaceFile(projectId: string, relativePath: string): string {
  const full = safeResolve(projectId, relativePath);
  if (!fs.existsSync(full) || !fs.statSync(full).isFile()) {
    badRequest('文件不存在');
  }
  const stat = fs.statSync(full);
  if (stat.size > config.maxWorkspaceFileBytes) {
    badRequest('文件过大，无法在工作台内打开');
  }
  return fs.readFileSync(full, 'utf8');
}

export function writeWorkspaceFile(projectId: string, relativePath: string, content: string): void {
  const full = safeResolve(projectId, relativePath);
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, content, 'utf8');
}

export interface GeneratedFile {
  path: string;
  content: string;
}

export function applyGeneratedFiles(projectId: string, files: GeneratedFile[]): string[] {
  if (!Array.isArray(files) || files.length === 0) badRequest('模型没有返回任何文件');
  if (files.length > 120) badRequest('单次生成的文件数量超过上限（120）');
  const written: string[] = [];
  for (const file of files) {
    if (!file || typeof file.path !== 'string' || typeof file.content !== 'string') {
      badRequest('模型返回的文件结构不合法');
    }
    const normalized = file.path.replace(/\\/g, '/').replace(/^\/+/, '');
    if (!normalized || normalized.includes('..') || path.isAbsolute(normalized)) {
      badRequest(`非法文件路径：${file.path}`);
    }
    if (Buffer.byteLength(file.content, 'utf8') > config.maxWorkspaceFileBytes) {
      badRequest(`文件过大：${file.path}`);
    }
    writeWorkspaceFile(projectId, normalized, file.content);
    written.push(normalized);
  }
  return written;
}

export function workspaceContext(
  projectId: string,
  options: { maxFiles?: number; maxChars?: number } = {},
): { tree: string[]; files: { path: string; content: string }[] } {
  const maxFiles = options.maxFiles ?? 24;
  const maxChars = options.maxChars ?? 24_000;
  const tree = listTree(projectId).files.map((file) => `${file.type === 'directory' ? '📁' : '📄'} ${file.path}`);
  const treeSet = new Set(tree.map((line) => line.slice(2)));
  const candidates = [
    ...important.filter((file) => treeSet.has(file)),
    ...tree
      .map((line) => line.slice(2))
      .filter((file) => !important.includes(file))
      .filter((file) => /\.(ts|tsx|js|mjs|css|html|json|md)$/.test(file))
      .slice(0, maxFiles),
  ].slice(0, maxFiles);
  const files: { path: string; content: string }[] = [];
  let used = 0;
  for (const file of candidates) {
    try {
      const content = readWorkspaceFile(projectId, file);
      if (used + content.length > maxChars) continue;
      files.push({ path: file, content });
      used += content.length;
    } catch {
      // Skip unreadable or oversized files.
    }
  }
  return { tree, files };
}

export function workspaceStats(projectId: string): { files: number; bytes: number } {
  const tree = listTree(projectId, 5000);
  return {
    files: tree.files.filter((file) => file.type === 'file').length,
    bytes: tree.files.reduce((total, file) => total + file.size, 0),
  };
}
