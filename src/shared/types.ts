import type { ModelRole, Role, Stage } from './constants';

export type { ModelRole, Role, Stage } from './constants';

export type ISO = string;

export type ProjectStatus = 'active' | 'completed' | 'archived';
export type MaintenanceMode = 'long_term' | 'until';
export type MaintenanceStatus = 'active' | 'expired';
export type ArtifactStatus = 'draft' | 'in_review' | 'approved' | 'rejected' | 'superseded';
export type RunStatus = 'queued' | 'running' | 'succeeded' | 'failed' | 'cancelled';
export type ReviewDecision = 'approved' | 'rejected';

export interface StageSnapshot {
  stage: Stage;
  phase: string;
  note: string;
  updatedAt: ISO;
}

export interface Project {
  id: string;
  name: string;
  slug: string;
  client: string;
  description: string;
  status: ProjectStatus;
  currentStage: Stage;
  techStack: string;
  testCommand: string;
  deployCommand: string;
  deployUrl: string;
  healthUrl: string;
  /** Command that starts the local preview server inside the workspace. */
  previewCommand: string;
  /** Port the preview server listens on; null until configured. */
  previewPort: number | null;
  workspacePath: string;
  maintenanceMode: MaintenanceMode;
  maintenanceStartDate: string | null;
  maintenanceEndDate: string | null;
  maintenanceNote: string;
  maintenanceStatus: MaintenanceStatus;
  maintenanceDaysLeft: number | null;
  createdAt: ISO;
  updatedAt: ISO;
  archivedAt: ISO | null;
  stages: Record<Stage, StageSnapshot>;
}

export type DocumentKind = 'text' | 'markdown' | 'docx' | 'pdf' | 'data' | 'binary';

export interface ProjectDocument {
  id: string;
  projectId: string;
  originalName: string;
  storedName: string;
  mimeType: string;
  size: number;
  kind: DocumentKind;
  textPreview: string;
  textLength: number;
  createdAt: ISO;
}

export interface DocumentDetail extends ProjectDocument {
  extractedText: string;
}

export type ArtifactKind =
  | 'requirements_spec'
  | 'requirements_review'
  | 'requirements_prd'
  | 'development_plan'
  | 'codegen_summary'
  | 'completion_audit'
  | 'test_cases'
  | 'test_validation'
  | 'test_report'
  | 'deployment_plan'
  | 'deployment_report'
  | 'ops_plan'
  | 'ops_advice'
  | 'ops_report'
  | 'change_analysis'
  | 'retro';

export interface Artifact {
  id: string;
  projectId: string;
  stage: Stage;
  kind: ArtifactKind;
  title: string;
  version: number;
  status: ArtifactStatus;
  content: string;
  runId: string | null;
  createdBy: Role | 'model';
  createdAt: ISO;
  approvedBy: Role | null;
  approvedAt: ISO | null;
}

export interface Run {
  id: string;
  projectId: string;
  stage: Stage;
  step: string;
  modelRole: ModelRole;
  provider: string;
  model: string;
  status: RunStatus;
  inputPreview: string;
  output: string;
  error: string;
  artifactId: string | null;
  createdAt: ISO;
  startedAt: ISO | null;
  finishedAt: ISO | null;
  metadata: Record<string, unknown>;
}

export interface Review {
  id: string;
  projectId: string;
  stage: Stage;
  targetType: string;
  targetId: string;
  role: Role;
  decision: ReviewDecision;
  feedback: string;
  createdAt: ISO;
}

export type DefectStatus = 'open' | 'fixing' | 'fixed' | 'verified' | 'closed';
export type Severity = 'low' | 'medium' | 'high' | 'critical';

export interface Defect {
  id: string;
  projectId: string;
  testRunId: string | null;
  title: string;
  description: string;
  severity: Severity;
  status: DefectStatus;
  source: 'test' | 'manual';
  createdAt: ISO;
  resolvedAt: ISO | null;
}

export interface TestRun {
  id: string;
  projectId: string;
  status: 'running' | 'passed' | 'failed' | 'error';
  command: string;
  exitCode: number | null;
  output: string;
  durationMs: number;
  createdAt: ISO;
  finishedAt: ISO | null;
}

export interface Deployment {
  id: string;
  projectId: string;
  environment: string;
  status: 'pending' | 'deploying' | 'deployed' | 'verified' | 'failed';
  command: string;
  output: string;
  url: string;
  planArtifactId: string | null;
  createdAt: ISO;
  finishedAt: ISO | null;
  verifiedAt: ISO | null;
}

export type OpsAssetKind = 'config' | 'document';
export type OpsEnvironment = 'production' | 'staging' | 'development' | 'shared';

export interface OpsAsset {
  id: string;
  projectId: string;
  kind: OpsAssetKind;
  name: string;
  category: string;
  environment: OpsEnvironment;
  envName: string;
  isSecret: boolean;
  hasValue: boolean;
  valuePreview: string;
  mimeType: string;
  originalName: string;
  size: number;
  textLength: number;
  notes: string;
  createdAt: ISO;
  updatedAt: ISO;
}

