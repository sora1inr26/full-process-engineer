import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  GitBranch,
  GitPullRequest,
  RefreshCw,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import type { ChangeRequest, ProjectDetail } from '../../shared/types';
import { useApp } from '../context/AppContext';
import { api, ApiError } from '../lib/api';
import { cn, formatDate, relativeTime } from '../lib/format';
import { Badge, Button, EmptyState, Field, Input, Markdown, Panel, ReviewBox, Select, Textarea } from '../components/ui';

interface Props {
  detail: ProjectDetail;
  projectId: string;
  reload: () => Promise<void>;
  notify: (message: string, tone?: 'success' | 'error' | 'info') => void;
}

const statusTone: Record<string, string> = {
  proposed: 'neutral',
  analyzing: 'working',
  in_review: 'review',
  approved: 'success',
  rejected: 'danger',
  applied: 'success',
};

export function ChangesView({ detail, projectId, reload, notify }: Props) {
  const { role } = useApp();
  const [form, setForm] = useState({ title: '', description: '', priority: 'medium' });
  const [creating, setCreating] = useState(false);
  const [working, setWorking] = useState(false);
  const canReview = role === 'admin' || role === 'pm';
  const changes = detail.changeRequests;

  const create = async () => {
    if (!form.title.trim() || form.description.trim().length < 4) {
      notify('请填写变更标题和至少 4 个字符的描述', 'error');
      return;
    }
    setWorking(true);
    try {
      await api('/projects/' + projectId + '/change-requests', { method: 'POST', body: form });
      setForm({ title: '', description: '', priority: 'medium' });
      setCreating(false);
      notify('变更请求已创建', 'success');
      await reload();
    } catch (caught) {
      notify(caught instanceof ApiError ? caught.message : '创建失败', 'error');
    } finally {
      setWorking(false);
    }
  };

  const analyze = async (change: ChangeRequest) => {
    setWorking(true);
    try {
      await api('/projects/' + projectId + '/change-requests/' + change.id + '/analyze', { method: 'POST', body: {} });
      notify('变更影响分析已启动', 'success');
      await reload();
    } catch (caught) {
      notify(caught instanceof ApiError ? caught.message : '启动失败', 'error');
    } finally {
      setWorking(false);
    }
  };

  const review = async (change: ChangeRequest, decision: 'approved' | 'rejected', feedback: string) => {
    await api('/projects/' + projectId + '/change-requests/' + change.id + '/review', {
      method: 'POST',
      body: { decision, feedback },
    });
    notify(decision === 'approved' ? '变更已批准，下游阶段已失效' : '变更已拒绝', 'success');
    await reload();
  };

  return (
    <div className="stage-view">
      <div className="stage-banner">
        <div className="stage-banner-main">
          <span className="stage-number tone-bg-neutral"><GitBranch size={18} /></span>
          <div>
            <div className="kicker">CHANGE CONTROL · ITERATE WITHOUT LOSING TRACE</div>
            <h2>需求变更不是例外，是常态</h2>
            <p>每次变更都分析影响、由 PM 决策，并让下游阶段显式失效。历史产物不会消失。</p>
          </div>
        </div>
        <div className="stage-banner-status">
          <Badge tone="neutral">{changes.length} 个变更</Badge>
          <Badge tone={changes.some((change) => change.status === 'in_review') ? 'review' : 'neutral'}>
            {changes.filter((change) => change.status === 'in_review').length} 待决策
          </Badge>
        </div>
      </div>

      <div className="stage-grid changes-grid">
        <div className="stage-column">
          <Panel
            title="发起变更"
            subtitle="描述业务变化，不要直接改需求文档。"
            actions={
              <Button size="sm" variant="primary" onClick={() => setCreating((value) => !value)}>
                <GitPullRequest size={14} /> 新变更
              </Button>
            }
          >
            {creating ? (
              <div className="action-panel compact">
                <Field label="变更标题">
                  <Input
                    value={form.title}
                    onChange={(event) => setForm((current) => ({ ...current, title: event.target.value }))}
                    placeholder="例如：增加客户导出 CSV 的能力"
                  />
                </Field>
                <Field label="变更描述">
                  <Textarea
                    rows={4}
                    value={form.description}
                    onChange={(event) => setForm((current) => ({ ...current, description: event.target.value }))}
                    placeholder="客户希望按当前筛选条件导出 CSV，包含哪些字段、权限如何、何时需要..."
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
                  <Button variant="primary" loading={working} onClick={() => void create()}>创建变更</Button>
                  <Button variant="ghost" onClick={() => setCreating(false)}>取消</Button>
                </div>
              </div>
            ) : null}

            <div className="change-list">
              {changes.map((change) => (
                <article className="change-card" key={change.id}>
                  <div className="change-head">
                    <div>
                      <Badge tone={statusTone[change.status] ?? 'neutral'} dot>{change.status}</Badge>
                      <h3>{change.title}</h3>
                    </div>
                    <span>{relativeTime(change.createdAt)}</span>
                  </div>
                  <p>{change.description}</p>
                  {change.analysis ? (
                    <details className="change-analysis">
                      <summary><Sparkles size={13} /> 查看影响分析</summary>
                      <Markdown content={change.analysis} />
                    </details>
                  ) : null}
                  <div className="change-actions">
                    {['proposed', 'rejected'].includes(change.status) ? (
                      <Button
                        size="sm"
                        variant="ghost"
                        loading={working}
                        disabled={!canReview}
                        onClick={() => void analyze(change)}
                      >
                        <RefreshCw size={13} /> 影响分析
                      </Button>
                    ) : null}
                    {change.status === 'in_review' ? (
                      <span className="muted small">等待 PM 决策</span>
                    ) : null}
                    {change.status === 'approved' ? (
                      <Link className="btn btn-primary btn-sm" to={'/projects/' + projectId + '?tab=requirements'} onClick={() => window.scrollTo(0, 0)}>
                        重新生成需求 <ArrowRight size={13} />
                      </Link>
                    ) : null}
                  </div>
                  {change.status === 'in_review' && canReview ? (
                    <ReviewBox
                      title="PM 变更决策"
                      hint="批准会让当前需求基线与下游阶段失效；历史记录保留。"
                      onReview={(decision, feedback) => review(change, decision, feedback)}
                      busy={working}
                      approveLabel="批准变更"
                      rejectLabel="拒绝变更"
                    />
                  ) : null}
                </article>
              ))}
              {changes.length === 0 ? (
                <EmptyState
                  icon={<GitBranch size={24} />}
                  title="还没有变更请求"
                  description="当客户改主意、范围变化或发现遗漏时，从这里发起一次可审计的变更。"
                />
              ) : null}
            </div>
          </Panel>
        </div>

        <div className="stage-column">
          <Panel title="变更如何工作" subtitle="系统用阶段失效保护你。">
            <div className="flow-steps">
              <div className="flow-step"><span>01</span><div><strong>描述变更</strong><p>不直接改需求，而是提交变更请求。</p></div></div>
              <div className="flow-step"><span>02</span><div><strong>模型影响分析</strong><p>列出需求、计划、代码、测试、部署的受影响范围。</p></div></div>
              <div className="flow-step"><span>03</span><div><strong>PM 决策</strong><p>批准或拒绝。批准后下游阶段被标记失效，需要重走。</p></div></div>
              <div className="flow-step"><span>04</span><div><strong>重新建立基线</strong><p>变更内容自动进入下一次需求生成，历史版本保留。</p></div></div>
            </div>
            <div className="callout callout-warn">
              <ShieldAlert size={16} />
              <p>变更批准后，旧的测试通过与部署记录仍然保留，但不能作为新基线的完成证据。</p>
            </div>
          </Panel>

          <Panel title="当前变更状态" subtitle={formatDate(new Date().toISOString())}>
            <div className="info-list">
              <div><span>待分析</span><strong>{changes.filter((change) => change.status === 'proposed').length}</strong></div>
              <div><span>分析中</span><strong>{changes.filter((change) => change.status === 'analyzing').length}</strong></div>
              <div><span>待决策</span><strong>{changes.filter((change) => change.status === 'in_review').length}</strong></div>
              <div><span>已应用</span><strong>{changes.filter((change) => change.status === 'applied').length}</strong></div>
            </div>
          </Panel>
        </div>
      </div>
    </div>
  );
}
