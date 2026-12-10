import type { Role } from '../../shared/types';
import type { ProjectModelSettingsInput, UpdateSettingsInput } from '../../shared/schemas';
import { projectModelSettingsSchema, updateSettingsSchema } from '../../shared/schemas';
import type { ModelRole } from '../../shared/constants';
import {
  resolveRoute,
  getPublicSettings,
  getProjectModelSettings,
  saveProjectRoutes,
  saveRoutes,
} from '../ai/settings';
import { skillCatalog, skillVersion } from '../ai/skills';
import { findProject } from '../db/repositories/projects';
import { requireRole } from '../domain/permissions';
import { badRequest, notFound } from '../http/errors';
import { AppError } from '../http/errors';

export function readSettings() {
  return { settings: getPublicSettings(), skills: skillCatalog(), skillVersion: skillVersion() };
}

export function writeSettings(role: Role, body: unknown) {
  requireRole(role, 'settings:update');
  const input: UpdateSettingsInput = updateSettingsSchema.parse(body);
  const settings = saveRoutes(input);
  return { settings, skills: skillCatalog(), skillVersion: skillVersion() };
}

function chatUrl(baseUrl: string) {
  const trimmed = baseUrl.trim().replace(/\/+$/, '');
  if (!trimmed) return 'https://api.openai.com/v1/chat/completions';
  return trimmed.endsWith('/chat/completions') ? trimmed : trimmed + '/chat/completions';
}

export function readProjectSettings(role: Role, projectId: string) {
  requireRole(role, 'project:models');
  if (!findProject(projectId)) notFound('项目不存在');
  return { projectId, modelSettings: getProjectModelSettings(projectId) };
}

export function writeProjectSettings(role: Role, projectId: string, body: unknown) {
  requireRole(role, 'project:models');
  if (!findProject(projectId)) notFound('项目不存在');
  const input: ProjectModelSettingsInput = projectModelSettingsSchema.parse(body);
  return { projectId, modelSettings: saveProjectRoutes(projectId, input) };
}

export async function testModel(role: Role, target: ModelRole, projectId?: string) {
  requireRole(role, projectId ? 'project:models' : 'settings:update');
  const route = resolveRoute(target, projectId);
  if (route.provider === 'mock') {
    return { ok: true, detail: '本地模拟模型已就绪，无需网络。' };
  }
  if (!route.apiKey) badRequest('该路由尚未配置 API Key。');
  try {
    const response = await fetch(chatUrl(route.baseUrl), {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: 'Bearer ' + route.apiKey,
      },
      body: JSON.stringify({
        model: route.model,
        temperature: 0,
        max_tokens: 16,
        messages: [
          { role: 'system', content: 'You are a connection test. Reply with OK only.' },
          { role: 'user', content: 'Reply OK.' },
        ],
      }),
      signal: AbortSignal.timeout(30_000),
    });
    const text = await response.text();
    if (!response.ok) {
      throw new AppError(502, 'model_test_failed', 'HTTP ' + response.status + ': ' + text.slice(0, 800));
    }
    return { ok: true, detail: '连接成功：' + text.slice(0, 300) };
  } catch (error) {
    if (error instanceof AppError) throw error;
    throw new AppError(
      502,
      'model_test_failed',
      '连接失败：' + (error instanceof Error ? error.message : String(error)),
    );
  }
}
