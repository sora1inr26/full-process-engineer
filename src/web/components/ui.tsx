import {
  useEffect,
  useId,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from 'react';
import { AlertCircle, Check, ChevronRight, Loader2, X } from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { STAGE_META } from '../../shared/constants';
import type { Artifact, Project, Run, Stage } from '../../shared/types';
import { useApp } from '../context/AppContext';
import { cn, formatDate, phaseMeta, relativeTime } from '../lib/format';
import { useDialogFocus } from '../lib/useDialogFocus';

export function Spinner({ size = 16 }: { size?: number }) {
  return <Loader2 size={size} className="spin" />;
}

export function Button({
  variant = 'default',
  size = 'md',
  loading,
  children,
  className,
  disabled,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'default' | 'primary' | 'ghost' | 'danger' | 'quiet';
  size?: 'sm' | 'md' | 'lg';
  loading?: boolean;
}) {
  return (
    <button
      className={cn('btn', 'btn-' + variant, 'btn-' + size, className)}
      disabled={disabled || loading}
      {...props}
    >
      {loading ? <Spinner /> : null}
      {children}
    </button>
  );
}

const toneMap: Record<string, string> = {
  success: 'badge-success',
  working: 'badge-working',
  review: 'badge-review',
  danger: 'badge-danger',
  neutral: 'badge-neutral',
  info: 'badge-info',
};

export function Badge({
  children,
  tone = 'neutral',
  dot,
  className,
}: {
  children: ReactNode;
  tone?: string;
  dot?: boolean;
  className?: string;
}) {
  return (
    <span className={cn('badge', toneMap[tone] ?? toneMap.neutral, className)}>
      {dot ? <span className="badge-dot" /> : null}
      {children}
    </span>
  );
}

export function Panel({
  children,
  className,
  title,
  subtitle,
  actions,
  flush,
}: {
  children: ReactNode;
  className?: string;
  title?: ReactNode;
  subtitle?: ReactNode;
  actions?: ReactNode;
  flush?: boolean;
}) {
  return (
    <section className={cn('panel', flush && 'panel-flush', className)}>
      {title || actions ? (
        <header className="panel-head">
          <div>
            {title ? <h2 className="panel-title">{title}</h2> : null}
            {subtitle ? <p className="panel-subtitle">{subtitle}</p> : null}
          </div>
          {actions ? <div className="panel-actions">{actions}</div> : null}
        </header>
      ) : null}
      <div className={cn('panel-body', flush && 'panel-body-flush')}>{children}</div>
    </section>
  );
}

export function Field({
  label,
  hint,
  error,
  children,
  className,
}: {
  label?: string;
  hint?: string;
  error?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <label className={cn('field', className)}>
      {label ? <span className="field-label">{label}</span> : null}
      {children}
      {error ? <span className="field-error">{error}</span> : null}
      {!error && hint ? <span className="field-hint">{hint}</span> : null}
    </label>
  );
}

export function Input(props: InputHTMLAttributes<HTMLInputElement>) {
  return <input className={cn('input', props.className)} {...props} />;
}

export function Textarea(props: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea className={cn('input', 'textarea', props.className)} {...props} />;
}

export function Select(props: SelectHTMLAttributes<HTMLSelectElement>) {
  return <select className={cn('input', 'select', props.className)} {...props} />;
}

export function Modal({
  open,
  onClose,
  title,
  subtitle,
  children,
  footer,
  width = '560px',
}: {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  subtitle?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  width?: string;
}) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const titleId = useId();
  useDialogFocus(open, dialogRef);

  useEffect(() => {
    if (!open) return;
    const handler = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handler);
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', handler);
      document.body.style.overflow = previous;
    };
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div className="modal-backdrop" onMouseDown={onClose}>
      <div
        ref={dialogRef}
        className="modal"
        style={{ maxWidth: width }}
        onMouseDown={(event) => event.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
      >
        <header className="modal-head">
          <div>
            <h2 id={titleId}>{title}</h2>
            {subtitle ? <p>{subtitle}</p> : null}
          </div>
          <button className="icon-btn" onClick={onClose} aria-label="关闭">
            <X size={18} />
          </button>
        </header>
        <div className="modal-body">{children}</div>
        {footer ? <footer className="modal-foot">{footer}</footer> : null}
      </div>
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon?: ReactNode;
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="empty">
      {icon ? <div className="empty-icon">{icon}</div> : null}
      <h3>{title}</h3>
      {description ? <p>{description}</p> : null}
      {action ? <div className="empty-action">{action}</div> : null}
    </div>
  );
}

