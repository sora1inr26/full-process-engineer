import type { ModelRole } from '../../shared/constants';
import { MODEL_ROLE_META } from '../../shared/constants';
import { config } from '../config';
import { buildSkillContext } from './skills';
import type { AiTask, PromptContext } from './types';

function clip(text: string, max: number): string {
  if (text.length <= max) return text;
  return text.slice(0, max) + '\n\n...[上下文已截断]';
}

function docBlock(ctx: PromptContext, max = 18000): string {
  if (ctx.documents.length === 0) {
    return '（没有上传原始材料。只能依据项目描述推导，并明确标注假设。）';
  }
  return clip(
    ctx.documents
      .map(function (doc) {
        return (
          '### 文件：' +
          doc.originalName +
          '\n类型：' +
          doc.kind +
          ' · 提取字符数：' +
          doc.textLength +
          '\n\n' +
          (doc.extractedText || '（无法提取文本）')
        );
      })
      .join('\n\n'),
    max,
  );
}

function artifactBlock(ctx: PromptContext, keys: string[], max = 30000): string {
  const selected = keys
    .map(function (key) {
      return ctx.artifacts[key] ? '### ' + key + '\n' + ctx.artifacts[key] : '';
    })
    .filter(Boolean);
  if (selected.length === 0) return '（尚无相关产物）';
  return clip(selected.join('\n\n'), max);
}

function lessonBlock(ctx: PromptContext): string {
  if (ctx.lessons.length === 0) return '（暂无跨项目经验）';
  return clip(
    ctx.lessons
      .map(function (lesson) {
        return (
          '- [' +
          lesson.tags.join(', ') +
          '] ' +
          lesson.title +
          '：' +
          lesson.summary +
          (lesson.content ? '\n  详情：' + lesson.content.slice(0, 600) : '')
        );
      })
      .join('\n'),
    9000,
  );
}

function workspaceBlock(ctx: PromptContext, max = 26000): string {
  if (ctx.workspace.files.length === 0 && ctx.workspace.tree.length === 0) {
    return '（工作区为空）';
  }
  const files = ctx.workspace.files
    .map(function (file) {
      return '### ' + file.path + '\n~~~\n' + file.content + '\n~~~';
    })
    .join('\n\n');
  return clip('文件树：\n' + ctx.workspace.tree.join('\n') + '\n\n关键文件：\n' + files, max);
}

function opsAssetBlock(ctx: PromptContext): string {
  if (ctx.opsAssets.length === 0) return '（暂无运维资料。可在运维区「资料」中记录配置项或上传发布配置文件。）';
  return clip(
    ctx.opsAssets
      .map((asset) => {
        const lines = [
          '- [' + (asset.kind === 'config' ? '配置' : '文档') + '] ' + asset.name,
          '  环境：' + asset.environment + ' · 分类：' + asset.category + (asset.envName ? ' · 环境变量：' + asset.envName : ''),
          '  敏感：' + (asset.isSecret ? '是' : '否') + (asset.mimeType ? ' · 类型：' + asset.mimeType : ''),
        ];
        if (asset.notes) lines.push('  备注：' + asset.notes);
        const value = ctx.opsAssetValues[asset.id];
        if (value) {
          lines.push('  内容：\n' + clip(value, 5000));
        } else if (asset.isSecret) {
          lines.push('  内容：<已脱敏。用户未授权模型读取敏感值，只能参考名称与环境变量。>');
        } else {
          lines.push('  内容：' + (asset.valuePreview || '（空）'));
        }
        return lines.join('\n');
      })
      .join('\n\n'),
    30000,
  );
}

function reminderBlock(ctx: PromptContext): string {
  const active = ctx.opsReminders.filter((reminder) => reminder.status === 'active');
  if (active.length === 0) return '（暂无未完成的到期提醒）';
  return active
    .map((reminder) => {
      const timing =
        reminder.daysLeft < 0
          ? '已过期 ' + Math.abs(reminder.daysLeft) + ' 天'
          : reminder.daysLeft === 0
            ? '今天到期'
            : '剩余 ' + reminder.daysLeft + ' 天';
      return '- [' + reminder.category + '] ' + reminder.title + ' · ' + reminder.dueDate + ' · ' + timing + (reminder.notes ? '\n  ' + reminder.notes : '');
    })
    .join('\n');
}

