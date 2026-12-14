export const APP_NAME = 'FPE';
export const APP_FULL_NAME = 'Full Process Engineer';

export const ROLES = ['admin', 'pm', 'dev', 'tester', 'deployer', 'runner'] as const;
export type Role = (typeof ROLES)[number];

export const ROLE_META: Record<Role, { label: string; short: string; description: string }> = {
  admin: {
    label: '超级管理员',
    short: 'ADMIN',
    description: '拥有所有工作区、所有阶段与所有审核的操作权限。',
  },
  pm: { label: '需求管理员', short: 'PM', description: '对需求基线负责，决定是否进入开发。' },
  dev: { label: '开发工程师', short: 'DEV', description: '审核计划与代码，向测试区提交成果。' },
  tester: { label: '测试工程师', short: 'QA', description: '审核用例、执行测试并管理缺陷。' },
  deployer: { label: '部署工程师', short: 'OPS', description: '审核部署计划并执行、验证发布。' },
  runner: { label: '运维负责人', short: 'RUN', description: '发起运维需求并验收维护计划。' },
};

export const STAGES = ['requirements', 'development', 'testing', 'deployment', 'operations'] as const;
export type Stage = (typeof STAGES)[number];

export const STAGE_META: Record<
  Stage,
  { index: number; label: string; short: string; description: string; icon: string }
> = {
  requirements: {
    index: 1,
    label: '需求',
    short: 'REQ',
    description: '客户材料 → 模型需求 → 评审基线',
    icon: 'file-text',
  },
  development: {
    index: 2,
    label: '开发',
    short: 'DEV',
    description: '计划 → 代码 → 完成度审计',
    icon: 'code',
  },
  testing: {
    index: 3,
    label: '测试',
    short: 'QA',
    description: '用例 → 执行 → 缺陷回归',
    icon: 'flask',
  },
  deployment: {
    index: 4,
    label: '部署',
    short: 'DEP',
    description: '计划 → 发布 → 健康验证',
    icon: 'rocket',
  },
  operations: {
    index: 5,
    label: '运维',
    short: 'OPS',
    description: '维护请求 → 运行计划 → 巡检',
    icon: 'activity',
  },
};

export const STAGE_PHASE_META: Record<Stage, Record<string, { label: string; tone: string }>> = {
  requirements: {
    collecting: { label: '收集材料', tone: 'neutral' },
    generating: { label: 'M1 生成中', tone: 'working' },
    analyzing: { label: 'M2 校验中', tone: 'working' },
    in_review: { label: '等待 PM 审核', tone: 'review' },
    changes_requested: { label: '需要补充理解', tone: 'danger' },
    approved: { label: '需求已基线', tone: 'success' },
  },
  development: {
    locked: { label: '等待需求基线', tone: 'neutral' },
    ready: { label: '可生成计划', tone: 'neutral' },
    planning: { label: '生成计划中', tone: 'working' },
    plan_review: { label: '等待 DEV 审核计划', tone: 'review' },
    plan_approved: { label: '计划已通过', tone: 'success' },
    coding: { label: '生成代码中', tone: 'working' },
    auditing: { label: '完成度审计中', tone: 'working' },
    code_review: { label: '等待 DEV 验收', tone: 'review' },
    ready_to_test: { label: '已提交测试', tone: 'success' },
    changes_requested: { label: '有缺陷待修复', tone: 'danger' },
  },
  testing: {
    locked: { label: '等待需求基线', tone: 'neutral' },
    cases_generating: { label: '生成测试用例中', tone: 'working' },
    cases_validating: { label: '校验用例中', tone: 'working' },
    cases_review: { label: '等待 QA 审核用例', tone: 'review' },
    cases_approved: { label: '用例已就绪', tone: 'success' },
    ready: { label: '等待开发提交', tone: 'neutral' },
    running: { label: '测试执行中', tone: 'working' },
    passed: { label: '测试通过', tone: 'success' },
    failed: { label: '测试未通过', tone: 'danger' },
  },
  deployment: {
    locked: { label: '等待测试通过', tone: 'neutral' },
    ready: { label: '可生成部署计划', tone: 'neutral' },
    planning: { label: '生成部署计划中', tone: 'working' },
    plan_review: { label: '等待 DEP 审核计划', tone: 'review' },
    plan_approved: { label: '计划已通过', tone: 'success' },
    deploying: { label: '部署中', tone: 'working' },
    verifying: { label: '等待验证', tone: 'review' },
    done: { label: '已上线', tone: 'success' },
    failed: { label: '部署失败', tone: 'danger' },
  },
  operations: {
    locked: { label: '等待上线', tone: 'neutral' },
    ready: { label: '可发起运维', tone: 'neutral' },
    planning: { label: '生成运维计划中', tone: 'working' },
    plan_review: { label: '等待 RUN 审核', tone: 'review' },
    active: { label: '维护中', tone: 'success' },
    done: { label: '本轮完成', tone: 'success' },
  },
};

