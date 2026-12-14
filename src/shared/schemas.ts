import { z } from 'zod';
import { MODEL_ROLES, ROLES, STAGES } from './constants';

const trimmed = (max = 500) => z.string().trim().max(max);

export const createProjectSchema = z.object({
  name: z.string().trim().min(2, '项目名至少 2 个字符').max(80),
  client: trimmed(80).default(''),
  description: trimmed(2000).default(''),
  techStack: trimmed(300).default(''),
  testCommand: trimmed(300).default('npm test'),
  deployCommand: trimmed(500).default(''),
  deployUrl: trimmed(500).default(''),
  healthUrl: trimmed(500).default(''),
  previewCommand: trimmed(300).default(''),
  previewPort: z.number().int().min(1024).max(65535).nullable().optional(),
});

export const updateProjectSchema = createProjectSchema.partial().extend({
  status: z.enum(['active', 'completed', 'archived']).optional(),
});

export const requirementsGenerateSchema = z.object({
  feedback: trimmed(8000).default(''),
  documentIds: z.array(z.string().min(1)).optional(),
});

export const reviewSchema = z
  .object({
    decision: z.enum(['approved', 'rejected']),
    feedback: trimmed(8000).default(''),
  })
  .superRefine((value, ctx) => {
    if (value.decision === 'rejected' && value.feedback.trim().length < 4) {
      ctx.addIssue({
        code: 'custom',
        path: ['feedback'],
        message: '驳回时请写下至少 4 个字符的具体意见',
      });
    }
  });

export const generatePlanSchema = z.object({
  feedback: trimmed(8000).default(''),
});

export const generateCodeSchema = z.object({
  notes: trimmed(8000).default(''),
});

export const testRunSchema = z.object({
  command: trimmed(500).optional(),
});

export const manualFailSchema = z.object({
  reason: z.string().trim().min(4, '请说明不通过的具体原因').max(8000),
  severity: z.enum(['low', 'medium', 'high', 'critical']).default('high'),
});

export const deploymentExecuteSchema = z.object({
  command: trimmed(1000).optional(),
  url: trimmed(500).optional(),
});

export const deploymentVerifySchema = z.object({
  manual: z.boolean().default(false),
  note: trimmed(2000).default(''),
});

export const opsRequestSchema = z.object({
  title: z.string().trim().min(2).max(120),
  description: z.string().trim().min(4).max(8000),
  priority: z.enum(['low', 'medium', 'high']).default('medium'),
});

export const opsPlanSchema = z.object({
  feedback: trimmed(4000).default(''),
});

export const opsTaskUpdateSchema = z.object({
  done: z.boolean(),
});

export const opsEnvironmentSchema = z.enum(['production', 'staging', 'development', 'shared']);

export const opsReminderSchema = z.object({
  title: z.string().trim().min(2, '标题至少 2 个字符').max(160),
  category: z
    .enum(['certificate', 'domain', 'credential', 'license', 'contract', 'backup', 'other'])
    .default('certificate'),
  dueDate: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/, '请选择到期日期'),
  notes: z.string().trim().max(4000).default(''),
});

export const maintenanceSettingsSchema = z
  .object({
    mode: z.enum(['long_term', 'until']),
    endDate: z.string().trim().nullable().optional(),
    note: z.string().trim().max(2000).default(''),
  })
  .superRefine((value, ctx) => {
    if (value.mode === 'until') {
      if (!value.endDate || !/^\d{4}-\d{2}-\d{2}$/.test(value.endDate)) {
        ctx.addIssue({ code: 'custom', path: ['endDate'], message: '请选择维护结束日期' });
      } else if (Number.isNaN(Date.parse(value.endDate + 'T00:00:00'))) {
        ctx.addIssue({ code: 'custom', path: ['endDate'], message: '结束日期不合法' });
      }
    }
  });

export const opsConfigSchema = z.object({
  name: z.string().trim().min(2, '名称至少 2 个字符').max(120),
  category: z.string().trim().max(40).default('general'),
  environment: opsEnvironmentSchema.default('shared'),
  envName: z.string().trim().max(80).default(''),
  value: z.string().max(100000).default(''),
  isSecret: z.boolean().default(false),
  notes: z.string().trim().max(4000).default(''),
});

export const opsAssetUpdateSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  category: z.string().trim().max(40).optional(),
  environment: opsEnvironmentSchema.optional(),
  envName: z.string().trim().max(80).optional(),
  value: z.string().max(100000).optional(),
  isSecret: z.boolean().optional(),
  notes: z.string().trim().max(4000).optional(),
});

export const opsAdviceSchema = z.object({
  question: z.string().trim().min(4, '请描述要解决的运维问题').max(4000),
  allowSecrets: z.boolean().default(false),
});

