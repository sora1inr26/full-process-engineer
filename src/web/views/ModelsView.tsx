import { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  KeyRound,
  Layers,
  RefreshCw,
  Save,
  SlidersHorizontal,
  Sparkles,
  Wifi,
} from 'lucide-react';
import type { ModelRouteView, ProjectDetail } from '../../shared/types';
import type { ModelRole } from '../../shared/constants';
import { MODEL_ROLES, MODEL_ROLE_META } from '../../shared/constants';
import { useApp } from '../context/AppContext';
import { api, ApiError } from '../lib/api';
import { cn } from '../lib/format';
import { Badge, Button, Input, Panel, Select, Spinner } from '../components/ui';

interface Props {
  detail: ProjectDetail;
  reload: () => Promise<void>;
  notify: (message: string, tone?: 'success' | 'error' | 'info') => void;
}

interface RouteForm {
  inherit: boolean;
  provider: 'mock' | 'openai';
  model: string;
  baseUrl: string;
  temperature: number;
  apiKey: string;
}

function toForm(route: ModelRouteView): RouteForm {
  return {
    inherit: route.source === 'global',
    provider: route.provider,
    model: route.model,
    baseUrl: route.baseUrl,
    temperature: route.temperature,
    apiKey: '',
  };
}

export function ModelsView({ detail, reload, notify }: Props) {
  const { role } = useApp();
  const [forms, setForms] = useState<Record<ModelRole, RouteForm>>(() => {
    const initial = {} as Record<ModelRole, RouteForm>;
    for (const key of MODEL_ROLES) initial[key] = toForm(detail.modelRoutes[key]);
    return initial;
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savingRole, setSavingRole] = useState<ModelRole | null>(null);
  const [testing, setTesting] = useState<ModelRole | null>(null);
  const initialized = useRef(false);
  const canConfig = role === 'admin' || role === 'pm';

  useEffect(() => {
    if (initialized.current) return;
    initialized.current = true;
    fetch('/api/projects/' + detail.project.id + '/settings/models', {
      headers: { 'x-fpe-role': localStorage.getItem('fpe.role') ?? 'admin' },
    })
      .then((response) => response.json())
      .then((data) => {
        const routes = data?.modelSettings?.modelRoutes as Record<ModelRole, ModelRouteView> | undefined;
        if (!routes) return;
        const next = {} as Record<ModelRole, RouteForm>;
        for (const key of MODEL_ROLES) next[key] = toForm(routes[key]);
        setForms(next);
      })
      .catch(() => undefined)
      .finally(() => setLoading(false));
  }, [detail.project.id]);

  const update = (roleKey: ModelRole, patch: Partial<RouteForm>) => {
    setForms((current) => ({ ...current, [roleKey]: { ...current[roleKey], ...patch } }));
  };

  const routeFor = (form: RouteForm) => ({
    inherit: form.inherit,
    provider: form.provider,
    model: form.model,
    baseUrl: form.baseUrl,
    temperature: form.temperature,
    ...(form.apiKey ? { apiKey: form.apiKey } : {}),
  });

  const save = async () => {
    setSaving(true);
    try {
      const modelRoutes: Record<string, unknown> = {};
      for (const key of MODEL_ROLES) modelRoutes[key] = routeFor(forms[key]);
      await api('/projects/' + detail.project.id + '/settings/models', {
        method: 'PUT',
        body: { modelRoutes },
      });
      notify('项目模型配置已保存', 'success');
      setForms((current) => {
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
    setSavingRole(key);
    try {
      await api('/projects/' + detail.project.id + '/settings/models', {
        method: 'PUT',
        body: { modelRoutes: { [key]: routeFor(forms[key]) } },
      });
      notify(MODEL_ROLE_META[key].label + ' 模型配置已保存', 'success');
      setForms((current) => ({ ...current, [key]: { ...current[key], apiKey: '' } }));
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
        body: { role: key, projectId: detail.project.id },
      });
      notify(result.detail, result.ok ? 'success' : 'error');
    } catch (caught) {
      notify(caught instanceof ApiError ? caught.message : '连接失败', 'error');
    } finally {
      setTesting(null);
    }
  };

  const overrides = MODEL_ROLES.filter((key) => !forms[key].inherit).length;

  return (
    <div className="stage-view">
      <div className="stage-banner">
        <div className="stage-banner-main">
          <span className="stage-number tone-bg-teal"><SlidersHorizontal size={18} /></span>
          <div>
            <div className="kicker">PROJECT MODELS · PER-WORKSPACE ROUTING</div>
            <h2>每个工作区，可以有自己的模型组合</h2>
            <p>默认继承全局路由；对关键角色做项目级覆盖。密钥加密存储，不回传给浏览器。</p>
          </div>
        </div>
        <div className="stage-banner-status">
          <Badge tone={overrides > 0 ? 'success' : 'neutral'}>{overrides} 个项目覆盖</Badge>
          <Badge tone="neutral">{MODEL_ROLES.length} 个模型角色</Badge>
        </div>
      </div>

      <div className="models-toolbar">
        <div>
          <strong>路由优先级</strong>
          <span>项目覆盖 → 全局设置 → 环境变量密钥</span>
        </div>
        <div className="models-toolbar-actions">
          <span className="muted small">{loading ? '读取配置...' : '可逐个保存，也可统一保存'}</span>
          <Button variant="primary" loading={saving} disabled={!canConfig || savingRole !== null} onClick={() => void save()}>
            <Save size={15} /> 保存全部
          </Button>
        </div>
      </div>

      {!canConfig ? <p className="role-hint">当前身份是 {role}，需要切换为 PM 或超级管理员才能修改工作区模型。</p> : null}

      <div className="model-grid">
        {MODEL_ROLES.map((key) => {
          const meta = MODEL_ROLE_META[key];
          const form = forms[key];
          return (
            <details className={cn('model-card', !form.inherit && 'model-card-override')} key={key}>
              <summary className="model-card-head">
                <div>
                  <span className="kicker">{key}</span>
                  <h3>{meta.label}</h3>
                  <p>{meta.description}</p>
                </div>
                <Badge tone={form.inherit ? 'neutral' : 'success'}>
                  {form.inherit ? '继承全局' : '项目覆盖'}
                </Badge>
                <ChevronDown size={15} className="model-card-chevron" />
              </summary>

              <div className="model-card-body">
                <label className="checkbox-row">
                  <input
                    type="checkbox"
                    checked={form.inherit}
                    disabled={!canConfig}
                    onChange={(event) => update(key, { inherit: event.target.checked })}
                  />
                  <Layers size={14} /> 使用全局路由
                </label>

                <div className={cn('model-fields', form.inherit && 'model-fields-disabled')}>
                  <div className="form-grid">
                    <label className="field">
                      <span className="field-label">提供商</span>
                      <Select
                        value={form.provider}
                        disabled={!canConfig || form.inherit}
                        onChange={(event) => update(key, { provider: event.target.value as 'mock' | 'openai' })}
                      >
                        <option value="mock">本地模拟（无需网络）</option>
                        <option value="openai">OpenAI 兼容 API</option>
                      </Select>
                    </label>
                    <label className="field">
                      <span className="field-label">模型 ID</span>
                      <Input
                        value={form.model}
                        disabled={!canConfig || form.inherit}
                        onChange={(event) => update(key, { model: event.target.value })}
                        placeholder="gpt-4.1 / claude-sonnet / 自定义"
                      />
                    </label>
                  </div>
                  <label className="field">
                    <span className="field-label">Base URL</span>
                    <Input
                      value={form.baseUrl}
                      disabled={!canConfig || form.inherit}
                      onChange={(event) => update(key, { baseUrl: event.target.value })}
                      placeholder="https://api.openai.com/v1"
                    />
                  </label>
                  <div className="form-grid">
                    <label className="field">
                      <span className="field-label">Temperature</span>
                      <Input
                        type="number"
                        min={0}
                        max={2}
                        step={0.1}
                        value={form.temperature}
                        disabled={!canConfig || form.inherit}
                        onChange={(event) => update(key, { temperature: Number(event.target.value) })}
                      />
                    </label>
                    <label className="field">
                      <span className="field-label">API Key</span>
                      <div className="input-with-icon">
                        <KeyRound size={14} />
                        <Input
                          type="password"
                          value={form.apiKey}
                          disabled={!canConfig || form.inherit || form.provider === 'mock'}
                          onChange={(event) => update(key, { apiKey: event.target.value })}
                          placeholder={detail.modelRoutes[key].hasApiKey ? '已配置，留空保持不变' : '仅本地加密保存'}
                        />
                      </div>
                    </label>
                  </div>
                </div>
              </div>

              <footer className="model-card-foot">
                <span className="model-source">
                  {form.inherit ? <Layers size={12} /> : <CheckCircle2 size={12} />}
                  {form.inherit ? '来自全局设置' : '仅当前工作区生效'}
                  {form.provider === 'openai' && !form.inherit && !detail.modelRoutes[key].hasApiKey && !form.apiKey ? (
                    <span className="text-warn"> · 缺少密钥</span>
                  ) : null}
                </span>
                <div className="model-card-actions">
                  <Button
                    size="sm"
                    variant="primary"
                    loading={savingRole === key}
                    disabled={!canConfig}
                    onClick={() => void saveRole(key)}
                  >
                    <Save size={13} /> 保存此模型
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    loading={testing === key}
                    disabled={!canConfig || form.inherit}
                    onClick={() => void test(key)}
                  >
                    <Wifi size={13} /> 测试连接
                  </Button>
                </div>
              </footer>
            </details>
          );
        })}
      </div>

      <Panel title="模型路由如何影响流程" subtitle="每个阶段调用的角色由系统预置，模型可以按工作区替换。">
        <div className="routing-table">
          <div className="routing-row routing-head"><span>阶段</span><span>关键模型角色</span><span>产物</span></div>
          <div className="routing-row"><span>需求</span><span>M1 需求工程师 → M2 需求分析师</span><span>规格、审查、需求文档</span></div>
          <div className="routing-row"><span>开发</span><span>架构师 → 代码工程师 → 完成度审计员</span><span>计划、代码、审计</span></div>
          <div className="routing-row"><span>测试</span><span>测试用例工程师 → 测试分析师</span><span>用例、校验、报告、缺陷</span></div>
          <div className="routing-row"><span>部署</span><span>部署工程师</span><span>部署计划、验证报告</span></div>
          <div className="routing-row"><span>运维 / 复盘</span><span>运维工程师 / 复盘教练</span><span>维护计划、经验条目</span></div>
        </div>
        <div className="callout">
          <Sparkles size={16} />
          <p>本地模拟模型用于完整体验流程；接真实模型时，建议先用「测试连接」确认网络与密钥。</p>
        </div>
      </Panel>
    </div>
  );
}
