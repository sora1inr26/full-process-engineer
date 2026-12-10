import { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import {
  BookOpen,
  CheckCircle2,
  ChevronDown,
  Database,
  KeyRound,
  Layers,
  Save,
  Settings,
  ShieldCheck,
  Sparkles,
  Wifi,
} from 'lucide-react';
import type { ModelRouteView } from '../../shared/types';
import type { ModelRole, Stage } from '../../shared/constants';
import { MODEL_ROLES, MODEL_ROLE_META, STAGE_META, STAGES } from '../../shared/constants';
import { useApp } from '../context/AppContext';
import { api, ApiError } from '../lib/api';
import { useApi } from '../lib/useApi';
import { cn } from '../lib/format';
import { Badge, Button, Input, Panel, Select, Spinner } from '../components/ui';

interface SettingsResponse {
  settings: {
    modelRoutes: Record<ModelRole, ModelRouteView>;
    dataDir: string;
    skillVersion: string;
    version: string;
  };
  skills: Array<{
    id: string;
    name: string;
    author: string;
    sourceId: string;
    repo: string;
    license: string;
    source: string;
    stages: string[];
    roles: string[];
    when: string[];
    why: string;
    chars: number;
  }>;
  skillVersion: string;
}

interface RouteForm {
  provider: 'mock' | 'openai';
  model: string;
  baseUrl: string;
  temperature: number;
  apiKey: string;
}

function toForm(route: ModelRouteView): RouteForm {
  return {
    provider: route.provider,
    model: route.model,
    baseUrl: route.baseUrl,
    temperature: route.temperature,
    apiKey: '',
  };
}

export function SettingsPage() {
  const { role, notify } = useApp();
  const location = useLocation();
  const { data, loading, reload } = useApi<SettingsResponse>('/settings');
  const [forms, setForms] = useState<Record<ModelRole, RouteForm> | null>(null);
  const [saving, setSaving] = useState(false);
  const [savingRole, setSavingRole] = useState<ModelRole | null>(null);
  const [testing, setTesting] = useState<ModelRole | null>(null);
  const [openSkillStages, setOpenSkillStages] = useState<Set<string>>(new Set(['requirements']));
  const initialized = useRef(false);
  const canEdit = role === 'admin' || role === 'pm' || role === 'dev';

  useEffect(() => {
    if (!data || initialized.current) return;
    initialized.current = true;
    const next = {} as Record<ModelRole, RouteForm>;
    for (const key of MODEL_ROLES) next[key] = toForm(data.settings.modelRoutes[key]);
    setForms(next);
  }, [data]);

  useEffect(() => {
    if (!data || !location.hash) return;
    const timer = window.setTimeout(() => {
      document.querySelector(location.hash)?.scrollIntoView({ behavior: 'auto', block: 'start' });
    }, 80);
    return () => window.clearTimeout(timer);
  }, [data, location.hash]);

  if (loading && !data) {
    return <div className="loading-block"><Spinner size={22} /> 正在读取全局设置...</div>;
  }
  if (!data || !forms) {
    return <div className="error-block">无法读取设置。</div>;
  }

  const skillsByStage = STAGES.map((stage: Stage) => ({
    stage,
    skills: data.skills.filter((skill) => skill.stages.includes(stage)),
  }));
  const sourceCount = new Set(data.skills.map((skill) => skill.sourceId)).size;

  const update = (key: ModelRole, patch: Partial<RouteForm>) => {
    setForms((current) => (current ? { ...current, [key]: { ...current[key], ...patch } } : current));
  };

  const routeFor = (form: RouteForm) => ({
    provider: form.provider,
    model: form.model,
    baseUrl: form.baseUrl,
    temperature: form.temperature,
    ...(form.apiKey ? { apiKey: form.apiKey } : {}),
  });

  const save = async () => {
    if (!forms) return;
    setSaving(true);
    try {
      const modelRoutes: Record<string, unknown> = {};
      for (const key of MODEL_ROLES) modelRoutes[key] = routeFor(forms[key]);
      await api('/settings', { method: 'PUT', body: { modelRoutes } });
      notify('全局模型路由已保存', 'success');
      setForms((current) => {
        if (!current) return current;
        const next = { ...current };
        for (const key of MODEL_ROLES) next[key] = { ...next[key], apiKey: '' };
        return next;
      });
      await reload();
    } catch (caught) {
      notify(caught instanceof ApiError ? caught.message : '保存失败', 'error');
    } finally {
      setSaving(false);
    }
  };

  const saveRole = async (key: ModelRole) => {
    if (!forms) return;
    setSavingRole(key);
    try {
      await api('/settings', { method: 'PUT', body: { modelRoutes: { [key]: routeFor(forms[key]) } } });
      notify(MODEL_ROLE_META[key].label + ' 全局模型已保存', 'success');
      setForms((current) => (current ? { ...current, [key]: { ...current[key], apiKey: '' } } : current));
      await reload();
    } catch (caught) {
      notify(caught instanceof ApiError ? caught.message : '保存失败', 'error');
    } finally {
      setSavingRole(null);
    }
  };

  const test = async (key: ModelRole) => {
    setTesting(key);
    try {
      const result = await api<{ ok: boolean; detail: string }>('/settings/test', {
        method: 'POST',
        body: { role: key },
      });
      notify(result.detail, result.ok ? 'success' : 'error');
    } catch (caught) {
      notify(caught instanceof ApiError ? caught.message : '连接失败', 'error');
    } finally {
      setTesting(null);
    }
  };

  return (
    <div className="settings-page page-enter">
      <section className="settings-hero">
        <div>
          <div className="kicker"><Settings size={13} /> SYSTEM CONFIGURATION</div>
          <h1>全局设置</h1>
          <p>这里是所有工作区的默认模型路由。单个工作区可以在「项目模型」中覆盖，不会影响其他项目。</p>
        </div>
        <div className="settings-badges">
          <Badge tone="success"><ShieldCheck size={12} /> 超级管理员全权限</Badge>
          <Badge tone="neutral"><Database size={12} /> {data.settings.dataDir}</Badge>
          <Badge tone="neutral">v{data.settings.version}</Badge>
        </div>
      </section>

      <div className="settings-nav">
        <a href="#models"><Layers size={14} /> 模型路由</a>
        <a href="#skills"><BookOpen size={14} /> 工程技能</a>
        <a href="#about"><Sparkles size={14} /> 关于 FPE</a>
      </div>

      <section id="models" className="settings-section">
        <div className="section-row">
          <div>
            <div className="kicker">GLOBAL MODEL ROUTES</div>
            <h2>模型路由</h2>
            <p className="section-desc">每个角色默认使用本地模拟模型。可以逐项保存，也可以统一保存全部全局路由。</p>
          </div>
          <Button variant="primary" loading={saving} disabled={!canEdit || savingRole !== null} onClick={() => void save()}>
            <Save size={15} /> 保存全部
          </Button>
        </div>

        {!canEdit ? <p className="role-hint">当前身份不能修改全局设置。切换为超级管理员、PM 或开发。</p> : null}

        <div className="global-model-list">
          {MODEL_ROLES.map((key) => {
            const meta = MODEL_ROLE_META[key];
            const form = forms[key];
            const current = data.settings.modelRoutes[key];
            return (
              <details className="global-model" key={key}>
                <summary className="global-model-head">
                  <div>
                    <span className="kicker">{key}</span>
                    <h3>{meta.label}</h3>
                    <p>{meta.description}</p>
                  </div>
                  <div className="global-model-badges">
                    <Badge tone={form.provider === 'mock' ? 'neutral' : 'success'}>
                      {form.provider === 'mock' ? '本地模拟' : '外部 API'}
                    </Badge>
                    <Badge tone={current.hasApiKey ? 'success' : 'neutral'}>
                      <KeyRound size={11} /> {current.hasApiKey ? '有密钥' : '无密钥'}
                    </Badge>
                  </div>
                  <ChevronDown size={15} className="global-model-chevron" />
                </summary>
                <div className="global-model-fields">
                  <label className="field">
                    <span className="field-label">提供商</span>
                    <Select
                      value={form.provider}
                      onChange={(event) => update(key, { provider: event.target.value as 'mock' | 'openai' })}
                      disabled={!canEdit}
                    >
                      <option value="mock">本地模拟</option>
                      <option value="openai">OpenAI 兼容 API</option>
                    </Select>
                  </label>
                  <label className="field">
                    <span className="field-label">模型 ID</span>
                    <Input value={form.model} onChange={(event) => update(key, { model: event.target.value })} disabled={!canEdit} />
                  </label>
                  <label className="field global-base">
                    <span className="field-label">Base URL</span>
                    <Input value={form.baseUrl} onChange={(event) => update(key, { baseUrl: event.target.value })} disabled={!canEdit} placeholder="https://api.openai.com/v1" />
                  </label>
                  <label className="field temp-field">
                    <span className="field-label">温度</span>
                    <Input type="number" min={0} max={2} step={0.1} value={form.temperature} onChange={(event) => update(key, { temperature: Number(event.target.value) })} disabled={!canEdit} />
                  </label>
                  <label className="field key-field">
                    <span className="field-label">API Key</span>
                    <Input
                      type="password"
                      value={form.apiKey}
                      onChange={(event) => update(key, { apiKey: event.target.value })}
                      disabled={!canEdit || form.provider === 'mock'}
                      placeholder={current.hasApiKey ? '已配置，留空保持' : '加密存储'}
                    />
                  </label>
                  <div className="global-model-actions">
                    <Button size="sm" variant="primary" loading={savingRole === key} disabled={!canEdit} onClick={() => void saveRole(key)}>
                      <Save size={13} /> 保存此模型
                    </Button>
                    <Button size="sm" variant="ghost" loading={testing === key} disabled={!canEdit} onClick={() => void test(key)}>
                      <Wifi size={13} /> 测试
                    </Button>
                  </div>
                </div>
              </details>
            );
          })}
        </div>
      </section>

      <section id="skills" className="settings-section">
        <div className="section-row">
          <div>
            <div className="kicker">ENGINEERING SKILLS</div>
            <h2>工程技能</h2>
            <p className="section-desc">
              每个阶段从公开、许可证清晰的技能仓库中挑选合适专家/团队的技能，按当前模型角色注入提示词。技能版本：{data.skillVersion}。
            </p>
          </div>
          <Badge tone="success"><CheckCircle2 size={12} /> {sourceCount} 个来源 · {data.skills.length} 个技能</Badge>
        </div>
        <div className="skill-stage-list">
          {skillsByStage.map(({ stage, skills }) => (
            <details
              className="skill-stage-group"
              key={stage}
              open={openSkillStages.has(stage)}
              onToggle={(event) => {
                const nextOpen = event.currentTarget.open;
                setOpenSkillStages((current) => {
                  const next = new Set(current);
                  if (nextOpen) next.add(stage);
                  else next.delete(stage);
                  return next;
                });
              }}
            >
              <summary className="skill-stage-head">
                <span className="kicker">0{STAGE_META[stage].index} · {stage.toUpperCase()}</span>
                <h3>{STAGE_META[stage].label}</h3>
                <span>{skills.length} 个技能</span>
                <ChevronDown size={15} className="skill-stage-chevron" />
              </summary>
              <div className="skill-grid">
                {skills.map((skill) => (
                  <a className="skill-card detailed" key={skill.id} href={skill.source} target="_blank" rel="noreferrer" title={skill.why}>
                    <div className="skill-card-top">
                      <span className="kicker">{skill.license}</span>
                      <span className="skill-chars">{skill.chars.toLocaleString()} 字符</span>
                    </div>
                    <h3>{skill.name}</h3>
                    <p className="skill-author">{skill.author} · {skill.repo}</p>
                    <p className="skill-why">{skill.why}</p>
                    {skill.when.length > 0 ? (
                      <div className="skill-when">{skill.when.map((tag) => <span key={tag}>{tag}</span>)}</div>
                    ) : null}
                  </a>
                ))}
              </div>
            </details>
          ))}
        </div>
        <div className="callout">
          <BookOpen size={16} />
          <p>技能文本按角色注入提示词；条件技能会根据项目技术栈自动启用，例如 Azure 项目加载 Microsoft 官方部署/运维技能，Cloudflare 项目加载 Wrangler 技能，Web 项目加载 Playwright 测试技能。FPE 不修改上游文本，许可证与归属见 THIRD_PARTY_NOTICES.md。</p>
        </div>
      </section>

      <section id="about" className="settings-section">
        <Panel title="关于 FPE" subtitle="本地优先、可审计、模型可替换。">
          <div className="about-grid">
            <div><span>产品</span><strong>FPE · Full Process Engineer</strong><p>一个人完成需求、开发、测试、部署、运维的工程工作台。</p></div>
            <div><span>数据</span><strong>{data.settings.dataDir}</strong><p>SQLite + 项目工作区 + 产物版本。备份这个目录即可迁移。</p></div>
            <div><span>权限</span><strong>超级管理员</strong><p>admin 可执行所有工作区、所有阶段、所有审核动作；其他角色按职责限制。</p></div>
            <div><span>模型</span><strong>全局 + 项目覆盖</strong><p>每个工作区可以独立配置模型，密钥使用 AES-256-GCM 加密存储。</p></div>
          </div>
        </Panel>
      </section>
    </div>
  );
}
