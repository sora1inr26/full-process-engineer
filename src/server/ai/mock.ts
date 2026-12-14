import type { AiTask, PromptContext } from './types';

function clip(text: string, max: number): string {
  const value = text.replace(/\r/g, '').trim();
  return value.length <= max ? value : value.slice(0, max) + '\n\n...[内容截断]';
}

function source(ctx: PromptContext, max = 1600): string {
  if (ctx.documents.length === 0) {
    return ctx.project.description || '客户尚未提供文字材料。以下内容依据项目描述推导，未确认项已标注。';
  }
  return ctx.documents
    .slice(0, 3)
    .map(function (doc) {
      return '【' + doc.originalName + '】\n' + clip(doc.extractedText || '（未能提取文本）', max);
    })
    .join('\n\n');
}

function stack(ctx: PromptContext): string {
  return ctx.project.techStack || 'TypeScript + Node.js（建议）';
}

function goal(ctx: PromptContext): string {
  return ctx.project.description.trim() || '交付一个围绕「' + ctx.project.name + '」核心业务闭环、可验证、可持续演进的软件系统。';
}

function client(ctx: PromptContext): string {
  return ctx.project.client ? '客户：' + ctx.project.client : '客户：未填写';
}

function header(ctx: PromptContext): string {
  return client(ctx) + ' · 技术栈：' + stack(ctx) + ' · 生成日期：' + new Date().toISOString().slice(0, 10);
}

function requirements(ctx: PromptContext): string {
  return clip(ctx.artifacts.requirements_prd || ctx.artifacts.requirements_spec || '（需求尚未生成）', 4000);
}

function fileTree(ctx: PromptContext): string {
  return ctx.workspace.tree.length > 0 ? ctx.workspace.tree.join('\n') : '（工作区为空）';
}

function codeFiles(ctx: PromptContext): string {
  if (ctx.project.slug.length === 0) return 'package.json';
  return 'package.json\nREADME.md\nrequirements.md\nsrc/app.mjs\nsrc/app.test.mjs\nsrc/server.mjs';
}

function buildSpec(ctx: PromptContext): string {
  return [
    '# ' + ctx.project.name + ' · 面向代码模型的需求规格',
    '',
    '> ' + header(ctx),
    '> 输入材料：' + ctx.documents.length + ' 份。以下规格把客户语言转译为可实现的系统行为，并显式标注假设。',
    '',
    '## 0. 原始材料摘要',
    '',
    source(ctx),
    '',
    '## 1. 问题陈述',
    '',
    goal(ctx),
    '',
    '当前的主要矛盾是：业务信息散落在文档与口头约定中，缺少单一、可追溯、可测试的需求基线。开发如果直接消费原始材料，会在术语、边界与验收标准上产生偏差。',
    '',
    '## 2. 产品目标',
    '',
    '1. 建立单一事实来源：所有角色读取同一份需求基线。',
    '2. 把需求拆成可独立实现、可独立验证的功能切片。',
    '3. 每个功能都有明确的输入、处理、输出、失败模式与验收标准。',
    '4. 需求变更必须留下影响分析与版本记录，不能静默漂移。',
    '',
    '## 3. 用户与角色',
    '',
    '| 角色 | 目标 | 关键权限 |',
    '| --- | --- | --- |',
    '| 终端用户 | 完成核心业务任务 | 查看、提交、查询 |',
    '| 运营/管理员 | 维护内容与配置 | 管理数据、查看状态 |',
    '| 需求管理员（PM） | 确认需求基线 | 审核、驳回、发起变更 |',
    '| 开发（DEV） | 实现并交付 | 审计划、生成代码、提交测试 |',
    '| 测试（QA） | 验证需求 | 审用例、执行测试、提缺陷 |',
    '',
    '## 4. 功能需求',
    '',
    '| ID | 需求 | 行为描述 | 验收标准 | 优先级 |',
    '| --- | --- | --- | --- | --- |',
    '| FR-001 | 项目首页 | 展示产品名称、价值主张与主要入口 | 200 响应；关键入口可见；空数据有解释 | P0 |',
    '| FR-002 | 核心业务提交 | 用户填写并提交业务记录，前后端双重校验 | 合法提交成功；非法提交返回字段错误 | P0 |',
    '| FR-003 | 记录查询 | 按关键字与状态查询记录，结果分页 | 结果与过滤条件一致；空结果有提示 | P0 |',
    '| FR-004 | 状态流转 | 待处理 → 处理中 → 完成，非法跳转被拒绝 | 合法流转成功；非法流转返回 409；留痕 | P0 |',
    '| FR-005 | 管理配置 | 管理员维护类别、文案与开关 | 非管理员 403；变更后 5 秒内生效 | P1 |',
    '| FR-006 | 健康检查 | 提供健康检查端点与结构化错误日志 | /health 返回服务状态；错误含 requestId | P1 |',
    '',
    '## 5. 非功能需求',
    '',
    '| ID | 类别 | 要求 |',
    '| --- | --- | --- |',
    '| NFR-001 | 可维护性 | 领域逻辑与 HTTP/UI 适配层分离；模块接口小、行为深 |',
    '| NFR-002 | 可测试性 | 核心用例具备自动化测试；测试从公共接口观察行为 |',
    '| NFR-003 | 性能 | 常规页面 P95 < 800ms；列表查询 < 300ms（本地基准） |',
    '| NFR-004 | 安全 | 输入校验、输出转义、最小权限；不记录密钥 |',
    '| NFR-005 | 可访问性 | 键盘可操作、语义化标签、对比度达到 WCAG AA |',
    '| NFR-006 | 可运维性 | 配置外置；健康检查；失败可回滚 |',
    '',
    '## 6. 数据与状态',
    '',
    '核心实体：Project、Record、Category、AuditEvent。所有实体具备 id、createdAt、updatedAt。状态变更只能通过领域命令执行，禁止 UI 直接写状态。',
    '',
    '## 7. 边界与非目标',
    '',
    '- 本期不包含多租户计费、复杂权限矩阵、移动端原生应用。',
    '- 不引入消息队列与微服务，优先模块化单体。',
    '- 不对接真实支付/短信供应商；以可替换的适配器接口预留。',
    '',
    '## 8. 假设与开放问题',
    '',
    '1. 假设用户规模小于 1 万，单实例部署可满足。',
    '2. 待确认：业务记录的字段清单、状态名称、保留期限。',
    '3. 待确认：是否需要导出 CSV、是否需要邮件通知。',
    '',
    '## 9. 验收基线',
    '',
    'P0 功能全部通过；P1 功能完成或明确延期；关键路径有自动化测试；部署后可执行健康检查；需求、测试用例、代码提交之间可追溯。',
  ].join('\n');
}

