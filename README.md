# FPE · Full Process Engineer

**一个人，完成整个软件生命周期。**

当前版本：**v1.7.0**

FPE 是一个本地优先的全流程工程工作台。它把需求、开发、测试、部署、运维收进同一个可审计的项目空间：模型负责执行，人负责判断；每一步都有产物、审核门、版本和回退路径。

![FPE dashboard](docs/assets/dashboard.png)

![FPE project workspace](docs/assets/project-development.png)

## 为什么做 FPE

独立工程师做项目，难点通常不是“写不出代码”，而是：

- 客户材料、需求、代码、测试、部署信息散落在不同工具里；
- 模型生成得很快，但缺少审核门，错误会被放大；
- 需求一变，下游的计划、代码、测试、部署全部失去一致性；
- 项目结束后经验留不下来，下一个项目重新踩坑。

FPE 用一个**阶段状态机 + 产物版本 + 人工审核门 + 跨项目经验库**把这些问题收进同一条流水线。

## 核心能力

### 1. 多项目工作区

每个项目有独立的材料、工作区、产物、测试、部署、运维与活动记录。工作区是真实目录，可直接用 VS Code 打开。

### 2. 需求闭环：M1 → M2 → PM

1. 上传客户材料（Markdown、TXT、PDF、DOCX、JSON、CSV 等）。
2. **M1 需求工程师**把原始材料转写为面向代码模型的需求规格。
3. **M2 需求分析师**审查完整性、一致性、可测试性、可实现性与范围，再生成人类可读需求。
4. **PM 审核**：批准后形成需求基线；驳回则带着补充理解重新执行 M1 → M2，历史版本保留。

需求文档采用「速读摘要 + 阅读目录 + 可折叠章节」，避免一上来就被长文淹没。

![需求阅读模式](docs/assets/requirements-reader.png)

### 3. 开发闭环：计划 → 代码 → 审计 → DEV

1. 架构模型生成开发计划，DEV 可驳回并附意见，计划会重新生成。
2. 计划通过后，代码模型把完整文件写入项目工作区。
3. 完成度审计员逐条核对需求与代码证据。
4. DEV 验收后提交测试。工作区支持在线编辑与 vscode:// 打开。

### 4. 测试闭环：用例 → 执行 → 缺陷 → 回归

- 需求基线批准后自动生成测试用例，经测试分析师校验、QA 审核。
- DEV 提交后执行真实测试命令，保留退出码、输出和耗时。
- 失败自动拆成缺陷，回到开发区；DEV 可触发自动修复，修复后重新提交。
- 测试通过后部署区才解锁。

### 5. 部署与运维

- 部署计划 → DEP 审核 → 执行命令/记录手动部署 → 健康检查/人工验证。
- 验证通过后运维区解锁：RUN 发起运维请求、生成维护计划、审核、执行任务清单、健康巡检。
- 失败和回滚路径都保留记录。

**运维资料与自动化（v1.1）**

- 运维资料库：配置项、secret、端点、证书、运行手册和 Azure publish settings 等文档集中记录。
- 敏感配置与文档使用 AES-256-GCM 加密保存，列表默认脱敏。
- 模型默认只看到名称、环境变量名和备注；需要读取敏感值时必须显式授权，输出仍要求不回显密钥。
- 运维助手结合资料生成诊断、命令模板、验证与回滚方案。
- 自动化执行支持把选中的配置注入为环境变量，再在工作区执行命令；命令输出可审计。
- 维护周期支持「长期维护」或「截止到某天」，到期后停止新建运维请求、生成计划和自动化。
- 到期倒计时：证书、域名、密钥、License、合同、备份等事项按剩余天数排序，并进入模型上下文。

![维护周期](docs/assets/maintenance.png)

![到期倒计时](docs/assets/reminders.png)

![运维资料库](docs/assets/ops-assets.png)

![运维自动化](docs/assets/ops-automation.png)

### 6. 需求变更

变更请求 → 模型影响分析 → PM 决策。批准后：

- 当前需求基线与下游产物被标记失效；
- 历史版本保留；
- 变更内容自动进入下一次需求生成上下文；
- 重新走需求、开发、测试、部署。

### 7. 跨项目经验库

项目复盘会提炼成结构化经验，打上技术栈与流程标签。新项目生成需求时，系统按相关度自动召回经验，注入提示词。

### 8. 每个工作区独立模型配置

