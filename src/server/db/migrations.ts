import { db } from './client';

interface Migration {
  version: number;
  name: string;
  sql: string;
}

const migrations: Migration[] = [
  {
    version: 1,
    name: 'initial schema',
    sql: `
      CREATE TABLE projects (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        slug TEXT NOT NULL UNIQUE,
        client TEXT NOT NULL DEFAULT '',
        description TEXT NOT NULL DEFAULT '',
        status TEXT NOT NULL DEFAULT 'active',
        current_stage TEXT NOT NULL DEFAULT 'requirements',
        tech_stack TEXT NOT NULL DEFAULT '',
        test_command TEXT NOT NULL DEFAULT 'npm test',
        deploy_command TEXT NOT NULL DEFAULT '',
        deploy_url TEXT NOT NULL DEFAULT '',
        health_url TEXT NOT NULL DEFAULT '',
        workspace_path TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        archived_at TEXT
      );

      CREATE TABLE project_stages (
        project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
        stage TEXT NOT NULL,
        phase TEXT NOT NULL,
        note TEXT NOT NULL DEFAULT '',
        updated_at TEXT NOT NULL,
        PRIMARY KEY (project_id, stage)
      );

      CREATE TABLE documents (
        id TEXT PRIMARY KEY,
        project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
        original_name TEXT NOT NULL,
        stored_name TEXT NOT NULL,
        mime_type TEXT NOT NULL DEFAULT 'application/octet-stream',
        size INTEGER NOT NULL DEFAULT 0,
        kind TEXT NOT NULL DEFAULT 'binary',
        storage_path TEXT NOT NULL,
        extracted_text TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL
      );
      CREATE INDEX idx_documents_project ON documents(project_id, created_at);

      CREATE TABLE artifacts (
        id TEXT PRIMARY KEY,
        project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
        stage TEXT NOT NULL,
        kind TEXT NOT NULL,
        title TEXT NOT NULL,
        version INTEGER NOT NULL DEFAULT 1,
        status TEXT NOT NULL DEFAULT 'draft',
        content TEXT NOT NULL DEFAULT '',
        run_id TEXT,
        created_by TEXT NOT NULL DEFAULT 'model',
        created_at TEXT NOT NULL,
        approved_by TEXT,
        approved_at TEXT
      );
      CREATE INDEX idx_artifacts_project ON artifacts(project_id, stage, created_at);
      CREATE INDEX idx_artifacts_kind ON artifacts(project_id, kind, version);

      CREATE TABLE runs (
        id TEXT PRIMARY KEY,
        project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
        stage TEXT NOT NULL,
        step TEXT NOT NULL,
        model_role TEXT NOT NULL,
        provider TEXT NOT NULL DEFAULT 'mock',
        model TEXT NOT NULL DEFAULT 'mock-fpe',
        status TEXT NOT NULL DEFAULT 'queued',
        input TEXT NOT NULL DEFAULT '',
        input_preview TEXT NOT NULL DEFAULT '',
        output TEXT NOT NULL DEFAULT '',
        error TEXT NOT NULL DEFAULT '',
        artifact_id TEXT,
        created_at TEXT NOT NULL,
        started_at TEXT,
        finished_at TEXT,
        metadata TEXT NOT NULL DEFAULT '{}'
      );
      CREATE INDEX idx_runs_project ON runs(project_id, created_at);
      CREATE INDEX idx_runs_status ON runs(status, created_at);

      CREATE TABLE reviews (
        id TEXT PRIMARY KEY,
        project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
        stage TEXT NOT NULL,
        target_type TEXT NOT NULL,
        target_id TEXT NOT NULL,
        role TEXT NOT NULL,
        decision TEXT NOT NULL,
        feedback TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL
      );
      CREATE INDEX idx_reviews_project ON reviews(project_id, created_at);

      CREATE TABLE defects (
        id TEXT PRIMARY KEY,
        project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
        test_run_id TEXT,
        title TEXT NOT NULL,
        description TEXT NOT NULL DEFAULT '',
        severity TEXT NOT NULL DEFAULT 'medium',
        status TEXT NOT NULL DEFAULT 'open',
        source TEXT NOT NULL DEFAULT 'test',
        created_at TEXT NOT NULL,
        resolved_at TEXT
      );
      CREATE INDEX idx_defects_project ON defects(project_id, status);

      CREATE TABLE test_runs (
        id TEXT PRIMARY KEY,
        project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
        status TEXT NOT NULL,
        command TEXT NOT NULL,
        exit_code INTEGER,
        output TEXT NOT NULL DEFAULT '',
        duration_ms INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL,
        finished_at TEXT
      );
      CREATE INDEX idx_test_runs_project ON test_runs(project_id, created_at);

      CREATE TABLE deployments (
        id TEXT PRIMARY KEY,
        project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
        environment TEXT NOT NULL DEFAULT 'production',
        status TEXT NOT NULL DEFAULT 'pending',
        command TEXT NOT NULL DEFAULT '',
        output TEXT NOT NULL DEFAULT '',
        url TEXT NOT NULL DEFAULT '',
        plan_artifact_id TEXT,
        created_at TEXT NOT NULL,
        finished_at TEXT,
        verified_at TEXT
      );
      CREATE INDEX idx_deployments_project ON deployments(project_id, created_at);

      CREATE TABLE ops_requests (
        id TEXT PRIMARY KEY,
        project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
        title TEXT NOT NULL,
        description TEXT NOT NULL,
        priority TEXT NOT NULL DEFAULT 'medium',
        status TEXT NOT NULL DEFAULT 'draft',
        plan TEXT NOT NULL DEFAULT '',
        tasks TEXT NOT NULL DEFAULT '[]',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE INDEX idx_ops_project ON ops_requests(project_id, created_at);

      CREATE TABLE change_requests (
        id TEXT PRIMARY KEY,
        project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
        title TEXT NOT NULL,
        description TEXT NOT NULL,
        priority TEXT NOT NULL DEFAULT 'medium',
        status TEXT NOT NULL DEFAULT 'proposed',
        analysis TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        resolved_at TEXT
      );
      CREATE INDEX idx_changes_project ON change_requests(project_id, created_at);

      CREATE TABLE lessons (
        id TEXT PRIMARY KEY,
        project_id TEXT REFERENCES projects(id) ON DELETE SET NULL,
        project_name TEXT NOT NULL DEFAULT '',
        title TEXT NOT NULL,
        summary TEXT NOT NULL,
        content TEXT NOT NULL,
        tags TEXT NOT NULL DEFAULT '[]',
        source TEXT NOT NULL DEFAULT 'retro',
        created_at TEXT NOT NULL
      );
      CREATE INDEX idx_lessons_created ON lessons(created_at);

      CREATE TABLE events (
        id TEXT PRIMARY KEY,
        project_id TEXT REFERENCES projects(id) ON DELETE CASCADE,
        type TEXT NOT NULL,
        actor_role TEXT NOT NULL,
        summary TEXT NOT NULL,
        payload TEXT NOT NULL DEFAULT '{}',
        created_at TEXT NOT NULL
      );
      CREATE INDEX idx_events_project ON events(project_id, created_at);
      CREATE INDEX idx_events_created ON events(created_at);

      CREATE TABLE settings (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
    `,
  },
  {
    version: 2,
    name: 'per-project model routes',
    sql: `
      CREATE TABLE project_model_routes (
        project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
        role TEXT NOT NULL,
        provider TEXT NOT NULL,
        model TEXT NOT NULL,
        base_url TEXT NOT NULL DEFAULT '',
        temperature REAL NOT NULL DEFAULT 0.2,
        api_key_enc TEXT,
        updated_at TEXT NOT NULL,
        PRIMARY KEY (project_id, role)
      );
    `,
  },
  {
    version: 3,
    name: 'operations assets and automation runs',
    sql: `
      CREATE TABLE ops_assets (
        id TEXT PRIMARY KEY,
        project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
        kind TEXT NOT NULL,
        name TEXT NOT NULL,
        category TEXT NOT NULL DEFAULT 'general',
        environment TEXT NOT NULL DEFAULT 'shared',
        env_name TEXT NOT NULL DEFAULT '',
        value_enc TEXT NOT NULL DEFAULT '',
        text_enc TEXT NOT NULL DEFAULT '',
        mime_type TEXT NOT NULL DEFAULT '',
        original_name TEXT NOT NULL DEFAULT '',
        size INTEGER NOT NULL DEFAULT 0,
        text_length INTEGER NOT NULL DEFAULT 0,
        is_secret INTEGER NOT NULL DEFAULT 0,
        notes TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE INDEX idx_ops_assets_project ON ops_assets(project_id, kind, created_at);

      CREATE TABLE ops_runs (
        id TEXT PRIMARY KEY,
        project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
        request_id TEXT,
        command TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'running',
        exit_code INTEGER,
        output TEXT NOT NULL DEFAULT '',
        duration_ms INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL,
        finished_at TEXT
      );
      CREATE INDEX idx_ops_runs_project ON ops_runs(project_id, created_at);
    `,
  },
  {
    version: 4,
    name: 'project maintenance window',
    sql: `
      ALTER TABLE projects ADD COLUMN maintenance_mode TEXT NOT NULL DEFAULT 'long_term';
      ALTER TABLE projects ADD COLUMN maintenance_start_date TEXT;
      ALTER TABLE projects ADD COLUMN maintenance_end_date TEXT;
      ALTER TABLE projects ADD COLUMN maintenance_note TEXT NOT NULL DEFAULT '';
    `,
  },
  {
    version: 5,
    name: 'operations countdown reminders',
    sql: `
      CREATE TABLE ops_reminders (
        id TEXT PRIMARY KEY,
        project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
        title TEXT NOT NULL,
        category TEXT NOT NULL DEFAULT 'certificate',
        due_date TEXT NOT NULL,
        notes TEXT NOT NULL DEFAULT '',
        status TEXT NOT NULL DEFAULT 'active',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        completed_at TEXT
      );
      CREATE INDEX idx_ops_reminders_project ON ops_reminders(project_id, status, due_date);
    `,
  },
  {
    version: 6,
    name: 'project chat thread',
    sql: `
      CREATE TABLE chat_messages (
        id TEXT PRIMARY KEY,
        project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
        author TEXT NOT NULL,
        content TEXT NOT NULL DEFAULT '',
        questions TEXT NOT NULL DEFAULT '[]',
        run_id TEXT,
        created_at TEXT NOT NULL
      );
      CREATE INDEX idx_chat_messages_project ON chat_messages(project_id, created_at);
    `,
  },
  {
    version: 7,
    name: 'project preview command',
    sql: `
      ALTER TABLE projects ADD COLUMN preview_command TEXT NOT NULL DEFAULT '';
      ALTER TABLE projects ADD COLUMN preview_port INTEGER;
    `,
  },
];

export function migrate() {
  const database = db();
  const current = (database.prepare('PRAGMA user_version').get() as { user_version: number })
    .user_version;
  for (const migration of migrations) {
    if (migration.version <= current) continue;
    database.exec('BEGIN');
    try {
      database.exec(migration.sql);
      database.exec(`PRAGMA user_version = ${migration.version}`);
      database.exec('COMMIT');
      console.log(`[db] migrated ${migration.version}: ${migration.name}`);
    } catch (error) {
      database.exec('ROLLBACK');
      throw error;
    }
  }
}