export function SectionHeader({
  kicker,
  title,
  description,
  actions,
}: {
  kicker?: string;
  title: string;
  description?: string;
  actions?: ReactNode;
}) {
  return (
    <div className="section-head">
      <div>
        {kicker ? <div className="kicker">{kicker}</div> : null}
        <h1>{title}</h1>
        {description ? <p>{description}</p> : null}
      </div>
      {actions ? <div className="section-actions">{actions}</div> : null}
    </div>
  );
}

export function Markdown({ content, className }: { content: string; className?: string }) {
  return (
    <div className={cn('markdown', className)}>
      <ReactMarkdown remarkPlugins={[remarkGfm]}>{content || '（暂无内容）'}</ReactMarkdown>
    </div>
  );
}

export function Pipeline({
  project,
  active,
  onSelect,
}: {
  project: Project;
  active: Stage;
  onSelect: (stage: Stage) => void;
}) {
  const stages = Object.keys(STAGE_META) as Stage[];
  return (
    <div className="pipeline">
      {stages.map((stage, index) => {
        const snapshot = project.stages[stage];
        const meta = STAGE_META[stage];
        const phase = phaseMeta(stage, snapshot.phase);
        const completed =
          snapshot.phase === 'approved' ||
          snapshot.phase === 'done' ||
          snapshot.phase === 'passed' ||
          snapshot.phase === 'ready_to_test';
        return (
          <div className="pipeline-item" key={stage}>
            <button
              className={cn(
                'pipeline-step',
                active === stage && 'pipeline-step-active',
                completed && 'pipeline-step-complete',
              )}
              onClick={() => onSelect(stage)}
            >
              <span className="pipeline-index">{completed ? <Check size={13} /> : meta.index}</span>
              <span className="pipeline-copy">
                <span className="pipeline-label">{meta.label}</span>
                <span className={cn('pipeline-phase', 'tone-text-' + phase.tone)}>
                  {phase.label}
                </span>
              </span>
            </button>
            {index < stages.length - 1 ? <span className="pipeline-line" /> : null}
          </div>
        );
      })}
    </div>
  );
}

export function ReviewBox({
  title = '审核',
  hint,
  onReview,
  busy,
  approveLabel = '通过',
  rejectLabel = '驳回',
  placeholder = '写下具体意见。驳回时必须说明需要改什么。',
  allowEmptyApprove = true,
}: {
  title?: string;
  hint?: string;
  onReview: (decision: 'approved' | 'rejected', feedback: string) => Promise<void>;
  busy?: boolean;
  approveLabel?: string;
  rejectLabel?: string;
  placeholder?: string;
  allowEmptyApprove?: boolean;
}) {
  const [feedback, setFeedback] = useState('');
  const [error, setError] = useState('');
  const [mode, setMode] = useState<'approved' | 'rejected' | null>(null);

  const submit = async (decision: 'approved' | 'rejected') => {
    if (decision === 'rejected' && feedback.trim().length < 4) {
      setError('请写下至少 4 个字符的具体意见。');
      return;
    }
    if (decision === 'approved' && !allowEmptyApprove && feedback.trim().length < 4) {
      setError('请填写审核说明。');
      return;
    }
    setError('');
    setMode(decision);
    try {
      await onReview(decision, feedback.trim());
      setFeedback('');
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : '提交失败');
    } finally {
      setMode(null);
    }
  };

  return (
    <div className="review-box">
      <div className="review-head">
        <h3>{title}</h3>
        {hint ? <p>{hint}</p> : null}
      </div>
      <Textarea
        value={feedback}
        onChange={(event) => setFeedback(event.target.value)}
        placeholder={placeholder}
        rows={3}
      />
      {error ? <p className="form-error">{error}</p> : null}
      <div className="review-actions">
        <Button
          variant="primary"
          size="sm"
          loading={busy || mode === 'approved'}
          onClick={() => void submit('approved')}
        >
          {approveLabel}
        </Button>
        <Button
          variant="danger"
          size="sm"
          loading={busy || mode === 'rejected'}
          onClick={() => void submit('rejected')}
        >
          {rejectLabel}
        </Button>
      </div>
    </div>
  );
}