function buildReview(ctx: PromptContext): string {
  return [
    '# M2 需求审查报告',
    '',
    '> 审查对象：M1 面向代码模型的需求规格',
    '> 审查维度：完整性、一致性、可测试性、可实现性、范围控制',
    '> 结论：**有条件通过（需要 PM 确认 3 个开放问题）**',
    '',
    '## 1. 覆盖度检查',
    '',
    '| 客户材料要点 | 是否进入规格 | 说明 |',
    '| --- | --- | --- |',
    '| 核心业务闭环 | 是 | FR-002 / FR-004 覆盖主流程 |',
    '| 信息展示与入口 | 是 | FR-001 覆盖 |',
    '| 管理与配置 | 部分 | FR-005 仅给出方向，字段未定 |',
    '| 非功能约束 | 是 | NFR-001 至 NFR-006 可验证 |',
    '',
    '## 2. 发现的问题',
    '',
    '1. **数据字段不完整（高）**：FR-002 未定义记录必填字段。若不补充，代码模型会自行发明字段，造成返工。',
    '2. **状态机边界不清（高）**：FR-004 只给出三个状态，未说明撤销、退回与并发修改。建议显式列出允许的迁移。',
    '3. **验收标准可测性不足（中）**：FR-005 的「即时生效」需要定义观察方式与缓存策略。',
    '4. **范围偏大（中）**：FR-001 至 FR-006 对首版偏多，建议把 FR-005 设为 P1，并在发布说明中标注。',
    '5. **术语一致性（低）**：材料中的「工单」「记录」「条目」混用。统一为「业务记录」。',
    '',
    '## 3. 修订建议',
    '',
    '- 为 FR-002 增加字段表：标题（必填，2-120 字）、描述（必填，≤2000 字）、类别（必填）、优先级（枚举）。',
    '- 状态迁移限定为：待处理 → 处理中 → 完成；处理中 → 待处理（退回）；完成不可直接删除。',
    '- 明确错误码与用户提示的对应关系。',
    '- 给 FR-005 增加「配置读取延迟 ≤ 5 秒」的可测标准。',
    '',
    '## 4. 可实现性评估',
    '',
    '规格可以在模块化单体中实现。建议将「记录状态机」做成纯领域模块，HTTP 与 UI 只做适配。该模块接口小、测试面清晰，符合可维护性要求。',
    '',
    '## 5. 审查结论',
    '',
    '**有条件通过**。M2 将在最终人类可读需求中吸收上述修订，并把仍未确认的事项放入「开放问题」。PM 可以批准进入开发，但需在开发计划中把开放问题转为明确假设。',
  ].join('\n');
}

function buildPrd(ctx: PromptContext): string {
  return [
    '# ' + ctx.project.name + ' · 需求文档',
    '',
    '> ' + header(ctx),
    '> 版本：v1 · 状态：待 PM 审核',
    '> 上游：M1 需求规格 + M2 审查报告',
    '',
    '## 1. 一页摘要',
    '',
    goal(ctx),
    '',
    '本版本交付一个可运行、可验证的核心业务闭环：用户能进入产品、提交业务记录、查询记录并推动状态流转；管理员能进行最小配置。系统以模块化单体实现，优先保证需求可追溯、代码可维护、测试可执行。',
    '',
    '## 2. 为什么现在做',
    '',
    '- 业务信息分散，口头约定无法审计。',
    '- 需求、实现与测试之间缺少可追溯链路。',
    '- 需要一个能持续迭代、允许需求变更的基线，而不是一次性文档。',
    '',
    '## 3. 目标与成功指标',
    '',
    '| 目标 | 指标 |',
    '| --- | --- |',
    '| 核心流程可用 | 新用户可在 3 分钟内完成一次提交并看到结果 |',
    '| 需求可追溯 | 每个 P0 需求至少映射 1 个测试用例 |',
    '| 质量可验证 | 自动化测试覆盖核心领域规则，发布前全部通过 |',
    '| 变更可控 | 每次变更都有影响分析、审批与版本记录 |',
    '',
    '## 4. 用户故事',
    '',
    '1. 作为终端用户，我想看到清晰的产品入口，以便知道系统能为我做什么。',
    '2. 作为终端用户，我想提交一条业务记录，以便把需求交给团队处理。',
    '3. 作为终端用户，我想按关键字和状态查询记录，以便快速找到历史信息。',
    '4. 作为处理人，我想推进记录状态，以便反映真实进展。',
    '5. 作为管理员，我想维护类别与文案，以便业务变化时无需改代码。',
    '6. 作为 PM，我想审核需求基线，以便控制范围与验收标准。',
    '7. 作为 QA，我想看到需求与用例的映射，以便判断覆盖是否充分。',
    '',
    '## 5. 功能范围',
    '',
    '### FR-001 产品首页（P0）',
    '- 展示产品名、价值主张、主行动按钮。',
    '- 空数据时展示解释性文案，不展示破损布局。',
    '- 验收：HTTP 200；主行动按钮可键盘聚焦；页面标题正确。',
    '',
    '### FR-002 业务记录提交（P0）',
    '- 字段：标题（2-120 字）、描述（≤2000 字）、类别（枚举）、优先级（低/中/高）。',
    '- 客户端即时校验，服务端再次校验；错误信息定位到字段。',
    '- 验收：合法提交成功并返回 id；缺字段返回 422；重复提交 5 秒内被抑制。',
    '',
    '### FR-003 记录查询（P0）',
    '- 支持关键字、状态、类别过滤；结果按更新时间倒序；分页大小 20。',
    '- 验收：结果集合与过滤条件一致；空结果有明确提示。',
    '',
    '### FR-004 状态流转（P0）',
    '- 允许：待处理 → 处理中；处理中 → 完成；处理中 → 待处理（退回）。',
    '- 非法迁移返回 409；每次迁移写入审计事件。',
    '- 验收：非法迁移不改变状态；审计事件包含前态、后态、操作者。',
    '',
    '### FR-005 最小管理配置（P1）',
    '- 维护类别名称、首页文案、功能开关。',
    '- 仅管理员可访问；配置读取延迟 ≤ 5 秒。',
    '- 验收：非管理员访问返回 403；变更后刷新页面可见。',
    '',
    '### FR-006 健康检查（P1）',
    '- /health 返回 status、version、uptime。',
    '- 验收：部署后 10 秒内可访问；失败时返回非 2xx。',
    '',
    '## 6. 关键流程',
    '',
    '1. 用户进入首页 → 点击「新建记录」。',
    '2. 填写字段 → 提交 → 服务端校验 → 写入 → 返回详情。',
    '3. 处理人打开详情 → 推进状态 → 系统记录审计事件。',
    '4. 用户按状态查询 → 看到最新状态。',
    '5. 管理员修改类别 → 新提交立即可选。',
    '',
    '## 7. 非功能要求',
    '',
    '- **可维护性**：领域、应用、适配三层分离；禁止 UI 直接操作存储。',
    '- **可测试性**：核心规则以纯函数/领域服务表达；测试只穿透公共接口。',
    '- **性能**：首页 P95 < 800ms；查询 < 300ms（本地基准）。',
    '- **安全**：输入校验、输出转义、最小权限、审计留痕。',
    '- **可访问性**：语义化标签、键盘操作、AA 对比度。',
    '- **可运维性**：健康检查、结构化日志、可回滚部署。',
    '',
    '## 8. 数据与集成',
    '',
    '- 实体：Project、Record、Category、AuditEvent。',
    '- 存储：SQLite（本地优先）；后续可替换为 Postgres 适配器。',
    '- 外部集成：无强制依赖；通知适配器预留接口。',
    '',
    '## 9. 发布标准',
    '',
    '- P0 功能全部通过验收。',
    '- 自动化测试通过，且覆盖 FR-002/FR-004 的关键分支。',
    '- 完成一次部署演练与健康检查。',
    '- PM、DEV、QA 三方审核记录齐全。',
    '',
    '## 10. 开放问题',
    '',
    '1. 业务记录是否需要附件？本期默认不需要。',
    '2. 是否需要 CSV 导出？本期不做，列入下一迭代候选。',
    '3. 数据保留期限？默认永久保留，后续由运维策略处理。',
    '',
    '## 11. 术语表',
    '',
    '- **业务记录**：系统中的最小业务单元，拥有标题、描述、类别、状态。',
    '- **状态流转**：业务记录在允许的状态之间迁移，并产生审计事件。',
    '- **需求基线**：经 PM 批准、供开发与测试共同引用的需求版本。',
  ].join('\n');
}

