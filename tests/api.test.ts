import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const dataDir = path.join(os.tmpdir(), 'fpe-test-' + Date.now());
process.env.FPE_DATA_DIR = dataDir;

const { app } = await import('../src/server/http/app');
const { migrate } = await import('../src/server/db/migrations');
const { closeDb } = await import('../src/server/db/client');
const { waitForQueueIdle } = await import('../src/server/workflow/queue');
const { setStagePhase } = await import('../src/server/db/repositories/projects');

function request(pathname: string, init: RequestInit = {}, role = 'admin') {
  const headers = new Headers(init.headers);
  headers.set('x-fpe-role', role);
  return app.request(pathname, { ...init, headers });
}

async function json<T>(pathname: string, init: RequestInit = {}, role = 'admin'): Promise<T> {
  const response = await request(pathname, init, role);
  const body = (await response.json()) as T;
  if (!response.ok) throw new Error(JSON.stringify(body));
  return body;
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function createProject(name: string) {
  return json<{ id: string; workspacePath: string }>('/api/projects', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      name,
      client: 'Test Co',
      description: 'A test project with a clear core workflow.',
      techStack: 'Node.js',
      testCommand: 'npm test',
    }),
  });
}

async function waitFor<T>(fn: () => Promise<T>, predicate: (value: T) => boolean, timeout = 15_000) {
  const started = Date.now();
  while (Date.now() - started < timeout) {
    const value = await fn();
    if (predicate(value)) return value;
    await sleep(250);
  }
  throw new Error('timeout');
}

interface Detail {
  project: {
    id: string;
    stages: Record<string, { phase: string }>;
    maintenanceMode: string;
    maintenanceEndDate: string | null;
    maintenanceStatus: string;
    maintenanceDaysLeft: number | null;
  };
  artifacts: Array<{ kind: string; status: string }>;
  opsReminders: Array<{ id: string; title: string; status: string; daysLeft: number }>;
  modelRoutes: Record<string, { source: string; model: string; hasApiKey: boolean }>;
  opsAssets: Array<{ id: string; kind: string; isSecret: boolean; valuePreview: string }>;
  opsRuns: Array<{ id: string; status: string; output: string }>;
}

beforeAll(() => {
  fs.mkdirSync(dataDir, { recursive: true });
  migrate();
});

afterAll(async () => {
  await waitForQueueIdle();
  closeDb();
  // A killed preview process can still hold its workspace on Windows for a moment.
  for (let attempt = 0; attempt < 12; attempt += 1) {
    try {
      fs.rmSync(dataDir, { recursive: true, force: true });
      return;
    } catch {
      await sleep(200);
    }
  }
});

