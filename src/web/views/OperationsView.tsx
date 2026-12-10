import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Activity,
  AlarmClock,
  Bot,
  CheckCircle2,
  ClipboardList,
  Database,
  HeartPulse,
  Plus,
  RefreshCw,
  ShieldCheck,
  Wrench,
} from 'lucide-react';
import type { OpsRequest, ProjectDetail } from '../../shared/types';
import { useApp } from '../context/AppContext';
import { api, ApiError } from '../lib/api';
import { cn, formatDate, phaseMeta, relativeTime } from '../lib/format';
import {
  Badge,
  Button,
  EmptyState,
  Field,
  Input,
  Markdown,
  Panel,
  ReviewBox,
  Select,
  Textarea,
} from '../components/ui';
import { OpsAssetsPanel } from '../components/OpsAssetsPanel';
import { OpsAutomationPanel } from '../components/OpsAutomationPanel';
import { OpsMaintenancePanel } from '../components/OpsMaintenancePanel';
import { OpsRemindersPanel } from '../components/OpsRemindersPanel';

interface Props {
  detail: ProjectDetail;
  projectId: string;
  reload: () => Promise<void>;
  notify: (message: string, tone?: 'success' | 'error' | 'info') => void;
  busy: boolean;
}

export function OperationsView({ detail, projectId, reload, notify, busy }: Props) {
  const { role } = useApp();
  const [selectedId, setSelectedId] = useState<string | null>(detail.opsRequests[0]?.id ?? null);
  const [working, setWorking] = useState(false);
  const [form, setForm] = useState({ title: '', description: '', priority: 'medium' });
  const [creating, setCreating] = useState(false);
  const [searchParams, setSearchParams] = useSearchParams();
  const modeParam = searchParams.get('mode');
  const mode: 'plan' | 'assets' | 'reminders' | 'automation' =
    modeParam === 'assets' || modeParam === 'reminders' || modeParam === 'automation'
      ? modeParam
      : 'plan';
  const setMode = (next: 'plan' | 'assets' | 'reminders' | 'automation') => {
    const params = new URLSearchParams(searchParams);
    params.set('mode', next);
    setSearchParams(params, { replace: false });
  };

  const project = detail.project;
  const snapshot = project.stages.operations;
  const meta = phaseMeta('operations', snapshot.phase);
  const canRun = role === 'admin' || role === 'runner';
  const maintenanceExpired = project.maintenanceStatus === 'expired';
  const requests = detail.opsRequests;
  const selected = requests.find((request) => request.id === selectedId) ?? requests[0] ?? null;

  useEffect(() => {
    if (!selectedId && requests[0]) setSelectedId(requests[0].id);
  }, [requests, selectedId]);

  const action = async (path: string, body: unknown, message: string) => {
    setWorking(true);
    try {
      await api(path, { method: 'POST', body });
      notify(message, 'success');
      await reload();
    } catch (caught) {
      notify(caught instanceof ApiError ? caught.message : '操作失败', 'error');
    } finally {
      setWorking(false);
    }
  };

  const create = async () => {
    if (!form.title.trim() || form.description.trim().length < 4) {
      notify('请填写标题和至少 4 个字符的描述', 'error');
      return;
    }
    setWorking(true);
    try {
      const result = await api<{ request: OpsRequest }>('/projects/' + projectId + '/operations/requests', {
        method: 'POST',
        body: form,
      });
      setSelectedId(result.request.id);
      setForm({ title: '', description: '', priority: 'medium' });
      setCreating(false);
      notify('运维请求已创建', 'success');
      await reload();
    } catch (caught) {
      notify(caught instanceof ApiError ? caught.message : '创建失败', 'error');
    } finally {
      setWorking(false);
    }
  };

  const plan = () =>
    selected &&
    action(
      '/projects/' + projectId + '/operations/requests/' + selected.id + '/plan',
      {},
      '运维计划生成已启动',
    );

  const review = async (decision: 'approved' | 'rejected', feedback: string) => {
    if (!selected) return;
    await api('/projects/' + projectId + '/operations/requests/' + selected.id + '/review', {
      method: 'POST',
      body: { decision, feedback },
    });
    notify(decision === 'approved' ? '运维计划已批准' : '运维计划已驳回', 'success');
    await reload();
  };

  const toggle = async (taskId: string, done: boolean) => {
    if (!selected) return;
    try {
      await api(
        '/projects/' + projectId + '/operations/requests/' + selected.id + '/tasks/' + taskId,
        { method: 'PATCH', body: { done } },
      );
      await reload();
    } catch (caught) {
      notify(caught instanceof ApiError ? caught.message : '更新失败', 'error');
    }
  };

  const check = () => {
    if (!selected) return;
    void action(
      '/projects/' + projectId + '/operations/requests/' + selected.id + '/check',
      {},
      '健康检查完成',
    );
  };

  return (
    <div className="stage-view">
      <div className="stage-banner">
        <div className="stage-banner-main">
          <span className={cn('stage-number', 'tone-bg-' + meta.tone)}>05</span>
          <div>
            <div className="kicker">OPERATIONS · REQUEST → PLAN → MAINTAIN</div>
            <h2>上线不是终点，维护才是长期成本</h2>
            <p>{snapshot.note}</p>
          </div>
        </div>
        <div className="stage-banner-status">
          <Badge tone={meta.tone} dot>{meta.label}</Badge>
          <span>{requests.filter((request) => request.status === 'active').length} 个进行中计划</span>
        </div>
      </div>

      <div className="ops-mode-tabs">
        <button className={cn('ops-mode-tab', mode === 'plan' && 'active')} onClick={() => setMode('plan')}>
          <ClipboardList size={14} /> 维护计划
        </button>
        <button className={cn('ops-mode-tab', mode === 'assets' && 'active')} onClick={() => setMode('assets')}>
          <Database size={14} /> 运维资料
          <span className="ops-mode-count">{detail.opsAssets.length}</span>
        </button>
        <button className={cn('ops-mode-tab', mode === 'reminders' && 'active')} onClick={() => setMode('reminders')}>
          <AlarmClock size={14} /> 到期倒计时
          <span className="ops-mode-count">{detail.opsReminders.filter((item) => item.status === 'active').length}</span>
        </button>
        <button className={cn('ops-mode-tab', mode === 'automation' && 'active')} onClick={() => setMode('automation')}>
          <Bot size={14} /> 模型与自动化
        </button>
      </div>

      {snapshot.phase !== 'locked' ? (
        <OpsMaintenancePanel project={project} projectId={projectId} reload={reload} notify={notify} />
      ) : null}

      {mode === 'plan' ? (
        snapshot.phase === 'locked' ? (
          <EmptyState
            icon={<ShieldCheck size={26} />}
            title="运维区等待部署验证"
            description="部署验证通过后，RUN 才能发起维护请求。"
          />
        ) : (
          <div className="stage-grid operations-grid">
          <div className="stage-column">
            <Panel
              title="运维请求"
              subtitle="从一次具体维护开始，而不是泛泛的“保持稳定”。"
              actions={
                <Button size="sm" variant="primary" disabled={maintenanceExpired} onClick={() => setCreating((value) => !value)}>
                  <Plus size={14} /> 新请求
                </Button>
              }
            >
              {creating ? (
                <div className="action-panel compact">
                  <Field label="请求标题">
                    <Input
                      value={form.title}
                      onChange={(event) => setForm((current) => ({ ...current, title: event.target.value }))}
                      placeholder="例如：上线后首周稳定性巡检"
                    />
                  </Field>
                  <Field label="希望解决什么">
                    <Textarea
                      rows={3}
                      value={form.description}
                      onChange={(event) => setForm((current) => ({ ...current, description: event.target.value }))}
                      placeholder="例如：检查错误日志、健康端点、磁盘与备份，输出首周风险清单。"
                    />
                  </Field>
                  <Field label="优先级">
                    <Select
                      value={form.priority}
                      onChange={(event) => setForm((current) => ({ ...current, priority: event.target.value }))}
                    >
                      <option value="low">低</option>
                      <option value="medium">中</option>
                      <option value="high">高</option>
                    </Select>
                  </Field>
                  <div className="action-row">
                    <Button variant="primary" loading={working} disabled={!canRun || maintenanceExpired} onClick={() => void create()}>
                      创建请求
                    </Button>
                    <Button variant="ghost" onClick={() => setCreating(false)}>取消</Button>
                  </div>
                </div>
              ) : null}

              <div className="request-list">
                {requests.map((request) => (
                  <button
                    className={cn('request-card', selected?.id === request.id && 'active')}
                    key={request.id}
                    onClick={() => setSelectedId(request.id)}
                  >
                    <div className="request-card-top">
                      <Badge tone={request.status === 'active' ? 'success' : request.status === 'in_review' ? 'review' : 'neutral'}>
                        {request.status}
                      </Badge>
                      <span>{relativeTime(request.updatedAt)}</span>
                    </div>
                    <strong>{request.title}</strong>
                    <p>{request.description}</p>
                    <span className="request-priority">优先级 {request.priority} · {request.tasks.filter((task) => task.done).length}/{request.tasks.length} 任务</span>
                  </button>
                ))}
                {requests.length === 0 ? (
                  <p className="muted small">还没有运维请求。上线后的第一次巡检可以从这里开始。</p>
                ) : null}
              </div>
            </Panel>

            {selected ? (
              <Panel
                title="维护计划"
                subtitle={'请求：' + selected.title}
                actions={
                  <Button
                    size="sm"
                    variant="ghost"
                    loading={working}
                    disabled={!canRun || selected.status === 'active' || maintenanceExpired}
                    onClick={() => void plan()}
                  >
                    <RefreshCw size={14} /> {selected.plan ? '重新生成' : '生成计划'}
                  </Button>
                }
              >
                {selected.plan ? (
                  <>
                    <Markdown content={selected.plan} />
                    {selected.status === 'in_review' && canRun ? (
                      <ReviewBox
                        title="RUN 审核运维计划"
                        hint="批准后进入执行态，任务清单可勾选；驳回后可补充意见重新生成。"
                        onReview={review}
                        busy={busy}
                        approveLabel="批准计划"
                        rejectLabel="驳回重生成"
                      />
                    ) : null}
                  </>
                ) : (
                  <p className="muted small">还没有计划。生成后会包含可勾选的任务清单。</p>
                )}
              </Panel>
            ) : null}
          </div>

          <div className="stage-column">
            {selected ? (
              <>
                <Panel
                  title="任务清单"
                  subtitle="每完成一项就勾选，全部完成会自动结束本轮。"
                  actions={
                    <Button size="sm" variant="ghost" loading={working} disabled={!canRun} onClick={() => void check()}>
                      <HeartPulse size={14} /> 健康检查
                    </Button>
                  }
                >
                  {selected.tasks.length === 0 ? (
                    <p className="muted small">计划批准后任务会显示在这里。</p>
                  ) : (
                    <div className="task-list">
                      {selected.tasks.map((task) => (
                        <label className={cn('task', task.done && 'done')} key={task.id}>
                          <input
                            type="checkbox"
                            checked={task.done}
                            disabled={!canRun || selected.status !== 'active'}
                            onChange={(event) => void toggle(task.id, event.target.checked)}
                          />
                          <span className="task-check">{task.done ? <CheckCircle2 size={16} /> : null}</span>
                          <span>{task.title}</span>
                        </label>
                      ))}
                    </div>
                  )}
                  <div className="task-progress">
                    <span>{selected.tasks.filter((task) => task.done).length} / {selected.tasks.length} 完成</span>
                    <div className="progress"><span style={{ width: selected.tasks.length ? Math.round((selected.tasks.filter((task) => task.done).length / selected.tasks.length) * 100) + '%' : '0%' }} /></div>
                  </div>
                </Panel>

                <Panel title="运行信息" subtitle="运维动作必须可观察。">
                  <div className="info-list">
                    <div><span>健康检查</span><strong>{project.healthUrl || '未配置'}</strong></div>
                    <div><span>运行状态</span><Badge tone={selected.status === 'active' ? 'success' : 'neutral'}>{selected.status}</Badge></div>
                    <div><span>创建时间</span><span>{formatDate(selected.createdAt)}</span></div>
                    <div><span>最近更新</span><span>{formatDate(selected.updatedAt)}</span></div>
                  </div>
                  <div className="callout">
                    <Activity size={16} />
                    <p>健康检查会写入运维报告；失败时先判断影响面，再决定是否回滚。</p>
                  </div>
                </Panel>
              </>
            ) : (
              <Panel title="运维工作台" subtitle="选择或创建一个运维请求。">
                <EmptyState icon={<Wrench size={24} />} title="还没有选中的请求" description="创建后，计划、任务与巡检都在这里。" />
              </Panel>
            )}
          </div>
          </div>
        )
      ) : mode === 'assets' ? (
        <OpsAssetsPanel detail={detail} projectId={projectId} reload={reload} notify={notify} />
      ) : mode === 'reminders' ? (
        <OpsRemindersPanel detail={detail} projectId={projectId} reload={reload} notify={notify} />
      ) : (
        <OpsAutomationPanel detail={detail} projectId={projectId} reload={reload} notify={notify} />
      )}
    </div>
  );
}