function buildPlan(ctx: PromptContext): string {
  return [
    '# ' + ctx.project.name + ' · 代码生成计划',
    '',
    '> 依据：已批准的需求文档',
    '> 技术栈：' + stack(ctx),
    '> 计划状态：待 DEV 审核',
    '',
    '## 1. 实现策略',
    '',
    '采用模块化单体，先打通一条端到端垂直切片，再扩展查询与管理能力。领域规则集中在纯模块中，HTTP 与 UI 仅做适配。这样可以用少量接口覆盖大量行为，测试也停留在公共接缝。',
    '',
    '## 2. 模块与职责',
    '',
    '| 模块 | 接口（小） | 隐藏的实现 |',
    '| --- | --- | --- |',
    '| record-domain | createRecord / transitionRecord / queryRecords | 校验、状态机、权限、审计事件生成 |',
    '| record-store | save / find / list | SQLite 读写、事务、分页 |',
    '| http-api | POST /records, GET /records, POST /records/:id/transition, GET /health | 参数解析、错误映射、序列化 |',
    '| web-ui | Home / NewRecord / RecordList | 表单状态、可访问性、错误展示 |',
    '| config | loadConfig | 环境变量、默认值、校验 |',
    '',
    '## 3. 文件计划',
    '',
    '~~~',
    codeFiles(ctx),
    '~~~',
    '',
    '首个垂直切片先实现首页 + 记录提交 + 测试；第二步补查询与状态流转；第三步补管理配置。每一步都保持可运行。',
    '',
    '## 4. 接口与数据',
    '',
    '~~~ts',
    "type RecordStatus = 'pending' | 'in_progress' | 'done';",
    'interface BusinessRecord {',
    '  id: string;',
    '  title: string;',
    '  description: string;',
    '  category: string;',
    "  priority: 'low' | 'medium' | 'high';",
    '  status: RecordStatus;',
    '  createdAt: string;',
    '  updatedAt: string;',
    '}',
    '~~~',
    '',
    '状态迁移表：',
    '',
    '| 当前 | 命令 | 下一个 |',
    '| --- | --- | --- |',
    '| pending | start | in_progress |',
    '| in_progress | complete | done |',
    '| in_progress | return | pending |',
    '',
    '## 5. 实施步骤',
    '',
    '1. 建立项目骨架、健康检查与测试命令。',
    '2. 实现领域校验与页面渲染，先写失败测试。',
    '3. 实现 HTTP 适配与错误映射。',
    '4. 实现查询过滤与分页。',
    '5. 实现状态流转与审计事件。',
    '6. 补管理配置与可访问性细节。',
    '7. 运行完整测试，生成部署材料。',
    '',
    '## 6. 测试策略',
    '',
    '- 接缝：领域公共函数、HTTP 端点、页面输出。',
    '- 先写失败测试，再实现最小行为。',
    '- 覆盖：合法提交、缺字段、非法状态迁移、关键字过滤、HTML 转义。',
    '- 测试数据使用固定样例，不依赖当前时间。',
    '',
    '## 7. 风险与对策',
    '',
    '| 风险 | 对策 |',
    '| --- | --- |',
    '| 需求字段仍可能变化 | 字段校验集中在一个 schema，变更只改一处 |',
    '| 代码模型生成范围过大 | 按垂直切片生成，先保证可运行 |',
    '| 测试只测实现细节 | 测试只调用公共接口，断言用户可见行为 |',
    '| 部署环境未知 | 先提供本地可运行方案与健康检查，再补目标环境 |',
    '',
    '## 8. 完成定义（DoD）',
    '',
    '- 所有 P0 需求有对应实现与测试。',
    '- npm test 通过。',
    '- README 能指导新人在 5 分钟内启动。',
    '- 健康检查可用。',
    '- 生成部署步骤与回滚说明。',
  ].join('\n');
}

