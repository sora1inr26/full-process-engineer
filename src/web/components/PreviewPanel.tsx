import { useEffect, useState } from 'react';
import { ExternalLink, Play, RefreshCw, Square, Monitor } from 'lucide-react';
import type { Project, PreviewStatus } from '../../shared/types';
import { useApp } from '../context/AppContext';
import { api, ApiError } from '../lib/api';
import { useApi } from '../lib/useApi';
import { Badge, Button, Panel } from '../components/ui';
import { cn, relativeTime } from '../lib/format';

interface Props {
  project: Project;
  notify: (message: string, tone?: 'success' | 'error' | 'info') => void;
}

const stateTone: Record<PreviewStatus['state'], string> = {
  idle: 'neutral',
  starting: 'working',
  running: 'success',
  stopped: 'neutral',
  failed: 'danger',
};

const stateLabel: Record<PreviewStatus['state'], string> = {
  idle: '未启动',
  starting: '启动中',
  running: '运行中',
  stopped: '已停止',
  failed: '启动失败',
};

export function PreviewPanel({ project, notify }: Props) {
  const { role } = useApp();
  const { data, error, reload } = useApi<PreviewStatus>('/projects/' + project.id + '/preview', {
    pollMs: 2500,
  });
  const [busy, setBusy] = useState(false);
  const [embedded, setEmbedded] = useState(false);
  const [frameKey, setFrameKey] = useState(0);
  const [showLogs, setShowLogs] = useState(false);

  const canRun = role === 'admin' || role === 'dev';
  const state = data?.state ?? 'idle';
  const url = data?.url ?? null;
  const running = state === 'running';

  useEffect(() => {
    if (!running) setEmbedded(false);
  }, [running]);

  const act = async (action: 'start' | 'stop', message: string) => {
    setBusy(true);
    try {
      await api('/projects/' + project.id + '/preview/' + action, { method: 'POST', body: {} });
      notify(message, 'success');
      await reload(true);
    } catch (caught) {
      notify(caught instanceof ApiError ? caught.message : '操作失败', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Panel
      title="预览"
      subtitle="在工作区里把项目跑起来，先看效果再提交测试。"
      actions={
        <div className="preview-actions">
          <Badge tone={stateTone[state]} dot>
            {stateLabel[state]}
          </Badge>
          {data?.port ? <span className="subnav-meta">端口 {data.port}</span> : null}
        </div>
      }
    >
      {error ? <p className="form-error">{error}</p> : null}

      {!data?.configured ? (
        <div className="preview-empty">
          <p>
            还没有配置预览。在右上角「更多操作 → 项目设置」里填<b>预览命令</b>（例如
            <code>npm run dev</code>）与<b>预览端口</b>（例如 <code>5173</code>），保存后回到这里启动。
          </p>
        </div>
      ) : (
        <>
          <div className="preview-bar">
            <div className="preview-meta">
              <code>{data?.command}</code>
              {data?.startedAt ? <span>启动于 {relativeTime(data.startedAt)}</span> : null}
            </div>
            <div className="preview-actions">
              {running ? (
                <Button variant="ghost" size="sm" loading={busy} onClick={() => void act('stop', '预览已停止')}>
                  <Square size={13} /> 停止
                </Button>
              ) : (
                <Button
                  variant="primary"
                  size="sm"
                  loading={busy || state === 'starting'}
                  disabled={!canRun}
                  onClick={() => void act('start', '预览正在启动')}
                >
                  <Play size={13} /> {state === 'failed' ? '重新启动' : '启动预览'}
                </Button>
              )}
              <Button
                variant="ghost"
                size="sm"
                disabled={!url}
                onClick={() => url && window.open(url, '_blank', 'noreferrer')}
              >
                <ExternalLink size={13} /> 在浏览器打开
              </Button>
              <Button
                variant="ghost"
                size="sm"
                disabled={!running || !url}
                className={cn(embedded && 'active')}
                onClick={() => {
                  setEmbedded((value) => {
                    if (!value) setFrameKey((key) => key + 1);
                    return !value;
                  });
                }}
              >
                <Monitor size={13} /> {embedded ? '收起内嵌' : '内嵌查看'}
              </Button>
              <Button variant="quiet" size="sm" onClick={() => void reload(true)}>
                <RefreshCw size={13} />
              </Button>
            </div>
          </div>

          {!canRun ? (
            <p className="muted small">当前身份只能查看预览状态。启动与停止需要 DEV 或超级管理员。</p>
          ) : null}

          {data?.error ? <p className="form-error">{data.error}</p> : null}

          {embedded && url && running ? (
            <div className="preview-frame">
              <iframe key={frameKey} src={url} title="预览" />
              <div className="preview-frame-foot">
                <span className="subnav-meta">
                  内嵌只是方便看；遇到空白或样式错乱，多半是页面禁止被嵌入，用「在浏览器打开」。
                </span>
                <Button variant="ghost" size="sm" onClick={() => setFrameKey((key) => key + 1)}>
                  <RefreshCw size={13} /> 刷新
                </Button>
              </div>
            </div>
          ) : null}

          <button className="text-link" onClick={() => setShowLogs((value) => !value)}>
            {showLogs ? '收起日志' : '查看日志'}
            {data?.logs.length ? `（${data.logs.length} 行）` : ''}
          </button>
          {showLogs ? (
            <pre className="preview-logs">{data?.logs.length ? data.logs.join('\n') : '还没有输出。'}</pre>
          ) : null}
        </>
      )}
    </Panel>
  );
}