function feedbackBlock(ctx: PromptContext): string {
  if (!ctx.feedback.trim()) return '（无人工反馈）';
  return '## 人工反馈（必须逐条回应）\n' + clip(ctx.feedback, 8000);
}

function common(ctx: PromptContext): string {
  const p = ctx.project;
  return [
    '## 项目事实',
    '- 项目名：' + p.name,
    '- 客户：' + (p.client || '未填写'),
    '- 技术栈：' + (p.techStack || '未指定'),
    '- 当前阶段：' + p.currentStage,
    '- 项目描述：' + (p.description || '未填写'),
    '- 测试命令：' + (p.testCommand || '未配置'),
    '- 健康检查：' + (p.healthUrl || '未配置'),
    '- 日期：' + new Date().toISOString().slice(0, 10),
    '',
    '## 跨项目经验（仅供参考，不要硬套）',
    lessonBlock(ctx),
    '',
    feedbackBlock(ctx),
  ].join('\n');
}

interface TaskSpec {
  role: ModelRole;
  objective: string;
  instructions: string;
  output: string;
  includeDocs?: boolean;
  includeArtifacts?: string[];
  includeWorkspace?: boolean;
  includeTestRun?: boolean;
  includeDefects?: boolean;
  includeChange?: boolean;
  includeOps?: boolean;
  includeAssets?: boolean;
  includeReminders?: boolean;
  includeChat?: boolean;
}

