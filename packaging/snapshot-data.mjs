import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const source = path.resolve(process.argv[2] || 'data');
const target = path.resolve(process.argv[3] || 'release/FPE/data');
const sourceDb = path.join(source, 'fpe.db');
const targetDb = path.join(target, 'fpe.db');

if (!fs.existsSync(sourceDb)) throw new Error('source database not found: ' + sourceDb);
fs.rmSync(target, { recursive: true, force: true });
fs.mkdirSync(target, { recursive: true });

const db = new DatabaseSync(sourceDb);
const escaped = targetDb.replace(/'/g, "''");
db.exec("VACUUM INTO '" + escaped + "'");
db.close();

const secret = path.join(source, '.secret');
if (fs.existsSync(secret)) fs.copyFileSync(secret, path.join(target, '.secret'));

const projects = path.join(source, 'projects');
if (fs.existsSync(projects)) {
  fs.cpSync(projects, path.join(target, 'projects'), { recursive: true });
}

const targetDatabase = new DatabaseSync(targetDb);
const oldPrefix = source.replace(/\\/g, '\\');
const newPrefix = target.replace(/\\/g, '\\');
targetDatabase
  .prepare('UPDATE projects SET workspace_path = REPLACE(workspace_path, ?, ?) WHERE workspace_path LIKE ?')
  .run(source, target, source + '%');
targetDatabase
  .prepare('UPDATE documents SET storage_path = REPLACE(storage_path, ?, ?) WHERE storage_path LIKE ?')
  .run(source, target, source + '%');
const oldProjectPaths = targetDatabase
  .prepare('SELECT COUNT(*) AS count FROM projects WHERE workspace_path LIKE ?')
  .get(source + '%');
const oldDocumentPaths = targetDatabase
  .prepare('SELECT COUNT(*) AS count FROM documents WHERE storage_path LIKE ?')
  .get(source + '%');
const projectCount = targetDatabase.prepare('SELECT COUNT(*) AS count FROM projects').get();
const documentCount = targetDatabase.prepare('SELECT COUNT(*) AS count FROM documents').get();
targetDatabase.close();

console.log(JSON.stringify({
  source,
  target,
  projects: projectCount.count,
  documents: documentCount.count,
  oldProjectPaths: oldProjectPaths.count,
  oldDocumentPaths: oldDocumentPaths.count,
  size: fs.statSync(targetDb).size,
}, null, 2));