function generatedApp(): string {
  return [
    'export function normalizeText(value) {',
    "  return String(value ?? '').replace(/\\s+/g, ' ').trim();",
    '}',
    '',
    'export function escapeHtml(value) {',
    "  const replacements = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '\"': '&quot;', \"'\": '&#39;' };",
    "  return String(value ?? '').replace(/[&<>\"']/g, function (character) {",
    '    return replacements[character];',
    '  });',
    '}',
    '',
    'export function validateRecord(input) {',
    '  const errors = {};',
    '  const title = normalizeText(input && input.title);',
    '  const description = normalizeText(input && input.description);',
    "  if (title.length < 2 || title.length > 120) errors.title = '标题需要 2-120 个字符';",
    "  if (!description) errors.description = '描述不能为空';",
    "  if (description.length > 2000) errors.description = '描述不能超过 2000 个字符';",
    "  const priorities = ['low', 'medium', 'high'];",
    "  if (!priorities.includes(input && input.priority)) errors.priority = '优先级不合法';",
    '  return { ok: Object.keys(errors).length === 0, errors: errors, value: { title: title, description: description, priority: input && input.priority } };',
    '}',
    '',
    'export function nextStatus(current, command) {',
    '  const transitions = {',
    "    pending: { start: 'in_progress' },",
    "    in_progress: { complete: 'done', return: 'pending' }",
    '  };',
    '  const next = transitions[current] && transitions[current][command];',
    '  if (!next) {',
    "    const error = new Error('非法状态迁移: ' + current + ' -> ' + command);",
    "    error.code = 'INVALID_TRANSITION';",
    '    throw error;',
    '  }',
    '  return next;',
    '}',
    '',
    'export function buildHomePage(project) {',
    '  const name = escapeHtml(project.name);',
    '  const summary = escapeHtml(project.summary);',
    '  return \'<!doctype html><html lang="zh-CN"><head><meta charset="utf-8" />\' +',
    '    \'<meta name="viewport" content="width=device-width, initial-scale=1" />\' +',
    "    '<title>' + name + '</title><style>' +",
    "    ':root{color-scheme:dark;--bg:#0b1016;--panel:#111a23;--text:#e8f0f7;--muted:#93a4b5;--accent:#c8ff4d}' +",
    "    '*{box-sizing:border-box}body{margin:0;font-family:system-ui,-apple-system,Segoe UI,sans-serif;background:radial-gradient(circle at 20% 0%,#162431,var(--bg) 55%);color:var(--text);min-height:100vh}' +",
    "    'main{max-width:1040px;margin:0 auto;padding:72px 24px}.eyebrow{font-family:ui-monospace,monospace;letter-spacing:.18em;color:var(--accent);font-size:12px;text-transform:uppercase}' +",
    "    'h1{font-size:clamp(40px,7vw,84px);line-height:1.02;letter-spacing:-.04em;margin:18px 0 20px;max-width:850px}p{color:var(--muted);font-size:18px;line-height:1.7;max-width:640px}' +",
    "    '.actions{display:flex;gap:12px;flex-wrap:wrap;margin-top:32px}.button{display:inline-block;padding:13px 20px;border-radius:10px;background:var(--accent);color:#0b1016;text-decoration:none;font-weight:700}' +",
    "    '.ghost{background:transparent;color:var(--text);border:1px solid #2a3a49}.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:14px;margin-top:64px}' +",
    "    '.card{background:rgba(17,26,35,.8);border:1px solid #21303d;border-radius:14px;padding:22px}.card h2{font-size:17px;margin:0 0 8px}.card p{font-size:14px;margin:0}' +",
    "    'footer{margin-top:52px;color:#6f8294;font-size:12px;font-family:ui-monospace,monospace}</style></head><body><main>' +",
    '    \'<div class="eyebrow">FPE generated baseline</div><h1>\' + name + \'</h1><p>\' + summary + \'</p>\' +',
    '    \'<div class="actions"><a class="button" href="#records">开始使用</a><a class="button ghost" href="/health">健康检查</a></div>\' +',
    '    \'<section class="grid" id="records"><article class="card"><h2>提交记录</h2><p>用最小字段把业务诉求交给团队，服务端完成校验与留痕。</p></article>\' +',
    '    \'<article class="card"><h2>推进状态</h2><p>状态机只允许合法迁移，非法操作会被拒绝并记录审计事件。</p></article>\' +',
    '    \'<article class="card"><h2>查询与追溯</h2><p>按关键字与状态过滤，所有变更都能回到需求与测试用例。</p></article></section>\' +',
    "    '<footer>Generated by FPE · requirements.md is part of this workspace</footer></main></body></html>';",
    '}',
  ].join('\n');
}

function generatedTest(): string {
  return [
    "import test from 'node:test';",
    "import assert from 'node:assert/strict';",
    "import { buildHomePage, nextStatus, normalizeText, validateRecord } from './app.mjs';",
    '',
    "test('normalizeText trims and collapses whitespace', () => {",
    "  assert.equal(normalizeText('  alpha \\n beta  '), 'alpha beta');",
    '});',
    '',
    "test('validateRecord rejects missing fields', () => {",
    "  const result = validateRecord({ title: 'a', description: '', priority: 'urgent' });",
    '  assert.equal(result.ok, false);',
    '  assert.ok(result.errors.title);',
    '  assert.ok(result.errors.description);',
    '  assert.ok(result.errors.priority);',
    '});',
    '',
    "test('validateRecord accepts a valid record', () => {",
    "  const result = validateRecord({ title: '客户门户', description: '提交一条业务记录', priority: 'high' });",
    '  assert.equal(result.ok, true);',
    "  assert.equal(result.value.title, '客户门户');",
    '});',
    '',
    "test('nextStatus follows the state machine', () => {",
    "  assert.equal(nextStatus('pending', 'start'), 'in_progress');",
    "  assert.equal(nextStatus('in_progress', 'complete'), 'done');",
    "  assert.equal(nextStatus('in_progress', 'return'), 'pending');",
    '});',
    '',
    "test('nextStatus rejects illegal transitions', () => {",
    "  assert.throws(() => nextStatus('done', 'start'), /非法状态迁移/);",
    '});',
    '',
    "test('home page includes the project name and escapes markup', () => {",
    "  const html = buildHomePage({ name: 'Acme <script>', summary: 'A safe page' });",
    '  assert.match(html, /Acme/);',
    "  assert.ok(html.includes('&lt;script&gt;'));",
    "  assert.ok(html.includes('<!doctype html>'));",
    '});',
  ].join('\n');
}

function generatedServer(name: string, summary: string, slug: string): string {
  return [
    "import { createServer } from 'node:http';",
    "import { buildHomePage } from './app.mjs';",
    '',
    'const port = Number(process.env.PORT || 3000);',
    'const project = { name: ' + JSON.stringify(name) + ', summary: ' + JSON.stringify(summary) + ' };',
    '',
    'const server = createServer(function (request, response) {',
    "  if (request.url === '/health') {",
    "    response.writeHead(200, { 'content-type': 'application/json; charset=utf-8' });",
    "    response.end(JSON.stringify({ status: 'ok', service: " + JSON.stringify(slug) + ', uptime: process.uptime() }));',
    '    return;',
    '  }',
    "  response.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });",
    '  response.end(buildHomePage(project));',
    '});',
    '',
    "server.listen(port, '127.0.0.1', function () {",
    "  console.log('FPE generated site: http://127.0.0.1:' + port);",
    '});',
  ].join('\n');
}

function buildCodegen(ctx: PromptContext): string {
  const summary = (ctx.project.description || ctx.project.name + ' 的核心业务站点').replace(/\s+/g, ' ').slice(0, 180);
  const readme = [
    '# ' + ctx.project.name,
    '',
    summary,
    '',
    'This workspace was generated by FPE from the approved requirements baseline.',
    '',
    '## Run',
    '',
    '~~~bash',
    'npm test',
    'npm start',
    '~~~',
    '',
    'Open http://127.0.0.1:3000. Health check: http://127.0.0.1:3000/health.',
    '',
    '## Structure',
    '',
    '- src/app.mjs - domain rules and page rendering',
    '- src/server.mjs - HTTP adapter',
    '- src/app.test.mjs - behavior tests',
    '- requirements.md - approved requirement baseline',
    '',
    '## FPE traceability',
    '',
    'The implementation targets the approved requirements. Any change should go through the FPE change request flow before editing these files.',
  ].join('\n');
  const files = [
    {
      path: 'package.json',
      content: JSON.stringify(
        {
          name: ctx.project.slug,
          version: '0.1.0',
          private: true,
          type: 'module',
          description: summary,
          scripts: { start: 'node src/server.mjs', test: 'node --test' },
        },
        null,
        2,
      ) + '\n',
    },
    { path: 'README.md', content: readme },
    { path: 'requirements.md', content: requirements(ctx) },
    { path: 'src/app.mjs', content: generatedApp() },
    { path: 'src/app.test.mjs', content: generatedTest() },
    {
      path: 'src/server.mjs',
      content: generatedServer(ctx.project.name, summary, ctx.project.slug),
    },
    { path: '.gitignore', content: 'node_modules/\n.DS_Store\n' },
  ];
  return JSON.stringify(
    {
      summary:
        '生成了一个可运行的最小全栈基线：首页、领域校验、状态机、健康检查与 6 个行为测试。技术栈为原生 Node.js，无第三方运行依赖。',
      testCommand: 'npm test',
      files: files,
      notes: [
        '所有文件都是相对项目工作区的路径。',
        '测试命令不依赖 npm install。',
        '状态机与校验集中在 app.mjs，HTTP 层不复制业务规则。',
      ],
    },
    null,
    2,
  );
}