export function ArtifactCard({
  artifact,
  defaultOpen = false,
  extra,
}: {
  artifact: Artifact;
  defaultOpen?: boolean;
  extra?: ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <article className="artifact">
      <button className="artifact-head" onClick={() => setOpen((value) => !value)}>
        <div className="artifact-title">
          <span className="artifact-kind">{artifact.kind}</span>
          <h3>{artifact.title}</h3>
        </div>
        <div className="artifact-meta">
          <Badge tone={artifact.status === 'approved' ? 'success' : artifact.status === 'in_review' ? 'review' : 'neutral'}>
            {artifact.status === 'approved'
              ? '已批准'
              : artifact.status === 'in_review'
                ? '待审核'
                : artifact.status === 'rejected'
                  ? '已驳回'
                  : artifact.status === 'superseded'
                    ? '历史版本'
                    : '草稿'}
          </Badge>
          <span>v{artifact.version}</span>
          <span>{formatDate(artifact.createdAt)}</span>
          <ChevronRight size={16} className={cn('chevron', open && 'chevron-open')} />
        </div>
      </button>
      {extra ? <div className="artifact-extra">{extra}</div> : null}
      {open ? (
        <div className="artifact-body">
          <Markdown content={artifact.content} />
        </div>
      ) : null}
    </article>
  );
}

const runTone: Record<string, string> = {
  queued: 'neutral',
  running: 'working',
  succeeded: 'success',
  failed: 'danger',
  cancelled: 'neutral',
};

export function RunList({ runs, compact }: { runs: Run[]; compact?: boolean }) {
  if (runs.length === 0) {
    return <p className="muted small">还没有模型任务。</p>;
  }
  return (
    <div className={cn('run-list', compact && 'run-list-compact')}>
      {runs.map((run) => (
        <details className="run" key={run.id}>
          <summary>
            <span className={cn('run-status', 'run-' + run.status)}>
              {run.status === 'running' ? <Spinner size={13} /> : null}
              {run.status === 'failed' ? <AlertCircle size={13} /> : null}
            </span>
            <span className="run-step">{run.step}</span>
            <Badge tone={runTone[run.status] ?? 'neutral'}>{run.status}</Badge>
            <span className="run-model">{run.provider}/{run.model}</span>
            <span className="run-time">{relativeTime(run.createdAt)}</span>
          </summary>
          <div className="run-detail">
            {run.error ? <pre className="run-error">{run.error}</pre> : null}
            {run.output ? <pre className="run-output">{run.output.slice(0, 20000)}</pre> : null}
            {!run.output && !run.error ? <p className="muted small">任务尚未产生输出。</p> : null}
          </div>
        </details>
      ))}
    </div>
  );
}

export function Toasts() {
  const { toasts, dismissToast } = useApp();
  return (
    <div className="toasts" role="region" aria-label="通知" aria-live="polite" aria-atomic="false">
      {toasts.map((toast) => (
        <div
          className={cn('toast', 'toast-' + toast.tone)}
          key={toast.id}
          role={toast.tone === 'error' ? 'alert' : 'status'}
        >
          {toast.tone === 'success' ? <Check size={16} /> : null}
          {toast.tone === 'error' ? <AlertCircle size={16} /> : null}
          <span>{toast.message}</span>
          <button className="toast-close" onClick={() => dismissToast(toast.id)} aria-label="关闭">
            <X size={14} />
          </button>
        </div>
      ))}
    </div>
  );
}

export function Dropzone({
  onFiles,
  disabled,
}: {
  onFiles: (files: File[]) => void;
  disabled?: boolean;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  return (
    <div
      className={cn('dropzone', dragging && 'dropzone-drag', disabled && 'dropzone-disabled')}
      onDragOver={(event) => {
        event.preventDefault();
        if (!disabled) setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={(event) => {
        event.preventDefault();
        setDragging(false);
        if (disabled) return;
        const files = Array.from(event.dataTransfer.files);
        if (files.length) onFiles(files);
      }}
      onClick={() => {
        if (!disabled) inputRef.current?.click();
      }}
    >
      <input
        ref={inputRef}
        type="file"
        multiple
        hidden
        onChange={(event) => {
          const files = Array.from(event.target.files ?? []);
          if (files.length) onFiles(files);
          event.target.value = '';
        }}
      />
      <div className="dropzone-title">拖入客户材料，或点击选择</div>
      <div className="dropzone-hint">支持 Markdown、TXT、PDF、DOCX、JSON、CSV，单文件 ≤ 25 MB</div>
    </div>
  );
}
