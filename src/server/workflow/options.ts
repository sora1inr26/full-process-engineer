export interface WorkflowOptions {
  projectId: string;
  feedback?: string;
  notes?: string;
  documentIds?: string[];
  testRunId?: string;
  defectIds?: string[];
  changeRequestId?: string;
  opsRequestId?: string;
  opsQuestion?: string;
  allowSecrets?: boolean;
  chatHistory?: Array<{ author: 'user' | 'assistant' | 'system'; content: string }>;
  chatMessage?: string;
}