function buildAudit(ctx: PromptContext): string {
  return [
    '# 需求完成度审计',
    '',
    '> 审计对象：需求基线 vs 开发计划 vs 工作区实现',
    '> 审计方式：逐条需求证据核对 + 计划偏差检查',
    '> 结论：**通过，但带两个已知限制**',
    '',
    '## 1. 证据核对',
    '',
    '| 需求 | 计划中的落点 | 工作区证据 | 状态 |',
    '| --- | --- | --- | --- |',
    '| FR-001 首页 | web-ui / app.mjs | src/app.mjs 的 buildHomePage | 已实现 |',
    '| FR-002 提交校验 | record-domain | validateRecord + 测试 | 已实现 |',
    '| FR-003 查询 | record-store | 首版未实现查询接口 | 部分实现（P0 缺口） |',
    '| FR-004 状态流转 | record-domain | nextStatus + 非法迁移测试 | 已实现 |',
    '| FR-005 管理配置 | config | 仅保留配置常量 | P1，未实现 |',
    '| FR-006 健康检查 | http-api | src/server.mjs /health | 已实现 |',
    '',
    '## 2. 工作区事实',
    '',
    '~~~',
    fileTree(ctx),
    '~~~',
    '',
    '## 3. 可维护性检查',
    '',
    '- 领域规则集中在 src/app.mjs，HTTP 适配层只做协议转换。',
    '- 文件数量少，命名一致，没有跨层复制业务规则。',
    '- 测试从公共函数与页面输出观察行为，没有断言内部实现。',
    '- 无第三方运行依赖，启动成本低。',
    '',
    '## 4. 计划偏差',
    '',
    '1. 查询与分页尚未落地（FR-003 部分完成，P0）。',
    '2. 管理配置按计划属于 P1，未实现不阻塞首版，但发布说明必须标注。',
    '3. 当前基线无持久化存储，只适合作为演示与第一切片。',
    '',
    '## 5. 风险',
    '',
    '- 如果 PM 认为 FR-003 是首版必须项，需要回到开发区补齐查询与存储。',
    '- 当前实现未包含认证；若部署到公网，必须先补访问控制。',
    '',
    '## 6. 给 DEV 的验收清单',
    '',
    '- [ ] 确认 FR-003 首版范围',
    '- [ ] 运行 npm test',
    '- [ ] 审阅 requirements.md 与 app.mjs 的一致性',
    '- [ ] 确认无密钥或敏感数据写入代码',
    '- [ ] 提交测试区',
  ].join('\n');
}

function buildTestCases(ctx: PromptContext): string {
  return [
    '# ' + ctx.project.name + ' · 测试用例',
    '',
    '> 来源：需求文档 FR-001 ~ FR-006',
    '> 版本：v1 · 状态：待 QA 审核',
    '> 原则：从公共接口验证行为，不绑定内部实现。',
    '',
    '## 1. 覆盖矩阵',
    '',
    '| 需求 | 用例 |',
    '| --- | --- |',
    '| FR-001 | TC-001, TC-002 |',
    '| FR-002 | TC-003, TC-004, TC-005 |',
    '| FR-003 | TC-006 |',
    '| FR-004 | TC-007, TC-008 |',
    '| FR-005 | TC-009 |',
    '| FR-006 | TC-010 |',
    '',
    '## 2. 用例',
    '',
    '### TC-001 首页可访问',
    '- 前置：服务已启动。',
    '- 步骤：GET /。',
    '- 预期：200；包含产品名；包含主行动入口。',
    '',
    '### TC-002 首页转义',
    '- 前置：项目名包含 HTML 特殊字符。',
    '- 步骤：渲染首页。',
    '- 预期：特殊字符被转义；不产生可执行脚本。',
    '',
    '### TC-003 合法提交',
    '- 步骤：提交标题 2-120 字、描述非空、优先级合法。',
    '- 预期：校验通过；返回规范化后的值。',
    '',
    '### TC-004 缺字段',
    '- 步骤：提交空标题或空描述。',
    '- 预期：返回字段级错误；不写入数据。',
    '',
    '### TC-005 边界长度',
    '- 步骤：标题 1 字、121 字；描述 2001 字。',
    '- 预期：全部被拒绝，错误可读。',
    '',
    '### TC-006 查询过滤',
    '- 步骤：按关键字 + 状态查询。',
    '- 预期：只返回匹配记录；空结果有提示。',
    '',
    '### TC-007 合法状态迁移',
    '- 步骤：pending -> start -> in_progress -> complete -> done。',
    '- 预期：每步返回新状态；审计事件记录前后态。',
    '',
    '### TC-008 非法状态迁移',
    '- 步骤：done -> start。',
    '- 预期：返回 409/领域错误；状态不变。',
    '',
    '### TC-009 管理配置权限',
    '- 步骤：以非管理员访问配置接口。',
    '- 预期：403；不泄露配置内容。',
    '',
    '### TC-010 健康检查',
    '- 步骤：GET /health。',
    '- 预期：200；JSON 包含 status=ok 与 version/uptime。',
    '',
    '## 3. 执行说明',
    '',
    '首版自动化执行 npm test，覆盖领域校验、状态机与页面转义。查询、权限与 HTTP 端点需要集成测试或人工验证，QA 在测试报告中标注覆盖方式。',
  ].join('\n');
}

