import { useEffect, useState } from 'react';
import { AlertTriangle, Trash2 } from 'lucide-react';
import type { Project } from '../../shared/types';
import { useApp } from '../context/AppContext';
import { api, ApiError } from '../lib/api';
import { Button, Field, Input, Modal } from './ui';

export function DeleteProjectModal({
  open,
  project,
  onClose,
  onDeleted,
}: {
  open: boolean;
  project: Project;
  onClose: () => void;
  onDeleted: () => void;
}) {
  const { notify } = useApp();
  const [confirmText, setConfirmText] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (open) {
      setConfirmText('');
      setError('');
    }
  }, [open, project.id]);

  const confirmed = confirmText.trim() === project.name;

  const remove = async () => {
    if (!confirmed) {
      setError('请输入完整项目名以确认删除。');
      return;
    }
    setDeleting(true);
    setError('');
    try {
      const result = await api<{ filesDeleted: boolean }>('/projects/' + project.id, {
        method: 'DELETE',
      });
      notify(
        result.filesDeleted ? '项目及其工作区已删除' : '项目记录已删除，但部分工作区文件未能清理',
        result.filesDeleted ? 'success' : 'info',
      );
      onDeleted();
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : '删除失败');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="删除项目"
      subtitle="这是不可恢复的操作。只有超级管理员可以执行。"
      width="620px"
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={deleting}>取消</Button>
          <Button variant="danger" loading={deleting} disabled={!confirmed} onClick={() => void remove()}>
            <Trash2 size={15} /> 永久删除
          </Button>
        </>
      }
    >
      <div className="delete-warning">
        <AlertTriangle size={22} />
        <div>
          <strong>将永久删除「{project.name}」</strong>
          <p>数据库记录、客户材料、代码工作区、产物、测试/部署/运维记录都会被删除。已沉淀到经验库的条目会保留。删除后无法恢复。</p>
        </div>
      </div>
      <div className="delete-facts">
        <span>工作区</span>
        <code>{project.workspacePath}</code>
      </div>
      <p className="form-note">
        如果项目还有模型任务、测试或部署正在执行，系统会拒绝删除。请等待任务结束后再试。
      </p>
      <Field label={'输入项目名「' + project.name + '」以确认'}>
        <Input
          autoFocus
          value={confirmText}
          onChange={(event) => setConfirmText(event.target.value)}
          placeholder={project.name}
        />
      </Field>
      {error ? <p className="form-error">{error}</p> : null}
    </Modal>
  );
}
