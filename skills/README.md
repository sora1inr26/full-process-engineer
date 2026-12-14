# 技能资产

FPE 的模型提示词按「阶段 + 模型角色」注入公开专家/团队技能。技能文本以固定提交原样 vendoring，FPE 不修改上游内容。

## 来源

| 来源 | 代表 | 许可证 | 用途 |
| --- | --- | --- | --- |
| mattpocock/skills | Matt Pocock | MIT | 规格、领域建模、深模块、TDD、实现、诊断、复盘 |
| obra/superpowers | Jesse Vincent | MIT | 需求澄清、计划、执行、TDD、系统化调试、完成前验证 |
| getsentry/skills | Sentry Engineering | Apache-2.0 | 生产代码审查、找 bug、安全审查、文档共创 |
| microsoft/skills | Microsoft Azure | MIT | Azure 预部署验证、部署、可靠性、诊断、可观测性 |
| cloudflare/skills | Cloudflare | Apache-2.0 | Wrangler、Workers 最佳实践、Web 性能 |
| lackeyjb/playwright-skill | lackeyjb | MIT | 浏览器自动化、响应式/UX/登录/链接检查 |
| dickwu/apple-design-skill | Peilin Wu | MIT | Apple HIG 审查、界面构建与改进（界面项目条件启用） |

固定提交与每个技能的角色映射见 manifest.json。较长的上游技能用同目录的 `BRIEF.md`（FPE 自撰摘要）注入，原文一并保留，见 manifest 的 `briefChars`。

## 条件技能

平台技能只在项目匹配时注入：

- Azure：项目名称/描述/技术栈/部署命令包含 azure、azd、bicep、aks、app service
- Cloudflare：包含 cloudflare、wrangler、workers、pages
- Playwright：包含 playwright、browser、frontend、web、react、vue、svelte、next、astro
- Apple Design：包含 design、前端、界面、interface、react、vue、electron、tauri、flutter、react native、web、ios、macos

## 未纳入

评估过但未 vendoring：

- anthropics/skills：固定提交没有明确 LICENSE 文件
- vercel-labs/agent-skills：固定提交没有明确 LICENSE 文件

没有明确许可证的文本不复制进 FPE。dickwu/apple-design-skill 的 MIT 许可证只覆盖技能自身文本，Apple HIG 页面正文属于 Apple 的版权内容，因此 FPE 只复制 SKILL.md、精选参考文件与 assets，页面正文由技能以「页面名 + 复述」方式引用。

完整项目级矩阵见 docs/SKILLS.md；许可证见 THIRD_PARTY_NOTICES.md 和各 vendor 目录下的 LICENSE。