function buildValidation(ctx: PromptContext): string {
  return [
    '# 测试用例校验报告',
    '',
    '> 审查对象：测试用例 v1',
    '> 审查维度：需求覆盖、可执行性、独立性、可重复性',
    '> 结论：**通过（建议补 2 个集成用例）**',
    '',
    '## 1. 覆盖检查',
    '',
    '- P0 需求 FR-001/002/004 均有至少 2 个用例。',
    '- FR-003 只有 1 个用例，且依赖尚未实现的查询接口，执行风险高。',
    '- FR-005/006 各 1 个用例，符合 P1 优先级。',
    '',
    '## 2. 可执行性',
    '',
    '- TC-001 ~ TC-005、TC-007、TC-008 可由 npm test 覆盖。',
    '- TC-006、TC-009 需要 HTTP 集成测试，当前未配置测试服务器。',
    '- TC-010 可人工 curl 验证。',
    '',
    '## 3. 问题与建议',
    '',
    '1. **缺少并发/重复提交用例（中）**：FR-002 承诺 5 秒内抑制重复提交，但无用例。建议补 TC-011。',
    '2. **缺少回滚/失败路径（中）**：部署失败与非法配置未覆盖。',
    '3. **TC-006 前置条件不清（低）**：需要明确种子数据。',
    '4. **断言可读性良好（通过）**：预期结果独立于实现细节。',
    '',
    '## 4. 结论',
    '',
    '用例可以作为首版验收基础。QA 批准后，测试区等待 DEV 提交；执行时以 npm test 为主，人工补充健康检查。',
    '',
    '## 5. 待补用例',
    '',
    '- TC-011 重复提交抑制。',
    '- TC-012 部署后健康检查失败的回滚。',
  ].join('\n');
}

function buildTestReport(ctx: PromptContext): string {
  const passed = ctx.testRun?.status === 'passed';
  return [
    '# 测试执行报告',
    '',
    '> 命令：' + (ctx.testRun?.command ?? 'npm test'),
    '> 退出码：' + (ctx.testRun?.exitCode ?? 'N/A'),
    '> 耗时：' + (ctx.testRun?.durationMs ?? 0) + ' ms',
    '> 结论：**' + (passed ? '通过' : '未通过') + '**',
    '',
    '## 1. 执行摘要',
    '',
    passed
      ? '自动化测试全部通过。核心领域校验、状态机与页面转义行为符合需求基线。'
      : '自动化测试存在失败项。失败输出已保留在下方，相关缺陷已创建到开发区。',
    '',
    '## 2. 输出',
    '',
    '~~~',
    clip(ctx.testRun?.output || '（无输出）', 6000),
    '~~~',
    '',
    '## 3. 覆盖说明',
    '',
    '- 已自动覆盖：字段校验、状态迁移、HTML 转义。',
    '- 未自动覆盖：查询过滤、权限、部署健康检查（需集成环境）。',
    '- 建议：在下一迭代补 HTTP 集成测试。',
    '',
    '## 4. QA 结论',
    '',
    passed
      ? '测试区通过，可进入部署区。部署前请确认环境变量与健康检查地址。'
      : '测试区未通过。请 DEV 根据缺陷清单修复后重新提交。',
  ].join('\n');
}

function buildAnalysis(ctx: PromptContext): string {
  const output = clip(ctx.testRun?.output || '测试命令执行失败，但没有捕获到输出。', 3000);
  return JSON.stringify(
    {
      summary: '测试未通过，已根据失败日志拆分为可修复缺陷。',
      defects: [
        {
          title: '自动化测试失败：核心行为未满足预期',
          description:
            '测试命令退出码为 ' +
            (ctx.testRun?.exitCode ?? 'null') +
            '。\n\n失败输出：\n' +
            output,
          severity: 'high',
        },
        {
          title: '缺少失败路径的回归断言',
          description:
            '失败日志显示当前实现未覆盖该边界。修复时应先补一个失败测试，再修改实现。',
          severity: 'medium',
        },
      ],
    },
    null,
    2,
  );
}

function buildFix(ctx: PromptContext): string {
  const defects = (ctx.defects ?? [])
    .map(function (defect) {
      return '- [' + defect.severity + '] ' + defect.title;
    })
    .join('\n');
  return JSON.stringify(
    {
      summary: '已生成修复说明，并将失败用例转成回归检查项。',
      files: [
        {
          path: 'FIX_NOTES.md',
          content: [
            '# 缺陷修复记录',
            '',
            defects || '- 无缺陷明细',
            '',
            '## 修复策略',
            '',
            '1. 先复现失败用例，确认失败属于真实行为偏差。',
            '2. 在公共接口层补回归测试，再修改实现。',
            '3. 修复后运行 npm test，确认所有用例通过。',
            '4. 回到 FPE 开发区重新提交测试。',
            '',
            '## 注意',
            '',
            '本文件由模拟模型生成，仅用于演示闭环。真实模型应直接修改代码文件，并保留测试证据。',
          ].join('\n'),
        },
      ],
      notes: ['模拟模型不会修改业务代码；切换真实模型后会返回具体文件修改。'],
    },
    null,
    2,
  );
}

function buildDeploymentPlan(ctx: PromptContext): string {
  return [
    '# 部署计划',
    '',
    '> 项目：' + ctx.project.name,
    '> 环境：production（本地/单实例）',
    '> 状态：待 DEP 审核',
    '> 前置：测试区已通过',
    '',
    '## 1. 前置检查',
    '',
    '- [ ] 需求基线已批准，测试报告为通过。',
    '- [ ] 工作区测试命令 ' + (ctx.project.testCommand || 'npm test') + ' 可执行。',
    '- [ ] 环境变量已配置，不包含明文密钥。',
    '- [ ] 健康检查地址已确认：' + (ctx.project.healthUrl || '未配置') + '。',
    '',
    '## 2. 构建与启动',
    '',
    '~~~bash',
    'npm test',
    'npm start',
    '~~~',
    '',
    '若项目使用其他技术栈，将命令替换为项目根目录的等价命令。',
    '',
    '## 3. 部署步骤',
    '',
    '1. 在目标主机创建发布目录，保留上一版本用于回滚。',
    '2. 拉取/复制构建产物，校验文件完整性。',
    '3. 安装生产依赖（如需要），运行迁移（如需要）。',
    '4. 启动服务并监听配置端口。',
    '5. 等待 10 秒，访问健康检查。',
    '6. 验证关键页面与核心流程。',
    '7. 记录发布版本、时间、操作者与验证结果。',
    '',
    '## 4. 验证清单',
    '',
    '- [ ] /health 返回 2xx 且 status=ok。',
    '- [ ] 首页可访问，关键入口可见。',
    '- [ ] 核心业务提交成功。',
    '- [ ] 日志无未处理异常。',
    '- [ ] 响应时间符合 NFR。',
    '',
    '## 5. 回滚方案',
    '',
    '1. 停止当前服务。',
    '2. 恢复上一版本目录/镜像。',
    '3. 重启并执行健康检查。',
    '4. 在 FPE 记录回滚原因与影响范围。',
    '',
    '## 6. 风险',
    '',
    '| 风险 | 缓解 |',
    '| --- | --- |',
    '| 环境变量缺失 | 部署前检查清单 |',
    '| 端口冲突 | 启动前探测端口 |',
    '| 数据库迁移不可逆 | 先备份，提供降级脚本 |',
    '| 健康检查误报 | 同时验证核心页面 |',
    '',
    '## 7. 部署命令',
    '',
    ctx.project.deployCommand
      ? '项目已配置部署命令：' + ctx.project.deployCommand + '。执行前请 DEP 确认。'
      : '当前未配置部署命令，建议先使用手动步骤完成一次演练，再固化命令。',
  ].join('\n');
}

