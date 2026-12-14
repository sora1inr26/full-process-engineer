# 阶段技能矩阵

本文件说明 FPE 如何把 GitHub 上公开的专家/团队技能映射到项目阶段。这里说的“最顶尖”不是绝对排名，而是按以下标准筛选的**领域最佳实践集合**：

- 公开仓库，维护活跃，有清晰的方法论；
- 官方团队维护，或作者在对应领域有长期公开实践；
- 技能内容可操作，不是泛泛的提示词；
- 许可证明确，允许本地 vendoring；
- 固定提交，保证可复现。

## 1. 为什么按阶段分配

一个模型无法同时成为需求分析师、架构师、代码审查员、测试工程师和运维工程师。FPE 把模型拆成 12 个角色，再为每个角色选择适合该阶段的技能组合：

- 需求阶段强调问题澄清、规格完整性和领域语言；
- 开发阶段强调计划、深模块、TDD 和按计划执行；
- 测试阶段强调用例设计、生产代码审查、找 bug 和系统化调试；
- 部署阶段强调预部署验证、平台部署和完成前证据；
- 运维阶段强调诊断、可靠性、可观测性和 Web 性能；
- 复盘阶段强调从过程提炼可复用改进。

## 2. 阶段 × 技能

### 需求 · M1 需求工程师

| 技能 | 作者/团队 | 作用 |
| --- | --- | --- |
| mattpocock/to-spec | Matt Pocock | 把材料合成为问题、用户故事、实现决策、测试决策与范围外 |
| mattpocock/domain-modeling | Matt Pocock | 统一语言、边界场景、术语一致性 |
| superpowers/brainstorming | Jesse Vincent / Superpowers | 先挖掘真实意图和边界，再写规格 |

### 需求 · M2 需求分析师

| 技能 | 作者/团队 | 作用 |
| --- | --- | --- |
| mattpocock/to-spec | Matt Pocock | 保持规格结构与可执行性 |
| mattpocock/domain-modeling | Matt Pocock | 检查术语、边界与领域一致性 |
| getsentry/doc-coauthoring | Sentry Engineering | 结构化协作写文档，先对齐上下文再逐段共创 |

### 开发 · 架构师

| 技能 | 作者/团队 | 作用 |
| --- | --- | --- |
| superpowers/writing-plans | Jesse Vincent / Superpowers | 为没看过代码库的工程师写精确到文件、接口、测试的计划 |
| mattpocock/codebase-design | Matt Pocock | 深模块、小接口、清晰 seam |
| mattpocock/to-tickets | Matt Pocock | 拆成可独立实现、可验证的垂直切片 |
| apple-design/apple-design | Peilin Wu | 界面方案先定取色、字号、布局与签名元素，再写实现（条件启用） |

### 开发 · 代码工程师

| 技能 | 作者/团队 | 作用 |
| --- | --- | --- |
| superpowers/executing-plans | Jesse Vincent / Superpowers | 按计划逐任务执行，TDD 作为每步门禁 |
| mattpocock/implement | Matt Pocock | 按 spec/ticket 实现，持续类型检查与测试 |
| mattpocock/tdd | Matt Pocock | 红-绿-重构与测试接缝纪律 |
| apple-design/apple-design | Peilin Wu | 写界面时守住可访问性下限、对比度、焦点与平台约定（条件启用） |

### 开发 · 完成度审计员

| 技能 | 作者/团队 | 作用 |
| --- | --- | --- |
| superpowers/verification-before-completion | Jesse Vincent / Superpowers | 没有新鲜验证证据，不允许声称完成 |
| getsentry/code-review | Sentry Engineering | 生产代码审查：运行时错误、性能、副作用、测试与设计 |
| getsentry/security-review | Sentry Engineering | 基于 OWASP 的高置信度安全审查 |
| apple-design/apple-design | Peilin Wu | 五镜审查界面：可访问性、平台约定、工艺、交互、文案（条件启用） |

