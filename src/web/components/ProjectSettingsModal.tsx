import { useEffect, useState } from 'react';
import type { Project } from '../../shared/types';
import { useApp } from '../context/AppContext';
import { api, ApiError } from '../lib/api';
import { Button, Field, Input, Modal, Textarea } from './ui';

export function ProjectSettingsModal({
  open,
  project,
  onClose,
  onSaved,
}: {
  open: boolean;
  project: Project;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const { notify } = useApp();
  const [form, setForm] = useState({
    name: project.name,
    client: project.client,
    description: project.description,
    techStack: project.techStack,
    testCommand: project.testCommand,
    deployCommand: project.deployCommand,
    deployUrl: project.deployUrl,
    healthUrl: project.healthUrl,
    previewCommand: project.previewCommand,
    previewPort: project.previewPort === null ? '' : String(project.previewPort),
  });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setForm({
      name: project.name,
      client: project.client,
      description: project.description,
      techStack: project.techStack,
      testCommand: project.testCommand,
      deployCommand: project.deployCommand,
      deployUrl: project.deployUrl,
      healthUrl: project.healthUrl,
      previewCommand: project.previewCommand,
      previewPort: project.previewPort === null ? '' : String(project.previewPort),
    });
  }, [project.id, project.name, project.client, project.description, project.techStack, project.testCommand, project.deployCommand, project.deployUrl, project.healthUrl]);

  const update = (key: keyof typeof form, value: string) => {
    setForm((current) => ({ ...current, [key]: value }));
  };

  const save = async () => {
    if (form.name.trim().length < 2) {
      notify('项目名至少 2 个字符', 'error');
      return;
    }
    setSaving(true);
    try {
      await api('/projects/' + project.id, {
        method: 'PATCH',
        body: {
          ...form,
          previewPort: form.previewPort.trim() ? Number(form.previewPort) : null,
        },
      });
      notify('项目设置已保存', 'success');
      await onSaved();
      onClose();
    } catch (caught) {
      notify(caught instanceof ApiError ? caught.message : '保存失败', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="项目设置"
      subtitle="技术栈、测试命令、部署与健康检查都会影响后续流程。"
      width="720px"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>取消</Button>
          <Button variant="primary" loading={saving} onClick={() => void save()}>保存设置</Button>
        </>
      }
    >
      <div className="form-grid">
        <Field label="项目名">
          <Input value={form.name} onChange={(event) => update('name', event.target.value)} />
        </Field>
        <Field label="客户 / 业务方">
          <Input value={form.client} onChange={(event) => update('client', event.target.value)} />
        </Field>
      </div>
      <Field label="项目描述">
        <Textarea rows={3} value={form.description} onChange={(event) => update('description', event.target.value)} />
      </Field>
      <div className="form-grid">
        <Field label="技术栈">
          <Input value={form.techStack} onChange={(event) => update('techStack', event.target.value)} />
        </Field>
        <Field label="测试命令">
          <Input value={form.testCommand} onChange={(event) => update('testCommand', event.target.value)} />
        </Field>
      </div>
      <div className="form-grid">
        <Field label="部署命令" hint="留空时部署记录为手动">
          <Input value={form.deployCommand} onChange={(event) => update('deployCommand', event.target.value)} />
        </Field>
        <Field label="健康检查 URL" hint="部署验证会请求它">
          <Input value={form.healthUrl} onChange={(event) => update('healthUrl', event.target.value)} />
        </Field>
      </div>
      <Field label="部署地址">
        <Input value={form.deployUrl} onChange={(event) => update('deployUrl', event.target.value)} />
      </Field>
      <div className="form-grid">
        <Field label="预览命令" hint="在开发页「预览」面板里执行，例如 npm run dev">
          <Input
            value={form.previewCommand}
            onChange={(event) => update('previewCommand', event.target.value)}
            placeholder="npm run dev"
          />
        </Field>
        <Field label="预览端口" hint="命令实际监听的端口，例如 5173">
          <Input
            value={form.previewPort}
            onChange={(event) => update('previewPort', event.target.value)}
            inputMode="numeric"
            placeholder="5173"
          />
        </Field>
      </div>
    </Modal>
  );
}