- **全局默认**：在「全局设置」配置 11 个模型角色。
- **项目覆盖**：在每个项目的「项目模型」里覆盖任意角色，其他项目不受影响。
- 解析优先级：项目覆盖 → 全局设置 → 环境变量密钥。
- 支持本地模拟模型（离线演示完整流程）与任意 OpenAI 兼容端点。
- API Key 使用 AES-256-GCM 加密存储，前端只显示“是否已配置”。

### 9. 超级管理员

admin 拥有所有工作区、所有阶段、所有审核动作的权限，并且是唯一可以删除项目的角色；其他角色（PM / DEV / QA / DEP / RUN）按职责限制。通过顶栏身份切换器切换。

### 10. 工程技能

提示词按阶段注入固定版本的专家/团队技能，包括 Matt Pocock、Jesse Vincent 的 Superpowers、Sentry Engineering、Microsoft Azure、Cloudflare、Playwright 与 Apple Design 社区技能。平台技能会根据项目技术栈条件启用。完整矩阵见 [docs/SKILLS.md](docs/SKILLS.md)，许可证见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。

![阶段技能矩阵](docs/assets/skills-matrix.png)

### 11. 项目对话：先问清楚，再动手

流水线里的模型是一次性生成，需求含糊时只能靠猜。FPE 给每个项目加了一个「对话」页签：

- 多轮对话，历史以真正的 chat messages 传给模型（不是塞进提示词）；
- 模型可以反问，反问渲染成文本、选项、是/否三种卡片，回答作为下一轮上下文；
- 信息够了才给结论、理由、取舍与下一步；点「用结论生成需求」把它作为补充输入触发 M1，仍然要过 PM 审核；
- 每一轮都落 runs 与活动记录，对话可清空，已有产物不受影响。

### 12. 本地预览：先看效果，再提交测试

开发阶段不该只看代码。项目设置里填**预览命令**（例如 `npm run dev`）和**预览端口**（例如 `5173`），开发页会出现「预览」面板：

- 「启动预览」在工作区里执行这条命令，FPE 等端口就绪后把状态标成「运行中」；
- 默认「在浏览器打开」，「内嵌查看」切出 iframe 直接看；
- 支持停止、重新启动、刷新帧，日志留在面板里（最近 120 行）；
- 只有 DEV 与超级管理员能起停，动作都进活动记录。

## 快速开始

要求：**Node.js >= 24**（使用内置 node:sqlite）。

~~~bash
npm install
npm run dev
~~~

打开 <http://127.0.0.1:5173>。API 在 <http://127.0.0.1:8787>。

![首次使用导览](docs/assets/onboarding.png)

![使用指南](docs/assets/guide.png)

首次进入会自动展示 5 步导览；之后可以随时从左侧「使用指南」打开完整教程。

首次体验可以另开一个终端，在开发服务器运行时执行：

~~~bash
npm run seed
~~~

它会创建一个完整的「客户服务门户」演示项目（走到部署、复盘、运维），以及一个等待需求生成的「品牌官网改版」项目。

### 开源与许可

本项目以个人项目身份开源，使用 [MIT License](LICENSE)。发布前已完成 [OPEN_SOURCE_CLEARANCE.md](OPEN_SOURCE_CLEARANCE.md) 中记录的权属与仓库卫生检查。部分代码和文档在 AI 辅助下完成，并经过人工审阅；本项目不对第三方素材主张额外权利。

演示项目中的客户名称、项目名称和材料均为虚构示例，不对应任何真实客户。

### Windows 桌面客户端

打包成带 Electron 桌面壳、React 工作台、Node 运行时、技能资产和数据的便携目录，并自动创建桌面图标：

~~~powershell
npm run package:win
~~~

产物：

~~~text
release/FPE/FPE.exe
~~~

双击 FPE.exe 打开的是原生客户端窗口，不是浏览器：没有地址栏、标签页或外部浏览器窗口。客户端会启动本地服务、加载工作台。点击右上角 × 不会退出，而是隐藏到系统托盘；左击托盘图标恢复窗口，右击托盘图标选择「退出 FPE」才会停止服务。

![FPE 桌面客户端](docs/assets/electron-client.png)

![FPE React 工作区](docs/assets/electron-project.png)

FPE.exe 是 Electron 客户端入口，node.exe、dist、skills、data 需要与它同目录。客户端加载 React 工作台，但不会打开浏览器窗口；SQLite 和项目工作区保持可写、可备份。

打包细节见 [packaging/README.md](packaging/README.md)。

### 网页版

桌面客户端和浏览器共用同一套 React 工作台。桌面端顶部显示「网页打开」，用系统浏览器打开 `http://127.0.0.1:8787/`；浏览器端识别为 Web 模式，顶部显示「网页版」。

![FPE 网页版](docs/assets/web-wide.png)