describe('FPE API', () => {
  it('reports health and bootstrap metadata', async () => {
    const health = await json<{ ok: boolean }>('/api/health');
    expect(health.ok).toBe(true);
    const bootstrap = await json<{ roles: string[]; modelRoles: string[] }>('/api/bootstrap');
    expect(bootstrap.roles).toContain('admin');
    expect(bootstrap.modelRoles).toContain('m1_requirement_author');
  });

  it('creates a project with initialized stages', async () => {
    const project = await createProject('API Test Project');
    const detail = await json<Detail>('/api/projects/' + project.id);
    expect(detail.project.stages.requirements?.phase).toBe('collecting');
    expect(detail.project.stages.development?.phase).toBe('locked');
    expect(detail.modelRoutes.coder?.source).toBe('global');
  });

  it('enforces role gates while giving admin full access', async () => {
    const project = await createProject('Role Gate Project');
    const denied = await request(
      '/api/projects/' + project.id + '/requirements/generate',
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ feedback: '' }),
      },
      'dev',
    );
    expect(denied.status).toBe(403);
    const allowed = await request(
      '/api/projects/' + project.id + '/requirements/generate',
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ feedback: '' }),
      },
      'admin',
    );
    expect(allowed.status).toBe(200);
  });

  it('runs requirements M1 -> M2 and unlocks development after PM approval', async () => {
    const project = await createProject('Requirements Flow');
    await request(
      '/api/projects/' + project.id + '/requirements/generate',
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ feedback: 'Please be concise.' }),
      },
      'admin',
    );
    const detail = await waitFor(
      () => json<Detail>('/api/projects/' + project.id),
      (value) => value.project.stages.requirements?.phase === 'in_review',
    );
    expect(detail.artifacts.some((artifact) => artifact.kind === 'requirements_spec')).toBe(true);
    expect(detail.artifacts.some((artifact) => artifact.kind === 'requirements_review')).toBe(true);
    expect(detail.artifacts.some((artifact) => artifact.kind === 'requirements_prd')).toBe(true);

    await request(
      '/api/projects/' + project.id + '/requirements/review',
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ decision: 'approved', feedback: 'Looks testable.' }),
      },
      'admin',
    );
    const approved = await json<Detail>('/api/projects/' + project.id);
    expect(approved.project.stages.requirements?.phase).toBe('approved');
    expect(approved.project.stages.development?.phase).toBe('ready');

    const baseline = await request('/api/projects/' + project.id + '/requirements.md');
    expect(baseline.status).toBe(200);
    expect(await baseline.text()).toContain('Requirements Flow');
  });

  it('updates project settings such as the health check URL', async () => {
    const project = await createProject('Settings Project');
    const updated = await json<{ healthUrl: string; testCommand: string }>('/api/projects/' + project.id, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ healthUrl: 'http://127.0.0.1:3000/health', testCommand: 'node --test' }),
    });
    expect(updated.healthUrl).toBe('http://127.0.0.1:3000/health');
    expect(updated.testCommand).toBe('node --test');
  });

  it('lets only the super admin delete a project and its workspace', async () => {
    const project = await createProject('Delete Me');
    const projectDir = path.dirname(project.workspacePath);
    fs.mkdirSync(path.join(project.workspacePath, 'src'), { recursive: true });
    fs.writeFileSync(path.join(project.workspacePath, 'src', 'index.ts'), 'export const x = 1;');
    expect(fs.existsSync(project.workspacePath)).toBe(true);

    const denied = await request('/api/projects/' + project.id, { method: 'DELETE' }, 'pm');
    expect(denied.status).toBe(403);

    const deleted = await request('/api/projects/' + project.id, { method: 'DELETE' }, 'admin');
    expect(deleted.status).toBe(200);
    const payload = (await deleted.json()) as { deleted: boolean; filesDeleted: boolean };
    expect(payload.deleted).toBe(true);
    expect(payload.filesDeleted).toBe(true);

    const gone = await request('/api/projects/' + project.id);
    expect(gone.status).toBe(404);
    expect(fs.existsSync(projectDir)).toBe(false);
  });

  it('rejects workspace path traversal', async () => {
    const project = await createProject('Path Safety');
    const response = await request(
      '/api/projects/' + project.id + '/workspace/file',
      {
        method: 'PUT',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ path: '../escape.txt', content: 'nope' }),
      },
      'admin',
    );
    expect(response.status).toBe(400);
  });

  it('stores encrypted ops assets and drives advice plus automation', async () => {
    const project = await createProject('Ops Vault');
    setStagePhase(project.id, 'operations', 'active', 'test operations');

    const configResponse = await json<{ asset: { id: string; valuePreview: string; isSecret: boolean } }>(
      '/api/projects/' + project.id + '/operations/assets/config',
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          name: 'Azure test secret',
          category: 'azure',
          environment: 'production',
          envName: 'FPE_TEST_VALUE',
          value: 'super-secret-value',
          isSecret: true,
          notes: 'test only',
        }),
      },
    );
    expect(configResponse.asset.isSecret).toBe(true);
    expect(configResponse.asset.valuePreview).not.toContain('super-secret-value');

    const detail = await json<Detail>('/api/projects/' + project.id);
    expect(JSON.stringify(detail.opsAssets)).not.toContain('super-secret-value');

    const revealed = await json<{ value: string }>(
      '/api/projects/' + project.id + '/operations/assets/' + configResponse.asset.id + '/reveal',
    );
    expect(revealed.value).toBe('super-secret-value');

    const form = new FormData();
    form.append('file', new File(['<publishData>test</publishData>'], 'publishsettings.xml', { type: 'text/xml' }));
    form.append('name', 'Azure publish settings');
    form.append('category', 'azure');
    form.append('environment', 'production');
    form.append('isSecret', 'true');
    form.append('notes', 'test publish profile');
    const documentResponse = await json<{ asset: { id: string; kind: string; isSecret: boolean } }>(
      '/api/projects/' + project.id + '/operations/assets/document',
      { method: 'POST', body: form },
    );
    expect(documentResponse.asset.kind).toBe('document');
    expect(documentResponse.asset.isSecret).toBe(true);

    const download = await request(
      '/api/projects/' + project.id + '/operations/assets/' + documentResponse.asset.id + '/download',
    );
    expect(download.status).toBe(200);
    expect(await download.text()).toContain('publishData');

    await request(
      '/api/projects/' + project.id + '/operations/advice',
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          question: '如何使用 Azure publish settings 做一次安全发布？',
          allowSecrets: false,
        }),
      },
    );
    const withAdvice = await waitFor(
      () => json<Detail>('/api/projects/' + project.id),
      (value) => value.artifacts.some((artifact) => artifact.kind === 'ops_advice'),
    );
    expect(withAdvice.artifacts.some((artifact) => artifact.kind === 'ops_advice')).toBe(true);

    const automation = await json<{ run: { id: string } }>(
      '/api/projects/' + project.id + '/operations/automate',
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          command: 'node -e "console.log(process.env.FPE_TEST_VALUE)"',
          configIds: [configResponse.asset.id],
        }),
      },
    );
    const withRun = await waitFor(
      () => json<Detail>('/api/projects/' + project.id),
      (value) => value.opsRuns.some((run) => run.id === automation.run.id && run.status !== 'running'),
    );
    const run = withRun.opsRuns.find((item) => item.id === automation.run.id);
    expect(run?.status).toBe('passed');
  });

  it('manages maintenance windows and countdown reminders', async () => {
    const project = await createProject('Maintenance Window');
    setStagePhase(project.id, 'operations', 'ready', 'test maintenance');
    const future = new Date(Date.now() + 30 * 86_400_000).toISOString().slice(0, 10);

    const updated = await json<{ project: Detail['project'] }>(
      '/api/projects/' + project.id + '/maintenance',
      {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ mode: 'until', endDate: future, note: 'contract window' }),
      },
    );
    expect(updated.project.maintenanceMode).toBe('until');
    expect(updated.project.maintenanceEndDate).toBe(future);
    expect(updated.project.maintenanceStatus).toBe('active');

    const reminder = await json<{ reminder: { id: string } }>(
      '/api/projects/' + project.id + '/operations/reminders',
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          title: 'TLS certificate expiry',
          category: 'certificate',
          dueDate: future,
          notes: 'renew before expiry',
        }),
      },
    );
    const withReminder = await json<Detail>('/api/projects/' + project.id);
    expect(withReminder.opsReminders.length).toBe(1);
    expect(withReminder.opsReminders[0]?.status).toBe('active');

    const completed = await request(
      '/api/projects/' + project.id + '/operations/reminders/' + reminder.reminder.id,
      {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ done: true }),
      },
    );
    expect(completed.status).toBe(200);

    const expired = await json<{ project: Detail['project'] }>(
      '/api/projects/' + project.id + '/maintenance',
      {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ mode: 'until', endDate: '2000-01-01', note: 'ended' }),
      },
    );
    expect(expired.project.maintenanceStatus).toBe('expired');

    const blocked = await request(
      '/api/projects/' + project.id + '/operations/requests',
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ title: 'Blocked request', description: 'should be blocked', priority: 'low' }),
      },
    );
    expect(blocked.status).toBe(409);
  });

  it('stores per-project model overrides and can restore inheritance', async () => {
    const project = await createProject('Model Override');
    const updated = await json<{ modelSettings: { modelRoutes: Detail['modelRoutes'] } }>(
      '/api/projects/' + project.id + '/settings/models',
      {
        method: 'PUT',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          modelRoutes: {
            coder: {
              inherit: false,
              provider: 'mock',
              model: 'project-coder',
              baseUrl: '',
              temperature: 0.1,
            },
          },
        }),
      },
    );
    expect(updated.modelSettings.modelRoutes.coder?.source).toBe('project');
    expect(updated.modelSettings.modelRoutes.coder?.model).toBe('project-coder');

    const restored = await json<{ modelSettings: { modelRoutes: Detail['modelRoutes'] } }>(
      '/api/projects/' + project.id + '/settings/models',
      {
        method: 'PUT',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          modelRoutes: {
            coder: { inherit: true, provider: 'mock', model: '', baseUrl: '', temperature: 0.2 },
          },
        }),
      },
    );
    expect(restored.modelSettings.modelRoutes.coder?.source).toBe('global');
  });
});

