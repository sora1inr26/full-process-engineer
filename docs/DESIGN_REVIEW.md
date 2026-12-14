# 界面审计报告 · FPE 1.5.0

> 用 `skills/vendor/apple-design`（Apple Design Skill，固定提交 `244c446`）的五镜方法审查 FPE 桌面客户端与 Web 模式。
> 审查日期：2026-12-14。材料：`src/web/` 源码、1440×900 / 1100×760 / 390×844 三档截图、以及从实际 CSS 变量算出的对比度。
>
> **引用口径**：Apple HIG 页面正文属于 Apple 版权，不随仓库分发（见 THIRD_PARTY_NOTICES.md）。下面写成
> `页面 · 小节` 并复述规则，没有逐字引用；这些引用未与 Apple 原文逐条核对，需要精确措辞时请对照 developer.apple.com。

## Summary

评级：**Good**（修复 Critical 项后）。FPE 的界面有明确主张——近黑控制台、单色阶 + 一个强调色、五阶段流水线横向贯穿每条工作流——不是模板拼装出来的。问题集中在键盘与辅助技术路径，而不是视觉审美：焦点管理、ARIA 语义、系统偏好响应这三块此前基本缺失。本轮把它们补齐，并顺手收掉了强调色被选中态稀释的问题。

## 实测数值

从 `src/web/styles.css` 与 `src/web/desktop.css` 的变量计算（WCAG 2.1 相对亮度法）：

| 组合 | 对比度 | 门槛 | 结论 |
| --- | --- | --- | --- |
| `--text #edf3f8` on `--panel #0e1620` | 16.27:1 | 4.5:1 | 通过 |
| `--muted #a6b7c8` on `--panel` | 8.86:1 | 4.5:1 | 通过 |
| `--faint #8094a8` on `--panel` | 5.82:1 | 4.5:1 | 通过 |
| `--faint` on `--panel-2 #111c27` | 5.51:1 | 4.5:1 | 通过 |
| `--accent #c8ff4d` on `--panel` | 15.48:1 | 4.5:1 | 通过 |
| `#071008` on `--accent`（主按钮文字） | 16.44:1 | 4.5:1 | 通过 |
| `--red #ff7a7a` on `--panel` | 7.21:1 | 4.5:1 | 通过 |
| 边框 `--line-strong #2a3d4f` on `--panel` | 1.63:1 | 3:1（非文本） | 偏弱，见下 |

文字对比度全部达标，不需要改配色。唯一偏软的是卡片与按钮的非文本边界（1.63:1），但它旁边通常还有背景色差与层级阴影，暂列 Low。

## Critical / High（本轮已修复）

### 1. 对话框不接管焦点 —— Critical

- **What**：`role="dialog" aria-modal="true"` 已经声明，但打开后焦点仍留在背景的触发按钮上，Tab 会走到遮罩后面的页面；关闭后焦点停在被移除的元素上，落到 `body`。
- **Why**：`modality` 与 `accessibility` 的口径是：模态视图要让辅助技术知道其余界面不可用，同时键盘必须能进去、也必须能出来。只写 ARIA 不搬焦点，等于告诉读屏软件一件事、让键盘做另一件事。
- **Fix**：新增 `src/web/lib/useDialogFocus.ts`：记住打开前的焦点元素、打开时把焦点送入对话框、Tab/Shift+Tab 在内部循环、关闭时归还焦点；`Modal` 增加 `aria-labelledby`（标题）与 `tabIndex={-1}`。命令面板复用同一钩子但首个焦点落在搜索框。
- **复核**：打开「新建工作区」→ 焦点在名称输入框 → Tab 六次不离开对话框 → Esc 后焦点回到「新建工作区」按钮。

### 2. 首屏抢焦点，跳转链接形同不存在 —— High

- **What**：`Shell` 在每次路由 effect 里 `focus()` 主区域，包括首屏挂载；键盘用户的第一个 Tab 直接落进内容区，读屏用户拿不到「跳到主内容」这个出口（当时也没有）。
- **Why**：`accessibility` 要求键盘可达且顺序合理；一个可跳过的重复导航是桌面应用的常规礼节。
- **Fix**：只在路由**变化**时把焦点移入内容区，首屏保留文档顺序；新增 `.skip-link`「跳到主内容」，`<main id="main-content">`。

### 3. 身份切换器与搜索框的焦点环被删除 —— High

- **What**：`.role-picker select { outline: none }`、`.search-box input { outline: none }` 把原生焦点环关掉，外层 label 也没有替代样式。键盘用户看不到焦点在哪。
- **Why**：焦点可见是键盘操作的前提；删除原生样式必须提供等价替代。
- **Fix**：把环移到外层容器 `.role-picker:has(select:focus-visible)`、`.search-box:has(input:focus-visible)`；输入框焦点光晕从 `rgba(200,255,77,0.06)` 提到 `0.22`，边框到 70% 透明度。

### 4. 异步反馈对读屏不可见 —— High

- **What**：保存、测试连接、执行命令的结果都走 toast，但容器没有任何 live region；读屏用户不会被告知成功或失败。
- **Why**：`feedback` 的原则是反馈必须在界面里、并且能被感知；只在视觉上浮出一个气泡不满足“可感知”。
- **Fix**：`.toasts` 容器加 `role="region" aria-label="通知" aria-live="polite"`，错误 toast 用 `role="alert"`。

