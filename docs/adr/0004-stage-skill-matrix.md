# ADR 0004：阶段专家技能矩阵

- 状态：接受
- 日期：2026-11-30

## 背景

最初的技能层只包含 mattpocock/skills。它覆盖规格、深模块、TDD、实现、诊断和复盘，但对需求澄清、生产代码审查、安全、Azure/Cloudflare 部署、可观测性和浏览器测试的覆盖不够。

FPE 的阶段不同，需要的“专家视角”也不同。把所有技能一次性注入会稀释注意力；只用一个作者的技能又覆盖不了完整生命周期。

## 决策

1. 建立阶段 × 角色的技能矩阵。
2. 只收录有明确宽松许可证的公开仓库。
3. 固定提交、保留 LICENSE、原样 vendoring。
4. 每个角色有 1-3 个基础技能。
5. 平台技能按项目文本条件启用。
6. 设置页按阶段展示来源、作者、作用、许可证和触发条件。
7. 单技能注入约 2800 字符，避免上下文膨胀。
8. 技能只作为提示词约束；FPE 不向模型暴露 skill 自带脚本或工具链。

## 选型

- 需求：Matt Pocock 的 to-spec/domain-modeling；Jesse Vincent 的 brainstorming；Sentry 的 doc-coauthoring。
- 开发计划：Superpowers 的 writing-plans；Matt Pocock 的 codebase-design/to-tickets。
- 代码：Superpowers 的 executing-plans；Matt Pocock 的 implement/tdd。
- 审计：Superpowers 的 verification；Sentry 的 code-review/security-review。
- 测试：Superpowers 的 TDD；Sentry 的 code-review/find-bugs；Playwright 条件技能。
- 修复：Matt Pocock 的 diagnosing-bugs；Superpowers 的 systematic-debugging；Matt Pocock 的 TDD。
- 部署：Superpowers 的 verification；Microsoft Azure validate/deploy；Cloudflare Wrangler/Workers。
- 运维：Superpowers 的 systematic-debugging；Microsoft Azure diagnostics/reliability/observability；Cloudflare web-perf。
- 复盘：Matt Pocock 的 retro。

## 条件技能

- Azure：azure、azd、bicep、aks、app service。
- Cloudflare：cloudflare、wrangler、workers、pages。
- Playwright：playwright、browser、frontend、web、react、vue、svelte、next、astro。

匹配项目名称、客户、描述、技术栈、部署命令、部署 URL、健康检查 URL。

## 排除

- anthropics/skills：固定提交没有明确 LICENSE 文件。
- vercel-labs/agent-skills：固定提交没有明确 LICENSE 文件。

不复制、不打包、不再分发无明确许可证的文本。可以保留 GitHub 链接作为外部参考，但不进入提示词。

## 后果

正面：

- 每个阶段都有更贴近任务的专家视角；
- 平台技能只在相关项目出现，减少噪声；
- 来源、版本、许可证和触发条件可审计；
- 设置页可以直接看到矩阵。

负面：

- 维护多个 vendor 的许可证与提交；
- 技能文本会占用提示词预算；
- 平台技能需要持续更新；
- “顶尖”是领域判断，不是绝对排名。

缓解：

- 固定提交与版本号；
- 每技能截断；
- 条件匹配；
- 单元测试验证来源数量与 Azure 条件；
- 新增技能必须走 manifest、LICENSE、docs/SKILLS.md 和测试。