function buildDeploymentReport(ctx: PromptContext): string {
  return [
    '# 部署验证报告',
    '',
    '> 项目：' + ctx.project.name,
    '> 健康检查：' + (ctx.project.healthUrl || '未配置'),
    '> 结论：**待人工确认 / 自动检查完成**',
    '',
    '## 1. 发布摘要',
    '',
    '部署由 FPE 部署区发起，执行记录与命令输出保存在部署历史中。自动健康检查结果见下方。',
    '',
    '## 2. 检查项',
    '',
    '- [x] 部署命令已执行/已记录',
    '- [ ] 健康检查（若未配置 URL，需人工访问）',
    '- [ ] 核心流程冒烟',
    '- [ ] 回滚方案可用',
    '',
    '## 3. 操作建议',
    '',
    '如果健康检查未配置，请 DEP 在项目设置中补充 healthUrl，再重新验证。生产发布必须保留回滚路径。',
    '',
    '## 4. 结论',
    '',
    '本报告是部署证据的一部分。只有在 DEP 确认核心流程后，项目才进入运维阶段。',
  ].join('\n');
}

function buildOpsPlan(ctx: PromptContext): string {
  const request = ctx.opsRequest;
  return [
    '# 运维计划：' + (request?.title ?? '例行维护'),
    '',
    '> 项目：' + ctx.project.name,
    '> 优先级：' + (request?.priority ?? 'medium'),
    '> 状态：待 RUN 审核',
    '',
    '## 1. 需求理解',
    '',
    request?.description ?? '执行例行健康检查与维护。',
    '',
    '## 2. 维护任务',
    '',
    '- [ ] 检查服务健康端点，记录状态码与响应时间',
    '- [ ] 检查错误日志，汇总近 24 小时异常',
    '- [ ] 核对磁盘、内存与进程状态',
    '- [ ] 验证备份可用性（如已配置）',
    '- [ ] 执行变更窗口内的维护动作',
    '- [ ] 更新运维记录，标记风险与后续动作',
    '',
    '## 3. 风险与回滚',
    '',
    '- 维护前确认可回滚版本。',
    '- 任何配置变更先在预发验证。',
    '- 若健康检查失败，立即恢复上一版本并通知 PM/DEV。',
    '',
    '## 4. 验收',
    '',
    '- 健康检查 2xx。',
    '- 无新增未处理异常。',
    '- 任务清单全部勾选或有明确豁免说明。',
  ].join('\n');
}

function buildOpsAdvice(ctx: PromptContext): string {
  const assets = ctx.opsAssets;
  const configs = assets.filter((asset) => asset.kind === 'config');
  const docs = assets.filter((asset) => asset.kind === 'document');
  const envConfigs = configs.filter((config) => config.envName);
  const azureDoc = docs.find((doc) => /azure|publish|发布/i.test(doc.name + ' ' + doc.category));
  const activeReminders = ctx.opsReminders.filter((reminder) => reminder.status === 'active');
  return [
    '# 运维助手 · ' + (ctx.opsQuestion ?? '自动化运维方案').slice(0, 80),
    '',
    '> 项目：' + ctx.project.name + ' · 环境：production',
    '> 敏感值策略：' + (ctx.allowSecrets ? '用户已授权读取，但本方案不会回显任何密钥明文。' : '默认脱敏，仅使用名称与环境变量名。'),
    '',
    '## 1. 结论',
    '',
    '可以用「配置项作为环境变量 + 受控命令执行」的方式完成这次自动化。不要在命令中硬编码发布凭据；把 Azure publish settings 作为加密文档保存，把订阅、资源组、应用名等拆成配置项。',
    '',
    '## 2. 当前可用资料',
    '',
    ...(assets.length > 0
      ? assets.map((asset) =>
          '- [' + (asset.kind === 'config' ? '配置' : '文档') + '] ' + asset.name + ' · ' + asset.environment + ' · ' + asset.category + (asset.envName ? ' · 环境变量 ' + asset.envName : '') + (asset.isSecret ? ' · 已加密' : ''),
        )
      : ['- 还没有运维资料。请先在「运维 → 资料」中记录配置项或上传发布配置文件。']),
    '',
    '## 3. 建议步骤',
    '',
    '1. 在运维资料中补齐目标环境、订阅/资源组、应用名和发布方式。',
    '2. 将敏感值存为配置项并设置环境变量名；把 publish settings XML 作为加密文档保存。',
    '3. 在「自动化」中选择需要的配置项，用命令模板执行，确认输出与变更范围。',
    '4. 执行后检查健康端点与关键页面，保留本次命令输出。',
    '5. 如果验证失败，停止后续步骤并按回滚方案恢复。',
    '',
    '## 4. 自动化命令模板',
    '',
    'PowerShell 示例（只引用环境变量，不写明文）：',
    '',
    '~~~powershell',
    '# 先用只读命令确认身份与目标，再执行变更',
    'az account show',
    'az webapp show --resource-group $env:AZURE_RESOURCE_GROUP --name $env:AZURE_APP_NAME',
    '',
    '# 发布（具体命令取决于应用类型；先确认再执行）',
    'az webapp deploy --resource-group $env:AZURE_RESOURCE_GROUP --name $env:AZURE_APP_NAME --src-path ./dist',
    '~~~',
    '',
    '可用的环境变量：' + (envConfigs.length > 0 ? envConfigs.map((config) => config.envName).join(', ') : '（尚未配置。请在配置项中填写环境变量名）'),
    '',
    '## 5. 验证',
    '',
    '- 健康检查返回 2xx。',
    '- 关键页面与核心流程可访问。',
    '- 日志没有新增未处理异常。',
    '',
    '## 6. 回滚',
    '',
    '- 保留上一版本部署包或镜像。',
    '- 失败时先停止后续步骤，再恢复上一版本。',
    '- 记录回滚原因与影响范围。',
    '',
    '## 7. 风险提示',
    '',
    (azureDoc
      ? '- 已检测到 Azure/发布相关文档「' + azureDoc.name + '」。不要把 XML 原文粘贴到聊天或日志。'
      : '- 尚未检测到 Azure publish settings 文档；上传后可作为加密资料保存。'),
    '- 自动化命令拥有当前用户权限，执行前必须确认目标环境。',
    '- 如果缺少配置，模型不会猜测订阅或资源名。',
    '',
    '## 8. 到期提醒',
    '',
    ...(activeReminders.length > 0
      ? activeReminders.slice(0, 6).map((reminder) =>
          '- [' + reminder.category + '] ' + reminder.title + ' · ' + reminder.dueDate + (reminder.daysLeft < 0 ? ' · 已过期 ' + Math.abs(reminder.daysLeft) + ' 天' : reminder.daysLeft === 0 ? ' · 今天到期' : ' · 剩余 ' + reminder.daysLeft + ' 天'),
        )
      : ['- 暂无未完成的到期提醒。']),
    '- 到期前完成轮换或续期，并更新对应的运维资料。',
  ].join('\n');
}