### 测试 · 测试用例工程师

| 技能 | 作者/团队 | 作用 |
| --- | --- | --- |
| superpowers/test-driven-development | Jesse Vincent / Superpowers | 严格 TDD 行为约束：先看到失败，再实现 |
| playwright/playwright-skill | lackeyjb | Web/浏览器项目的真实自动化、响应式、UX、登录与链接检查（条件启用） |

### 测试 · 测试分析师

| 技能 | 作者/团队 | 作用 |
| --- | --- | --- |
| superpowers/systematic-debugging | Jesse Vincent / Superpowers | 先根因、后修复，建立紧反馈回路 |
| getsentry/code-review | Sentry Engineering | 从代码与测试证据判断风险 |
| getsentry/find-bugs | Sentry Engineering | 从完整 diff 和攻击面找 bug、安全与质量问题 |

### 开发/测试 · 缺陷修复工程师

| 技能 | 作者/团队 | 作用 |
| --- | --- | --- |
| mattpocock/diagnosing-bugs | Matt Pocock | 先建立可失败反馈回路，再最小化、假设、修复和回归 |
| superpowers/systematic-debugging | Jesse Vincent / Superpowers | 禁止症状补丁，强制根因调查 |
| mattpocock/tdd | Matt Pocock | 修复必须带回归测试 |

### 部署 · 部署工程师

| 技能 | 作者/团队 | 作用 |
| --- | --- | --- |
| superpowers/verification-before-completion | Jesse Vincent / Superpowers | 先验证再声称发布成功 |
| microsoft/azure-validate | Microsoft Azure | Azure 预部署验证：配置、IaC、RBAC、托管身份（条件启用） |
| microsoft/azure-deploy | Microsoft Azure | Azure 部署执行与错误恢复（条件启用） |
| cloudflare/wrangler | Cloudflare | Wrangler 部署、预览和资源管理（条件启用） |
| cloudflare/workers-best-practices | Cloudflare | Workers 生产配置与可观测性（条件启用） |

### 运维 · 运维工程师

| 技能 | 作者/团队 | 作用 |
| --- | --- | --- |
| superpowers/systematic-debugging | Jesse Vincent / Superpowers | 巡检、故障与恢复都先找根因 |
| microsoft/azure-diagnostics | Microsoft Azure | Azure 生产诊断：AppLens、Monitor、资源健康（条件启用） |
| microsoft/azure-reliability | Microsoft Azure | 区域冗余、ZRS、健康探针、多区域故障转移（条件启用） |
| microsoft/assess-observability-health | Microsoft Azure | 可观测性健康评估（条件启用） |
| cloudflare/web-perf | Cloudflare | Core Web Vitals、Lighthouse、真实用户指标（条件启用） |

### 复盘 · 复盘教练

| 技能 | 作者/团队 | 作用 |
| --- | --- | --- |
| mattpocock/retro | Matt Pocock | 从会话与交付过程提炼可执行的环境改进 |

### 对话 · 对话助手

| 技能 | 作者/团队 | 作用 |
| --- | --- | --- |
| superpowers/brainstorming | Jesse Vincent / Superpowers | 先挖掘真实意图和边界，再给方案 |
| mattpocock/to-spec | Matt Pocock | 把聊清楚的东西收成可执行规格，作为「用结论生成需求」的输入 |

## 3. 条件技能

平台技能只在项目匹配时注入，避免无关上下文：

| 技能 | 触发关键词 |
| --- | --- |
| Microsoft Azure 系列 | azure、azd、bicep、aks、app service |
| Cloudflare 系列 | cloudflare、wrangler、workers、pages |
| Playwright | playwright、browser、frontend、web、react、vue、svelte、next、astro |
| Apple Design | design、前端、界面、interface、react、vue、svelte、next.js、astro、electron、tauri、flutter、react native、web、ios、macos、swiftui |

