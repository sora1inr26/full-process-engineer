import { Hono } from 'hono';
import { streamSSE } from 'hono/streaming';
import { serveStatic } from '@hono/node-server/serve-static';
import fs from 'node:fs';
import type { Role } from '../../shared/types';
import {
  MODEL_ROLES,
  MODEL_ROLE_META,
  ROLES,
  ROLE_META,
  STAGES,
  STAGE_META,
  STAGE_PHASE_META,
} from '../../shared/constants';
import {
  changeRequestSchema,
  changeReviewSchema,
  chatMessageSchema,
  chatPromoteSchema,
  deploymentExecuteSchema,
  deploymentVerifySchema,
  generateCodeSchema,
  generatePlanSchema,
  maintenanceSettingsSchema,
  manualFailSchema,
  opsAdviceSchema,
  opsAssetUpdateSchema,
  opsAutomationSchema,
  opsConfigSchema,
  opsPlanSchema,
  opsReminderSchema,
  opsRequestSchema,
  requirementsGenerateSchema,
  reviewSchema,
  testRunSchema,
} from '../../shared/schemas';
import { config, paths } from '../config';
import { getRun } from '../db/repositories/runs';
import { AppError } from './errors';
import { badRequest, notFound } from './errors';
import {
  archive,
  complete,
  createProject,
  dashboard,
  deleteProject,
  downloadDocument,
  downloadRequirements,
  ensureProject,
  patchProject,
  projectDetail,
  projectSummaries,
  projectWorkspaceInfo,
  removeDocument,
  uploadDocuments,
} from '../features/projects';
import {
  generateRequirements,
  reopenRequirements,
  reviewRequirements,
} from '../features/requirements';
import {
  chatThread,
  clearChat,
  promoteChatToRequirements,
  sendChatMessage,
} from '../features/chat';
import { readPreview, startProjectPreview, stopProjectPreview } from '../features/preview';
import {
  generateCode,
  generateDevelopmentPlan,
  retryCompletionAudit,
  reviewDevelopmentPlan,
  submitToTesting,
} from '../features/development';
import {
  closeDefect,
  fixDefects,
  generateTestCases,
  manualFail,
  reviewTestCases,
  runTests,
} from '../features/testing';
import {
  executeDeployment,
  generateDeploymentPlan,
  reviewDeploymentPlan,
  verifyDeployment,
} from '../features/deployment';
import {
  checkOpsHealth,
  completeOpsReminder,
  createOpsConfigAsset,
  createOpsReminder,
  createOpsRequest,
  downloadOpsDocument,
  generateOpsAdvice,
  getOpsAssets,
  getOpsRequestDetail,
  patchOpsAsset,
  removeOpsReminder,
  updateOpsMaintenance,
  planOpsRequest,
  removeOpsAsset,
  revealOpsAsset,
  reviewOpsPlan,
  runOpsAutomation,
  toggleOpsTask,
  uploadOpsDocument,
} from '../features/operations';
import { analyzeChange, createChangeRequest, reviewChange } from '../features/changes';
import { createLesson, generateRetro, knowledge } from '../features/knowledge';
import {
  readProjectSettings,
  readSettings,
  testModel,
  writeProjectSettings,
  writeSettings,
} from '../features/settings';
import { getWorkspace, getWorkspaceFile, saveWorkspaceFile } from '../features/workspace';
import { subscribe } from '../services/events';
import { queueState } from '../workflow/queue';

interface AppEnv {
  Variables: {
    role: Role;
  };
}

export const app = new Hono<AppEnv>();

app.use('/api/*', async (c, next) => {
  const raw = c.req.header('x-fpe-role') ?? 'admin';
  if (!ROLES.includes(raw as Role)) {
    throw badRequest('未知角色：' + raw);
  }
  c.set('role', raw as Role);
  await next();
});

