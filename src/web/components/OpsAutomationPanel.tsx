import { useState } from 'react';
import {
  Bot,
  CheckSquare,
  ClipboardCopy,
  Play,
  ShieldAlert,
  Sparkles,
  Terminal,
  Zap,
} from 'lucide-react';
import type { ProjectDetail } from '../../shared/types';
import { useApp } from '../context/AppContext';
import { api, ApiError } from '../lib/api';
import { cn, formatDate, relativeTime } from '../lib/format';
import { Badge, Button, Markdown, Panel, Spinner, Textarea } from '../components/ui';

interface Props {
  detail: ProjectDetail;
  projectId: string;
  reload: () => Promise<void>;
  notify: (message: string, tone?: 'success' | 'error' | 'info') => void;
}

export function OpsAutomationPanel({ detail, projectId, reload, notify }: Props) {
  const { role } = useApp();
  const [question, setQuestion] = useState('');
  const [allowSecrets, setAllowSecrets] = useState(false);
  const [command, setCommand] = useState('');
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);

  const configs = detail.opsAssets.filter((asset) => asset.kind === 'config');
  const injectable = configs.filter((config) => config.envName);
  const advice = detail.artifacts.find((artifact) => artifact.kind === 'ops_advice');
  const latestRun = detail.opsRuns[0];
  const adviceRun = detail.runs.find(
    (run) => run.step === 'ops_advice' && (run.status === 'queued' || run.status === 'running'),
  );
  const automationRunning = latestRun?.status === 'running';
  const maintenanceExpired = detail.project.maintenanceStatus === 'expired';
  const canRun = role === 'admin' || role === 'runner';

  const toggleConfig = (id: string) => {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const generateAdvice = async () => {
    if (question.trim().length < 4) {
      notify('请描述要解决的运维问题', 'error');
      return;
    }
    setBusy(true);
    try {
      await api('/projects/' + projectId + '/operations/advice', {
        method: 'POST',
        body: { question, allowSecrets },
      });
      notify('运维助手已开始分析', 'success');
      await reload();
    } catch (caught) {
      notify(caught instanceof ApiError ? caught.message : '请求失败', 'error');
    } finally {
      setBusy(false);
    }
  };

  const runAutomation = async () => {
    if (!command.trim()) {
      notify('请输入要执行的命令', 'error');
      return;
    }
    if (!window.confirm('将在项目工作区执行该命令，并使用选中的配置作为环境变量。确认执行？')) return;
    setBusy(true);
    try {
      await api('/projects/' + projectId + '/operations/automate', {
        method: 'POST',
        body: { command, configIds: [...selected] },
      });
      notify('自动化命令已开始执行', 'success');
      await reload();
    } catch (caught) {
      notify(caught instanceof ApiError ? caught.message : '执行失败', 'error');
    } finally {
      setBusy(false);
    }
  };

  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      notify('已复制', 'success');
    } catch {
      notify('浏览器不允许访问剪贴板', 'error');
    }
  };

  return (
    <div className="ops-automation">
      <div className="ops-assets-intro">
        <div>
          <div className="kicker">OPS AUTOMATION · MODEL + CONTROLLED EXECUTION</div>
          <h2>让模型读资料，让你控制执行</h2>
          <p>运维助手会结合配置项和文档给出方案与命令模板；敏感值默认脱敏。命令执行时，系统把选中的配置注入为环境变量，而不是把密钥写进命令。</p>
        </div>
        <div className="ops-assets-actions">
          <Badge tone={adviceRun ? 'working' : 'neutral'}>
            {adviceRun ? <><Spinner size={11} /> 分析中</> : advice ? '已有方案' : '待分析'}
          </Badge>
          <Badge tone={automationRunning ? 'working' : latestRun?.status === 'passed' ? 'success' : latestRun ? 'danger' : 'neutral'}>
            {automationRunning
              ? <><Spinner size={11} /> 执行中</>
              : latestRun?.status === 'passed'
                ? '执行成功'
                : latestRun?.status === 'failed'
                  ? '执行失败'
                  : latestRun?.status === 'error'
                    ? '执行异常'
                    : '未执行'}
          </Badge>
        </div>
      </div>

      {!canRun ? <p className="role-hint">当前身份是 {role}，需要切换为 RUN 或超级管理员才能使用运维自动化。</p> : null}
      {maintenanceExpired ? (
        <div className="callout callout-danger">
          <ShieldAlert size={16} />
          <p>维护周期已结束。请先在运维页上方延长维护周期，再使用 AI 助手或自动化执行。</p>
        </div>
      ) : null}

      <div className="ops-automation-grid">
        <Panel
          title="AI 运维助手"
          subtitle="结合项目运维资料，给出诊断、命令模板、验证与回滚。"
          actions={<Badge tone="neutral"><Bot size={12} /> 模型分析</Badge>}
        >
          <div className="ops-advice-form">
            <Textarea
              rows={4}
              value={question}
              onChange={(event) => setQuestion(event.target.value)}
              placeholder="例如：如何使用 Azure publish settings 把当前工作区发布到生产？给出 PowerShell 命令、验证和回滚。"
            />
            <label className={cn('checkbox-row', allowSecrets && 'checkbox-warn')}>
              <input
                type="checkbox"
                checked={allowSecrets}
                onChange={(event) => setAllowSecrets(event.target.checked)}
              />
              允许模型读取敏感值（仅用于分析；输出不应回显）
            </label>
            <div className="action-row">
              <Button
                variant="primary"
                loading={busy || Boolean(adviceRun)}
                disabled={!canRun || Boolean(adviceRun) || maintenanceExpired}
                onClick={() => void generateAdvice()}
              >
                <Sparkles size={15} /> 让模型分析
              </Button>
              <span className="muted small">默认只发送名称、环境变量和备注。</span>
            </div>
          </div>

          {allowSecrets ? (
            <div className="callout callout-warn">
              <ShieldAlert size={16} />
              <p>你已授权模型读取敏感值。内容会发送到当前配置的模型端点；请确认供应商与合规要求。模型输出仍然不应该包含密钥明文。</p>
            </div>
          ) : null}

          {advice ? (
            <div className="ops-advice-result">
              <div className="ops-advice-result-head">
                <Badge tone="success">AI 方案</Badge>
                <span>{formatDate(advice.createdAt)}</span>
                <Button size="sm" variant="quiet" onClick={() => void copy(advice.content)}>
                  <ClipboardCopy size={13} /> 复制全文
                </Button>
              </div>
              <Markdown content={advice.content} />
            </div>
          ) : adviceRun ? (
            <div className="inline-loading"><Spinner size={16} /> 模型正在读取运维资料...</div>
          ) : (
            <div className="ops-empty-hint">
              <Zap size={18} />
              <p>还没有运维方案。先记录 Azure 配置和 publish settings，再让模型分析。</p>
            </div>
          )}
        </Panel>

        <Panel
          title="自动化执行"
          subtitle="命令在工作区执行；选中的配置会以环境变量注入。"
          actions={<Badge tone="neutral"><Terminal size={12} /> 受控执行</Badge>}
        >
          <div className="ops-env-picker">
            <div className="ops-env-title"><CheckSquare size={14} /> 注入配置</div>
            {injectable.length === 0 ? (
              <p className="muted small">没有带环境变量名的配置项。请先在「资料」中为配置设置变量名。</p>
            ) : (
              <div className="ops-env-list">
                {injectable.map((config) => (
                  <label className={cn('ops-env-item', selected.has(config.id) && 'active')} key={config.id}>
                    <input
                      type="checkbox"
                      checked={selected.has(config.id)}
                      onChange={() => toggleConfig(config.id)}
                    />
                    <span>
                      <strong>{config.envName}</strong>
                      <small>{config.name} · {config.environment}</small>
                    </span>
                    {config.isSecret ? <Badge tone="review">敏感</Badge> : <Badge tone="neutral">普通</Badge>}
                  </label>
                ))}
              </div>
            )}
          </div>
          <Textarea
            rows={6}
            value={command}
            onChange={(event) => setCommand(event.target.value)}
            placeholder={'例如：\naz account show\naz webapp show --resource-group $env:AZURE_RESOURCE_GROUP --name $env:AZURE_APP_NAME'}
            className="code-textarea"
          />
          <div className="action-row">
            <Button
              variant="primary"
              loading={busy || automationRunning}
              disabled={!canRun || automationRunning || maintenanceExpired}
              onClick={() => void runAutomation()}
            >
              <Play size={15} /> 执行命令
            </Button>
            <span className="muted small">命令拥有当前用户权限，仅执行你信任的内容。</span>
          </div>

          {latestRun ? (
            <div className="ops-run-card">
              <div className="ops-run-head">
                <Badge tone={latestRun.status === 'passed' ? 'success' : latestRun.status === 'running' ? 'working' : 'danger'} dot>
                  {latestRun.status === 'running' ? '执行中' : latestRun.status === 'passed' ? '通过' : '失败'}
                </Badge>
                <span>{relativeTime(latestRun.createdAt)}</span>
                <span>{latestRun.durationMs} ms</span>
                <span>exit {latestRun.exitCode ?? '—'}</span>
              </div>
              <pre className="ops-run-output">{latestRun.output || '等待输出...'}</pre>
            </div>
          ) : null}
        </Panel>
      </div>
    </div>
  );
}
