import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api, ApiError } from '../lib/api';
import { useApp } from '../context/AppContext';
import { Button, Field, Input, Modal, Textarea } from './ui';
import type { Project } from '../../shared/types';

const initial = {
  name: '',
  client: '',
  description: '',
  techStack: '',
  testCommand: 'npm test',
  deployCommand: '',
  deployUrl: '',
  healthUrl: '',
};

export function NewProjectModal() {
  const { newProjectOpen, closeNewProject, notify } = useApp();
  const [form, setForm] = useState(initial);
  const [busy, setBusy] = useState(false);
  const navigate = useNavigate();

  const update = (key: keyof typeof initial, value: string) => {
    setForm((current) => ({ ...current, [key]: value }));
  };

  const submit = async () => {
    if (form.name.trim().length < 2) {
      notify('项目名至少 2 个字符', 'error');
      return;
    }
    setBusy(true);
    try {
      const project = await api<Project>('/projects', { method: 'POST', body: form });
      notify('项目已创建', 'success');
      setForm(initial);
      closeNewProject();
      navigate('/projects/' + project.id);
    } catch (caught) {
      notify(caught instanceof ApiError ? caught.message : '创建失败', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={newProjectOpen}
      onClose={closeNewProject}
      title="新建工作区"
      subtitle="一个项目一个工作区。需求、代码、测试、部署和运维都在这里闭环。"
      width="720px"
      footer={
        <>
          <Button variant="ghost" onClick={closeNewProject}>取消</Button>
          <Button variant="primary" loading={busy} onClick={() => void submit()}>创建并进入</Button>
        </>
      }
    >
      <div className="form-grid">
        <Field label="项目名" hint="对内对外都使用这个名字">
          <Input
            autoFocus
            value={form.name}
            onChange={(event) => update('name', event.target.value)}
            placeholder="例如：客户服务门户"
          />
        </Field>
        <Field label="客户 / 业务方">
          <Input
            value={form.client}
            onChange={(event) => update('client', event.target.value)}
            placeholder="例如：Acme 客服中心"
          />
        </Field>
      </div>
      <Field label="项目描述" hint="一两句话说明要解决什么问题">
        <Textarea
          rows={3}
          value={form.description}
          onChange={(event) => update('description', event.target.value)}
          placeholder="为客服团队提供一个可提交、查询、流转客户问题的轻量门户。"
        />
      </Field>
      <div className="form-grid">
        <Field label="技术栈">
          <Input
            value={form.techStack}
            onChange={(event) => update('techStack', event.target.value)}
            placeholder="TypeScript, Node.js, React"
          />
        </Field>
        <Field label="测试命令">
          <Input
            value={form.testCommand}
            onChange={(event) => update('testCommand', event.target.value)}
            placeholder="npm test"
          />
        </Field>
      </div>
      <div className="form-grid">
        <Field label="部署命令" hint="留空则先记录手动部署">
          <Input
            value={form.deployCommand}
            onChange={(event) => update('deployCommand', event.target.value)}
            placeholder="例如：npm run deploy"
          />
        </Field>
        <Field label="健康检查 URL">
          <Input
            value={form.healthUrl}
            onChange={(event) => update('healthUrl', event.target.value)}
            placeholder="https://example.com/health"
          />
        </Field>
      </div>
      <Field label="部署地址">
        <Input
          value={form.deployUrl}
          onChange={(event) => update('deployUrl', event.target.value)}
          placeholder="https://example.com"
        />
      </Field>
      <p className="form-note">
        创建后可在「项目模型」中覆盖全局模型路由。超级管理员拥有全部阶段的处理权限。
      </p>
    </Modal>
  );
}
