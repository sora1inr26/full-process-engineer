import fs from 'node:fs';
import path from 'node:path';

try {
  process.loadEnvFile?.('.env');
} catch {
  // .env is optional
}

export const paths = {
  root: process.cwd(),
  data: path.resolve(process.env.FPE_DATA_DIR ?? path.join(process.cwd(), 'data')),
  projects: path.resolve(process.env.FPE_DATA_DIR ?? path.join(process.cwd(), 'data'), 'projects'),
  skills: path.resolve(process.cwd(), 'skills'),
  webDist: path.resolve(process.cwd(), 'dist', 'web'),
};

for (const dir of [paths.data, paths.projects]) {
  fs.mkdirSync(dir, { recursive: true });
}

export const config = {
  port: Number(process.env.PORT ?? 8787),
  host: process.env.HOST ?? '127.0.0.1',
  dataDir: paths.data,
  dbPath: path.join(paths.data, 'fpe.db'),
  secretPath: path.join(paths.data, '.secret'),
  maxUploadBytes: 25 * 1024 * 1024,
  maxOpsDocumentBytes: 5 * 1024 * 1024,
  maxPromptChars: 90_000,
  maxWorkspaceFileBytes: 400_000,
  version: '1.4.0',
};

export function ensureProjectDirs(projectId: string) {
  const root = path.join(paths.projects, projectId);
  for (const child of ['documents', 'workspace', 'artifacts', 'deploy']) {
    fs.mkdirSync(path.join(root, child), { recursive: true });
  }
  return {
    root,
    documents: path.join(root, 'documents'),
    workspace: path.join(root, 'workspace'),
    artifacts: path.join(root, 'artifacts'),
    deploy: path.join(root, 'deploy'),
  };
}

export function projectRoot(projectId: string) {
  return path.join(paths.projects, projectId);
}