const specs: Record<AiTask, TaskSpec> = {
  requirements_spec: {
    role: 'm1_requirement_author',
    objective: '把客户材料转译为面向代码模型的需求规格。',
    instructions: [
      '你收到的材料可能不完整、术语不统一。不要向客户提问，直接形成可执行规格，并把不确定项放进「假设与开放问题」。',
      '必须包含：问题陈述、目标、角色、带 ID 的功能需求（每条有可测试的验收标准）、非功能需求、数据与状态、范围边界、开放问题。',
      '功能需求使用 FR-001 编号，验收标准必须能被测试观察。不要写具体代码。',
      '整份规格控制在 1800-2600 个汉字；原始材料只做摘要，不要复制全文；功能需求用表格承载，避免重复叙述。',
    ].join('\n'),
    output: '输出 Markdown。标题为「<项目名> · 面向代码模型的需求规格」。不要输出 JSON，不要寒暄。',
    includeDocs: true,
  },
  requirements_review: {
    role: 'm2_requirement_analyst',
    objective: '审查 M1 需求规格，找出会导致开发返工的问题，并给出可执行的修订建议。',
    instructions: [
      '从完整性、一致性、可测试性、可实现性、范围控制五个维度审查。每条发现标注严重度（高/中/低）并引用具体 FR/NFR。',
      '不要重写整份规格，只输出审查报告。结论必须是「通过」「有条件通过」「不通过」之一。',
      '重点检查：验收标准是否可观察、状态与数据是否明确、边界与非目标是否清楚、是否存在代码模型会自行发明的空白。',
      '报告控制在 700-1100 个汉字，最多列 6 条发现；只写高价值问题，不要复述规格全文。',
    ].join('\n'),
    output: '输出 Markdown。标题为「M2 需求审查报告」。',
    includeDocs: true,
    includeArtifacts: ['requirements_spec'],
  },
  requirements_prd: {
    role: 'm2_requirement_analyst',
    objective: '吸收审查意见，生成人类可读、可作为需求基线的最终需求文档。',
    instructions: [
      '以 M1 规格和 M2 审查报告为输入，修复审查中发现的问题。保留可追溯的 FR/NFR 编号。',
      '文档要兼顾 PM、开发、测试三类读者：先给一页摘要，再给用户故事、功能范围、关键流程、非功能要求、验收与发布标准、开放问题、术语表。',
      '不要输出代码。不要把未确认的信息写成事实；无法确认的放进开放问题。',
      '最终文档控制在 1400-2200 个汉字（表格不计）；一页摘要不超过 180 字；功能范围用表格承载；不要重复 M1 全文；开放问题最多 5 条；章节最多 10 个。',
      '目标是让 PM 在 3 分钟内读完并做出判断，而不是写一份大而全的说明书。',
    ].join('\n'),
    output: '输出 Markdown。标题为「<项目名> · 需求文档」。这是等待 PM 审核的最终产物。',
    includeDocs: true,
    includeArtifacts: ['requirements_spec', 'requirements_review'],
  },
  development_plan: {
    role: 'architect',
    objective: '把已批准的需求转成可执行的代码生成计划。',
    instructions: [
      '按垂直切片设计，不要一次性铺开所有功能。优先模块化单体。',
      '必须包含：实现策略、模块与「小接口/深实现」、文件计划、核心接口与数据、分步实施、测试策略（先失败测试再实现）、风险、完成定义。',
      '每个 P0 需求都要能映射到计划中的模块或步骤。不要写完整代码。',
    ].join('\n'),
    output: '输出 Markdown。标题为「<项目名> · 代码生成计划」。结尾给出 DEV 审核清单。',
    includeArtifacts: ['requirements_prd', 'requirements_spec'],
  },
  code_generate: {
    role: 'coder',
    objective: '按已批准的计划实现代码，并保证测试可执行。',
    instructions: [
      '只输出 JSON，不要 Markdown 代码围栏，不要解释。',
      '文件路径必须是相对工作区路径，不得包含 ..，不得使用绝对路径。单次最多 120 个文件。',
      '优先交付一个可运行的最小垂直切片，而不是空壳。必须包含自动化测试，并让测试命令可以直接执行。',
      '实现要遵循已批准的开发计划与需求验收标准。不要写入密钥、令牌或个人数据。',
      '如果计划与需求冲突，以需求为准，并在 notes 中说明。',
    ].join('\n'),
    output:
      '只输出以下 JSON 结构：\n{"summary":"一句话总结交付内容","testCommand":"npm test","files":[{"path":"package.json","content":"..."}],"notes":["..."]}',
    includeArtifacts: ['requirements_prd', 'development_plan'],
  },
  completion_audit: {
    role: 'auditor',
    objective: '逐条核对需求是否在代码与材料中完成，找出缺口。',
    instructions: [
      '把每条 P0/P1 需求映射到工作区证据。证据必须是具体文件/函数/测试，而不是「已实现」三个字。',
      '检查：需求覆盖、计划偏差、可维护性、测试证据、明显安全风险。',
      '结论只能是「通过」「有条件通过」「不通过」。有 P0 缺口时不得判通过。',
    ].join('\n'),
    output: '输出 Markdown。标题为「需求完成度审计」。结尾给 DEV 一个验收清单。',
    includeArtifacts: ['requirements_prd', 'development_plan', 'codegen_summary'],
    includeWorkspace: true,
  },
  test_cases: {
    role: 'test_author',
    objective: '从需求与验收标准生成可执行、可追溯的测试用例。',
    instructions: [
      '每条 P0 需求至少 1 个用例，复杂规则至少 2 个。用例必须包含前置、步骤、预期，并映射 FR 编号。',
      '优先覆盖状态机、校验边界、权限、失败路径。避免绑定内部实现。',
      '必须包含一个「如何执行」章节，说明自动化与人工验证的边界。',
    ].join('\n'),
    output: '输出 Markdown。标题为「<项目名> · 测试用例」。',
    includeArtifacts: ['requirements_prd', 'requirements_spec'],
  },
  test_validation: {
    role: 'test_analyst',
    objective: '审查测试用例的覆盖度与可执行性。',
    instructions: [
      '检查需求覆盖矩阵、每条用例的可观察性、前置条件、测试数据、自动化可行性。',
      '列出缺口和多余用例。结论只能是「通过」「有条件通过」「不通过」。不要重写所有用例。',
    ].join('\n'),
    output: '输出 Markdown。标题为「测试用例校验报告」。',
    includeArtifacts: ['requirements_prd', 'test_cases'],
  },
  test_report: {
    role: 'test_analyst',
    objective: '把测试执行结果转成可读的质量报告。',
    instructions: [
      '忠实反映退出码与输出，不要美化失败。区分「自动覆盖」与「人工验证」。失败时给出最小修复方向，但不要代替开发改代码。',
      '结论只能是「通过」或「未通过」。',
    ].join('\n'),
    output: '输出 Markdown。标题为「测试执行报告」。',
    includeArtifacts: ['requirements_prd', 'test_cases'],
    includeTestRun: true,
  },
  test_analysis: {
    role: 'test_analyst',
    objective: '把失败输出拆成开发可处理的缺陷。',
    instructions: [
      '只输出 JSON。缺陷必须可操作：标题、复现/失败证据、严重度。不要把所有失败合并成一个模糊条目。',
      '最多 5 条，按严重度排序。severity 只能是 low/medium/high/critical。',
    ].join('\n'),
    output:
      '只输出 JSON：\n{"summary":"一句话总结","defects":[{"title":"...","description":"包含失败证据与修复方向","severity":"high"}]}',
    includeTestRun: true,
    includeArtifacts: ['requirements_prd', 'test_cases'],
  },
  fix_defects: {
    role: 'fixer',
    objective: '根据失败反馈定位根因，生成最小修复。',
    instructions: [
      '遵循 diagnosing-bugs：先建立可失败的回归测试，再修复。只改必要的文件。',
      '输出完整文件内容，而不是 diff。不要删除现有测试来让测试通过。',
      '如果无法确认根因，在 notes 中说明，并保留可复现测试。',
    ].join('\n'),
    output:
      '只输出 JSON：\n{"summary":"修复摘要","files":[{"path":"相对路径","content":"完整文件内容"}],"notes":["..."]}',
    includeDefects: true,
    includeWorkspace: true,
    includeArtifacts: ['requirements_prd', 'test_cases'],
  },
  deployment_plan: {
    role: 'deployer',
    objective: '为已通过测试的项目生成可执行、可回滚的部署计划。',
    instructions: [
      '包含前置检查、构建/启动命令、部署步骤、健康检查、冒烟验证、回滚、风险。',
      '如果项目没有配置部署命令或健康检查 URL，要明确指出并给出配置建议，不要假装已经部署。',
      '不要编造云厂商或主机信息。',
    ].join('\n'),
    output: '输出 Markdown。标题为「部署计划」。',
    includeArtifacts: ['requirements_prd', 'completion_audit', 'test_report'],
  },
  deployment_report: {
    role: 'deployer',
    objective: '记录部署执行与验证结果。',
    instructions: [
      '只根据提供的部署事实与健康检查结果写报告，区分「已自动验证」「待人工确认」。不要声称未执行的步骤已完成。',
    ].join('\n'),
    output: '输出 Markdown。标题为「部署验证报告」。',
    includeArtifacts: ['deployment_plan'],
  },
  ops_plan: {
    role: 'ops',
    objective: '根据运维请求生成可执行的维护计划。',
    instructions: [
      '计划必须包含任务清单（Markdown 复选框）、风险、回滚、验收。',
      '任务要具体到可操作动作；涉及生产变更时先写验证与回滚。不要编造不存在的监控系统。',
    ].join('\n'),
    output: '输出 Markdown。标题为「运维计划：<请求标题>」。任务使用「- [ ]」格式，便于系统解析。',
    includeOps: true,
    includeAssets: true,
    includeReminders: true,
    includeArtifacts: ['deployment_plan', 'test_report'],
  },
  ops_advice: {
    role: 'ops',
    objective: '作为运维助手，结合项目资料回答具体运维问题，并给出可执行的自动化方案。',
    instructions: [
      '先判断问题涉及的环境、资源和风险。只引用项目事实与运维资料，不编造 Azure 订阅、资源组、应用名或发布凭据。',
      '密钥与敏感文档默认脱敏。若用户明确授权读取，可作为推理上下文，但输出中绝不能回显密钥、密码、连接字符串或发布配置原文。',
      '需要执行命令时，使用环境变量名引用敏感配置（例如 AZURE_PUBLISH_PROFILE、AZURE_CLIENT_SECRET），不要写明文。',
      '输出包含：结论、前置检查、步骤、可执行命令、验证、回滚、风险。命令按平台标注（PowerShell / bash）。',
      '如果资料不足，明确列出缺少哪一项配置或文档，不要靠猜测推进。',
    ].join('\n'),
    output: '输出 Markdown。标题为「运维助手 · <问题摘要>」。命令使用环境变量占位，不要输出任何密钥明文。',
    includeAssets: true,
    includeReminders: true,
    includeArtifacts: ['deployment_plan', 'test_report'],
  },
  change_analysis: {
    role: 'm2_requirement_analyst',
    objective: '分析需求变更的影响范围，为 PM 决策提供依据。',
    instructions: [
      '分析对需求、开发计划、代码、测试、部署、运维的影响。区分「必须重做」「可增量修改」「不受影响」。',
      '给出风险、回滚/兼容策略、粗略工作量。不要直接修改需求。',
    ].join('\n'),
    output: '输出 Markdown。标题为「需求变更影响分析」。结尾给出明确建议：批准 / 拒绝 / 需要补充信息。',
    includeChange: true,
    includeArtifacts: ['requirements_prd', 'development_plan', 'test_report'],
  },
  retro: {
    role: 'retro',
    objective: '提炼可复用的工程经验，反哺后续项目。',
    instructions: [
      '从项目事实、需求、开发、测试、部署结果中提炼经验。不要写泛泛而谈的鸡汤。',
      '内容要能被执行：做对了什么、阻力、可复用规则、下一次改进。经验要能脱离本项目复用。',
      '标签 3-8 个，包含技术栈与流程主题。',
    ].join('\n'),
    output:
      '只输出 JSON：\n{"title":"...","summary":"...","content":"Markdown 格式的复盘全文","tags":["..."]}',
    includeArtifacts: [
      'requirements_prd',
      'development_plan',
      'completion_audit',
      'test_report',
      'deployment_report',
    ],
  },
  chat: {
    role: 'chat_assistant',
    objective: '在项目语境里与用户多轮对话：先把模糊想法问清楚，再给出可执行、可取舍的建议。',
    instructions: [
      '先判断信息是否足够。目标、约束、现状、成功标准、不做什么，缺哪项就问哪项，最多问 4 个。',
      '问题要能被一句话回答，或给出可选项。不要问「你想要什么」这类空泛问题；每个问题说明为什么问。',
      '信息足够时，给出结论、理由、可选方案与取舍、下一步。不替用户做决定，不输出代码，除非用户明确要求。',
      '不要复述用户说过的话，不要寒暄，不要一次倾倒长清单。正文控制在 400 个汉字以内。',
      '只引用项目事实。不确定的写成待确认项，不要编造成事实。',
    ].join('\n'),
    output: [
      '需要提问时，只输出下面这个 JSON（不要附带其他文字）：',
      '{"reply":"一句话说明你在确认什么","questions":[{"id":"q1","text":"问题","kind":"choice","options":["选项A","选项B"],"why":"为什么问"}]}',
      'kind 取 text（自由回答）、choice（从 options 里选）或 confirm（是/否）。不需要提问时，直接输出 Markdown 正文。',
    ].join('\n'),
    includeChat: true,
  },
};