![FPE 移动网页版](docs/assets/web-mobile.png)

网页版针对浏览器做了这些调整：

- 页面标题随路由更新，例如「项目总览 · FPE」
- 切换页面自动回到顶部，并把焦点移到内容区
- 直接访问 `/projects/:id`、`/knowledge`、`/settings` 等深链接
- 窄屏自动切换单列布局，项目表格收起次要列
- 手机宽度使用抽屉式侧栏，按钮和输入框保持触控尺寸
- 浏览器端隐藏重复的「网页打开」，改为「网页版」状态标识

### 生产模式

~~~bash
npm run build
npm start
~~~

打开 <http://127.0.0.1:8787>。

### 测试

~~~bash
npm test
~~~

- 18 个自动化测试：权限、结构化输出解析、项目 API、角色门禁、M1 → M2 流程、项目设置、路径安全、项目模型覆盖、超管删除、运维资产与自动化、维护周期与倒计时、技能矩阵与条件启用。
- scripts/e2e-smoke.mjs 是完整 HTTP 闭环冒烟测试，需要服务已启动：

~~~bash
node scripts/e2e-smoke.mjs
~~~

## 数据与备份

默认写入：

~~~text
data/
  fpe.db                 SQLite 数据库
  .secret                API Key 加密主密钥（自动生成）
  projects/<projectId>/
    documents/           客户材料
    workspace/           代码工作区
    artifacts/           预留产物目录
    deploy/              预留部署目录
~~~

备份整个 data/ 目录即可迁移。不要把 data/.secret 提交到版本库。

## 配置真实模型

1. 打开「全局设置」。
2. 选择角色，提供商改为「OpenAI 兼容 API」。
3. 填写模型 ID、Base URL、API Key，点击「测试」。
4. 保存。
5. 如需项目级覆盖，进入项目 →「项目模型」。

兼容任意实现 /chat/completions 的服务。默认请求参数：temperature、max_tokens=8000、非流式。

## 技术栈

- Node.js 24 · TypeScript
- Hono API · node:sqlite · 原生 fetch
- React 19 · Vite 8 · React Router · react-markdown
- Vitest
- 零 ORM、零原生扩展；模块化单体
- 前端无 UI 框架，使用自有设计系统

## 目录

~~~text
src/
  shared/       类型、常量、Zod schema
  server/
    ai/         模型路由、提示词、模拟模型、Provider
    db/         SQLite 客户端、迁移、仓储
    domain/     权限、阶段状态机
    features/   按业务能力组织的应用服务
    http/       Hono 路由与错误边界
    services/   工作区、进程、文件提取、事件
    workflow/   异步任务队列、上下文、处理器
  web/
    components/ 设计系统与通用组件
    views/      五个阶段 + 对话 + 变更 + 模型 + 活动
    pages/      总览、项目、经验库、设置
skills/         固定版本的阶段专家技能矩阵
tests/          单元与 API 集成测试
docs/           架构、流程、API、ADR、术语表
scripts/        开发启动、演示数据、端到端冒烟
~~~

## 设计文档

- [项目介绍（详细版）](PROJECT_INTRODUCTION.md)
- [阶段技能矩阵](docs/SKILLS.md)
- [UI 可读性与交互规范](docs/UI_GUIDELINES.md)
- [界面审计报告（Apple HIG）](docs/DESIGN_REVIEW.md)
- [架构](docs/ARCHITECTURE.md)
- [操作手册](docs/WORKFLOW.md)
- [API](docs/API.md)
- [术语表](docs/GLOSSARY.md)
- [编码标准](CODING_STANDARDS.md)
- [安全说明](SECURITY.md)
- [更新日志](CHANGELOG.md)
- [ADR 0001：本地优先的模块化单体](docs/adr/0001-local-first-modular-monolith.md)
- [ADR 0002：模型路由与人工审核门](docs/adr/0002-model-routing-and-review-gates.md)
- [ADR 0003：固定版本工程技能](docs/adr/0003-vendored-engineering-skills.md)
- [ADR 0004：阶段专家技能矩阵](docs/adr/0004-stage-skill-matrix.md)

## 当前边界

FPE 当前是**单操作者、本地优先**的应用：

- 没有登录、团队协作、多租户计费；
- 角色是“责任帽子”，用于流程门禁与审计身份，不是安全边界；
- 部署命令与测试命令在项目工作区执行，拥有当前用户权限，请只导入可信项目；
- 真实模型的输出仍需要人工审核，FPE 不承诺模型输出正确。

这些边界在 [SECURITY.md](SECURITY.md) 中有完整说明。