describe('project chat', () => {
  interface ChatThreadBody {
    messages: Array<{ id: string; author: string; content: string; questions: Array<{ id: string; text: string }> }>;
    pendingRun: { id: string } | null;
    canPromote: boolean;
  }

  const postJson = (pathname: string, body: unknown, role = 'admin') =>
    json<Record<string, unknown>>(pathname, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    }, role);

  it('asks back before proposing and feeds the answer into requirements', async () => {
    const project = await createProject('Chat flow');

    const empty = await json<ChatThreadBody>('/api/projects/' + project.id + '/chat');
    expect(empty.messages).toHaveLength(0);
    expect(empty.canPromote).toBe(true);

    await postJson('/api/projects/' + project.id + '/chat', {
      message: '我想加一个工单状态页，但不确定权限怎么分。',
    });

    const asked = await waitFor(
      () => json<ChatThreadBody>('/api/projects/' + project.id + '/chat'),
      (value) => value.messages.some((message) => message.author === 'assistant'),
    );
    const firstReply = asked.messages.find((message) => message.author === 'assistant');
    expect(firstReply?.questions.length).toBeGreaterThan(0);
    expect(asked.messages.find((message) => message.author === 'user')?.content).toContain('工单状态页');

    await postJson('/api/projects/' + project.id + '/chat', {
      message: '关于「这个功能主要给谁用？」：外部客户',
    });

    const answered = await waitFor(
      () => json<ChatThreadBody>('/api/projects/' + project.id + '/chat'),
      (value) => value.messages.filter((message) => message.author === 'assistant').length === 2,
    );
    const lastReply = answered.messages.at(-1);
    expect(lastReply?.author).toBe('assistant');
    expect(lastReply?.questions).toHaveLength(0);
    expect(lastReply?.content.length).toBeGreaterThan(20);

    const promoted = await postJson('/api/projects/' + project.id + '/chat/promote', {});
    expect(String(promoted.runId ?? '')).not.toBe('');

    const detail = await waitFor(
      () => json<Detail>('/api/projects/' + project.id),
      (value) => value.artifacts.some((artifact) => artifact.kind === 'requirements_spec'),
    );
    expect(detail.artifacts.map((artifact) => artifact.kind)).toContain('requirements_spec');
  }, 40_000);

  it('rejects an empty message and a promote without permission', async () => {
    const project = await createProject('Chat guards');
    const blank = await request('/api/projects/' + project.id + '/chat', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ message: '   ' }),
    });
    expect(blank.status).toBe(400);

    const denied = await request('/api/projects/' + project.id + '/chat/promote', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({}),
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
    } as RequestInit, 'tester');
    expect(denied.status).toBe(403);
  }, 20_000);
});

