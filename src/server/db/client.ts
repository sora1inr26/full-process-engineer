import type { DatabaseSync as SqliteDatabase } from 'node:sqlite';
import { config } from '../config';

// tsup/esbuild rewrites static `node:sqlite` imports to bare `sqlite`, which is not a
// package. Resolve the builtin at runtime so bundling stays platform-correct.
const sqlite = process.getBuiltinModule('node:sqlite') as typeof import('node:sqlite');

let instance: SqliteDatabase | null = null;

export function db(): SqliteDatabase {
  if (!instance) {
    instance = new sqlite.DatabaseSync(config.dbPath);
    instance.exec('PRAGMA journal_mode = WAL;');
    instance.exec('PRAGMA foreign_keys = ON;');
    instance.exec('PRAGMA busy_timeout = 5000;');
  }
  return instance;
}

export type SqlValue = string | number | bigint | null | Uint8Array;

export function all<T>(sql: string, ...params: SqlValue[]): T[] {
  return db().prepare(sql).all(...params) as unknown as T[];
}

export function get<T>(sql: string, ...params: SqlValue[]): T | undefined {
  return db().prepare(sql).get(...params) as unknown as T | undefined;
}

export function run(sql: string, ...params: SqlValue[]) {
  return db().prepare(sql).run(...params);
}

export function exec(sql: string) {
  db().exec(sql);
}

export function transaction<T>(fn: () => T): T {
  const database = db();
  database.exec('BEGIN IMMEDIATE');
  try {
    const result = fn();
    database.exec('COMMIT');
    return result;
  } catch (error) {
    database.exec('ROLLBACK');
    throw error;
  }
}

export function now(): string {
  return new Date().toISOString();
}

export function parseJson<T>(value: string | null, fallback: T): T {
  if (!value) return fallback;
  try {
    return JSON.parse(value) as T;
  } catch {
    return fallback;
  }
}

export function closeDb() {
  instance?.close();
  instance = null;
}