app.onError((error, c) => {
  if (error instanceof AppError) {
    return c.json(
      { error: { code: error.code, message: error.message, details: error.details } },
      error.status as 400,
    );
  }
  if (error && typeof error === 'object' && 'issues' in error) {
    const issues = (error as { issues: Array<{ path: Array<string | number>; message: string }> }).issues;
    return c.json(
      {
        error: {
          code: 'validation_error',
          message: issues.map((issue) => issue.path.join('.') + ': ' + issue.message).join('; '),
          details: issues,
        },
      },
      400,
    );
  }
  console.error('[api] unhandled error', error);
  return c.json(
    {
      error: {
        code: 'internal_error',
        message: error instanceof Error ? error.message : '服务器内部错误',
      },
    },
    500,
  );
});

async function jsonBody(c: { req: { json: () => Promise<unknown> } }): Promise<unknown> {
  try {
    return await c.req.json();
  } catch {
    throw badRequest('请求体必须是合法 JSON');
  }
}

async function optionalJson(c: { req: { json: () => Promise<unknown> } }): Promise<Record<string, unknown>> {
  try {
    const value = await c.req.json();
    return value && typeof value === 'object' ? (value as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

app.get('/api/health', (c) =>
  c.json({
    ok: true,
    version: config.version,
    queue: queueState(),
    time: new Date().toISOString(),
  }),
);

app.get('/api/bootstrap', (c) =>
  c.json({
    version: config.version,
    roles: ROLES,
    roleMeta: ROLE_META,
    stages: STAGES,
    stageMeta: STAGE_META,
    stagePhaseMeta: STAGE_PHASE_META,
    modelRoles: MODEL_ROLES,
    modelRoleMeta: MODEL_ROLE_META,
    dataDir: config.dataDir,
  }),
);

app.get('/api/dashboard', (c) => c.json(dashboard()));

app.get('/api/events/stream', (c) =>
  streamSSE(c, async (stream) => {
    await stream.writeSSE({
      event: 'hello',
      data: JSON.stringify({ at: new Date().toISOString() }),
    });
    const unsubscribe = subscribe((event) => {
      void stream
        .writeSSE({ event: event.type, data: JSON.stringify(event) })
        .catch(() => undefined);
    });
    const interval = setInterval(() => {
      void stream.writeSSE({ event: 'ping', data: String(Date.now()) }).catch(() => undefined);
    }, 25_000);
    stream.onAbort(() => {
      clearInterval(interval);
      unsubscribe();
    });
    await new Promise<void>((resolve) => {
      stream.onAbort(resolve);
    });
  }),
);

// Projects and documents
app.get('/api/projects', (c) => c.json({ projects: projectSummaries() }));
app.post('/api/projects', async (c) => c.json(createProject(c.var.role, await jsonBody(c)), 201));
app.get('/api/projects/:id', (c) => c.json(projectDetail(c.req.param('id'))));
app.patch('/api/projects/:id', async (c) =>
  c.json(patchProject(c.var.role, c.req.param('id'), await jsonBody(c))),
);
app.post('/api/projects/:id/archive', (c) => c.json(archive(c.var.role, c.req.param('id'))));
app.patch('/api/projects/:id/maintenance', async (c) =>
  c.json(
    updateOpsMaintenance(
      c.var.role,
      c.req.param('id'),
      maintenanceSettingsSchema.parse(await jsonBody(c)),
    ),
  ),
);
app.delete('/api/projects/:id', (c) => c.json(deleteProject(c.var.role, c.req.param('id'))));
app.post('/api/projects/:id/complete', async (c) =>
  c.json(complete(c.var.role, c.req.param('id'), await optionalJson(c))),
);
app.get('/api/projects/:id/workspace-info', (c) =>
  c.json(projectWorkspaceInfo(c.req.param('id'))),
);
app.post('/api/projects/:id/documents', async (c) => {
  const documents = await uploadDocuments(c, c.var.role, c.req.param('id'));
  return c.json({ documents }, 201);
});
app.delete('/api/projects/:id/documents/:docId', (c) => {
  removeDocument(c.var.role, c.req.param('id'), c.req.param('docId'));
  return c.json({ ok: true });
});
app.get('/api/projects/:id/documents/:docId/download', (c) =>
  downloadDocument(c, c.req.param('id'), c.req.param('docId')),
);
app.get('/api/projects/:id/requirements.md', (c) =>
  downloadRequirements(c, c.req.param('id')),
);

// Requirements
app.post('/api/projects/:id/requirements/generate', async (c) =>
  c.json(
    generateRequirements(
      c.var.role,
      c.req.param('id'),
      requirementsGenerateSchema.parse(await optionalJson(c)),
    ),
  ),
);
app.post('/api/projects/:id/requirements/review', async (c) =>
  c.json(
    reviewRequirements(c.var.role, c.req.param('id'), reviewSchema.parse(await jsonBody(c))),
  ),
);
app.post('/api/projects/:id/requirements/reopen', (c) =>
  c.json(reopenRequirements(c.var.role, c.req.param('id'))),
);

// Development
app.post('/api/projects/:id/development/plan', async (c) =>
  c.json(
    generateDevelopmentPlan(
      c.var.role,
      c.req.param('id'),
      generatePlanSchema.parse(await optionalJson(c)),
    ),
  ),
);
app.post('/api/projects/:id/development/plan/review', async (c) =>
  c.json(
    reviewDevelopmentPlan(c.var.role, c.req.param('id'), reviewSchema.parse(await jsonBody(c))),
  ),
);
app.post('/api/projects/:id/development/generate', async (c) =>
  c.json(
    generateCode(
      c.var.role,
      c.req.param('id'),
      generateCodeSchema.parse(await optionalJson(c)),
    ),
  ),
);
app.post('/api/projects/:id/development/audit', (c) =>
  c.json(retryCompletionAudit(c.var.role, c.req.param('id'))),
);
app.post('/api/projects/:id/development/submit', async (c) =>
  c.json(
    submitToTesting(c.var.role, c.req.param('id'), (await optionalJson(c)) as {
      feedback?: string;
      command?: string;
    }),
  ),
);

// Testing
app.post('/api/projects/:id/testing/cases/generate', async (c) =>
  c.json(
    generateTestCases(c.var.role, c.req.param('id'), (await optionalJson(c)) as {
      feedback?: string;
    }),
  ),
);
app.post('/api/projects/:id/testing/cases/review', async (c) =>
  c.json(
    reviewTestCases(c.var.role, c.req.param('id'), reviewSchema.parse(await jsonBody(c))),
  ),
);
app.post('/api/projects/:id/testing/run', async (c) =>
  c.json(runTests(c.var.role, c.req.param('id'), testRunSchema.parse(await optionalJson(c)))),
);
app.post('/api/projects/:id/testing/manual-fail', async (c) =>
  c.json(
    manualFail(c.var.role, c.req.param('id'), manualFailSchema.parse(await jsonBody(c))),
  ),
);
app.post('/api/projects/:id/testing/defects/:defectId/fix', (c) =>
  c.json(fixDefects(c.var.role, c.req.param('id'), c.req.param('defectId'))),
);
app.post('/api/projects/:id/testing/defects/:defectId/close', (c) =>
  c.json(closeDefect(c.var.role, c.req.param('id'), c.req.param('defectId'))),
);

// Deployment
app.post('/api/projects/:id/deployment/plan', (c) =>
  c.json(generateDeploymentPlan(c.var.role, c.req.param('id'))),
);
app.post('/api/projects/:id/deployment/plan/review', async (c) =>
  c.json(
    reviewDeploymentPlan(c.var.role, c.req.param('id'), reviewSchema.parse(await jsonBody(c))),
  ),
);
app.post('/api/projects/:id/deployment/execute', async (c) =>
  c.json(
    executeDeployment(
      c.var.role,
      c.req.param('id'),
      deploymentExecuteSchema.parse(await optionalJson(c)),
    ),
  ),
);
app.post('/api/projects/:id/deployment/verify', async (c) =>
  c.json(
    await verifyDeployment(
      c.var.role,
      c.req.param('id'),
      deploymentVerifySchema.parse(await optionalJson(c)),
    ),
  ),
);

// Operations
app.get('/api/projects/:id/operations/assets', (c) =>
  c.json(getOpsAssets(c.req.param('id'))),
);
app.post('/api/projects/:id/operations/reminders', async (c) =>
  c.json(
    createOpsReminder(c.var.role, c.req.param('id'), opsReminderSchema.parse(await jsonBody(c))),
    201,
  ),
);
app.patch('/api/projects/:id/operations/reminders/:reminderId', async (c) => {
  const body = (await jsonBody(c)) as { done?: boolean };
  if (typeof body.done !== 'boolean') badRequest('缺少 done 布尔值');
  return c.json(
    completeOpsReminder(
      c.var.role,
      c.req.param('id'),
      c.req.param('reminderId'),
      body.done,
    ),
  );
});
app.delete('/api/projects/:id/operations/reminders/:reminderId', (c) =>
  c.json(removeOpsReminder(c.var.role, c.req.param('id'), c.req.param('reminderId'))),
);
app.post('/api/projects/:id/operations/assets/config', async (c) =>
  c.json(
    createOpsConfigAsset(
      c.var.role,
      c.req.param('id'),
      opsConfigSchema.parse(await jsonBody(c)),
    ),
    201,
  ),
);
app.post('/api/projects/:id/operations/assets/document', async (c) => {
  const result = await uploadOpsDocument(c, c.var.role, c.req.param('id'));
  return c.json(result, 201);
});
app.patch('/api/projects/:id/operations/assets/:assetId', async (c) =>
  c.json(
    patchOpsAsset(
      c.var.role,
      c.req.param('id'),
      c.req.param('assetId'),
      opsAssetUpdateSchema.parse(await jsonBody(c)),
    ),
  ),
);
app.delete('/api/projects/:id/operations/assets/:assetId', (c) =>
  c.json(removeOpsAsset(c.var.role, c.req.param('id'), c.req.param('assetId'))),
);
app.get('/api/projects/:id/operations/assets/:assetId/reveal', (c) =>
  c.json(revealOpsAsset(c.var.role, c.req.param('id'), c.req.param('assetId'))),
);
app.get('/api/projects/:id/operations/assets/:assetId/download', (c) =>
  downloadOpsDocument(c, c.var.role, c.req.param('id'), c.req.param('assetId')),
);
app.post('/api/projects/:id/operations/advice', async (c) =>
  c.json(
    generateOpsAdvice(
      c.var.role,
      c.req.param('id'),
      opsAdviceSchema.parse(await jsonBody(c)),
    ),
  ),
);
app.post('/api/projects/:id/operations/automate', async (c) =>
  c.json(
    runOpsAutomation(
      c.var.role,
      c.req.param('id'),
      opsAutomationSchema.parse(await jsonBody(c)),
    ),
  ),
);
app.get('/api/projects/:id/operations/requests/:requestId', (c) =>
  c.json(getOpsRequestDetail(c.req.param('id'), c.req.param('requestId'))),
);
app.post('/api/projects/:id/operations/requests', async (c) =>
  c.json(
    createOpsRequest(c.var.role, c.req.param('id'), opsRequestSchema.parse(await jsonBody(c))),
    201,
  ),
);
app.post('/api/projects/:id/operations/requests/:requestId/plan', async (c) =>
  c.json(
    planOpsRequest(
      c.var.role,
      c.req.param('id'),
      c.req.param('requestId'),
      opsPlanSchema.parse(await optionalJson(c)),
    ),
  ),
);
app.post('/api/projects/:id/operations/requests/:requestId/review', async (c) =>
  c.json(
    reviewOpsPlan(
      c.var.role,
      c.req.param('id'),
      c.req.param('requestId'),
      reviewSchema.parse(await jsonBody(c)),
    ),
  ),
);
app.patch('/api/projects/:id/operations/requests/:requestId/tasks/:taskId', async (c) => {
  const body = (await jsonBody(c)) as { done?: boolean };
  return c.json(
    toggleOpsTask(
      c.var.role,
      c.req.param('id'),
      c.req.param('requestId'),
      c.req.param('taskId'),
      Boolean(body.done),
    ),
  );
});
app.post('/api/projects/:id/operations/requests/:requestId/check', async (c) =>
  c.json(await checkOpsHealth(c.var.role, c.req.param('id'), c.req.param('requestId'))),
);

// Change requests
app.post('/api/projects/:id/change-requests', async (c) =>
  c.json(
    createChangeRequest(
      c.var.role,
      c.req.param('id'),
      changeRequestSchema.parse(await jsonBody(c)),
    ),
    201,
  ),
);
app.post('/api/projects/:id/change-requests/:changeId/analyze', (c) =>
  c.json(analyzeChange(c.var.role, c.req.param('id'), c.req.param('changeId'))),
);
app.post('/api/projects/:id/change-requests/:changeId/review', async (c) =>
  c.json(
    reviewChange(
      c.var.role,
      c.req.param('id'),
      c.req.param('changeId'),
      changeReviewSchema.parse(await jsonBody(c)),
    ),
  ),
);

// Knowledge and retro
app.get('/api/knowledge', (c) => c.json(knowledge(c.req.query('q') ?? '')));
app.post('/api/knowledge', async (c) => c.json(createLesson(c.var.role, await jsonBody(c)), 201));
app.post('/api/projects/:id/retro', (c) =>
  c.json(generateRetro(c.var.role, c.req.param('id'))),
);

// Local preview: start the project's own dev server and watch it come up.
app.get('/api/projects/:id/preview', (c) => c.json(readPreview(c.req.param('id'))));
app.post('/api/projects/:id/preview/start', (c) =>
  c.json(startProjectPreview(c.var.role, c.req.param('id'))),
);
app.post('/api/projects/:id/preview/stop', (c) =>
  c.json(stopProjectPreview(c.var.role, c.req.param('id'))),
);

// Project chat: multi-turn dialogue where the model may ask back before proposing anything.
app.get('/api/projects/:id/chat', (c) => c.json(chatThread(c.var.role, c.req.param('id'))));
app.post('/api/projects/:id/chat', async (c) =>
  c.json(
    sendChatMessage(c.var.role, c.req.param('id'), chatMessageSchema.parse(await jsonBody(c))),
    201,
  ),
);
app.delete('/api/projects/:id/chat', (c) => c.json(clearChat(c.var.role, c.req.param('id'))));
app.post('/api/projects/:id/chat/promote', async (c) =>
  c.json(
    promoteChatToRequirements(
      c.var.role,
      c.req.param('id'),
      chatPromoteSchema.parse(await optionalJson(c)),
    ),
  ),
);

// Workspace
app.get('/api/projects/:id/workspace', (c) => c.json(getWorkspace(c.req.param('id'))));
app.get('/api/projects/:id/workspace/file', (c) => {
  const filePath = c.req.query('path');
  if (!filePath) badRequest('缺少 path 参数');
  return c.json(getWorkspaceFile(c.req.param('id'), filePath));
});
app.put('/api/projects/:id/workspace/file', async (c) =>
  c.json(saveWorkspaceFile(c.var.role, c.req.param('id'), await jsonBody(c))),
);

// Settings
app.get('/api/settings', (c) => c.json(readSettings()));
app.put('/api/settings', async (c) => c.json(writeSettings(c.var.role, await jsonBody(c))));
app.get('/api/projects/:id/settings/models', (c) =>
  c.json(readProjectSettings(c.var.role, c.req.param('id'))),
);
app.put('/api/projects/:id/settings/models', async (c) =>
  c.json(writeProjectSettings(c.var.role, c.req.param('id'), await jsonBody(c))),
);
app.post('/api/settings/test', async (c) => {
  const body = (await jsonBody(c)) as { role?: string; projectId?: string };
  const target = MODEL_ROLES.find((role) => role === body.role);
  if (!target) badRequest('未知模型角色');
  return c.json(await testModel(c.var.role, target, body.projectId));
});

// Runs
app.get('/api/runs/:runId', (c) => {
  const run = getRun(c.req.param('runId'));
  if (!run) notFound('任务不存在');
  return c.json({ run });
});

app.get('/api/projects/:id/events', (c) => {
  ensureProject(c.req.param('id'));
  return c.json({ events: projectDetail(c.req.param('id')).events });
});

// Production static app (dev uses Vite on :5173).
if (fs.existsSync(paths.webDist)) {
  app.use('/*', serveStatic({ root: './dist/web' }));
  app.get('*', serveStatic({ path: './dist/web/index.html' }));
} else {
  app.get('/', (c) =>
    c.text('FPE API is running. Start the web dev server with npm run dev:web.'),
  );
}

export { optionalJson, jsonBody };
