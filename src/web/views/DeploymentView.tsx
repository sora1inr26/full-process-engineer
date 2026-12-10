import { useState } from 'react';
import {
  CheckCircle2,
  ExternalLink,
  Globe2,
  Play,
  RefreshCw,
  Rocket,
  ShieldCheck,
  Terminal,
  XCircle,
} from 'lucide-react';
import type { ProjectDetail } from '../../shared/types';
import { useApp } from '../context/AppContext';
import { api, ApiError } from '../lib/api';
import { cn, formatDate, phaseMeta, relativeTime } from '../lib/format';
import {
  ArtifactCard,
  Badge,
  Button,
  EmptyState,
  Input,
  Panel,
  ReviewBox,
  Textarea,
} from '../components/ui';

interface Props {
  detail: ProjectDetail;
  projectId: string;
  reload: () => Promise<void>;
  notify: (message: string, tone?: 'success' | 'error' | 'info') => void;
  busy: boolean;
}

export function DeploymentView({ detail, projectId, reload, notify, busy }: Props) {
  const { role } = useApp();
  const [working, setWorking] = useState(false);
  const [command, setCommand] = useState('');
  const [manualNote, setManualNote] = useState('');
  const [manual, setManual] = useState(false);

  const project = detail.project;
  const snapshot = project.stages.deployment;
  const meta = phaseMeta('deployment', snapshot.phase);
  const canDeploy = role === 'admin' || role === 'deployer';
  const plan = detail.artifacts.find((artifact) => artifact.kind === 'deployment_plan');
  const latest = detail.deployments[0];
  const testReport = detail.artifacts.find((artifact) => artifact.kind === 'test_report');
  const retro = detail.artifacts.find((artifact) => artifact.kind === 'retro');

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

  const generatePlan = () =>
    action('/projects/' + projectId + '/deployment/plan', {}, '部署计划生成已启动');

  const review = async (decision: 'approved' | 'rejected', feedback: string) => {
    await api('/projects/' + projectId + '/deployment/plan/review', {
      method: 'POST',
      body: { decision, feedback },
    });
    notify(decision === 'approved' ? '部署计划已批准' : '部署计划已驳回并重新生成', 'success');
    await reload();
  };

  const execute = () =>
    action(
      '/projects/' + projectId + '/deployment/execute',
      { command: command || project.deployCommand },
      '部署已启动',
    );

  const verify = () =>
    action(
      '/projects/' + projectId + '/deployment/verify',
      { manual, note: manualNote },
      '验证请求已提交',
    );

  return (
    <div className="stage-view">
      <div className="stage-banner">
        <div className="stage-banner-main">
          <span className={cn('stage-number', 'tone-bg-' + meta.tone)}>04</span>
          <div>
            <div className="kicker">DEPLOYMENT · PLAN → RELEASE → VERIFY</div>
            <h2>把“能跑”变成“可上线、可验证、可回滚”</h2>
            <p>{snapshot.note}</p>
          </div>
        </div>
        <div className="stage-banner-status">
          <Badge tone={meta.tone} dot>{meta.label}</Badge>
          <span>{latest ? '最近 ' + latest.status : '无部署记录'}</span>
        </div>
      </div>

      <div className="stage-grid deployment-grid">
        <div className="stage-column">
          <Panel
            title="部署计划"
            subtitle="先审计划，再执行命令。"
            actions={plan ? <Badge tone={plan.status === 'approved' ? 'success' : 'review'}>{plan.status}</Badge> : null}
          >
            {snapshot.phase === 'locked' ? (
              <EmptyState icon={<ShieldCheck size={24} />} title="等待测试通过" description="测试未通过前，部署区保持锁定。" />
            ) : !plan && ['ready', 'plan_review'].includes(snapshot.phase) ? (
              <div className="action-panel">
                <div>
                  <h3>生成部署与回滚计划</h3>
                  <p>包括前置检查、启动命令、健康检查、冒烟验证与回滚路径。</p>
                </div>
                <Button variant="primary" loading={working} disabled={!canDeploy} onClick={() => void generatePlan()}>
                  <RefreshCw size={15} /> 生成部署计划
                </Button>
              </div>
            ) : plan ? (
              <ArtifactCard artifact={plan} defaultOpen={plan.status === 'in_review'} />
            ) : (
              <div className="inline-loading"><RefreshCw size={15} className="spin" /> 正在准备部署计划...</div>
            )}
            {plan?.status === 'in_review' && canDeploy ? (
              <ReviewBox
                title="DEP 审核部署计划"
                hint="确认命令、环境、健康检查与回滚方案都符合实际。"
                onReview={review}
                busy={busy}
                approveLabel="批准部署计划"
                rejectLabel="驳回重生成"
              />
            ) : null}
          </Panel>

          {plan?.status === 'approved' ? (
            <Panel title="执行部署" subtitle="命令在项目工作区执行；留空则记录为手动部署。">
              <div className="action-panel">
                <label className="field">
                  <span className="field-label">部署命令（可覆盖项目设置）</span>
                  <Input
                    value={command}
                    onChange={(event) => setCommand(event.target.value)}
                    placeholder={project.deployCommand || '例如：npm run deploy'}
                  />
                </label>
                <div className="action-row">
                  <Button
                    variant="primary"
                    loading={working || snapshot.phase === 'deploying'}
                    disabled={!canDeploy || snapshot.phase !== 'plan_approved'}
                    onClick={() => void execute()}
                  >
                    <Play size={15} /> 执行部署
                  </Button>
                  <span className="muted small">健康检查：{project.healthUrl || '未配置'}</span>
                </div>
              </div>
            </Panel>
          ) : null}

          {['verifying', 'failed'].includes(snapshot.phase) ? (
            <Panel title="验证发布" subtitle="优先自动请求健康检查；没有 URL 时可人工确认。">
              <div className="action-panel">
                <label className="checkbox-row">
                  <input type="checkbox" checked={manual} onChange={(event) => setManual(event.target.checked)} />
                  人工确认：我已在目标环境验证核心流程
                </label>
                <Textarea
                  rows={2}
                  value={manualNote}
                  onChange={(event) => setManualNote(event.target.value)}
                  placeholder="验证说明，例如：首页/health 正常，提交流程通过。"
                />
                <Button variant="primary" loading={working} disabled={!canDeploy} onClick={() => void verify()}>
                  <ShieldCheck size={15} /> 验证并解锁运维
                </Button>
                {snapshot.phase === 'failed' ? (
                  <p className="text-danger small">上次验证失败。请先修复服务，再重试。</p>
                ) : null}
              </div>
            </Panel>
          ) : null}

          <Panel title="部署历史" subtitle="保留每次命令输出与验证结果。">
            {detail.deployments.length === 0 ? (
              <p className="muted small">还没有部署记录。</p>
            ) : (
              <div className="deployment-list">
                {detail.deployments.map((deployment) => (
                  <article className="deployment" key={deployment.id}>
                    <div className="deployment-head">
                      <div>
                        <Badge tone={deployment.status === 'verified' ? 'success' : deployment.status === 'failed' ? 'danger' : 'review'}>
                          {deployment.status}
                        </Badge>
                        <strong>{deployment.environment}</strong>
                      </div>
                      <span>{formatDate(deployment.createdAt)}</span>
                    </div>
                    <div className="deployment-meta">
                      <span><Terminal size={12} /> {deployment.command || '手动部署'}</span>
                      {deployment.url ? <a href={deployment.url} target="_blank" rel="noreferrer"><Globe2 size={12} /> {deployment.url}</a> : null}
                    </div>
                    {deployment.output ? <pre className="deployment-output">{deployment.output}</pre> : null}
                  </article>
                ))}
              </div>
            )}
          </Panel>
        </div>

        <div className="stage-column">
          <Panel title="发布门禁" subtitle="测试通过才允许部署，验证通过才允许运维。">
            <div className="gate-list">
              <div className={cn('gate-row', project.stages.testing.phase === 'passed' ? 'ok' : 'blocked')}>
                <CheckCircle2 size={15} /> 测试通过
                <span>{project.stages.testing.phase === 'passed' ? '通过' : '未通过'}</span>
              </div>
              <div className={cn('gate-row', plan?.status === 'approved' ? 'ok' : 'blocked')}>
                <Rocket size={15} /> 部署计划已批准
                <span>{plan?.status === 'approved' ? '就绪' : '未就绪'}</span>
              </div>
              <div className={cn('gate-row', latest?.status === 'verified' ? 'ok' : 'blocked')}>
                <ShieldCheck size={15} /> 部署已验证
                <span>{latest?.status === 'verified' ? '已验证' : '待验证'}</span>
              </div>
            </div>
          </Panel>

          {testReport ? <ArtifactCard artifact={testReport} /> : null}

          <Panel title="环境信息" subtitle="可在项目设置中更新。">
            <div className="info-list">
              <div><span>健康检查</span><strong>{project.healthUrl || '未配置'}</strong></div>
              <div><span>部署地址</span><strong>{project.deployUrl || '未配置'}</strong></div>
              <div><span>部署命令</span><code>{project.deployCommand || '未配置'}</code></div>
              <div><span>测试命令</span><code>{project.testCommand || 'npm test'}</code></div>
            </div>
          </Panel>

          {latest?.status === 'verified' ? (
            <div className="success-banner">
              <CheckCircle2 size={20} />
              <div className="success-banner-copy">
                <strong>发布已验证</strong>
                <p>运维区已解锁。建议立即生成一次项目复盘，把经验写入跨项目知识库。</p>
                <Button
                  size="sm"
                  variant="primary"
                  loading={working}
                  disabled={Boolean(retro)}
                  onClick={() => action('/projects/' + projectId + '/retro', {}, '经验总结已启动，完成后进入经验库')}
                >
                  <RefreshCw size={13} /> {retro ? '复盘已生成' : '生成项目复盘'}
                </Button>
              </div>
            </div>
          ) : null}
          {latest?.status === 'failed' ? (
            <div className="callout callout-danger">
              <XCircle size={16} />
              <p>部署或验证失败。查看上方输出，修复后重新执行部署或验证。</p>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