describe('local preview', () => {
  interface PreviewBody {
    state: string;
    configured: boolean;
    port: number | null;
    url: string | null;
    error: string | null;
    logs: string[];
  }

  it('reports idle, refuses without configuration, and only lets DEV start it', async () => {
    const project = await createProject('Preview guard');

    const idle = await json<PreviewBody>('/api/projects/' + project.id + '/preview');
    expect(idle.state).toBe('idle');
    expect(idle.configured).toBe(false);
    expect(idle.url).toBeNull();

    const denied = await request(
      '/api/projects/' + project.id + '/preview/start',
      { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' },
      'tester',
    );
    expect(denied.status).toBe(403);

    const missing = await request('/api/projects/' + project.id + '/preview/start', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{}',
    });
    expect(missing.status).toBe(400);
  }, 20_000);

  it('starts the configured command, waits for the port and stops it', async () => {
    const project = await createProject('Preview run');
    const port = 41000 + (Date.now() % 3000);
    fs.writeFileSync(
      path.join(project.workspacePath, 'preview.cjs'),
      [
        "const http = require('node:http');",
        'http',
        "  .createServer((request, response) => {",
        "    response.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });",
        "    response.end('<h1>preview ok</h1>');",
        '  })',
        '  .listen(' + port + ", '127.0.0.1');",
      ].join('\n'),
    );

    await json('/api/projects/' + project.id, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ previewCommand: 'node preview.cjs', previewPort: port }),
    });

    const starting = await json<PreviewBody>('/api/projects/' + project.id + '/preview/start', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{}',
    });
    expect(['starting', 'running']).toContain(starting.state);
    expect(starting.url).toBe('http://127.0.0.1:' + port);

    const running = await waitFor(
      () => json<PreviewBody>('/api/projects/' + project.id + '/preview'),
      (value) => value.state === 'running' || value.state === 'failed',
      30_000,
    );
    expect(running.state).toBe('running');

    const response = await fetch('http://127.0.0.1:' + port + '/');
    expect(await response.text()).toContain('preview ok');

    const stopped = await json<PreviewBody>('/api/projects/' + project.id + '/preview/stop', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{}',
    });
    expect(stopped.state).toBe('stopped');
  }, 60_000);
});
