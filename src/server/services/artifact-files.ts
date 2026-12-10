import fs from 'node:fs';
import path from 'node:path';
import { ensureProjectDirs } from '../config';

export function requirementsFilePath(projectId: string): string {
  return path.join(ensureProjectDirs(projectId).artifacts, 'Requirements.md');
}

export function writeRequirementsBaseline(projectId: string, content: string): string {
  const file = requirementsFilePath(projectId);
  fs.writeFileSync(file, content.trim() + '\n', 'utf8');
  return file;
}

export function requirementsBaselineExists(projectId: string): boolean {
  return fs.existsSync(requirementsFilePath(projectId));
}