export type OpsReminderCategory =
  | 'certificate'
  | 'domain'
  | 'credential'
  | 'license'
  | 'contract'
  | 'backup'
  | 'other';

export interface OpsReminder {
  id: string;
  projectId: string;
  title: string;
  category: OpsReminderCategory;
  dueDate: string;
  notes: string;
  status: 'active' | 'done';
  daysLeft: number;
  createdAt: ISO;
  updatedAt: ISO;
  completedAt: ISO | null;
}

export interface OpsRun {
  id: string;
  projectId: string;
  requestId: string | null;
  command: string;
  status: 'running' | 'passed' | 'failed' | 'error';
  exitCode: number | null;
  output: string;
  durationMs: number;
  createdAt: ISO;
  finishedAt: ISO | null;
}

export interface OpsTask {
  id: string;
  title: string;
  detail: string;
  done: boolean;
}

export interface OpsRequest {
  id: string;
  projectId: string;
  title: string;
  description: string;
  priority: 'low' | 'medium' | 'high';
  status: 'draft' | 'planning' | 'in_review' | 'active' | 'done' | 'rejected';
  plan: string;
  tasks: OpsTask[];
  createdAt: ISO;
  updatedAt: ISO;
}

export type ChangeStatus = 'proposed' | 'analyzing' | 'in_review' | 'approved' | 'rejected' | 'applied';

export interface ChangeRequest {
  id: string;
  projectId: string;
  title: string;
  description: string;
  priority: 'low' | 'medium' | 'high';
  status: ChangeStatus;
  analysis: string;
  createdAt: ISO;
  updatedAt: ISO;
  resolvedAt: ISO | null;
}

export interface Lesson {
  id: string;
  projectId: string | null;
  projectName: string;
  title: string;
  summary: string;
  content: string;
  tags: string[];
  source: 'retro' | 'manual';
  createdAt: ISO;
}

export interface EventLog {
  id: string;
  projectId: string | null;
  type: string;
  actorRole: Role | 'system';
  summary: string;
  payload: Record<string, unknown>;
  createdAt: ISO;
}

export interface ProjectDetail {
  project: Project;
  documents: ProjectDocument[];
  artifacts: Artifact[];
  runs: Run[];
  reviews: Review[];
  defects: Defect[];
  testRuns: TestRun[];
  deployments: Deployment[];
  opsRequests: OpsRequest[];
  opsAssets: OpsAsset[];
  opsRuns: OpsRun[];
  opsReminders: OpsReminder[];
  changeRequests: ChangeRequest[];
  lessons: Lesson[];
  events: EventLog[];
  modelRoutes: Record<ModelRole, ModelRouteView>;
}

export interface ProjectSummary {
  project: Project;
  documentCount: number;
  openDefects: number;
  latestRun: Run | null;
}

export interface ModelRouteView {
  provider: 'mock' | 'openai';
  model: string;
  baseUrl: string;
  temperature: number;
  hasApiKey: boolean;
  source: 'global' | 'project';
}

export interface ProjectModelSettings {
  projectId: string;
  modelRoutes: Record<ModelRole, ModelRouteView>;
  updatedAt: ISO | null;
}

export interface AppSettings {
  modelRoutes: Record<ModelRole, ModelRouteView>;
  dataDir: string;
  skillVersion: string;
  version: string;
}

export interface DashboardStats {
  activeProjects: number;
  requirementsApproved: number;
  inDevelopment: number;
  awaitingReview: number;
  openDefects: number;
  completedProjects: number;
  lessons: number;
}

export interface Dashboard {
  stats: DashboardStats;
  projects: ProjectSummary[];
  recentEvents: EventLog[];
  recentLessons: Lesson[];
}

export interface WorkspaceFile {
  path: string;
  type: 'file' | 'directory';
  size: number;
  updatedAt: ISO;
}

export interface WorkspaceTree {
  root: string;
  files: WorkspaceFile[];
}

export interface ApiErrorBody {
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
}

export interface RunResult {
  run: Run;
}

export interface ArtifactResult {
  artifact: Artifact;
}

export type PreviewState = 'idle' | 'starting' | 'running' | 'stopped' | 'failed';

export interface PreviewStatus {
  projectId: string;
  configured: boolean;
  command: string;
  port: number | null;
  state: PreviewState;
  url: string | null;
  startedAt: string | null;
  error: string | null;
  logs: string[];
}

export type ChatAuthor = 'user' | 'assistant' | 'system';

export type ChatQuestionKind = 'text' | 'choice' | 'confirm';

export interface ChatQuestion {
  id: string;
  text: string;
  kind: ChatQuestionKind;
  options?: string[];
  why?: string;
}

export interface ChatMessage {
  id: string;
  projectId: string;
  author: ChatAuthor;
  content: string;
  questions: ChatQuestion[];
  runId: string | null;
  createdAt: ISO;
}

export interface ChatThread {
  projectId: string;
  messages: ChatMessage[];
  pendingRun: Run | null;
  canPromote: boolean;
}
