import { useState } from 'react';
import {
  Copy,
  Download,
  Eye,
  EyeOff,
  FileKey2,
  FileText,
  KeyRound,
  Pencil,
  Plus,
  ShieldAlert,
  Trash2,
  UploadCloud,
} from 'lucide-react';
import type { OpsAsset, ProjectDetail } from '../../shared/types';
import { useApp } from '../context/AppContext';
import { api, ApiError } from '../lib/api';
import { bytes, cn, formatDate, relativeTime } from '../lib/format';
import {
  Badge,
  Button,
  EmptyState,
  Field,
  Input,
  Modal,
  Panel,
  Select,
  Textarea,
} from '../components/ui';

interface Props {
  detail: ProjectDetail;
  projectId: string;
  reload: () => Promise<void>;
  notify: (message: string, tone?: 'success' | 'error' | 'info') => void;
}

const environments = [
  { value: 'production', label: '生产' },
  { value: 'staging', label: '预发' },
  { value: 'development', label: '开发' },
  { value: 'shared', label: '共享' },
];

const categories = [
  { value: 'general', label: '通用' },
  { value: 'azure', label: 'Azure' },
  { value: 'cloud', label: '云平台' },
  { value: 'credential', label: '凭据' },
  { value: 'endpoint', label: '端点' },
  { value: 'certificate', label: '证书' },
  { value: 'variable', label: '变量' },
  { value: 'runbook', label: '运行手册' },
];

function envLabel(value: string): string {
  return environments.find((item) => item.value === value)?.label ?? value;
}

function categoryLabel(value: string): string {
  return categories.find((item) => item.value === value)?.label ?? value;
}

const configInitial = {
  name: '',
  category: 'azure',
  environment: 'production',
  envName: '',
  value: '',
  isSecret: true,
  notes: '',
};

const documentInitial = {
  name: '',
  category: 'azure',
  environment: 'production',
  isSecret: true,
  notes: '',
};

