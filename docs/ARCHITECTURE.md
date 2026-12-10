# FPE 架构

## 1. 目标

FPE 要解决的是“独立工程师如何可靠地组织 AI 参与完整软件生命周期”的问题。架构优先级：

1. **流程可审计**：每个阶段有明确输入、产物、审核人和状态迁移。
2. **失败可恢复**：模型调用异步化，失败停留在可重试状态，不丢历史。
3. **模型可替换**：全局默认 + 项目级覆盖，不把供应商写死。
4. **工作区真实**：代码写入真实目录，可在线编辑，也可用 VS Code 打开。
5. **维护成本低**：模块化单体、无 ORM、无原生扩展、依赖少、测试贴着接口。

非目标：多租户 SaaS、实时多人协作、复杂 RBAC、分布式任务队列。

## 2. 系统形状

~~~text
┌──────────────────────────── React + Vite ────────────────────────────┐
│  Dashboard / Project Workspace / Knowledge / Settings                │
│  role header (x-fpe-role)   polling   SSE event stream               │
└───────────────────────────────┬──────────────────────────────────────┘
                                │ /api
┌───────────────────────────────▼──────────────────────────────────────┐
│                            Hono HTTP                                  │
│  projects · requirements · development · testing · deployment        │
│  operations · changes · knowledge · models · workspace · settings    │
└───────────────┬──────────────────────────────┬───────────────────────┘
                │                              │
┌───────────────▼──────────────┐  ┌────────────▼──────────────────────┐
│ Application features         │  │ Workflow engine                   │
│ gates, reviews, projections  │  │ enqueue → queue → handler → phase │
└───────────────┬──────────────┘  └────────────┬──────────────────────┘
                │                              │
┌───────────────▼──────────────┐  ┌────────────▼──────────────────────┐
│ Repositories + SQLite        │  │ AI layer                          │
│ projects, artifacts, runs...  │  │ prompt + skills + mock/OpenAI     │
└───────────────┬──────────────┘  └────────────┬──────────────────────┘
                │                              │
┌───────────────▼──────────────────────────────▼──────────────────────┐
│ Local filesystem: documents / workspace / artifacts / deploy         │
└──────────────────────────────────────────────────────────────────────┘
~~~

这是一个模块化单体。所有能力在一个 Node 进程内运行，但按业务能力切分模块；未来拆出独立 worker 时，工作流仓储与队列接口可以保留。

## 3. 模块地图

### shared

- constants.ts：角色、阶段、阶段相位、模型角色、模型角色对应技能。
- types.ts：前后端共享领域类型。
- schemas.ts：所有 API 输入的 Zod schema。

shared 不依赖 Node 或浏览器 API。

### server/db

