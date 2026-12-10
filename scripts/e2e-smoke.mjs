import assert from 'node:assert/strict';

const BASE = process.env.FPE_BASE_URL || 'http://127.0.0.1:8787';
const ROLE = 'admin';

async function api(path, options = {}) {
  const headers = { 'x-fpe-role': ROLE };
  let body;
  if (options.form) {
    body = options.form;
  } else if (options.body !== undefined) {
    headers['content-type'] = 'application/json';
    body = JSON.stringify(options.body);
  }
  const response = await fetch(BASE + '/api' + path, {
    method: options.method || (body ? 'POST' : 'GET'),
    headers,
    body,
  });
  const text = await response.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }
  if (!response.ok) {
    throw new Error('HTTP ' + response.status + ' ' + path + ': ' + (data?.error?.message || text));
  }
  return data;
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function poll(projectId, predicate, label, timeoutMs = 90_000) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    const detail = await api('/projects/' + projectId);
    if (predicate(detail)) return detail;
    await sleep(700);
  }
  const detail = await api('/projects/' + projectId);
  throw new Error('Timeout waiting for ' + label + '; phases=' + JSON.stringify({
    requirements: detail.project.stages.requirements.phase,
    development: detail.project.stages.development.phase,
    testing: detail.project.stages.testing.phase,
    deployment: detail.project.stages.deployment.phase,
    operations: detail.project.stages.operations.phase,
    runs: detail.runs.slice(0, 4).map((run) => ({ step: run.step, status: run.status, error: run.error })),
  }));
}

function step(message) {
  console.log('\n▸ ' + message);
}