function buildChangeAnalysis(ctx: PromptContext): string {
  const change = ctx.changeRequest;
  return [
    '# 需求变更影响分析',
    '',
    '> 变更：' + (change?.title ?? '未命名变更'),
    '> 优先级：' + (change?.priority ?? 'medium'),
    '> 结论：**建议批准，进入需求重生成**',
    '',
    '## 1. 变更内容',
    '',
    change?.description ?? '（无描述）',
    '',
    '## 2. 影响范围',
    '',
    '| 资产 | 影响 | 处理 |',
    '| --- | --- | --- |',
    '| 需求基线 | 需要新增/修改验收标准 | 重新执行 M1 -> M2 -> PM 审核 |',
    '| 开发计划 | 模块与步骤需调整 | 需求批准后重新生成计划 |',
    '| 代码 | 受影响模块需要修改 | 重新生成或定向修复 |',
    '| 测试用例 | 需补变更相关用例 | 需求批准后重新生成并校验 |',
    '| 部署 | 可能需要迁移/配置变更 | 部署前评估 |',
    '',
    '## 3. 风险',
    '',
    '- 变更可能破坏已通过的测试，需要完整回归。',
    '- 若变更涉及数据模型，必须提供迁移与回滚。',
    '- 旧版本需求与代码要保留可追溯记录，不能覆盖历史。',
    '',
    '## 4. 建议',
    '',
    '1. PM 批准变更。',
    '2. 系统将下游阶段置为失效，保留历史产物。',
    '3. 重新生成需求基线并审核。',
    '4. 重新生成开发计划、代码、测试用例，执行完整回归。',
    '',
    '## 5. 估算',
    '',
    '- 需求：0.5 天',
    '- 开发：1-3 天（取决于数据模型）',
    '- 测试：0.5-1 天',
    '- 部署：0.5 天',
  ].join('\n');
}

function buildRetro(ctx: PromptContext): string {
  const tags = Array.from(
    new Set(
      stack(ctx)
        .split(/[,\s/]+/)
        .filter(function (item) {
          return item.length > 1;
        })
        .slice(0, 4)
        .concat(['流程治理', '需求闭环']),
    ),
  );
  const content = [
    '# ' + ctx.project.name + ' · 项目复盘',
    '',
    '## 做对了什么',
    '',
    '1. 需求经过 M1 转译与 M2 审查，开发拿到的不是原始材料，而是可执行的行为描述。',
    '2. 开发计划先审后写，减少了代码模型自由发挥的空间。',
    '3. 测试用例在需求批准后立即生成，QA 在开发提交前就能发现覆盖缺口。',
    '4. 缺陷回到开发区形成闭环，修复后有明确的重新提交动作。',
    '',
    '## 遇到的阻力',
    '',
    '1. 原始材料中的术语不统一，导致第一版需求出现歧义。',
    '2. 查询与权限需求边界不清，首版实现不完整。',
    '3. 部署环境未提前确认，健康检查地址缺失。',
    '4. 模拟模型生成的是基线代码，真实项目仍需针对技术栈调整。',
    '',
    '## 可复用经验',
    '',
    '- 在需求阶段强制写「验收标准」和「非目标」，比增加更多背景描述更有效。',
    '- 状态机、校验规则这类领域逻辑应集中在一个深模块，HTTP 与 UI 只做适配。',
    '- 测试用例必须映射需求 ID，否则无法判断覆盖是否充分。',
    '- 变更必须使下游阶段失效，不能只改文档。',
    '- 部署前必须确认健康检查 URL，否则完成无法验证。',
    '',
    '## 下一次改进',
    '',
    '1. 项目启动时先填技术栈与部署目标。',
    '2. 需求评审清单增加「数据字段」和「状态迁移」两项必填。',
    '3. 为每个项目保留一次部署演练记录。',
    '4. 将本次经验加入跨项目知识库，在新项目生成需求时自动引用。',
  ].join('\n');
  return JSON.stringify(
    {
      title: ctx.project.name + ' · 项目复盘',
      summary:
        '项目完成了从需求到部署的闭环。最有效的做法是先把需求转成可测试的行为，再用小步垂直切片实现。',
      content: content,
      tags: tags,
    },
    null,
    2,
  );
}

function buildChat(ctx: PromptContext): string {
  const userTurns = (ctx.chatHistory ?? []).filter((turn) => turn.author === 'user').length;
  if (userTurns === 0) {
    return JSON.stringify(
      {
        reply: '我先确认三件事，再给方案，避免建在错误的前提上。',
        questions: [
          {
            id: 'q1',
            text: '这个功能主要给谁用？',
            kind: 'choice',
            options: ['内部工程师', '外部客户', '两者都有'],
            why: '决定信息层级与权限边界',
          },
          {
            id: 'q2',
            text: '是否必须离线可用？',
            kind: 'confirm',
            why: '决定存储与同步方案',
          },
          {
            id: 'q3',
            text: '第一版最晚什么时候要看到？',
            kind: 'text',
            why: '决定先做垂直切片还是先铺面',
          },
        ],
      },
      null,
      2,
    );
  }
  return [
    '## 结论',
    '按目前信息，先做一个可验证的最小闭环，再逐步扩。',
    '',
    '## 理由',
    '- 项目「' + ctx.project.name + '」当前在 ' + ctx.project.currentStage + ' 阶段，改动成本最低的是先固化入口与数据结构。',
    '- 没确认的约束写成开放问题，先不要靠猜实现。',
    '',
    '## 可选方案',
    '1. 先做只读视图，验证信息结构是否站得住。',
    '2. 直接做写入闭环，但需要先定权限与失败回退。',
    '',
    '## 下一步',
    '- 把上面的取舍写进需求补充，再触发 M1 生成规格。',
  ].join('\n');
}

export function buildMockResponse(task: AiTask, ctx: PromptContext): string {
  switch (task) {
    case 'requirements_spec':
      return buildSpec(ctx);
    case 'requirements_review':
      return buildReview(ctx);
    case 'requirements_prd':
      return buildPrd(ctx);
    case 'development_plan':
      return buildPlan(ctx);
    case 'code_generate':
      return buildCodegen(ctx);
    case 'completion_audit':
      return buildAudit(ctx);
    case 'test_cases':
      return buildTestCases(ctx);
    case 'test_validation':
      return buildValidation(ctx);
    case 'test_report':
      return buildTestReport(ctx);
    case 'test_analysis':
      return buildAnalysis(ctx);
    case 'fix_defects':
      return buildFix(ctx);
    case 'deployment_plan':
      return buildDeploymentPlan(ctx);
    case 'deployment_report':
      return buildDeploymentReport(ctx);
    case 'ops_plan':
      return buildOpsPlan(ctx);
    case 'ops_advice':
      return buildOpsAdvice(ctx);
    case 'change_analysis':
      return buildChangeAnalysis(ctx);
    case 'retro':
      return buildRetro(ctx);
    case 'chat':
      return buildChat(ctx);
  }
}
