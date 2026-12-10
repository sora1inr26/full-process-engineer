import type { ModelRole } from '../../shared/constants';
import type {
  DocumentDetail,
  Lesson,
  Project,
  Defect,
  ChangeRequest,
  OpsRequest,
  OpsAsset,
  OpsReminder,
  TestRun,
} from '../../shared/types';

export type AiTask =
  | 'requirements_spec'
  | 'requirements_review'
  | 'requirements_prd'
  | 'development_plan'
  | 'code_generate'
  | 'completion_audit'
  | 'test_cases'
  | 'test_validation'
  | 'test_report'
  | 'test_analysis'
  | 'fix_defects'
  | 'deployment_plan'
  | 'deployment_report'
  | 'ops_plan'
  | 'ops_advice'
  | 'change_analysis'
  | 'retro';

export interface PromptContext {
  project: Project;
  documents: DocumentDetail[];
  artifacts: Record<string, string>;
  feedback: string;
  lessons: Lesson[];
  workspace: { tree: string[]; files: { path: string; content: string }[] };
  testRun?: TestRun;
  defects?: Defect[];
  changeRequest?: ChangeRequest;
  opsRequest?: OpsRequest;
  opsAssets: OpsAsset[];
  opsAssetValues: Record<string, string>;
  opsReminders: OpsReminder[];
  opsQuestion?: string;
  allowSecrets?: boolean;
  notes?: string;
}

export interface CompletionRequest {
  task: AiTask;
  system: string;
  user: string;
  model: string;
  temperature: number;
  apiKey: string;
  baseUrl: string;
  context: PromptContext;
}

export interface CompletionResult {
  text: string;
  usage?: { inputTokens?: number; outputTokens?: number };
}

export interface ModelRoute {
  role: ModelRole;
  provider: 'mock' | 'openai';
  model: string;
  baseUrl: string;
  temperature: number;
  apiKey: string;
}
