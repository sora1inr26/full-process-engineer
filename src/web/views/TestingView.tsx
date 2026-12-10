import { useState } from 'react';
import {
  AlertTriangle,
  Bug,
  CheckCircle2,
  FlaskConical,
  Play,
  RefreshCw,
  ShieldAlert,
  Wrench,
  XCircle,
} from 'lucide-react';
import type { ProjectDetail } from '../../shared/types';
import { useApp } from '../context/AppContext';
import { api, ApiError } from '../lib/api';
import { cn, DEFECT_STATUS_LABELS, formatDate, phaseMeta, relativeTime, SEVERITY_LABELS } from '../lib/format';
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

interface Props {
  detail: ProjectDetail;
  projectId: string;
  reload: () => Promise<void>;
  notify: (message: string, tone?: 'success' | 'error' | 'info') => void;
  busy: boolean;
}

export function TestingView({ detail, projectId, reload, notify, busy }: Props) {
  const { role } = useApp();
  const [feedback, setFeedback] = useState('');
  const [manualReason, setManualReason] = useState('');
  const [working, setWorking] = useState(false);

  const project = detail.project;
  const snapshot = project.stages.testing;
  const meta = phaseMeta('testing', snapshot.phase);
  const canTester = role === 'admin' || role === 'tester';
  const canDev = role === 'admin' || role === 'dev';
  const artifacts = detail.artifacts.filter((artifact) => artifact.stage === 'testing');
  const latest = (kind: string) => artifacts.find((artifact) => artifact.kind === kind);
  const cases = latest('test_cases');
  const validation = latest('test_validation');
  const report = latest('test_report');
  const runs = detail.runs.filter((run) => run.stage === 'testing');
  const activeRun = runs.find((run) => run.status === 'queued' || run.status === 'running');
  const latestTest = detail.testRuns[0];
  const runningTest = latestTest?.status === 'running';
  const defects = detail.defects;
  const openDefects = defects.filter((defect) => !['verified', 'closed'].includes(defect.status));
  const canRun = ['cases_approved', 'passed', 'failed'].includes(snapshot.phase) && Boolean(cases?.status === 'approved');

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

  const reviewCases = async (decision: 'approved' | 'rejected', text: string) => {
    await api('/projects/' + projectId + '/testing/cases/review', {
      method: 'POST',
      body: { decision, feedback: text },
    });
    notify(decision === 'approved' ? '测试用例已就绪' : '已驳回，正在结合意见重新生成', 'success');
    await reload();
  };

  const run = () =>
    action('/projects/' + projectId + '/testing/run', {}, '测试已开始执行');

  const regenerateCases = () =>
    action(
      '/projects/' + projectId + '/testing/cases/generate',
      { feedback },
      '测试用例重新生成已启动',
    );

  const fix = (defectId: string) =>
    action('/projects/' + projectId + '/testing/defects/' + defectId + '/fix', {}, '自动修复已启动');

  const close = (defectId: string) =>
    action('/projects/' + projectId + '/testing/defects/' + defectId + '/close', {}, '缺陷已关闭');

  const manualFailure = async () => {
    if (manualReason.trim().length < 4) {
      notify('请写下人工判定不通过的具体原因', 'error');
      return;
    }
    setWorking(true);
    try {
      await api('/projects/' + projectId + '/testing/manual-fail', {
        method: 'POST',
        body: { reason: manualReason, severity: 'high' },
      });
      setManualReason('');
      notify('已创建缺陷并退回开发区', 'success');
      await reload();
    } catch (caught) {
      notify(caught instanceof ApiError ? caught.message : '操作失败', 'error');
    } finally {
      setWorking(false);
    }
  };

  return (
    <div className="stage-view">
      <div className="stage-banner">
        <div className="stage-banner-main">
          <span className={cn('stage-number', 'tone-bg-' + meta.tone)}>03</span>
          <div>
            <div className="kicker">TESTING · CASES → RUN → DEFECTS → REGRESSION</div>
            <h2>用需求驱动测试，用缺陷驱动修复</h2>
            <p>{snapshot.note}</p>
          </div>
        </div>
        <div className="stage-banner-status">
          <Badge tone={meta.tone} dot>{meta.label}</Badge>
          <span>{openDefects.length} 个未关闭缺陷</span>
          {activeRun ? <span className="running-label"><Spinner size={12} /> {activeRun.step}</span> : null}
          {runningTest ? <span className="running-label"><Spinner size={12} /> 测试命令执行中</span> : null}
        </div>
      </div>

      <div className="stage-grid testing-grid">
        <div className="stage-column">
          <Panel
            title="测试用例"
            subtitle="需求批准后自动生成，QA 审核通过后作为执行基线。"
            actions={cases ? <Badge tone={cases.status === 'approved' ? 'success' : 'review'}>{cases.status}</Badge> : null}
          >
            {cases ? <ArtifactCard artifact={cases} defaultOpen={cases.status === 'in_review'} /> : (
              <EmptyState
                icon={<FlaskConical size={24} />}
                title="测试用例还未生成"
                description="当 PM 批准需求基线后，系统会自动生成测试用例；也可以由 QA 手动重试。"
              />
            )}
            {cases?.status === 'in_review' && canTester ? (
              <ReviewBox
                title="QA 审核测试用例"
                hint="通过后 Testing 区就绪；驳回会让模型带反馈重新生成并校验。"
                onReview={reviewCases}
                busy={busy}
                approveLabel="用例通过"
                rejectLabel="驳回重生成"
              />
            ) : null}
            {canTester && ['cases_generating', 'cases_approved'].includes(snapshot.phase) ? (
              <div className="action-panel compact">
                <Textarea
                  rows={2}
                  value={feedback}
                  onChange={(event) => setFeedback(event.target.value)}
                  placeholder="可选：补充测试范围、边界条件、遗漏场景..."
                />
                <Button
                  variant="ghost"
                  loading={working || Boolean(activeRun)}
                  onClick={() => void regenerateCases()}
                >
                  <RefreshCw size={14} /> 重新生成用例
                </Button>
              </div>
            ) : null}
          </Panel>

          {validation ? <ArtifactCard artifact={validation} /> : null}

          <Panel
            title="执行测试"
            subtitle={'测试命令：' + (project.testCommand || 'npm test')}
            actions={
              <Button
                variant="primary"
                size="sm"
                loading={working || runningTest}
                disabled={!canTester || !canRun || runningTest}
                onClick={() => void run()}
              >
                <Play size={14} /> 执行
              </Button>
            }
          >
            {!canRun ? (
              <p className="role-hint">
                {cases?.status !== 'approved'
                  ? '测试用例尚未通过 QA 审核，暂不能执行。'
                  : '当前阶段不在可执行状态。'}
              </p>
            ) : null}
            {latestTest ? (
              <div className="test-run-card">
                <div className="test-run-head">
                  <Badge
                    tone={latestTest.status === 'passed' ? 'success' : latestTest.status === 'running' ? 'working' : 'danger'}
                    dot
                  >
                    {latestTest.status === 'running' ? '执行中' : latestTest.status === 'passed' ? '通过' : '未通过'}
                  </Badge>
                  <span>{formatDate(latestTest.createdAt)}</span>
                  <span>{latestTest.durationMs} ms</span>
                  <span>exit {latestTest.exitCode ?? '—'}</span>
                </div>
                <pre className="test-output">{latestTest.output || '等待输出...'}</pre>
              </div>
            ) : (
              <p className="muted small">还没有测试执行记录。</p>
            )}
            {canTester && !runningTest ? (
              <details className="manual-fail">
                <summary>人工判定不通过</summary>
                <p>用于自动化未覆盖的验收项。会创建缺陷并把任务退回开发区。</p>
                <Textarea
                  rows={2}
                  value={manualReason}
                  onChange={(event) => setManualReason(event.target.value)}
                  placeholder="例如：手工验证发现状态回退后列表没有刷新。"
                />
                <Button size="sm" variant="danger" loading={working} onClick={() => void manualFailure()}>
                  <XCircle size={13} /> 创建缺陷并退回
                </Button>
              </details>
            ) : null}
            <div className="test-history">
              {detail.testRuns.slice(1, 6).map((testRun) => (
                <div className="test-history-row" key={testRun.id}>
                  {testRun.status === 'passed' ? <CheckCircle2 size={13} className="text-lime" /> : <XCircle size={13} className="text-danger" />}
                  <span>{formatDate(testRun.createdAt)}</span>
                  <span>{testRun.durationMs} ms</span>
                  <span className="muted">exit {testRun.exitCode ?? '—'}</span>
                </div>
              ))}
            </div>
          </Panel>

          <Panel title="测试模型任务" subtitle="失败分析也会创建缺陷。">
            <RunList runs={runs} />
          </Panel>
        </div>

        <div className="stage-column">
          <Panel
            title="缺陷与修复"
            subtitle="测试失败会自动创建缺陷，回到开发区闭环。"
            actions={<Badge tone={openDefects.length ? 'danger' : 'success'}>{openDefects.length} 待处理</Badge>}
          >
            {defects.length === 0 ? (
              <EmptyState icon={<ShieldAlert size={24} />} title="当前没有缺陷" description="测试通过后，缺陷会自动验证关闭。" />
            ) : (
              <div className="defect-list">
                {defects.map((defect) => (
                  <article className={cn('defect', 'defect-' + defect.severity)} key={defect.id}>
                    <div className="defect-head">
                      <div>
                        <Badge tone={defect.severity === 'critical' || defect.severity === 'high' ? 'danger' : defect.severity === 'medium' ? 'review' : 'neutral'}>
                          {SEVERITY_LABELS[defect.severity] ?? defect.severity}
                        </Badge>
                        <h3>{defect.title}</h3>
                      </div>
                      <Badge tone={defect.status === 'fixed' || defect.status === 'verified' ? 'success' : 'danger'}>
                        {DEFECT_STATUS_LABELS[defect.status] ?? defect.status}
                      </Badge>
                    </div>
                    <p>{defect.description.slice(0, 500)}</p>
                    <div className="defect-foot">
                      <span>{relativeTime(defect.createdAt)}</span>
                      {canDev && !['verified', 'closed'].includes(defect.status) ? (
                        <Button size="sm" variant="ghost" loading={working} onClick={() => void fix(defect.id)}>
                          <Wrench size={13} /> 自动修复
                        </Button>
                      ) : null}
                      {canTester && !['verified', 'closed'].includes(defect.status) ? (
                        <Button size="sm" variant="quiet" onClick={() => void close(defect.id)}>
                          关闭
                        </Button>
                      ) : null}
                    </div>
                  </article>
                ))}
              </div>
            )}
          </Panel>

          {report ? <ArtifactCard artifact={report} defaultOpen /> : null}

          <Panel title="测试门禁" subtitle="通过后部署区才会解锁。">
            <div className="gate-list">
              <div className={cn('gate-row', cases?.status === 'approved' ? 'ok' : 'blocked')}>
                <FlaskConical size={15} /> 测试用例已批准
                <span>{cases?.status === 'approved' ? '就绪' : '未就绪'}</span>
              </div>
              <div className={cn('gate-row', snapshot.phase === 'passed' ? 'ok' : 'blocked')}>
                <CheckCircle2 size={15} /> 测试执行通过
                <span>{snapshot.phase === 'passed' ? '通过' : '未通过'}</span>
              </div>
              <div className={cn('gate-row', openDefects.length === 0 ? 'ok' : 'blocked')}>
                <Bug size={15} /> 无未关闭缺陷
                <span>{openDefects.length === 0 ? '干净' : openDefects.length + ' 个'}</span>
              </div>
            </div>
            {snapshot.phase === 'failed' ? (
              <div className="callout callout-danger">
                <AlertTriangle size={16} />
                <p>测试未通过。DEV 可以在缺陷卡片上点「自动修复」，修复后回到开发区重新提交。</p>
              </div>
            ) : null}
          </Panel>
        </div>
      </div>
    </div>
  );
}
