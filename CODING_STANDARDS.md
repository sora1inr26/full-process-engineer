# 编码标准

FPE 的目标不是“能跑”，而是让下一个维护者能在不读完整仓库的情况下安全修改。

## 1. 分层规则

- **HTTP 层**只做参数解析、权限入口和响应。流程判断放 features/domain。
- **features** 编排用例，不直接写 SQL。
- **repositories** 负责 SQL 与行映射，不包含流程判断。
- **domain** 保持纯函数或仅依赖类型，不依赖 Hono、React、fetch。
- **ai/prompts** 只负责提示词组装，不写数据库。
- **workflow/handlers** 负责模型步骤落盘、阶段迁移与串联；不要把这些逻辑塞进 HTTP。
- **web/views** 消费 ProjectDetail，调用命令 API；不要在组件里复制权限矩阵或阶段状态机。

## 2. TypeScript

- 开启 strict 与 noUncheckedIndexedAccess；不要用 any 绕过。
- API 输入必须在边界用 Zod 校验。
- 领域错误用 AppError（status/code/message），不要 throw 字符串。
- 可选字段使用 undefined，数据库空值在仓储层映射为 null。
- 共享类型只放 shared；服务端专属类型不要泄露到 web。
- 导出函数优先小接口；一个模块只解决一类问题。

## 3. 命名

- 领域词使用 GLOSSARY.md 的术语：workspace、stage、phase、gate、artifact、baseline、run、change、lesson。
- 不要用 item、thing、data、manager 这类空词命名核心概念。
- 布尔值用 is/has/can/should 前缀。
- 命令函数用动词：generateRequirements、reviewDevelopmentPlan、verifyDeployment。
- 数据库列用 snake_case，TypeScript 字段用 camelCase，映射集中在仓储。

## 4. 数据库

- 迁移只追加，不修改历史迁移；新结构使用新版本号。
- 所有 SQL 使用参数绑定。
- 多表写操作使用 transaction。
- 时间统一 ISO 字符串（UTC）。
- 主键使用 UUID；不要用自增 ID 暴露在 API。
- 产物与审核只追加/状态变更，不物理删除历史。
- 新表必须有 project_id 索引（若属于项目）。

## 5. 工作流

- 每个命令先校验角色，再校验阶段相位，再执行。
- 阶段迁移必须显式：不要根据 UI 状态推断。
- 自动串联的任务必须可重试；失败不能让阶段永远卡在 running。
- 失败映射集中写在 handleFailure；新增任务必须同时新增失败回落。
- 产物先落盘，再迁移阶段；不要让“阶段已前进但产物缺失”成为可能。
- 同一步骤并发时用 hasActiveRun 拒绝重复入队。
- 审核记录不可变；驳回意见必须进入下一次生成上下文。

## 6. AI 提示词

- 所有提示词在 ai/prompts.ts 集中定义，按任务拆分。
- 每个任务必须有明确输出契约。
- 结构化任务（代码、缺陷、复盘）必须提供 JSON schema 并在落盘前校验。
- 不要把密钥、环境变量、绝对路径写入提示词。
- 严格区分事实、推断、未确认项；没有证据时明确说没有。
- 模拟模型必须与真实模型走同一个 Provider 接口和同一套 handler，保证演示覆盖真实流程。
- 技能文本来自 skills/vendor，固定版本；不要就地修改上游文本。

## 7. 文件与工作区

- 所有路径 resolve 后必须仍在 workspace 根目录内。
- 拒绝绝对路径、.. 和空路径。
- 限制文件数量与单文件大小。
- 在线编辑器只允许 dev/admin 写。
- 生成文件先校验全部路径，再开始写入；避免半写入。

## 8. UI

- 复用 components/ui.tsx 的设计系统，不在页面里发明按钮/输入框样式。
- 所有异步动作必须有 loading、成功/失败反馈。
- 所有列表必须有 empty 状态；所有读取必须有 error 状态。
- 权限提示与后端一致：按钮可禁用，但后端仍是最终门禁。
- 使用 role=..., aria-label, 键盘可操作；不要只靠颜色表达状态。
- 文案使用领域词汇；不要写“魔法”“一键搞定”这类空话。
- 新增视图必须覆盖移动端（< 900px）布局。

## 9. 测试

- 领域规则测试纯函数；API 测试走 Hono app.request。
- 测试使用临时数据目录，结束后关闭数据库并清理。
- 测试从公共接口观察行为，不断言内部实现。
- 新增门禁/角色/阶段必须补测试。
- 端到端脚本只验证用户可见闭环，不替代单元测试。

## 10. 提交前检查

~~~bash
npm run typecheck
npm test
npm run build
node scripts/e2e-smoke.mjs   # 需要服务已启动
~~~

检查：

- 是否新增了没有失败回落的模型步骤？
- 是否新增了没有权限命令的写操作？
- 是否新增了没有迁移的数据库字段？
- 是否把业务规则写进了 React 组件或 HTTP 路由？
- 是否在提示词/日志/前端泄露了密钥？
- 是否保留了历史产物与审核记录？
- 是否更新了 README/docs/API/GLOSSARY？
