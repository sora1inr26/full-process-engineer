import { useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Code2,
  ExternalLink,
  GitCommitHorizontal,
  Play,
  RefreshCw,
  ShieldCheck,
  Terminal,
} from 'lucide-react';
import type { ProjectDetail } from '../../shared/types';
import { useApp } from '../context/AppContext';
import { api, ApiError } from '../lib/api';
import { cn, phaseMeta, relativeTime, vscodeUri } from '../lib/format';
import { PreviewPanel } from '../components/PreviewPanel';
import {
  ArtifactCard,
  Badge,
  Button,
  EmptyState,
  Panel,
  ReviewBox,
  RunList,
  Spinner,
  Textarea,
} from '../components/ui';
import { WorkspaceBrowser } from '../components/WorkspaceBrowser';

interface Props {
  detail: ProjectDetail;
  projectId: string;
  reload: () => Promise<void>;
  notify: (message: string, tone?: 'success' | 'error' | 'info') => void;
  busy: boolean;
}

export function DevelopmentView({ detail, projectId, reload, notify, busy }: Props) {
  const { role } = useApp();
  const [planFeedback, setPlanFeedback] = useState('');
  const [codeNotes, setCodeNotes] = useState('');
  const [submitFeedback, setSubmitFeedback] = useState('');
  const [working, setWorking] = useState(false);

  const project = detail.project;
  const snapshot = project.stages.development;
  const meta = phaseMeta('development', snapshot.phase);
  const canDev = role === 'admin' || role === 'dev';
  const artifacts = detail.artifacts.filter((artifact) => artifact.stage === 'development');
  const latest = (kind: string) => artifacts.find((artifact) => artifact.kind === kind);
  const plan = latest('development_plan');
  const audit = latest('completion_audit');
  const codegen = latest('codegen_summary');
  const testCases = detail.artifacts.find(
    (artifact) => artifact.kind === 'test_cases' && artifact.status === 'approved',
  );
  const runs = detail.runs.filter((run) => run.stage === 'development');
  const activeRun = runs.find((run) => run.status === 'queued' || run.status === 'running');
  const canSubmit = ['code_review', 'changes_requested'].includes(snapshot.phase) && Boolean(testCases) && Boolean(audit);

  const runAction = async (path: string, body: unknown, message: string) => {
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

  const generatePlan = () =>
    runAction(
      '/projects/' + projectId + '/development/plan',
      { feedback: planFeedback },
      '开发计划生成已启动',
    );

  const reviewPlan = async (decision: 'approved' | 'rejected', feedback: string) => {
    await api('/projects/' + projectId + '/development/plan/review', {
      method: 'POST',
      body: { decision, feedback },
    });
    notify(decision === 'approved' ? '计划已批准，可以生成代码' : '计划已驳回，正在重新生成', 'success');
    await reload();
  };

  const generateCode = () =>
    runAction(
      '/projects/' + projectId + '/development/generate',
      { notes: codeNotes },
      '代码生成已启动，完成后自动审计',
    );

  const retryAudit = () =>
    runAction('/projects/' + projectId + '/development/audit', {}, '完成度审计已重新启动');

  const submit = async () => {
    setWorking(true);
    try {
      await api('/projects/' + projectId + '/development/submit', {
        method: 'POST',
        body: { feedback: submitFeedback },
      });
      notify('已提交测试区，测试开始执行', 'success');
      setSubmitFeedback('');
      await reload();
    } catch (caught) {
      notify(caught instanceof ApiError ? caught.message : '提交失败', 'error');
    } finally {
      setWorking(false);
    }
  };

  return (
    <div className="stage-view">
      <div className="stage-banner">
        <div className="stage-banner-main">
          <span className={cn('stage-number', 'tone-bg-' + meta.tone)}>02</span>
          <div>
            <div className="kicker">DEVELOPMENT · PLAN → CODE → AUDIT → DEV</div>
            <h2>先审计划，再让模型写代码</h2>
            <p>{snapshot.note}</p>
          </div>
        </div>
        <div className="stage-banner-status">
          <Badge tone={meta.tone} dot>{meta.label}</Badge>
          <span>{plan ? '计划 v' + plan.version : '无计划'}</span>
          {activeRun ? <span className="running-label"><Spinner size={12} /> {activeRun.step}</span> : null}
        </div>
      </div>

      <div className="dev-progress">
        <div className={cn('dev-step', plan && 'done')}><span>01</span><strong>开发计划</strong><small>{plan ? '已生成' : '待生成'}</small></div>
        <ArrowRight size={14} />
        <div className={cn('dev-step', plan?.status === 'approved' && 'done')}><span>02</span><strong>计划审核</strong><small>{plan?.status === 'approved' ? 'DEV 已批准' : '待审核'}</small></div>
        <ArrowRight size={14} />
        <div className={cn('dev-step', codegen && 'done')}><span>03</span><strong>代码生成</strong><small>{codegen ? '已写入工作区' : '待生成'}</small></div>
        <ArrowRight size={14} />
        <div className={cn('dev-step', audit && 'done')}><span>04</span><strong>完成度审计</strong><small>{audit ? '已生成' : '待审计'}</small></div>
        <ArrowRight size={14} />
        <div className={cn('dev-step', snapshot.phase === 'ready_to_test' && 'done')}><span>05</span><strong>提交测试</strong><small>{snapshot.phase === 'ready_to_test' ? '已提交' : '待 DEV 验收'}</small></div>
      </div>

      <PreviewPanel project={project} notify={notify} />

      <div className="stage-grid development-grid">
        <div className="stage-column">
          <Panel
            title="开发计划"
            subtitle="模型先给方案，DEV 先审后写。"
            actions={plan ? <Badge tone={plan.status === 'approved' ? 'success' : 'review'}>{plan.status}</Badge> : null}
          >
            {snapshot.phase === 'locked' ? (
              <EmptyState icon={<ShieldCheck size={24} />} title="等待需求基线" description="PM 批准需求后，这里会解锁。" />
            ) : snapshot.phase === 'ready' && !plan ? (
              <div className="action-panel">
                <div>
                  <h3>从需求基线生成开发计划</h3>
                  <p>计划会包含模块、接口、文件结构、实施顺序、测试策略与风险。</p>
                </div>
                <Textarea
                  rows={3}
                  value={planFeedback}
                  onChange={(event) => setPlanFeedback(event.target.value)}
                  placeholder="可选：DEV 的额外约束、技术偏好、不要做什么..."
                  disabled={!canDev}
                />
                <div className="action-row">
                  <Button
                    variant="primary"
                    loading={working || Boolean(activeRun)}
                    disabled={!canDev}
                    onClick={() => void generatePlan()}
                  >
                    <RefreshCw size={15} /> 生成开发计划
                  </Button>
                </div>
              </div>
            ) : plan ? (
              <ArtifactCard artifact={plan} defaultOpen={plan.status === 'in_review'} />
            ) : activeRun ? (
              <div className="inline-loading"><Spinner size={16} /> 模型正在生成计划...</div>
            ) : (
              <p className="muted small">当前状态没有可生成计划的入口。</p>
            )}

            {plan?.status === 'in_review' && canDev ? (
              <ReviewBox
                title="DEV 审核开发计划"
                hint="不同意就直接驳回，模型会带你的意见重新生成计划。"
                onReview={reviewPlan}
                busy={busy}
                approveLabel="批准计划"
                rejectLabel="驳回并重生成"
                placeholder="例如：先做纵向切片；不要引入 ORM；状态机单独成模块..."
              />
            ) : null}
          </Panel>

          {plan?.status === 'approved' ? (
            <Panel title="代码生成" subtitle="代码写入真实工作区，可随时用 VS Code 打开。">
              <div className="action-panel">
                <div className="action-panel-row">
                  <div>
                    <h3>按批准的计划生成代码</h3>
                    <p>生成完成后会自动执行完成度审计，然后等 DEV 验收。</p>
                  </div>
                  <Button
                    variant="primary"
                    loading={working || Boolean(activeRun)}
                    disabled={!canDev || snapshot.phase !== 'plan_approved'}
                    onClick={() => void generateCode()}
                  >
                    <Code2 size={15} /> {codegen ? '重新生成代码' : '生成代码'}
                  </Button>
                </div>
                <Textarea
                  rows={2}
                  value={codeNotes}
                  onChange={(event) => setCodeNotes(event.target.value)}
                  placeholder="可选：实现备注，例如优先静态站点、不要新增依赖..."
                  disabled={!canDev}
                />
              </div>
            </Panel>
          ) : null}

          {audit ? (
            <Panel
              title="完成度审计"
              subtitle="逐条需求核对证据，不是只看代码能不能跑。"
              actions={<Badge tone="review">{audit.status}</Badge>}
            >
              <ArtifactCard artifact={audit} defaultOpen />
              {['code_review', 'changes_requested'].includes(snapshot.phase) && canDev ? (
                <div className="submit-panel">
                  <div className="submit-checklist">
                    <div className={cn('check-row', testCases ? 'ok' : 'blocked')}>
                      <CheckCircle2 size={15} />
                      测试用例已通过 QA 审核
                      <span>{testCases ? '已就绪' : '未就绪，不能提交'}</span>
                    </div>
                    <div className={cn('check-row', audit ? 'ok' : 'blocked')}>
                      <CheckCircle2 size={15} />
                      完成度审计已生成
                      <span>{audit ? '可审阅' : '缺失'}</span>
                    </div>
                    {testCases ? (
                      <button className="text-link" onClick={() => window.open('/projects/' + projectId + '?tab=testing', '_self')}>
                        查看测试用例 <ArrowRight size={13} />
                      </button>
                    ) : null}
                  </div>
                  <Textarea
                    rows={2}
                    value={submitFeedback}
                    onChange={(event) => setSubmitFeedback(event.target.value)}
                    placeholder="DEV 验收意见（会写入审核记录）"
                  />
                  <Button
                    variant="primary"
                    loading={working}
                    disabled={!canDev || !canSubmit || Boolean(activeRun)}
                    onClick={() => void submit()}
                  >
                    <Play size={15} /> 验收通过并提交测试
                  </Button>
                </div>
              ) : null}
              {snapshot.phase === 'code_review' && !testCases ? (
                <p className="role-hint">测试用例还没通过 QA 审核。可以先用「测试」页让 QA 审核用例。</p>
              ) : null}
            </Panel>
          ) : null}

          {!audit && codegen ? (
            <Panel title="代码摘要" subtitle="生成的文件与模型备注。">
              <ArtifactCard artifact={codegen} defaultOpen />
            </Panel>
          ) : null}

          <Panel title="模型任务" subtitle="失败任务会保留错误，重试前可先判断原因。" >
            <RunList runs={runs} />
          </Panel>
        </div>

        <div className="stage-column">
          <Panel
            title="工作区"
            subtitle="模型写入的真实文件。DEV 可以直接编辑，或用 VS Code 打开。"
            actions={<a className="text-link" href={vscodeUri(project.workspacePath)}><ExternalLink size={13} /> VS Code</a>}
            flush
          >
            <WorkspaceBrowser
              projectId={projectId}
              workspacePath={project.workspacePath}
              canEdit={role === 'admin' || role === 'dev'}
            />
          </Panel>

          <Panel title="代码交接" subtitle="提交测试前，系统会检查门禁。" >
            <div className="handoff-list">
              <div className="handoff-item"><GitCommitHorizontal size={15} /><span>代码写入工作区</span><Badge tone={codegen ? 'success' : 'neutral'}>{codegen ? '完成' : '未开始'}</Badge></div>
              <div className="handoff-item"><ShieldCheck size={15} /><span>完成度审计</span><Badge tone={audit ? 'success' : 'neutral'}>{audit ? '已生成' : '未开始'}</Badge></div>
              <div className="handoff-item"><Terminal size={15} /><span>测试命令</span><code>{project.testCommand || 'npm test'}</code></div>
              <div className="handoff-item"><CheckCircle2 size={15} /><span>最近更新</span><span className="muted small">{relativeTime(project.updatedAt)}</span></div>
            </div>
          </Panel>
        </div>
      </div>
    </div>
  );
}
