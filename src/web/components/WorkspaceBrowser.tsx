import { useEffect, useState } from 'react';
import { ExternalLink, File, Folder, RefreshCw, Save, Terminal } from 'lucide-react';
import type { WorkspaceTree } from '../../shared/types';
import { useApp } from '../context/AppContext';
import { useApi } from '../lib/useApi';
import { api, ApiError } from '../lib/api';
import { bytes, cn, vscodeUri } from '../lib/format';
import { Button, EmptyState, Spinner } from './ui';

interface FileResponse {
  path: string;
  content: string;
}

export function WorkspaceBrowser({
  projectId,
  workspacePath,
  canEdit,
}: {
  projectId: string;
  workspacePath: string;
  canEdit: boolean;
}) {
  const { notify } = useApp();
  const { data, loading, reload } = useApi<{ tree: WorkspaceTree }>(
    '/projects/' + projectId + '/workspace',
    { pollMs: 12_000 },
  );
  const [selected, setSelected] = useState<string | null>(null);
  const [content, setContent] = useState('');
  const [original, setOriginal] = useState('');
  const [fileLoading, setFileLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  const openFile = async (path: string) => {
    setSelected(path);
    setFileLoading(true);
    try {
      const result = await api<FileResponse>(
        '/projects/' + projectId + '/workspace/file?path=' + encodeURIComponent(path),
      );
      setContent(result.content);
      setOriginal(result.content);
    } catch (caught) {
      notify(caught instanceof ApiError ? caught.message : '无法读取文件', 'error');
      setContent('');
      setOriginal('');
    } finally {
      setFileLoading(false);
    }
  };

  useEffect(() => {
    if (!selected && data?.tree.files.length) {
      const first = data.tree.files.find((file) => file.type === 'file');
      if (first) void openFile(first.path);
    }
  }, [data, selected]);

  const save = async () => {
    if (!selected) return;
    setSaving(true);
    try {
      await api('/projects/' + projectId + '/workspace/file', {
        method: 'PUT',
        body: { path: selected, content },
      });
      setOriginal(content);
      notify('文件已保存', 'success');
      await reload();
    } catch (caught) {
      notify(caught instanceof ApiError ? caught.message : '保存失败', 'error');
    } finally {
      setSaving(false);
    }
  };

  if (loading && !data) {
    return <div className="loading-block"><Spinner size={18} /> 读取工作区...</div>;
  }
  if (!data || data.tree.files.length === 0) {
    return (
      <EmptyState
        icon={<Terminal size={26} />}
        title="工作区还是空的"
        description="生成代码后，文件会出现在这里。你也可以用 VS Code 打开工作区手动写入。"
        action={<a className="btn btn-ghost btn-sm" href={vscodeUri(workspacePath)}><ExternalLink size={14} /> 用 VS Code 打开</a>}
      />
    );
  }

  return (
    <div className="workspace-browser">
      <div className="workspace-tree">
        <div className="workspace-tree-head">
          <span>工作区文件</span>
          <button className="icon-btn" onClick={() => void reload()} aria-label="刷新"><RefreshCw size={13} /></button>
        </div>
        <div className="tree-list">
          {data.tree.files.map((file) => (
            <button
              key={file.path}
              className={cn('tree-item', file.type === 'directory' && 'tree-dir', selected === file.path && 'active')}
              onClick={() => file.type === 'file' && void openFile(file.path)}
              disabled={file.type === 'directory'}
              style={{ paddingLeft: 8 + (file.path.split('/').length - 1) * 12 }}
            >
              {file.type === 'directory' ? <Folder size={13} /> : <File size={13} />}
              <span>{file.path.split('/').at(-1)}</span>
              {file.type === 'file' ? <small>{bytes(file.size)}</small> : null}
            </button>
          ))}
        </div>
        <a className="workspace-open" href={vscodeUri(workspacePath)}>
          <ExternalLink size={13} /> 在 VS Code 中打开
        </a>
      </div>
      <div className="workspace-editor">
        <div className="workspace-editor-head">
          <span>{selected ?? '选择一个文件'}</span>
          {selected ? (
            <div className="workspace-editor-actions">
              <span className="muted small">{content.split('\n').length} 行</span>
              {canEdit ? (
                <Button size="sm" variant="primary" loading={saving} disabled={content === original || fileLoading} onClick={() => void save()}>
                  <Save size={13} /> 保存
                </Button>
              ) : null}
            </div>
          ) : null}
        </div>
        {fileLoading ? (
          <div className="loading-block"><Spinner size={16} /> 读取文件...</div>
        ) : selected ? (
          <textarea
            className="code-editor"
            value={content}
            readOnly={!canEdit}
            spellCheck={false}
            onChange={(event) => setContent(event.target.value)}
          />
        ) : (
          <div className="empty"><p>从左侧选择文件预览。</p></div>
        )}
      </div>
    </div>
  );
}
