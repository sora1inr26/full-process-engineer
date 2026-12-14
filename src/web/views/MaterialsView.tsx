import { useState } from 'react';
import { Download, FileText, FolderOpen, Trash2 } from 'lucide-react';
import type { ProjectDetail } from '../../shared/types';
import { useApp } from '../context/AppContext';
import { api, ApiError, downloadUrl, uploadDocuments } from '../lib/api';
import { bytes, cn, relativeTime } from '../lib/format';
import { Badge, Dropzone, EmptyState, Panel, Spinner } from '../components/ui';

interface Props {
  detail: ProjectDetail;
  projectId: string;
  reload: () => Promise<void>;
  notify: (message: string, tone?: 'success' | 'error' | 'info') => void;
}

/**
 * Project-level material library. Documents live on the project, not on a stage, so this tab is
 * the one place to see, add, download and remove them without walking through the pipeline.
 */
export function MaterialsView({ detail, projectId, reload, notify }: Props) {
  const { role } = useApp();
  const [uploading, setUploading] = useState(false);
  const canAct = role === 'admin' || role === 'pm';
  const documents = detail.documents;
  const totalBytes = documents.reduce((sum, document) => sum + document.size, 0);
  const extracted = documents.filter((document) => document.textLength > 0).length;

  const upload = async (files: File[]) => {
    if (files.length === 0) return;
    setUploading(true);
    try {
      await uploadDocuments(projectId, files);
      notify('已上传 ' + files.length + ' 份材料', 'success');
      await reload();
    } catch (caught) {
      notify(caught instanceof ApiError ? caught.message : '上传失败', 'error');
    } finally {
      setUploading(false);
    }
  };

  const remove = async (documentId: string, name: string) => {
    if (!window.confirm('删除材料「' + name + '」？删除后模型就读不到它了。')) return;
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
          <span className="stage-number tone-bg-neutral">
            <FolderOpen size={18} />
          </span>
          <div>
            <div className="kicker">MATERIALS · SHARED BY EVERY STAGE</div>
            <h2>项目材料</h2>
            <p>
              客户材料存在项目上，不属于某个阶段：需求、变更、测试、运维都会读同一份。
              上传后自动提取文本，提取失败的文件模型只能看到文件名。
            </p>
          </div>
        </div>
        <div className="stage-banner-status">
          <Badge tone={documents.length > 0 ? 'success' : 'neutral'} dot>
            {documents.length} 份材料
          </Badge>
          {documents.length > 0 ? <span>{bytes(totalBytes)} 总计</span> : null}
        </div>
      </div>

      <Panel
        title="材料库"
        subtitle={
          documents.length > 0
            ? '共 ' + documents.length + ' 份，其中 ' + extracted + ' 份已提取文本。'
            : '上传 Markdown、TXT、PDF、DOCX、JSON、CSV。'
        }
        actions={
          <span className="muted small">
            {canAct ? '拖入或点击即可上传' : '当前角色只能查看'}
          </span>
        }
      >
        <Dropzone onFiles={(files) => void upload(files)} disabled={uploading || !canAct} />
        {uploading ? (
          <div className="inline-loading">
            <Spinner size={14} /> 正在上传并提取文本...
          </div>
        ) : null}

        {documents.length === 0 ? (
          <EmptyState
            icon={<FileText size={24} />}
            title="还没有材料"
            description="把客户给的文档先放进来。需求生成时会把它们当作唯一事实来源。"
          />
        ) : (
          <div className="document-list">
            {documents.map((document) => (
              <div className="document" key={document.id}>
                <div className={cn('document-icon', 'kind-' + document.kind)}>
                  <FileText size={16} />
                </div>
                <div className="document-copy">
                  <strong>{document.originalName}</strong>
                  <span>
                    {bytes(document.size)} · {document.kind} ·{' '}
                    {document.textLength.toLocaleString()} 字符 · {relativeTime(document.createdAt)}
                  </span>
                  {document.textPreview ? (
                    <p>{document.textPreview}</p>
                  ) : (
                    <p className="text-warn">未能提取文本，模型只能看到文件名。</p>
                  )}
                </div>
                <div className="document-actions">
                  <a
                    className="icon-btn"
                    href={downloadUrl(projectId, document.id)}
                    title="下载"
                    aria-label={'下载 ' + document.originalName}
                  >
                    <Download size={14} />
                  </a>
                  {canAct ? (
                    <button
                      className="icon-btn danger"
                      onClick={() => void remove(document.id, document.originalName)}
                      title="删除"
                      aria-label={'删除 ' + document.originalName}
                    >
                      <Trash2 size={14} />
                    </button>
                  ) : null}
                </div>
              </div>
            ))}
          </div>
        )}
      </Panel>
    </div>
  );
}
