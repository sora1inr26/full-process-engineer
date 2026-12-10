import type { ModelRole } from '../../shared/constants';
import { MODEL_ROLES } from '../../shared/constants';
import type { AppSettings, ModelRouteView, ProjectModelSettings } from '../../shared/types';
import { config } from '../config';
import { skillVersion as getSkillVersion } from './skills';
import {
  deleteProjectRoute,
  getProjectRouteOverrides,
  upsertProjectRoute,
} from '../db/repositories/project-models';
import { getSetting, setSetting } from '../db/repositories/settings';
import { decryptSecret, encryptSecret } from '../security/secrets';
import type { ProjectModelSettingsInput, UpdateSettingsInput } from '../../shared/schemas';

interface StoredRoute {
  provider: 'mock' | 'openai';
  model: string;
  baseUrl: string;
  temperature: number;
  apiKeyEnc?: string;
}

type StoredRoutes = Record<ModelRole, StoredRoute>;

const SETTINGS_KEY = 'model_routes_v1';

const defaults: StoredRoute = {
  provider: 'mock',
  model: 'fpe-sim-1',
  baseUrl: '',
  temperature: 0.2,
};

function defaultRoutes(): StoredRoutes {
  const routes = {} as StoredRoutes;
  for (const role of MODEL_ROLES) routes[role] = { ...defaults };
  return routes;
}

function loadStoredRoutes(): StoredRoutes {
  const routes = defaultRoutes();
  const raw = getSetting(SETTINGS_KEY);
  if (!raw) return routes;
  try {
    const parsed = JSON.parse(raw) as Partial<StoredRoutes>;
    for (const role of MODEL_ROLES) {
      const route = parsed[role];
      if (!route) continue;
      routes[role] = {
        provider: route.provider === 'openai' ? 'openai' : 'mock',
        model: typeof route.model === 'string' && route.model ? route.model : defaults.model,
        baseUrl: typeof route.baseUrl === 'string' ? route.baseUrl : '',
        temperature: typeof route.temperature === 'number' ? route.temperature : defaults.temperature,
        apiKeyEnc: route.apiKeyEnc,
      };
    }
  } catch {
    return routes;
  }
  return routes;
}

function envApiKey(): string {
  return process.env.FPE_OPENAI_API_KEY?.trim() || process.env.OPENAI_API_KEY?.trim() || '';
}

function globalKey(route: StoredRoute): string {
  return route.apiKeyEnc ? decryptSecret(route.apiKeyEnc) : envApiKey();
}

export function resolveRoute(role: ModelRole, projectId?: string) {
  const global = loadStoredRoutes()[role];
  const override = projectId ? getProjectRouteOverrides(projectId)[role] : undefined;
  const selected = override ?? global;
  const apiKey = override?.apiKeyEnc
    ? decryptSecret(override.apiKeyEnc)
    : globalKey(global);
  return {
    role,
    provider: selected.provider,
    model: selected.model,
    baseUrl: selected.baseUrl || 'https://api.openai.com/v1',
    temperature: selected.temperature,
    apiKey,
  };
}

export function publicModelRoutes(projectId?: string): Record<ModelRole, ModelRouteView> {
  const globals = loadStoredRoutes();
  const overrides = projectId ? getProjectRouteOverrides(projectId) : {};
  const envKey = envApiKey();
  const view = {} as Record<ModelRole, ModelRouteView>;
  for (const role of MODEL_ROLES) {
    const global = globals[role];
    const override = overrides[role];
    const selected = override ?? global;
    const key = override?.apiKeyEnc
      ? decryptSecret(override.apiKeyEnc)
      : Boolean((global.apiKeyEnc && decryptSecret(global.apiKeyEnc)) || envKey);
    const hasApiKey = selected.provider === 'openai' ? Boolean(key) : false;
    view[role] = {
      provider: selected.provider,
      model: selected.model,
      baseUrl: selected.baseUrl,
      temperature: selected.temperature,
      hasApiKey,
      source: override ? 'project' : 'global',
    };
  }
  return view;
}

export function getPublicSettings(): AppSettings {
  return {
    modelRoutes: publicModelRoutes(),
    dataDir: config.dataDir,
    skillVersion: getSkillVersion(),
    version: config.version,
  };
}

export function getProjectModelSettings(projectId: string): ProjectModelSettings {
  const overrides = getProjectRouteOverrides(projectId);
  const updatedAt = Object.values(overrides)
    .map((route) => route?.updatedAt)
    .filter((value): value is string => Boolean(value))
    .sort()
    .at(-1) ?? null;
  return {
    projectId,
    modelRoutes: publicModelRoutes(projectId),
    updatedAt,
  };
}

export function saveRoutes(input: UpdateSettingsInput): AppSettings {
  const current = loadStoredRoutes();
  const next = defaultRoutes();
  for (const role of MODEL_ROLES) {
    const patch = input.modelRoutes[role];
    if (!patch) {
      next[role] = current[role];
      continue;
    }
    const previous = current[role];
    let apiKeyEnc = previous.apiKeyEnc;
    if (patch.clearApiKey) apiKeyEnc = undefined;
    if (patch.apiKey?.trim()) apiKeyEnc = encryptSecret(patch.apiKey.trim());
    next[role] = {
      provider: patch.provider,
      model: patch.model.trim(),
      baseUrl: patch.baseUrl?.trim() ?? '',
      temperature: patch.temperature,
      ...(apiKeyEnc ? { apiKeyEnc } : {}),
    };
  }
  setSetting(SETTINGS_KEY, JSON.stringify(next));
  return getPublicSettings();
}

export function saveProjectRoutes(
  projectId: string,
  input: ProjectModelSettingsInput,
): ProjectModelSettings {
  const current = getProjectRouteOverrides(projectId);
  for (const role of MODEL_ROLES) {
    const patch = input.modelRoutes[role];
    if (!patch) continue;
    if (patch.inherit) {
      deleteProjectRoute(projectId, role);
      continue;
    }
    if (!patch.model.trim()) {
      throw new Error('模型名称不能为空');
    }
    const previous = current[role];
    let apiKeyEnc = previous?.apiKeyEnc ?? null;
    if (patch.clearApiKey) apiKeyEnc = null;
    if (patch.apiKey?.trim()) apiKeyEnc = encryptSecret(patch.apiKey.trim());
    upsertProjectRoute(projectId, role, {
      provider: patch.provider,
      model: patch.model.trim(),
      baseUrl: patch.baseUrl?.trim() ?? '',
      temperature: patch.temperature,
      apiKeyEnc,
    });
  }
  return getProjectModelSettings(projectId);
}
