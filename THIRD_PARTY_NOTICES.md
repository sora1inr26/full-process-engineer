# 第三方声明

FPE 的模型提示词会按阶段与角色注入以下公开技能。技能文本以固定提交原样 vendoring，FPE 不修改上游内容。

## 技能来源

| 来源 | 代表 | 许可证 | 本地许可证 | 固定提交 |
| --- | --- | --- | --- | --- |
| mattpocock/skills | Matt Pocock | MIT | skills/vendor/mattpocock/LICENSE | 255351f0a1d3a3a1b6fcf87200c1110f5e8c5777 |
| obra/superpowers | Jesse Vincent | MIT | skills/vendor/superpowers/LICENSE | 22f0b463e7a5e579904dd6211a520321035526f7 |
| getsentry/skills | Sentry Engineering | Apache-2.0 | skills/vendor/sentry/LICENSE | a582c51ee29d0f35e6ac321340796f77d43da733 |
| microsoft/skills | Microsoft Azure | MIT | skills/vendor/microsoft/LICENSE | 47eb3888eb42aef074fcb617931bf6e5934e45d9 |
| cloudflare/skills | Cloudflare | Apache-2.0 | skills/vendor/cloudflare/LICENSE | ff191de7d903788eceaf516a514ae7d3b56b924a |
| lackeyjb/playwright-skill | lackeyjb | MIT | skills/vendor/playwright/LICENSE | dd47a6a023e249eb1b36e9e943eab89d0900865d |
| dickwu/apple-design-skill | Peilin Wu | MIT | skills/vendor/apple-design/LICENSE | 244c4464ceac61de5aedbf5e406fe4734bade999 |

## Apple Design Skill 的范围

dickwu/apple-design-skill 的 MIT 许可证覆盖它自己的审查方法、检查项、参考文件与示例样式表。仓库里的 `references/hig/` 是 Apple Human Interface Guidelines 页面正文，版权属于 Apple，MIT 不覆盖，也不随本项目分发。

FPE 复制的范围：`SKILL.md`、`NOTICE.md`、`references/` 下的精选参考文件、`references/hig/liquid-glass.md`、`assets/apple-style.css`、`assets/exemplo.html`。FPE 另外写了 `BRIEF.md` 作为提示词摘要，文中声明它是 FPE 摘要而非上游原文，并要求模型引用时写成「页面名 + 复述」。

## 排除的来源

- anthropics/skills：固定提交没有明确 LICENSE 文件。
- vercel-labs/agent-skills：固定提交没有明确 LICENSE 文件。

FPE 不复制、打包或再分发这两个仓库的文本。

## MIT License

Copyright (c) 2026 Matt Pocock

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

同一 MIT 文本也适用于 obra/superpowers、microsoft/skills、lackeyjb/playwright-skill 与 dickwu/apple-design-skill（其版权行为 Copyright (c) 2026 Peilin Wu），具体版权行以各 vendor 目录下的 LICENSE 为准。

## Apache License 2.0

getsentry/skills 与 cloudflare/skills 使用 Apache License 2.0。完整文本保存在：

- skills/vendor/sentry/LICENSE
- skills/vendor/cloudflare/LICENSE

再分发时请保留对应的 LICENSE、NOTICE（如有）与版权声明。

## Electron / Chromium

Windows 桌面客户端使用 Electron 45 作为独立窗口运行时。

- Electron 许可证：MIT
- 发布文件：release/FPE/LICENSE
- Chromium 及第三方组件：release/FPE/LICENSES.chromium.html
- Electron 内置 Node.js；应用另带 node.exe 运行本地 API 服务

Electron 与 Chromium 的完整许可证文本随客户端发布，不在本文件重复摘录。

## 运行时依赖

主要依赖及其许可证（以 package-lock.json 与各包 LICENSE 为准）：

| 包 | 用途 | 许可证 |
| --- | --- | --- |
| electron | 桌面窗口 | MIT |
| react / react-dom | UI | MIT |
| react-router-dom | 路由 | MIT |
| hono / @hono/node-server | HTTP | MIT |
| zod | 输入校验 | MIT |
| react-markdown / remark-gfm | Markdown | MIT |
| lucide-react | 图标 | ISC |
| mammoth | DOCX 文本提取 | BSD-2-Clause |
| unpdf | PDF 文本提取 | MIT |
| vite | 构建 | MIT |
| vitest | 测试 | MIT |
| tsup | 服务端打包 | MIT |
| typescript | 类型系统 | Apache-2.0 |

发布或再分发前请以实际安装版本为准复核许可证。