export const MODEL_ROLE_META = {
  m1_requirement_author: {
    label: 'M1 · 需求工程师',
    description: '把客户原始材料转写为面向代码模型的需求规格。',
    skills: ['mattpocock/to-spec', 'mattpocock/domain-modeling', 'superpowers/brainstorming'],
  },
  m2_requirement_analyst: {
    label: 'M2 · 需求分析师',
    description: '审查 M1 规格的一致性、可测性与完整性，并生成人类可读需求。',
    skills: ['mattpocock/to-spec', 'mattpocock/domain-modeling', 'getsentry/doc-coauthoring'],
  },
  architect: {
    label: '架构师 · 开发计划',
    description: '根据需求基线输出分步实现计划、接口与验证策略。',
    skills: ['superpowers/writing-plans', 'mattpocock/codebase-design', 'mattpocock/to-tickets'],
  },
  coder: {
    label: '代码工程师 · 生成',
    description: '按已批准计划实现代码，保持模块深、接口小。',
    skills: ['superpowers/executing-plans', 'mattpocock/implement', 'mattpocock/tdd'],
  },
  auditor: {
    label: '完成度审计员',
    description: '逐条核对需求、计划、代码与部署材料是否闭环。',
    skills: ['superpowers/verification-before-completion', 'getsentry/code-review', 'getsentry/security-review'],
  },
  test_author: {
    label: '测试用例工程师',
    description: '从需求与验收标准生成可执行、可追溯的测试用例。',
    skills: ['superpowers/test-driven-development'],
  },
  test_analyst: {
    label: '测试分析师',
    description: '审查用例覆盖度与可执行性，分析失败结果。',
    skills: ['superpowers/systematic-debugging', 'getsentry/code-review', 'getsentry/find-bugs'],
  },
  fixer: {
    label: '缺陷修复工程师',
    description: '根据失败反馈定位根因并生成最小修复。',
    skills: ['mattpocock/diagnosing-bugs', 'superpowers/systematic-debugging', 'mattpocock/tdd'],
  },
  deployer: {
    label: '部署工程师',
    description: '生成可执行的部署、回滚与验证方案。',
    skills: ['superpowers/verification-before-completion'],
  },
  ops: {
    label: '运维工程师',
    description: '根据运维请求生成巡检、维护与恢复计划。',
    skills: ['superpowers/systematic-debugging'],
  },
  retro: {
    label: '复盘教练',
    description: '提炼可复用的工程经验，反哺后续项目。',
    skills: ['mattpocock/retro'],
  },
  chat_assistant: {
    label: '对话助手',
    description: '在项目语境里多轮对话：先问清意图与约束，再给方案，不替人做决定。',
    skills: ['superpowers/brainstorming', 'mattpocock/to-spec'],
  },
} as const;

export type ModelRole = keyof typeof MODEL_ROLE_META;
export const MODEL_ROLES = Object.keys(MODEL_ROLE_META) as ModelRole[];