### 5. 假表格语义 —— High

- **What**：仪表盘项目列表是 `div` + `role="table"`/`role="row"`，但没有 `columnheader`/`cell`，行本身是链接。读屏会把一个结构不完整的表格念出来。
- **Why**：`lists-and-tables` 的立场是语义要跟结构一致；只用网格布局做出表格外观时，用列表语义更诚实。
- **Fix**：容器 `role="list"`、行 `role="listitem"`、表头 `aria-hidden="true"`；进度条从裸 `aria-label` 改为 `role="img"` + `aria-label="2/5 阶段完成"`。

### 6. 系统偏好只响应了一项 —— High

- **What**：只有 `prefers-reduced-motion`，降低透明度、提高对比、强制颜色都没处理；侧栏与顶栏的 `backdrop-filter: blur(18px)` 在“降低透明度”下依旧是毛玻璃。
- **Why**：`accessibility` 要求每个系统级偏好都有答案；`materials` 说半透明材质只在浮动功能层使用，而且必须能被关掉。
- **Fix**：新增四个媒体查询：降低透明度时侧栏/顶栏/遮罩改不透明，降低动效时去掉位移与过渡，提高对比时边框加深、最弱文字升一级，强制颜色时用 `CanvasText` 保住边框与结构。

### 7. 触控命中区不足 —— High（仅触控设备）

- **What**：`@media (pointer: coarse)` 已覆盖 `.btn`、输入框、`.nav-link`，但 `.icon-btn`（28px）、`.btn-icon`（32px）、项目行仍是小目标。iOS 口径是 44×44pt。
- **Why**：命中区小于指腹宽度时误触率明显上升，而图标按钮恰好是删除、刷新、关闭这类高后果操作。
- **Fix**：`(pointer: coarse)` 下图标按钮 44×44、项目行最小 44px。

## Medium / Low（本轮已处理）

### 8. 强调色被选中态稀释 —— Medium

- **What**：`--accent` 同时是主按钮底色、导航选中文字、徽标、进度标记、链接 hover。同一种颜色承担五六种含义。
- **Why**：`color` 的原则是一个颜色一件事；`branding` 建议品牌色留给主操作与状态，移到内容层之外的选中态用中性表现。
- **Fix**：导航选中态改为中性底 `#191e23` + 3px 强调色指示条（`::before`），与项目行选中态一致；主按钮、状态徽标继续用强调色。

### 9. 元数据字号低于可读下限 —— Medium

- **What**：桌面皮肤里存在 8px（`.statusbar kbd`）、8.5px（`.command-search kbd`）、9px（`.skill-chars`、`.brand-copy span`）、9.5px（`.statusbar`、`.sidebar-label`）等字号，而 Apple 桌面最小字号是 10pt（约 13px）。
- **Why**：`typography` 的最小字号不是审美偏好，是视力与缩放的下限。
- **Fix**：在 `desktop.css` 末尾加统一“字号地板”：元数据 11px、键盘提示 10.5px。实测页面最小字号从 8px 变为 10px（仍有 10px 的分布条标签与流水线阶段标签，是刻意保留的密集标签）。
- **说明**：正文 15px 低于 Apple 桌面默认 13pt，这是 FPE 有意选择的控制台密度，未改；需要时用系统缩放而不是继续压字号。

## Craft notes

- **主张**：五阶段流水线 + 单色阶 + 一个强调色，像工程仪表盘，而不是通用 SaaS。这条主张在 1.4.0 之前就成立，本轮没有削弱它。
- **签名元素**：项目页顶部的阶段卡带（需求→开发→测试→部署→运维，带阶段号与状态）。它承载真实顺序信息，属于“结构编码信息”，不是装饰。
- **01–05 编号**是合理的：它对应真实流水线顺序，不是给并列内容硬编号。
- **可删的一件东西**：右上角的「网页打开」在桌面客户端里与「本地」状态胶囊语义重叠；如果后续要减负，这是候选。
- **语气**：文案说清做了什么（「上传材料」「生成计划」「批准并提交测试」），错误给补救路径，空状态给下一步。这块本来就健康，不需要动。

## Platform notes

- **Electron 桌面**：所有命令都在界面里可点，但没有应用菜单栏。`the-menu-bar` 的口径是桌面应用的每条命令都能从菜单栏到达。本轮未新增菜单栏——它需要 Electron 主进程改造（`main.cjs` + IPC），属于独立任务，列为**未处理**。
- **Web 模式**：`<main>` 有可聚焦区域与跳转链接；路由切换更新标题并移入焦点。移动宽度下内容在 `.page` 内滚动，实测底部没有内容被状态栏遮挡。
- **仍未处理（Low）**：卡片与按钮的非文本边界 1.63:1；`Modal` 遮罩点击即关闭，对“填了一半的表单”没有二次确认（HIG 建议可撤销或确认）；深链接进入表单类页面时没有恢复上次焦点位置。

## 复核方式

```powershell
npm run dev                 # 5173 前端 + 8787 API
npm run typecheck
npm test
```

截图与键盘路径的自动化检查脚本在 `.tmp/`（`shoot.mjs`、`a11y-check.mjs`），不随仓库分发。
复核清单：首屏第一处 Tab = 跳到主内容；对话框内 Tab 循环、Esc 归还焦点；`prefers-reduced-motion` 下无位移；`forced-colors` 下边框可见；触控设备图标按钮 44px。
