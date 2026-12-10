import assert from 'node:assert/strict';

const BASE = process.env.FPE_BASE_URL || 'http://127.0.0.1:8787';
const ROLE = 'admin';

async function api(path, options = {}) {
  const headers = { 'x-fpe-role': ROLE };
  let body;
  if (options.form) body = options.form;
  else if (options.body !== undefined) {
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
    await sleep(600);
  }
  throw new Error('Timeout waiting for ' + label);
}

async function createProject(input) {
  return api('/projects', { method: 'POST', body: input });
}

async function upload(projectId, name, content) {
  const form = new FormData();
  form.append('file', new File([content], name, { type: 'text/markdown' }));
  return api('/projects/' + projectId + '/documents', { form });
}

async function seedDemo() {
  console.log('Checking ' + BASE + ' ...');
  const health = await api('/health');
  assert.equal(health.ok, true);

  console.log('Creating demo workspace: 客户服务门户');
  const project = await createProject({
    name: '客户服务门户',
    client: 'Acme 客服中心',
    description:
      '为客服团队提供可提交、查询和流转客户问题的轻量门户。首版要求可访问、可测试、可部署，并为后续迭代保留变更空间。',
    techStack: 'Node.js, TypeScript, 原生 Web',
    testCommand: 'npm test',
    deployCommand: '',
    deployUrl: 'http://127.0.0.1:3000',
    healthUrl: '',
  });
  const projectId = project.id;

  const brief = [
    '# 客户访谈纪要 · 客户服务门户',
    '',
    '## 背景',
    '客服团队每天处理约 200 条客户问题，目前依赖共享表格与聊天记录，状态经常不同步。',
    '',
    '## 首版必须',
    '- 客户问题可提交：标题、描述、类别、优先级。',
    '- 可按关键字、状态、类别查询，结果分页。',
    '- 状态只有：待处理、处理中、完成；非法跳转必须被拒绝。',
    '- 管理员可维护问题类别与首页文案。',
    '- 提供健康检查端点，部署后能自动验证。',
    '',
    '## 明确不做',
    '- 首版不做附件、CSV 导出、邮件通知。',
    '- 不做多租户与复杂权限矩阵。',
    '',
    '## 非功能',
    '- 手机与电脑都能用，首页 P95 < 800ms。',
    '- 输入校验、输出转义；不记录密钥。',
    '- 关键领域规则必须有自动化测试。',
  ].join('\n');
  await upload(projectId, '客户访谈纪要.md', brief);

  console.log('  requirements M1 -> M2 -> PM');
  await api('/projects/' + projectId + '/requirements/generate', { body: { feedback: '' } });
  await poll(projectId, (detail) => detail.project.stages.requirements.phase === 'in_review', 'requirements');
  await api('/projects/' + projectId + '/requirements/review', {
    body: { decision: 'approved', feedback: '范围清楚，验收标准可测，同意作为首版基线。' },
  });

  console.log('  test cases -> QA');
  await poll(projectId, (detail) => detail.project.stages.testing.phase === 'cases_review', 'test cases');
  await api('/projects/' + projectId + '/testing/cases/review', {
    body: { decision: 'approved', feedback: '覆盖 P0 主流程，允许执行。' },
  });

  console.log('  development plan -> DEV');
  await api('/projects/' + projectId + '/development/plan', { body: { feedback: '' } });
  await poll(projectId, (detail) => detail.project.stages.development.phase === 'plan_review', 'plan');
  await api('/projects/' + projectId + '/development/plan/review', {
    body: { decision: 'approved', feedback: '按纵向切片实现，保持领域逻辑集中。' },
  });

  console.log('  code -> audit -> DEV');
  await api('/projects/' + projectId + '/development/generate', { body: { notes: '' } });
  await poll(projectId, (detail) => detail.project.stages.development.phase === 'code_review', 'audit');
  await api('/projects/' + projectId + '/development/submit', {
    body: { feedback: 'DEV 验收通过，提交测试。' },
  });

  console.log('  tests');
  await poll(projectId, (detail) => detail.project.stages.testing.phase === 'passed', 'test pass', 120_000);

  console.log('  deployment');
  await api('/projects/' + projectId + '/deployment/plan', { body: {} });
  await poll(projectId, (detail) => detail.project.stages.deployment.phase === 'plan_review', 'deploy plan');
  await api('/projects/' + projectId + '/deployment/plan/review', {
    body: { decision: 'approved', feedback: '计划完整，允许执行。' },
  });
  await api('/projects/' + projectId + '/deployment/execute', { body: {} });
  await poll(projectId, (detail) => detail.project.stages.deployment.phase === 'verifying', 'deploying');
  await api('/projects/' + projectId + '/deployment/verify', {
    body: { manual: true, note: '本地启动服务，首页与 /health 已验证。' },
  });

  console.log('  retrospective -> knowledge');
  await api('/projects/' + projectId + '/retro', { body: {} });
  await poll(projectId, (detail) => detail.lessons.length > 0, 'retro');

  console.log('  maintenance window');
  await api('/projects/' + projectId + '/maintenance', {
    method: 'PATCH',
    body: { mode: 'until', endDate: '2027-12-31', note: '演示：合同维护至 2027-12-31。' },
  });
  await api('/projects/' + projectId + '/operations/reminders', {
    body: {
      title: '生产 TLS 证书到期',
      category: 'certificate',
      dueDate: '2027-02-15',
      notes: '到期前 30 天完成轮换，并更新反向代理配置。',
    },
  });
  await api('/projects/' + projectId + '/operations/reminders', {
    body: {
      title: '自定义域名续费',
      category: 'domain',
      dueDate: '2027-05-01',
      notes: '确认域名注册商自动续费已开启。',
    },
  });

  console.log('  operations assets');
  await api('/projects/' + projectId + '/operations/assets/config', {
    body: {
      name: 'Azure 生产订阅',
      category: 'azure',
      environment: 'production',
      envName: 'AZURE_SUBSCRIPTION_ID',
      value: '00000000-0000-0000-0000-000000000000',
      isSecret: true,
      notes: '演示值，请替换为真实订阅。',
    },
  });
  await api('/projects/' + projectId + '/operations/assets/config', {
    body: {
      name: 'Azure 生产资源组',
      category: 'azure',
      environment: 'production',
      envName: 'AZURE_RESOURCE_GROUP',
      value: 'fpe-demo-rg',
      isSecret: false,
      notes: '演示资源组。',
    },
  });
  const opsForm = new FormData();
  opsForm.append(
    'file',
    new File(
      ['<?xml version="1.0"?><publishData><publishProfile profileName="fpe-demo" publishMethod="MSDeploy" /></publishData>'],
      'azure-publishsettings.xml',
      { type: 'text/xml' },
    ),
  );
  opsForm.append('name', 'Azure 生产 publish settings');
  opsForm.append('category', 'azure');
  opsForm.append('environment', 'production');
  opsForm.append('isSecret', 'true');
  opsForm.append('notes', '演示发布配置文件，真实凭据请加密保存。');
  await api('/projects/' + projectId + '/operations/assets/document', { form: opsForm });

  console.log('  operations');
  const ops = await api('/projects/' + projectId + '/operations/requests', {
    body: {
      title: '上线首周稳定性巡检',
      description: '检查健康端点、错误日志、进程与备份，输出首周风险清单。',
      priority: 'high',
    },
  });
  await api('/projects/' + projectId + '/operations/requests/' + ops.request.id + '/plan', { body: {} });
  const opsDetail = await poll(
    projectId,
    (detail) => detail.project.stages.operations.phase === 'plan_review',
    'ops plan',
  );
  const request = opsDetail.opsRequests.find((item) => item.id === ops.request.id);
  await api('/projects/' + projectId + '/operations/requests/' + ops.request.id + '/review', {
    body: { decision: 'approved', feedback: '按计划执行，先做健康巡检。' },
  });
  console.log('  ops assistant');
  await api('/projects/' + projectId + '/operations/advice', {
    body: {
      question: '如何使用 Azure publish settings 做一次安全发布？给出验证与回滚。',
      allowSecrets: false,
    },
  });
  await poll(
    projectId,
    (detail) => detail.artifacts.some((artifact) => artifact.kind === 'ops_advice'),
    'ops advice',
  );
  console.log('  ops automation');
  await api('/projects/' + projectId + '/operations/automate', {
    body: { command: 'node -e "console.log(\'ops automation smoke\')"', configIds: [] },
  });
  await poll(
    projectId,
    (detail) => detail.opsRuns.some((run) => run.status === 'passed'),
    'ops automation',
  );
  if (request.tasks[0]) {
    await api(
      '/projects/' + projectId + '/operations/requests/' + ops.request.id + '/tasks/' + request.tasks[0].id,
      { method: 'PATCH', body: { done: true } },
    );
  }

  console.log('Creating second workspace: 品牌官网改版');
  const second = await createProject({
    name: '品牌官网改版',
    client: 'Northwind',
    description: '将品牌官网改造成可维护的内容站点，首版聚焦首页、产品页与联系表单。',
    techStack: 'Astro, TypeScript',
    testCommand: 'npm test',
  });
  await upload(
    second.id,
    '品牌改版需求.md',
    [
      '# 品牌官网改版',
      '',
      '- 首页需要新的品牌叙事与三个产品入口。',
      '- 产品页支持图文内容，编辑可维护。',
      '- 联系表单需要服务端校验与防重复提交。',
      '- 首版不做多语言与博客。',
    ].join('\n'),
  );

  console.log('');
  console.log('Seed complete.');
  console.log('Demo:   ' + BASE + '/projects/' + projectId);
  console.log('Second: ' + BASE + '/projects/' + second.id);
  console.log('Knowledge: ' + BASE + '/knowledge');
}

seedDemo().catch((error) => {
  console.error('Seed failed:', error.message);
  console.error('Start the app first: npm run dev (or npm run build && npm start).');
  process.exitCode = 1;
});