export function OpsAssetsPanel({ detail, projectId, reload, notify }: Props) {
  const { role } = useApp();
  const [configOpen, setConfigOpen] = useState(false);
  const [documentOpen, setDocumentOpen] = useState(false);
  const [configForm, setConfigForm] = useState(configInitial);
  const [editingConfigId, setEditingConfigId] = useState<string | null>(null);
  const [documentForm, setDocumentForm] = useState(documentInitial);
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [revealed, setRevealed] = useState<{ asset: OpsAsset; value: string; text: string } | null>(null);

  const canEdit = role === 'admin' || role === 'runner';
  const assets = detail.opsAssets;
  const configs = assets.filter((asset) => asset.kind === 'config');
  const documents = assets.filter((asset) => asset.kind === 'document');

  const updateConfig = (key: keyof typeof configInitial, value: string | boolean) => {
    setConfigForm((current) => ({ ...current, [key]: value }));
  };

  const updateDocument = (key: keyof typeof documentInitial, value: string | boolean) => {
    setDocumentForm((current) => ({ ...current, [key]: value }));
  };

  const openCreateConfig = () => {
    setEditingConfigId(null);
    setConfigForm(configInitial);
    setConfigOpen(true);
  };

  const openEditConfig = (asset: OpsAsset) => {
    setEditingConfigId(asset.id);
    setConfigForm({
      name: asset.name,
      category: asset.category,
      environment: asset.environment,
      envName: asset.envName,
      value: '',
      isSecret: asset.isSecret,
      notes: asset.notes,
    });
    setConfigOpen(true);
  };

  const createConfig = async () => {
    if (configForm.name.trim().length < 2) {
      notify('配置名称至少 2 个字符', 'error');
      return;
    }
    setBusy(true);
    try {
      if (editingConfigId) {
        const body: Record<string, unknown> = {
          name: configForm.name,
          category: configForm.category,
          environment: configForm.environment,
          envName: configForm.envName,
          isSecret: configForm.isSecret,
          notes: configForm.notes,
        };
        if (configForm.value) body.value = configForm.value;
        await api('/projects/' + projectId + '/operations/assets/' + editingConfigId, {
          method: 'PATCH',
          body,
        });
        notify('配置项已更新', 'success');
      } else {
        await api('/projects/' + projectId + '/operations/assets/config', {
          method: 'POST',
          body: configForm,
        });
        notify(configForm.isSecret ? '配置项已加密保存' : '配置项已保存', 'success');
      }
      setEditingConfigId(null);
      setConfigForm(configInitial);
      setConfigOpen(false);
      await reload();
    } catch (caught) {
      notify(caught instanceof ApiError ? caught.message : '保存失败', 'error');
    } finally {
      setBusy(false);
    }
  };

  const uploadDocument = async () => {
    if (!file) {
      notify('请选择要上传的运维资料文件', 'error');
      return;
    }
    setBusy(true);
    try {
      const form = new FormData();
      form.append('file', file);
      form.append('name', documentForm.name.trim() || file.name);
      form.append('category', documentForm.category);
      form.append('environment', documentForm.environment);
      form.append('isSecret', String(documentForm.isSecret));
      form.append('notes', documentForm.notes);
      await api('/projects/' + projectId + '/operations/assets/document', {
        method: 'POST',
        formData: form,
      });
      notify(documentForm.isSecret ? '运维文档已加密保存' : '运维文档已上传', 'success');
      setDocumentForm(documentInitial);
      setFile(null);
      setDocumentOpen(false);
      await reload();
    } catch (caught) {
      notify(caught instanceof ApiError ? caught.message : '上传失败', 'error');
    } finally {
      setBusy(false);
    }
  };

  const reveal = async (asset: OpsAsset) => {
    if (revealed?.asset.id === asset.id) {
      setRevealed(null);
      return;
    }
    try {
      const result = await api<{ asset: OpsAsset; value: string; text: string }>(
        '/projects/' + projectId + '/operations/assets/' + asset.id + '/reveal',
      );
      setRevealed(result);
    } catch (caught) {
      notify(caught instanceof ApiError ? caught.message : '无法读取资料', 'error');
    }
  };

  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      notify('已复制到剪贴板', 'success');
    } catch {
      notify('浏览器不允许访问剪贴板，请手动选择复制', 'error');
    }
  };

  const remove = async (asset: OpsAsset) => {
    if (!window.confirm('删除运维资料「' + asset.name + '」？')) return;
    try {
      await api('/projects/' + projectId + '/operations/assets/' + asset.id, { method: 'DELETE' });
      if (revealed?.asset.id === asset.id) setRevealed(null);
      notify('运维资料已删除', 'success');
      await reload();
    } catch (caught) {
      notify(caught instanceof ApiError ? caught.message : '删除失败', 'error');
    }
  };

  return (
    <div className="ops-assets">
      <div className="ops-assets-intro">
        <div>
          <div className="kicker">OPS ASSET VAULT · ENCRYPTED AT REST</div>
          <h2>运维资料与配置项</h2>
          <p>Azure publish settings、服务主体密钥、连接字符串、端点、证书和值班手册都可以集中记录。敏感值加密保存，列表默认脱敏。</p>
        </div>
        <div className="ops-assets-actions">
          <Button variant="ghost" onClick={() => setDocumentOpen(true)} disabled={!canEdit}>
            <UploadCloud size={15} /> 上传文档
          </Button>
          <Button variant="primary" onClick={openCreateConfig} disabled={!canEdit}>
            <Plus size={15} /> 新增配置
          </Button>
        </div>
      </div>

      <div className="ops-vault-note">
        <ShieldAlert size={16} />
        <p>建议：Azure publish settings / 发布配置文件、服务主体 secret、数据库连接字符串都勾选「敏感」。模型默认只能看到名称和环境变量名；需要读取敏感值时必须显式授权，且输出不应回显。</p>
      </div>

      {!canEdit ? <p className="role-hint">当前身份是 {role}，需要切换为 RUN 或超级管理员才能管理运维资料。</p> : null}

      <div className="ops-assets-grid">
        <Panel
          title="配置项"
          subtitle="键值、环境变量、凭据与端点。"
          actions={<Badge tone="neutral">{configs.length} 项</Badge>}
        >
          {configs.length === 0 ? (
            <EmptyState
              icon={<KeyRound size={22} />}
              title="还没有配置项"
              description="例如：AZURE_SUBSCRIPTION_ID、AZURE_RESOURCE_GROUP、AZURE_APP_NAME。"
            />
          ) : (
            <div className="ops-config-list">
              {configs.map((asset) => (
                <article className="ops-config" key={asset.id}>
                  <div className="ops-config-head">
                    <div>
                      <span className="kicker">{asset.category} · {envLabel(asset.environment)}</span>
                      <strong>{asset.name}</strong>
                      {asset.envName ? <code>{asset.envName}</code> : <span className="text-warn small">未设置环境变量名</span>}
                    </div>
                    <div className="ops-config-badges">
                      {asset.isSecret ? <Badge tone="review"><FileKey2 size={11} /> 敏感</Badge> : <Badge tone="neutral">普通</Badge>}
                      <span>{relativeTime(asset.updatedAt)}</span>
                    </div>
                  </div>
                  <p className="ops-config-preview">{asset.valuePreview || '（空值）'}</p>
                  {asset.notes ? <p className="ops-config-notes">{asset.notes}</p> : null}
                  <div className="ops-config-actions">
                    {asset.isSecret || asset.kind === 'config' ? (
                      <Button size="sm" variant="ghost" onClick={() => void reveal(asset)}>
                        {revealed?.asset.id === asset.id ? <EyeOff size={13} /> : <Eye size={13} />}
                        {revealed?.asset.id === asset.id ? '隐藏' : '查看'}
                      </Button>
                    ) : null}
                    {canEdit ? (
                      <Button size="sm" variant="quiet" onClick={() => openEditConfig(asset)}>
                        <Pencil size={13} /> 编辑
                      </Button>
                    ) : null}
                    {canEdit ? (
                      <Button size="sm" variant="quiet" onClick={() => void remove(asset)}>
                        <Trash2 size={13} /> 删除
                      </Button>
                    ) : null}
                  </div>
                  {revealed?.asset.id === asset.id ? (
                    <div className="ops-reveal">
                      <pre>{revealed.value || '（空值）'}</pre>
                      <Button size="sm" variant="ghost" onClick={() => void copy(revealed.value)}>
                        <Copy size={13} /> 复制
                      </Button>
                    </div>
                  ) : null}
                </article>
              ))}
            </div>
          )}
        </Panel>

        <Panel
          title="文档"
          subtitle="发布配置、证书、运行手册、供应商说明。"
          actions={<Badge tone="neutral">{documents.length} 份</Badge>}
        >
          {documents.length === 0 ? (
            <EmptyState
              icon={<FileText size={22} />}
              title="还没有运维文档"
              description="Azure publish settings 可以直接作为敏感 XML 文档上传。"
            />
          ) : (
            <div className="ops-document-list">
              {documents.map((asset) => (
                <article className="ops-document" key={asset.id}>
                  <div className="ops-document-icon"><FileText size={17} /></div>
                  <div className="ops-document-copy">
                    <div className="ops-document-title">
                      <strong>{asset.name}</strong>
                      {asset.isSecret ? <Badge tone="review">敏感</Badge> : <Badge tone="neutral">普通</Badge>}
                    </div>
                    <span>{asset.originalName} · {bytes(asset.size)} · {categoryLabel(asset.category)} · {envLabel(asset.environment)}</span>
                    {asset.valuePreview ? <p>{asset.valuePreview}</p> : null}
                    {asset.notes ? <p className="ops-config-notes">{asset.notes}</p> : null}
                  </div>
                  <div className="ops-document-actions">
                    {asset.isSecret ? (
                      <Button size="sm" variant="ghost" onClick={() => void reveal(asset)}>
                        {revealed?.asset.id === asset.id ? <EyeOff size={13} /> : <Eye size={13} />}
                      </Button>
                    ) : null}
                    <a className="icon-btn" href={'/api/projects/' + projectId + '/operations/assets/' + asset.id + '/download'} title="下载">
                      <Download size={14} />
                    </a>
                    {canEdit ? (
                      <button className="icon-btn danger" onClick={() => void remove(asset)} title="删除"><Trash2 size={14} /></button>
                    ) : null}
                  </div>
                  {revealed?.asset.id === asset.id ? (
                    <div className="ops-reveal ops-reveal-doc">
                      <pre>{revealed.text || '（二进制文档，请下载查看）'}</pre>
                      {revealed.text ? <Button size="sm" variant="ghost" onClick={() => void copy(revealed.text)}><Copy size={13} /> 复制文本</Button> : null}
                    </div>
                  ) : null}
                </article>
              ))}
            </div>
          )}
        </Panel>
      </div>

      <Modal
        open={configOpen}
        onClose={() => setConfigOpen(false)}
        title={editingConfigId ? '编辑配置项' : '新增配置项'}
        subtitle={editingConfigId ? '留空值表示保持原值不变；敏感值会加密保存。' : '敏感值会加密保存，列表和模型上下文默认脱敏。'}
        width="680px"
        footer={
          <>
            <Button variant="ghost" onClick={() => setConfigOpen(false)}>取消</Button>
            <Button variant="primary" loading={busy} onClick={() => void createConfig()}>{editingConfigId ? '保存修改' : '保存配置'}</Button>
          </>
        }
      >
        <div className="form-grid">
          <Field label="名称" hint="例如 Azure 生产订阅">
            <Input value={configForm.name} onChange={(event) => updateConfig('name', event.target.value)} placeholder="Azure 生产订阅" />
          </Field>
          <Field label="环境变量名" hint="自动化执行时注入；例如 AZURE_SUBSCRIPTION_ID">
            <Input value={configForm.envName} onChange={(event) => updateConfig('envName', event.target.value)} placeholder="AZURE_SUBSCRIPTION_ID" />
          </Field>
        </div>
        <div className="form-grid">
          <Field label="分类">
            <Select value={configForm.category} onChange={(event) => updateConfig('category', event.target.value)}>
              {categories.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
            </Select>
          </Field>
          <Field label="环境">
            <Select value={configForm.environment} onChange={(event) => updateConfig('environment', event.target.value)}>
              {environments.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
            </Select>
          </Field>
        </div>
        <Field label="值" hint={editingConfigId ? '留空表示保持原值不变' : 'Azure 连接字符串、secret、应用名等；敏感值不会出现在列表里'}>
          <Textarea rows={4} value={configForm.value} onChange={(event) => updateConfig('value', event.target.value)} placeholder={editingConfigId ? '留空保持原值' : '只在本机加密保存'} />
        </Field>
        <label className="checkbox-row">
          <input type="checkbox" checked={configForm.isSecret} onChange={(event) => updateConfig('isSecret', event.target.checked)} />
          敏感值（加密保存，模型默认不可见）
        </label>
        <Field label="备注">
          <Textarea rows={2} value={configForm.notes} onChange={(event) => updateConfig('notes', event.target.value)} placeholder="用途、负责人、轮换说明..." />
        </Field>
      </Modal>

      <Modal
        open={documentOpen}
        onClose={() => setDocumentOpen(false)}
        title="上传运维资料"
        subtitle="publish settings、证书、供应商文档、运行手册。"
        width="680px"
        footer={
          <>
            <Button variant="ghost" onClick={() => setDocumentOpen(false)}>取消</Button>
            <Button variant="primary" loading={busy} onClick={() => void uploadDocument()}>上传资料</Button>
          </>
        }
      >
        <Field label="文件" hint="单文件不超过 5 MB">
          <input
            className="input"
            type="file"
            onChange={(event) => {
              const selected = event.target.files?.[0] ?? null;
              setFile(selected);
              if (selected && !documentForm.name) updateDocument('name', selected.name);
            }}
          />
        </Field>
        <div className="form-grid">
          <Field label="显示名称">
            <Input value={documentForm.name} onChange={(event) => updateDocument('name', event.target.value)} placeholder="Azure 生产 publish settings" />
          </Field>
          <Field label="分类">
            <Select value={documentForm.category} onChange={(event) => updateDocument('category', event.target.value)}>
              {categories.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
            </Select>
          </Field>
        </div>
        <div className="form-grid">
          <Field label="环境">
            <Select value={documentForm.environment} onChange={(event) => updateDocument('environment', event.target.value)}>
              {environments.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
            </Select>
          </Field>
          <Field label="备注">
            <Input value={documentForm.notes} onChange={(event) => updateDocument('notes', event.target.value)} placeholder="用途或轮换说明" />
          </Field>
        </div>
        <label className="checkbox-row">
          <input type="checkbox" checked={documentForm.isSecret} onChange={(event) => updateDocument('isSecret', event.target.checked)} />
          敏感文档（加密保存，模型默认不可见）
        </label>
      </Modal>
    </div>
  );
}