export const opsAutomationSchema = z.object({
  command: z.string().trim().min(2, '请输入要执行的命令').max(8000),
  configIds: z.array(z.string().min(1)).max(50).default([]),
  requestId: z.string().optional(),
});

export const changeRequestSchema = z.object({
  title: z.string().trim().min(2).max(120),
  description: z.string().trim().min(4).max(12000),
  priority: z.enum(['low', 'medium', 'high']).default('medium'),
});

export const changeReviewSchema = z
  .object({
    decision: z.enum(['approved', 'rejected']),
    feedback: trimmed(4000).default(''),
  })
  .superRefine((value, ctx) => {
    if (value.decision === 'approved' && value.feedback.trim().length > 0 && value.feedback.length < 3) {
      ctx.addIssue({ code: 'custom', path: ['feedback'], message: '说明过短' });
    }
  });

const modelRouteSchema = z.object({
  provider: z.enum(['mock', 'openai']),
  model: z.string().trim().min(1).max(200),
  baseUrl: z.string().trim().max(500).default('https://api.openai.com/v1'),
  temperature: z.number().min(0).max(2).default(0.2),
  apiKey: z.string().trim().max(500).optional(),
  clearApiKey: z.boolean().optional(),
});

export const updateSettingsSchema = z.object({
  modelRoutes: z.partialRecord(z.enum(MODEL_ROLES), modelRouteSchema),
});

const projectModelRouteSchema = z.object({
  inherit: z.boolean().default(true),
  provider: z.enum(['mock', 'openai']).default('mock'),
  model: z.string().trim().max(200).default(''),
  baseUrl: z.string().trim().max(500).default(''),
  temperature: z.number().min(0).max(2).default(0.2),
  apiKey: z.string().trim().max(500).optional(),
  clearApiKey: z.boolean().optional(),
});

export const projectModelSettingsSchema = z.object({
  modelRoutes: z.partialRecord(z.enum(MODEL_ROLES), projectModelRouteSchema),
});

export const createLessonSchema = z.object({
  projectId: z.string().nullable().default(null),
  title: z.string().trim().min(2).max(160),
  summary: z.string().trim().min(4).max(1000),
  content: z.string().trim().min(4).max(30000),
  tags: z.array(z.string().trim().min(1).max(40)).max(12).default([]),
});

export const workspaceFileSchema = z.object({
  path: z.string().min(1).max(500),
  content: z.string().max(1_000_000),
});

export const projectIdSchema = z.string().uuid();
export const idSchema = z.string().min(1).max(100);

export const roleSchema = z.enum(ROLES);
export const stageSchema = z.enum(STAGES);

export type CreateProjectInput = z.infer<typeof createProjectSchema>;
export type UpdateProjectInput = z.infer<typeof updateProjectSchema>;
export type RequirementsGenerateInput = z.infer<typeof requirementsGenerateSchema>;
export type ReviewInput = z.infer<typeof reviewSchema>;
export type GeneratePlanInput = z.infer<typeof generatePlanSchema>;
export type GenerateCodeInput = z.infer<typeof generateCodeSchema>;
export type TestRunInput = z.infer<typeof testRunSchema>;
export type ManualFailInput = z.infer<typeof manualFailSchema>;
export type DeploymentExecuteInput = z.infer<typeof deploymentExecuteSchema>;
export type DeploymentVerifyInput = z.infer<typeof deploymentVerifySchema>;
export type OpsRequestInput = z.infer<typeof opsRequestSchema>;
export type OpsPlanInput = z.infer<typeof opsPlanSchema>;
export type OpsConfigInput = z.infer<typeof opsConfigSchema>;
export type MaintenanceSettingsInput = z.infer<typeof maintenanceSettingsSchema>;
export type OpsReminderInput = z.infer<typeof opsReminderSchema>;
export type OpsAssetUpdateInput = z.infer<typeof opsAssetUpdateSchema>;
export type OpsAdviceInput = z.infer<typeof opsAdviceSchema>;
export type OpsAutomationInput = z.infer<typeof opsAutomationSchema>;
export type ChangeRequestInput = z.infer<typeof changeRequestSchema>;
export type ChangeReviewInput = z.infer<typeof changeReviewSchema>;
export type UpdateSettingsInput = z.infer<typeof updateSettingsSchema>;
export type ProjectModelSettingsInput = z.infer<typeof projectModelSettingsSchema>;
export type CreateLessonInput = z.infer<typeof createLessonSchema>;
export type WorkspaceFileInput = z.infer<typeof workspaceFileSchema>;

export const chatMessageSchema = z.object({
  message: z.string().trim().min(1, '请先写点什么再发送').max(8000),
});

export const chatPromoteSchema = z.object({
  summary: z.string().trim().max(20000).optional(),
});

export type ChatMessageInput = z.infer<typeof chatMessageSchema>;
export type ChatPromoteInput = z.infer<typeof chatPromoteSchema>;
