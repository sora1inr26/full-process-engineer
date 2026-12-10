import { useEffect, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  FileText,
  Download,
  RefreshCw,
  Sparkles,
  Trash2,
  UploadCloud,
} from 'lucide-react';
import type { ProjectDetail } from '../../shared/types';
import { useApp } from '../context/AppContext';
import { api, ApiError, downloadUrl, uploadDocuments } from '../lib/api';
import { bytes, cn, formatDate, phaseMeta, relativeTime } from '../lib/format';
import {
  ArtifactCard,
  Badge,
  Button,
  Dropzone,
  EmptyState,
  Markdown,
  Panel,
  ReviewBox,
  RunList,
  Spinner,
  Textarea,
} from '../components/ui';
import { DocumentReader } from '../components/DocumentReader';

interface Props {
  detail: ProjectDetail;
  projectId: string;
  reload: () => Promise<void>;
  notify: (message: string, tone?: 'success' | 'error' | 'info') => void;
  busy: boolean;
}

export function RequirementsView({ detail, projectId, reload, notify, busy }: Props) {
  const { role } = useApp();
  const [feedback, setFeedback] = useState('');
  const [uploading, setUploading] = useState(false);
  const [working, setWorking] = useState(false);

  const project = detail.project;
  const snapshot = project.stages.requirements;
  const meta = phaseMeta('requirements', snapshot.phase);
  const canAct = role === 'admin' || role === 'pm';
  const artifacts = detail.artifacts.filter((artifact) => artifact.stage === 'requirements');
  const latest = (kind: string) => artifacts.find((artifact) => artifact.kind === kind);
  const prd = latest('requirements_prd');
  const spec = latest('requirements_spec');
  const review = latest('requirements_review');
  const runs = detail.runs.filter((run) => run.stage === 'requirements');
  const activeRun = runs.find((run) => run.status === 'queued' || run.status === 'running');
  const lastReview = detail.reviews.find((item) => item.stage === 'requirements');
  const canGenerate = ['collecting', 'changes_requested', 'in_review'].includes(snapshot.phase);

  useEffect(() => {
    if (snapshot.phase === 'changes_requested' && lastReview?.decision === 'rejected' && lastReview.feedback) {
      setFeedback((current) => current || lastReview.feedback);
    }
  }, [snapshot.phase, lastReview?.id]);

  const upload = async (files: File[]) => {
    setUploading(true);
    try {
      await uploadDocuments(projectId, files);
      notify('材料已上传并完成文本提取', 'success');
      await reload();
    } catch (caught) {
      notify(caught instanceof ApiError ? caught.message : '上传失败', 'error');
    } finally {
      setUploading(false);
    }
  };

  const generate = async () => {
    setWorking(true);
    try {
      await api('/projects/' + projectId + '/requirements/generate', {
        method: 'POST',
        body: { feedback },
      });
      setFeedback('');
      notify('M1 → M2 需求生成已启动', 'success');
      await reload();
    } catch (caught) {
      notify(caught instanceof ApiError ? caught.message : '启动失败', 'error');
    } finally {
      setWorking(false);
    }
  };

  const submitReview = async (decision: 'approved' | 'rejected', text: string) => {
    await api('/projects/' + projectId + '/requirements/review', {
      method: 'POST',
      body: { decision, feedback: text },
    });
    notify(decision === 'approved' ? '需求基线已批准，开发区已解锁' : '已驳回，需求进入重做', 'success');
    await reload();
  };

  const remove = async (documentId: string, name: string) => {
    if (!window.confirm('删除材料「' + name + '」？')) return;
    try {
      await api('/projects/' + projectId + '/documents/' + documentId, { method: 'DELETE' });
      notify('材料已删除', 'success');
      await reload();
    } catch (caught) {
      notify(caught instanceof ApiError ? caught.message : '删除失败', 'error');
    }
  };

  return (
    <div className="stage-view">
      <div className="stage-banner">
        <div className="stage-banner-main">
          <span className={cn('stage-number', 'tone-bg-' + meta.tone)}>01</span>
          <div>
            <div className="kicker">REQUIREMENTS · M1 → M2 → PM</div>
            <h2>把客户材料变成可执行的需求基线</h2>
            <p>{snapshot.note}</p>
          </div>
        </div>
        <div className="stage-banner-status">
          <Badge tone={meta.tone} dot>{meta.label}</Badge>
          <span>{detail.documents.length} 份材料</span>
          {activeRun ? <span className="running-label"><Spinner size={12} /> {activeRun.step}</span> : null}
        </div>
      </div>

      <div className={cn('stage-grid requirements-grid', prd && 'has-baseline')}>
        <div className="stage-column">
          <Panel
            title="客户材料"
            subtitle="原始文档是唯一事实来源。上传后自动提取文本。"
            actions={<span className="muted small">{detail.documents.length} 个文件</span>}
          >
            <Dropzone onFiles={(files) => void upload(files)} disabled={uploading || !canAct} />
            {uploading ? <div className="inline-loading"><Spinner size={14} /> 正在上传并提取文本...</div> : null}
            <div className="document-list">
              {detail.documents.map((document) => (
                <div className="document" key={document.id}>
                  <div className={cn('document-icon', 'kind-' + document.kind)}>
                    <FileText size={16} />
                  </div>
                  <div className="document-copy">
                    <strong>{document.originalName}</strong>
                    <span>{bytes(document.size)} · {document.kind} · {document.textLength.toLocaleString()} 字符</span>
                    {document.textPreview ? <p>{document.textPreview}</p> : <p className="text-warn">未能提取文本，模型只能看到文件名。</p>}
                  </div>
                  <div className="document-actions">
                    <a className="icon-btn" href={downloadUrl(projectId, document.id)} title="下载"><Download size={14} /></a>
                    {canAct ? (
                      <button className="icon-btn danger" onClick={() => void remove(document.id, document.originalName)} title="删除"><Trash2 size={14} /></button>
                    ) : null}
                  </div>
                </div>
              ))}
              {detail.documents.length === 0 ? (
                <p className="muted small">还没有材料。也可以先根据项目描述生成，未确认项会进入开放问题。</p>
              ) : null}
            </div>

            {snapshot.phase === 'approved' ? (
              <div className="baseline-box">
                <CheckCircle2 size={19} />
                <div>
                  <strong>需求基线已批准</strong>
                  <p>它是当前开发和测试的事实来源。需要改范围时，请走需求变更，不要直接重写基线。</p>
                </div>
                <a className="btn btn-ghost btn-sm" href={'/projects/' + projectId + '?tab=changes'}>
                  发起需求变更
                </a>
              </div>
            ) : (
              <div className="generate-box">
                <div className="generate-head">
                  <div>
                    <h3>{snapshot.phase === 'changes_requested' ? '补充理解并重新生成' : '启动 M1 → M2'}</h3>
                    <p>M1 转译规格，M2 审查并生成人类可读需求。PM 最后决定基线。</p>
                  </div>
                  <Sparkles size={18} className="text-lime" />
                </div>
                <Textarea
                  rows={3}
                  value={feedback}
                  onChange={(event) => setFeedback(event.target.value)}
                  placeholder="可选：补充业务背景、术语解释、上一版哪里不对、必须满足的边界..."
                  disabled={!canAct}
                />
                <div className="generate-actions">
                  <span className="muted small">
                    {activeRun ? '当前任务执行中，完成后自动进入审核。' : '生成会覆盖当前草案，历史版本仍保留。'}
                  </span>
                  <Button
                    variant="primary"
                    loading={working || Boolean(activeRun)}
                    disabled={!canAct || !canGenerate}
                    onClick={() => void generate()}
                  >
                    <RefreshCw size={15} /> {snapshot.phase === 'changes_requested' ? '根据反馈重新生成' : '生成需求基线'}
                  </Button>
                </div>
                {!canAct ? <p className="role-hint">当前身份是 {role}，需要切换为 PM 或超级管理员才能生成/审核。</p> : null}
              </div>
            )}
          </Panel>

          <Panel title="模型任务" subtitle="每一步都可审计，失败可重试。">
            <RunList runs={runs} />
          </Panel>
        </div>

        <div className="stage-column">
          <div className="process-strip">
            <div className={cn('process-node', spec && 'done')}>
              <span>01</span>
              <strong>M1 规格</strong>
              <small>{spec ? '已生成 v' + spec.version : '待生成'}</small>
            </div>
            <ArrowRight size={16} />
            <div className={cn('process-node', review && 'done')}>
              <span>02</span>
              <strong>M2 审查</strong>
              <small>{review ? '已生成 v' + review.version : '待生成'}</small>
            </div>
            <ArrowRight size={16} />
            <div className={cn('process-node', prd && (prd.status === 'approved' ? 'approved' : 'review'))}>
              <span>03</span>
              <strong>需求基线</strong>
              <small>{prd ? (prd.status === 'approved' ? 'PM 已批准' : '待 PM 审核') : '待生成'}</small>
            </div>
          </div>

          {prd ? (
            <Panel
              title="需求基线"
              subtitle={
                prd.status === 'approved'
                  ? '已由 PM 批准。可以先读摘要，再按章节展开细节。'
                  : prd.status === 'superseded'
                    ? '历史版本，已被需求变更失效。'
                    : '等待 PM 审核。建议先读摘要，再抽查关键章节。'
              }
              actions={
                <div className="reader-panel-actions">
                  <Badge tone={prd.status === 'approved' ? 'success' : prd.status === 'superseded' ? 'neutral' : 'review'}>
                    {prd.status === 'approved' ? '已批准' : prd.status === 'superseded' ? '历史版本' : '待审核'}
                  </Badge>
                  {prd.status === 'in_review' && canAct ? (
                    <a className="btn btn-primary btn-sm" href="#pm-review">审核基线</a>
                  ) : null}
                  <a className="btn btn-ghost btn-sm" href={'/api/projects/' + projectId + '/requirements.md'}>
                    <Download size={13} /> Requirements.md
                  </a>
                </div>
              }
            >
              {prd.status === 'superseded' ? (
                <div className="callout callout-warn">
                  <strong>这不是当前基线。</strong>
                  <p>需求已发生变更。请结合变更说明重新生成，再进行审核。</p>
                </div>
              ) : null}
              <DocumentReader content={prd.content} />
            </Panel>
          ) : (
            <EmptyState
              icon={<UploadCloud size={26} />}
              title={activeRun ? 'M1/M2 正在工作' : '需求基线还未生成'}
              description={activeRun ? '模型完成后，这里会出现最终需求文档。' : '上传客户材料，或直接根据项目描述启动生成。'}
            />
          )}

          {prd?.status === 'in_review' && canAct ? (
            <div id="pm-review">
              <Panel title="PM 审核门" subtitle="看完摘要和关键章节后，再决定是否进入开发。">
                <div className="review-gate">
                  <div className="review-gate-copy">
                    <h3>需求管理员，请判断这份基线是否可进入开发</h3>
                    <p>重点看：范围是否清楚、验收标准是否可测、开放问题是否可接受、是否遗漏客户材料中的关键约束。</p>
                    {lastReview?.decision === 'rejected' ? (
                      <div className="feedback-quote"><strong>上次驳回：</strong>{lastReview.feedback}</div>
                    ) : null}
                  </div>
                  <ReviewBox
                    title="审核需求基线"
                    onReview={submitReview}
                    busy={busy}
                    approveLabel="批准需求基线"
                    rejectLabel="驳回并重做"
                  />
                </div>
              </Panel>
            </div>
          ) : null}

          {spec ? <ArtifactCard artifact={spec} /> : null}
          {review ? <ArtifactCard artifact={review} /> : null}

          {lastReview?.decision === 'rejected' && lastReview.feedback ? (
            <Panel title="最近一次审核意见" subtitle={formatDate(lastReview.createdAt)}>
              <Markdown content={lastReview.feedback} />
            </Panel>
          ) : null}

          <Panel title="版本历史" subtitle="每次生成都保留版本，不覆盖历史。" flush>
            <div className="history-list">
              {artifacts.map((artifact) => (
                <div className="history-row" key={artifact.id}>
                  <span className="history-kind">{artifact.kind}</span>
                  <span>v{artifact.version}</span>
                  <Badge tone={artifact.status === 'approved' ? 'success' : artifact.status === 'rejected' ? 'danger' : 'neutral'}>
                    {artifact.status}
                  </Badge>
                  <span className="history-time">{relativeTime(artifact.createdAt)}</span>
                </div>
              ))}
              {artifacts.length === 0 ? <p className="muted small">暂无历史。</p> : null}
            </div>
          </Panel>
        </div>
      </div>
    </div>
  );
}