async function main() {
  step('health');
  const health = await api('/health');
  assert.equal(health.ok, true);

  step('create project');
  const suffix = Date.now().toString(36);
  const project = await api('/projects', {
    method: 'POST',
    body: {
      name: '客户服务门户 · E2E ' + suffix,
      client: 'Acme 客服中心',
      description:
        '为客服团队提供一个可提交、查询和流转客户问题的轻量门户，要求可访问、可测试、可部署。',
      techStack: 'Node.js, TypeScript, 原生 Web',
      testCommand: 'npm test',
      deployCommand: '',
      healthUrl: '',
    },
  });
  const projectId = project.id;
  console.log('  project', projectId);

  step('upload customer brief');
  const form = new FormData();
  const brief = [
    '# 客户访谈纪要',
    '',
    '- 客服每天处理约 200 条客户问题，当前靠表格和聊天记录。',
    '- 需要提交、查询、推进状态；状态只有待处理、处理中、完成。',
    '- 管理员需要维护问题类别。',
    '- 首版不需要附件与导出，但未来可能增加。',
    '- 希望手机和电脑都能用，页面要快。',
  ].join('\n');
  form.append('file', new File([brief], 'customer-brief.md', { type: 'text/markdown' }));
  const uploaded = await api('/projects/' + projectId + '/documents', { form });
  assert.equal(uploaded.documents.length, 1);
  assert.ok(uploaded.documents[0].textLength > 50);

  step('requirements M1 -> M2 -> PRD');
  await api('/projects/' + projectId + '/requirements/generate', { body: { feedback: '' } });
  let detail = await poll(
    projectId,
    (value) => value.project.stages.requirements.phase === 'in_review',
    'requirements review',
  );
  assert.ok(detail.artifacts.some((artifact) => artifact.kind === 'requirements_prd'));
  assert.ok(detail.artifacts.some((artifact) => artifact.kind === 'requirements_review'));

  step('PM approves requirements and triggers test cases');
  await api('/projects/' + projectId + '/requirements/review', {
    body: { decision: 'approved', feedback: '范围清楚，验收标准可测，同意进入开发。' },
  });
  detail = await poll(
    projectId,
    (value) => value.project.stages.testing.phase === 'cases_review',
    'test cases review',
  );
  assert.equal(detail.project.stages.development.phase, 'ready');

  const baselineResponse = await fetch(BASE + '/api/projects/' + projectId + '/requirements.md', {
    headers: { 'x-fpe-role': ROLE },
  });
  assert.equal(baselineResponse.status, 200);
  assert.match(await baselineResponse.text(), /需求文档/);

  step('QA approves test cases');
  await api('/projects/' + projectId + '/testing/cases/review', {
    body: { decision: 'approved', feedback: '覆盖 P0 主流程，允许执行。' },
  });

  step('development plan');
  await api('/projects/' + projectId + '/development/plan', { body: { feedback: '' } });
  detail = await poll(
    projectId,
    (value) => value.project.stages.development.phase === 'plan_review',
    'development plan review',
  );
  const plan = detail.artifacts.find((artifact) => artifact.kind === 'development_plan');
  assert.ok(plan);

  step('DEV approves plan');
  await api('/projects/' + projectId + '/development/plan/review', {
    body: { decision: 'approved', feedback: '按纵向切片实现，同意。' },
  });

  step('code generation + completion audit');
  await api('/projects/' + projectId + '/development/generate', { body: { notes: '' } });
  detail = await poll(
    projectId,
    (value) => value.project.stages.development.phase === 'code_review',
    'code review',
  );
  assert.ok(detail.artifacts.some((artifact) => artifact.kind === 'completion_audit'));

  step('DEV submits to testing');
  await api('/projects/' + projectId + '/development/submit', {
    body: { feedback: 'DEV 验收通过，提交测试。' },
  });
  detail = await poll(
    projectId,
    (value) => value.project.stages.testing.phase === 'passed',
    'test pass',
    120_000,
  );
  assert.ok(detail.testRuns.some((testRun) => testRun.status === 'passed'));

  step('deployment plan');
  await api('/projects/' + projectId + '/deployment/plan', { body: {} });
  detail = await poll(
    projectId,
    (value) => value.project.stages.deployment.phase === 'plan_review',
    'deployment plan review',
  );
  assert.ok(detail.artifacts.some((artifact) => artifact.kind === 'deployment_plan'));

  step('DEP approves and executes manual deployment');
  await api('/projects/' + projectId + '/deployment/plan/review', {
    body: { decision: 'approved', feedback: '计划完整，先做手动部署演练。' },
  });
  await api('/projects/' + projectId + '/deployment/execute', { body: {} });
  await poll(
    projectId,
    (value) => value.project.stages.deployment.phase === 'verifying',
    'deployment verifying',
  );
  const verified = await api('/projects/' + projectId + '/deployment/verify', {
    body: { manual: true, note: '已在本地启动服务并验证首页与 /health。' },
  });
  assert.equal(verified.verified, true);
  detail = await api('/projects/' + projectId);
  assert.equal(detail.project.stages.deployment.phase, 'done');
  assert.equal(detail.project.stages.operations.phase, 'ready');

  step('retrospective -> knowledge base');
  await api('/projects/' + projectId + '/retro', { body: {} });
  await poll(
    projectId,
    (value) => value.lessons.length > 0,
    'retro lesson',
  );
  const knowledge = await api('/knowledge');
  assert.ok(knowledge.lessons.some((lesson) => lesson.projectId === projectId));

  step('operations request -> plan -> approve -> task');
  const ops = await api('/projects/' + projectId + '/operations/requests', {
    body: {
      title: '上线首周稳定性巡检',
      description: '检查健康端点、日志、进程与备份，输出首周风险清单。',
      priority: 'high',
    },
  });
  await api('/projects/' + projectId + '/operations/requests/' + ops.request.id + '/plan', { body: {} });
  detail = await poll(
    projectId,
    (value) => value.project.stages.operations.phase === 'plan_review',
    'ops plan review',
  );
  const opsRequest = detail.opsRequests.find((request) => request.id === ops.request.id);
  assert.ok(opsRequest.tasks.length >= 3);
  await api('/projects/' + projectId + '/operations/requests/' + ops.request.id + '/review', {
    body: { decision: 'approved', feedback: '按计划执行。' },
  });
  await api(
    '/projects/' + projectId + '/operations/requests/' + ops.request.id + '/tasks/' + opsRequest.tasks[0].id,
    { method: 'PATCH', body: { done: true } },
  );

  step('manual test failure creates a defect');
  const manualFail = await api('/projects/' + projectId + '/testing/manual-fail', {
    body: { reason: '人工验证发现状态回退后列表未刷新。', severity: 'high' },
  });
  assert.equal(manualFail.defect.source, 'manual');
  detail = await api('/projects/' + projectId);
  assert.equal(detail.project.stages.testing.phase, 'failed');
  assert.equal(detail.project.stages.development.phase, 'changes_requested');

  step('per-project model override');
  const models = await api('/projects/' + projectId + '/settings/models');
  const current = models.modelSettings.modelRoutes;
  assert.equal(current.coder.source, 'global');
  await api('/projects/' + projectId + '/settings/models', {
    method: 'PUT',
    body: {
      modelRoutes: {
        coder: {
          inherit: false,
          provider: 'mock',
          model: 'project-coder-v1',
          baseUrl: '',
          temperature: 0.1,
        },
      },
    },
  });
  const overridden = await api('/projects/' + projectId + '/settings/models');
  assert.equal(overridden.modelSettings.modelRoutes.coder.source, 'project');
  assert.equal(overridden.modelSettings.modelRoutes.coder.model, 'project-coder-v1');
  await api('/projects/' + projectId + '/settings/models', {
    method: 'PUT',
    body: {
      modelRoutes: {
        coder: { inherit: true, provider: 'mock', model: '', baseUrl: '', temperature: 0.2 },
      },
    },
  });
  const restored = await api('/projects/' + projectId + '/settings/models');
  assert.equal(restored.modelSettings.modelRoutes.coder.source, 'global');

  step('change request invalidates downstream');
  const change = await api('/projects/' + projectId + '/change-requests', {
    body: {
      title: '增加 CSV 导出',
      description: '客户希望按当前筛选条件导出 CSV，首版只允许管理员导出。',
      priority: 'medium',
    },
  });
  await api('/projects/' + projectId + '/change-requests/' + change.change.id + '/analyze', { body: {} });
  detail = await poll(
    projectId,
    (value) => value.changeRequests.some((item) => item.id === change.change.id && item.status === 'in_review'),
    'change analysis',
  );
  await api('/projects/' + projectId + '/change-requests/' + change.change.id + '/review', {
    body: { decision: 'approved', feedback: '批准，进入下一迭代。' },
  });
  detail = await api('/projects/' + projectId);
  assert.equal(detail.project.stages.requirements.phase, 'changes_requested');
  assert.equal(detail.project.stages.development.phase, 'locked');
  assert.equal(detail.project.stages.testing.phase, 'locked');

  console.log('\nPASS  FPE end-to-end smoke test completed for project ' + projectId);
  console.log('Open: ' + BASE + '/projects/' + projectId);
}

main().catch((error) => {
  console.error('\nFAIL ', error.stack || error.message);
  process.exitCode = 1;
});