Apple Design 在架构师、代码工程师、完成度审计员、缺陷修复工程师四个角色下条件启用：只有项目文本出现界面相关关键词时才注入，避免纯后端项目背上界面上下文。它的五镜（可访问性、平台约定、工艺、交互、文案）和具体数值门槛见技能 brief。

匹配字段：项目名称、客户、描述、技术栈、部署命令、部署 URL、健康检查 URL。

## 4. 来源与固定版本

| 来源 | 代表 | Stars | 许可证 | 固定提交 |
| --- | --- | --- | --- | --- |
| mattpocock/skills | Matt Pocock | 高影响力工程技能 | MIT | 255351f0a1d3a3a1b6fcf87200c1110f5e8c5777 |
| obra/superpowers | Jesse Vincent | 高影响力技能框架 | MIT | 22f0b463e7a5e579904dd6211a520321035526f7 |
| getsentry/skills | Sentry Engineering | 官方团队 | Apache-2.0 | a582c51ee29d0f35e6ac321340796f77d43da733 |
| microsoft/skills | Microsoft Azure | 官方团队 | MIT | 47eb3888eb42aef074fcb617931bf6e5934e45d9 |
| cloudflare/skills | Cloudflare | 官方团队 | Apache-2.0 | ff191de7d903788eceaf516a514ae7d3b56b924a |
| lackeyjb/playwright-skill | lackeyjb | 社区 Playwright 技能 | MIT | dd47a6a023e249eb1b36e9e943eab89d0900865d |
| dickwu/apple-design-skill | Peilin Wu | Apple HIG 审查与界面构建 | MIT（Apple 正文除外） | 244c4464ceac61de5aedbf5e406fe4734bade999 |

Stars 会变化，不在代码中固化排名；这里只记录来源与固定提交。

## 5. 排除的来源

| 来源 | 原因 |
| --- | --- |
| anthropics/skills | 固定提交没有明确 LICENSE 文件，不复制文本 |
| vercel-labs/agent-skills | 固定提交没有明确 LICENSE 文件，不复制文本 |
| Apple HIG 页面正文（apple-design-skill 的 `references/hig/`） | Apple 的版权，MIT 不覆盖，不随 FPE 分发；技能改为「页面名 + 复述」引用 |

前两者仍然可以在外部自行使用；FPE 不把无明确许可证的内容打包进仓库。

## 6. 注入方式

1. MODEL_ROLE_META 定义每个角色的基础技能 ID。
2. skills.ts 读取 manifest.json，按角色加载基础技能。
3. 条件技能根据项目文本匹配后追加。
4. 每个技能默认截断到约 2800 字符，避免上下文膨胀；`briefChars` 可为单个技能放宽上限（Apple Design 为 6400，用来容纳五镜与报告格式）。
5. 提示词只注入文本，不执行技能中的工具指令。
6. 技能头部标注 ID 与作者，便于审计与归属。

## 7. 如何新增技能

1. 选择许可证明确的仓库，固定提交。
2. 复制 SKILL.md 及必要参考文件到 skills/vendor/<vendor>/。
3. 复制 LICENSE 到 skills/vendor/<vendor>/LICENSE。
4. 在 manifest.json 增加 source 与 skill 条目：路径、阶段、角色、触发词、why。
5. 更新 THIRD_PARTY_NOTICES.md 与本文件。
6. 跑 typecheck、测试和一次真实模型提示词检查。

上游技能超过上下文预算时（例如 apple-design 的 SKILL.md 有 33KB），原文照常入库保证可审计，另写 `BRIEF.md` 作为注入用的摘要，并在 manifest 的 `path` 指向 brief、用 `briefChars` 说明预算。摘要必须写明它是 FPE 摘要、不是上游原文。

## 8. 相关文件

- skills/manifest.json
- skills/vendor/
- src/server/ai/skills.ts
- src/server/ai/prompts.ts
- src/shared/constants.ts
- THIRD_PARTY_NOTICES.md
- src/web/pages/SettingsPage.tsx