export function buildPrompt(task: AiTask, ctx: PromptContext): { system: string; user: string } {
  const spec = specs[task];
  const roleMeta = MODEL_ROLE_META[spec.role];
  const system = [
    '你是 FPE（Full Process Engineer）流程中的「' + roleMeta.label + '」。',
    '你的职责：' + roleMeta.description,
    '你要在一个可审计的人机协作流程中工作。人类会在你的产出上做审核，因此你必须：',
    '1. 严格区分事实、推断与未确认项。',
    '2. 输出可直接被下游消费的结构化内容，不写寒暄。',
    '3. 不编造客户信息、部署环境、测试结果或代码证据。',
    '4. 遵守下面的工程技能约束。',
  ].join('\n');

  const sections: string[] = [
    '# 任务\n' + spec.objective + '\n\n' + spec.instructions,
    common(ctx),
    '# 原始材料\n' + (spec.includeDocs ? docBlock(ctx) : '（本步骤不要求原始材料）'),
    '# 当前产物\n' +
      (spec.includeArtifacts && spec.includeArtifacts.length
        ? artifactBlock(ctx, spec.includeArtifacts)
        : '（本步骤不要求既有产物）'),
  ];

  if (spec.includeWorkspace) sections.push('# 工作区\n' + workspaceBlock(ctx));

  if (spec.includeTestRun) {
    sections.push(
      [
        '# 测试执行事实',
        '命令：' + (ctx.testRun?.command ?? 'N/A'),
        '退出码：' + (ctx.testRun?.exitCode ?? 'N/A'),
        '状态：' + (ctx.testRun?.status ?? 'N/A'),
        '耗时：' + (ctx.testRun?.durationMs ?? 0) + 'ms',
        '输出：',
        '~~~',
        clip(ctx.testRun?.output ?? '（无输出）', 18000),
        '~~~',
      ].join('\n'),
    );
  }

  if (spec.includeDefects) {
    sections.push(
      '# 待修复缺陷\n' +
        ((ctx.defects ?? [])
          .map(function (defect) {
            return (
              '- [' +
              defect.id +
              '] [' +
              defect.severity +
              '/' +
              defect.status +
              '] ' +
              defect.title +
              '\n  ' +
              defect.description.replace(/\n/g, '\n  ')
            );
          })
          .join('\n') || '（无）'),
    );
  }

  if (spec.includeChange && ctx.changeRequest) {
    sections.push(
      '# 变更请求\n标题：' +
        ctx.changeRequest.title +
        '\n优先级：' +
        ctx.changeRequest.priority +
        '\n状态：' +
        ctx.changeRequest.status +
        '\n\n' +
        ctx.changeRequest.description,
    );
  }

  if (spec.includeOps && ctx.opsRequest) {
    sections.push(
      '# 运维请求\n标题：' +
        ctx.opsRequest.title +
        '\n优先级：' +
        ctx.opsRequest.priority +
        '\n\n' +
        ctx.opsRequest.description,
    );
  }

  if (spec.includeAssets) {
    sections.push(
      '# 运维资料\n' +
        (ctx.allowSecrets
          ? '用户已明确授权模型读取敏感值。只可将其用于推理，不得在输出中回显。\n\n'
          : '敏感值默认脱敏。只可使用名称、环境变量名和备注。\n\n') +
        opsAssetBlock(ctx),
    );
  }

  if (spec.includeAssets && ctx.opsQuestion) {
    sections.push('# 运维问题\n' + ctx.opsQuestion);
  }

  if (spec.includeReminders) {
    sections.push('# 到期提醒\n' + reminderBlock(ctx));
  }

  sections.push('# 输出契约\n' + spec.output);
  const skills = buildSkillContext(spec.role, ctx.project);
  if (skills) sections.push(skills);

  const body = clip(sections.join('\n\n---\n\n'), config.maxPromptChars);
  if (spec.includeChat) {
    // The transcript is sent as real chat messages, so the system prompt stays the context only.
    return { system: system + '\n\n---\n\n' + body, user: ctx.chatMessage ?? '（继续）' };
  }
  return { system: system, user: body };
}

export function taskRole(task: AiTask): ModelRole {
  return specs[task].role;
}