- client.ts：node:sqlite 单例、WAL、事务、查询辅助。
- migrations.ts：按版本递增的 SQL 迁移。
- repositories/*：按聚合拆分的仓储。SQL 与行映射集中在这里，业务层不写 SQL。

### server/domain

- permissions.ts：命令 → 允许角色。超级管理员短路放行。
- workflow.ts：阶段断言、解锁、下游失效、产物门禁。

领域层不依赖 Hono 或 React。

### server/ai

- settings.ts：全局/项目级路由解析，API Key 加解密。
- skills.ts：读取固定版本技能，生成角色约束。
- prompts.ts：任务提示词、上下文注入、输出契约。
- provider.ts：本地模拟与 OpenAI 兼容 Provider。
- mock.ts：确定性的 17 类模拟产物，用于离线体验与测试。

### server/workflow

- queue.ts：插入任务、并发 2 的进程内队列、恢复、SSE 事件。
- context.ts：按任务收集项目、材料、产物、经验、工作区、测试/缺陷/变更上下文。
- handlers.ts：每个模型步骤的落盘、阶段迁移、自动串联与失败恢复。
- json.ts：结构化输出解析与校验。

### server/features

按业务能力拆分应用服务：projects、requirements、development、testing、deployment、operations、changes、knowledge、settings、workspace。HTTP 层只做参数解析和响应，不承载流程逻辑。

### web

- lib/api.ts：唯一 HTTP 入口，自动携带角色头。
- lib/useApi.ts：轮询与刷新。
- context/AppContext.tsx：身份、通知、全局刷新。
- components/：设计系统、Markdown、流水线、审核框、工作区浏览器。
- views/：阶段视图，每个视图只消费 ProjectDetail 并调用命令 API。
- pages/：总览、项目、知识库、设置。

## 4. 请求与任务生命周期

### 同步命令

~~~text
HTTP → feature service → permission/phase check → repository write
     → event log + SSE publish → response
~~~

适用：审核、项目设置、模型配置、缺陷关闭、任务勾选。

### 异步模型命令

~~~text
HTTP → enqueueTask
     → collectContext → buildPrompt → insert run (queued)
     → queue (concurrency 2)
     → provider.complete
     → handler: parse → artifact/files → phase → follow-up enqueue
     → mark succeeded/failed → event log + SSE
~~~

HTTP 只返回 run，前端通过项目详情轮询和 SSE 感知变化。

### 失败恢复

- 服务重启时，running 任务标记 failed，queued 任务重新入队。
- 失败不会删除已生成产物；阶段进入可重试状态。
- 每类任务有独立的失败回落：需求回到 changes_requested、计划回到 ready、代码回到 plan_approved、测试失败创建兜底缺陷等。

## 5. 阶段状态机

阶段状态存储在 project_stages，每个阶段一行：

| 阶段 | 相位 |
| --- | --- |
| requirements | collecting → generating → analyzing → in_review → approved / changes_requested |
| development | locked → ready → planning → plan_review → plan_approved → coding → auditing → code_review → ready_to_test / changes_requested |
| testing | locked → cases_generating → cases_validating → cases_review → cases_approved → ready → running → passed / failed |
| deployment | locked → ready → planning → plan_review → plan_approved → deploying → verifying → done / failed |
| operations | locked → ready → planning → plan_review → active → done |

关键规则：

- 需求 approved 才能生成开发计划。
- 开发计划 approved 才能生成代码。
- 测试用例 approved 才能提交测试。
- 测试 passed 才能生成部署计划。
- 部署 verified 才能发起运维。
- 变更 approved 会把下游阶段置为 locked 并 supersede 相关产物。

## 6. 数据模型

| 表 | 作用 |
| --- | --- |
| projects | 项目、技术栈、命令、URL、工作区路径、维护周期 |
| project_stages | 五阶段相位与说明 |
| documents | 客户材料元数据 + 提取文本 + 存储路径 |
| artifacts | 需求/计划/代码摘要/审计/用例/报告/复盘，按 version 保留 |
| runs | 模型任务、输入预览、输出、错误、模型路由 |
| reviews | 人工审核记录，不可变 |
| defects | 测试缺陷与状态 |
| test_runs | 真实测试命令执行记录 |
| deployments | 部署命令、输出、健康验证 |
| ops_requests | 运维请求、计划、任务清单 |
| ops_assets | 运维配置项与文档，敏感内容加密；包含环境变量名 |
| ops_runs | 自动化命令、退出码、输出与耗时 |
| ops_reminders | 证书/域名/密钥/合同等到期倒计时 |
| change_requests | 变更、影响分析、决策 |
| lessons | 跨项目经验 |
| events | 只追加的审计事件 |
| settings | 全局模型路由 |
| project_model_routes | 项目级模型覆盖，含加密密钥 |

产物是**版本化**的：同一 kind 多次生成得到 v1、v2、v3。approved 是最新基线，superseded 是历史版本。审核记录永远追加。

## 7. 模型路由

解析顺序：

1. project_model_routes[projectId][role]（项目覆盖）
2. settings.model_routes_v1[role]（全局默认）
3. 本地模拟（默认）
4. API Key：项目覆盖密钥 → 全局密钥 → FPE_OPENAI_API_KEY / OPENAI_API_KEY

路由字段：provider、model、baseUrl、temperature、apiKey。密钥用 AES-256-GCM 加密；主密钥来自 FPE_SECRET，否则自动生成 data/.secret。

## 8. 提示词组成

每个任务提示词由以下块组成：

1. 角色与系统约束。
2. 任务目标与具体步骤。
3. 项目事实（名称、客户、技术栈、命令、日期）。
4. 跨项目经验（相关度排序）。
5. 人工反馈。
6. 原始材料（按任务需要）。
7. 既有产物（按任务需要）。
8. 工作区文件树与关键文件（审计/修复）。
9. 测试事实、缺陷、变更、运维请求（按任务需要）。
10. 输出契约。
11. 按阶段选择的专家技能（含 Azure / Cloudflare / Playwright 条件技能）。

这样把“模型该看什么”集中在一个纯函数模块，便于审计和演进。

## 9. 工作区安全

- 所有相对路径 resolve 后必须仍在项目 workspace 根目录内。
- 拒绝绝对路径、..、空路径。
- 单文件写入上限 400 KB，单次生成最多 120 个文件。
- 测试/部署命令在工作区执行，拥有当前用户权限；这是显式的本地工具风险。
- 在线编辑器只允许 dev/admin 写。

## 10. 变更传播

~~~text
change approved
  → supersede requirements artifacts
  → lock development/testing/deployment/operations
  → supersede their artifacts
  → requirements = changes_requested
  → next requirements prompt embeds approved change text
  → requirements approved marks change applied
~~~

历史不被删除，但旧基线不能作为新基线的完成证据。

## 10.1 运维资料与自动化

运维阶段的敏感资料不进入普通客户材料表，而是进入 ops_assets：

- 配置项：名称、环境、分类、环境变量名、加密值、备注。
- 文档：publish settings、证书、运行手册等，原始内容加密保存，文本提取结果也加密。
- 列表只返回脱敏预览；显式查看会解密并记录审计事件。

模型上下文：

- 默认只注入名称、环境、环境变量名、备注。
- 非敏感配置/文档可注入完整值。
- 敏感值只有用户显式 allowSecrets 时才注入，且提示词要求输出不回显。

自动化执行：

- 用户选择配置项，服务端解密并把 envName 注入子进程环境；命令本身不包含密钥。
- 命令在项目 workspace 执行，输出写入 ops_runs。
- 明文密钥不会写入事件日志；命令输出可能包含机密，需按安全说明处理。

维护周期与倒计时：

- 项目保存 maintenance_mode、start_date、end_date、note；状态按本地日期派生。
- 到期后只阻止新的运维请求、计划和自动化；已有任务仍可完成。
- ops_reminders 保存到期事项，daysLeft 在读取时派生，未完成项注入运维提示词。

## 11. 经验检索

当前使用轻量相关度：

- 技术栈术语命中 +2；
- 同项目经验 +1；
- 按时间倒序打破平局；
- 最多注入 4 条。

这是刻意的低复杂度实现。未来可替换为向量检索，接口只需保持“按项目返回相关经验”。

## 12. 扩展点

- **新增模型角色**：MODEL_ROLES + MODEL_ROLE_META + 默认路由 + 任务角色映射。
- **新增阶段**：projects 阶段初始化 + STAGE_META + 状态相位 + 权限命令 + 视图。
- **新增 Provider**：实现 complete(route, request) 并在 settings provider 枚举中增加。
- **新增部署适配器**：当前用命令 + 健康检查；可把 process service 换成具体平台 API。
- **拆出 worker**：把 queue.ts 的进程内队列替换为持久化队列，handlers 不变。

## 13. 测试策略

- 单元：权限矩阵、结构化输出解析。
- API 集成：Hono app.request + 临时 SQLite 目录；覆盖项目、角色门禁、M1→M2、项目设置、路径安全、项目级模型覆盖。
- 端到端：scripts/e2e-smoke.mjs 通过真实 HTTP 走完整闭环。
- 手工验收：Dashboard、项目阶段页、模型配置页截图。

## 14. 已知权衡

- 进程内队列：简单，但服务重启时 running 任务会失败；对单操作者足够。
- SQLite：零运维、本地优先；多人并发写不是目标。
- 轮询 + SSE：简单可靠；没有做增量状态同步。
- 角色头：流程治理，不是认证。部署到公网前必须加认证层。
- 模拟模型：用于演示与测试，不代表真实模型质量。
