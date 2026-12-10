import { useEffect, useState } from 'react';
import { CalendarClock, CalendarOff, CheckCircle2, Pencil, ShieldCheck } from 'lucide-react';
import type { Project } from '../../shared/types';
import { useApp } from '../context/AppContext';
import { api, ApiError } from '../lib/api';
import { cn } from '../lib/format';
import { Badge, Button, Field, Input, Modal, Select, Textarea } from './ui';

interface Props {
  project: Project;
  projectId: string;
  reload: () => Promise<void>;
  notify: (message: string, tone?: 'success' | 'error' | 'info') => void;
}

function statusText(project: Project): string {
  if (project.maintenanceMode === 'long_term') return '长期维护';
  if (!project.maintenanceEndDate) return '未设置结束日期';
  if (project.maintenanceStatus === 'expired') {
    return '已于 ' + project.maintenanceEndDate + ' 结束';
  }
  if (project.maintenanceDaysLeft === 0) return '今天结束';
  if (project.maintenanceDaysLeft !== null) return '剩余 ' + project.maintenanceDaysLeft + ' 天';
  return '维护至 ' + project.maintenanceEndDate;
}

export function OpsMaintenancePanel({ project, projectId, reload, notify }: Props) {
  const { role } = useApp();
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<'long_term' | 'until'>(project.maintenanceMode);
  const [endDate, setEndDate] = useState(project.maintenanceEndDate ?? '');
  const [note, setNote] = useState(project.maintenanceNote);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setMode(project.maintenanceMode);
    setEndDate(project.maintenanceEndDate ?? '');
    setNote(project.maintenanceNote);
  }, [project.maintenanceMode, project.maintenanceEndDate, project.maintenanceNote]);

  const canEdit = role === 'admin' || role === 'pm' || role === 'runner';
  const expired = project.maintenanceStatus === 'expired';

  const save = async () => {
    if (mode === 'until' && !endDate) {
      notify('请选择维护结束日期', 'error');
      return;
    }
    setSaving(true);
    try {
      await api('/projects/' + projectId + '/maintenance', {
        method: 'PATCH',
        body: { mode, endDate: mode === 'until' ? endDate : null, note },
      });
      notify(mode === 'long_term' ? '已设为长期维护' : '维护周期已更新', 'success');
      setOpen(false);
      await reload();
    } catch (caught) {
      notify(caught instanceof ApiError ? caught.message : '保存失败', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className={cn('maintenance-bar', expired && 'maintenance-expired')}>
      <div className="maintenance-icon">
        {expired ? <CalendarOff size={18} /> : project.maintenanceMode === 'long_term' ? <ShieldCheck size={18} /> : <CalendarClock size={18} />}
      </div>
      <div className="maintenance-copy">
        <span className="kicker">MAINTENANCE WINDOW</span>
        <strong>{statusText(project)}</strong>
        <span>
          {project.maintenanceStartDate ? '开始于 ' + project.maintenanceStartDate : '部署验证后开始'}
          {project.maintenanceMode === 'until' && project.maintenanceEndDate ? ' · 截止 ' + project.maintenanceEndDate : ''}
        </span>
        {project.maintenanceNote ? <p>{project.maintenanceNote}</p> : null}
        {expired ? <p className="text-danger">维护周期已结束：新建运维请求、生成计划和自动化会被阻止。可延长周期或归档项目。</p> : null}
      </div>
      <div className="maintenance-actions">
        <Badge tone={expired ? 'danger' : 'success'} dot>{expired ? '已结束' : '维护中'}</Badge>
        <Button size="sm" variant="ghost" disabled={!canEdit} onClick={() => setOpen(true)}>
          <Pencil size={13} /> {expired ? '延长周期' : '调整周期'}
        </Button>
      </div>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="维护周期"
        subtitle="长期项目可以设为长期维护；合同制项目可以设置明确的运维结束日期。"
        width="600px"
        footer={
          <>
            <Button variant="ghost" onClick={() => setOpen(false)}>取消</Button>
            <Button variant="primary" loading={saving} onClick={() => void save()}>保存周期</Button>
          </>
        }
      >
        <div className="form-grid">
          <Field label="维护模式">
            <Select value={mode} onChange={(event) => setMode(event.target.value as 'long_term' | 'until')}>
              <option value="long_term">长期维护</option>
              <option value="until">截止到指定日期</option>
            </Select>
          </Field>
          <Field label="开始日期" hint="首次部署验证时自动记录">
            <Input value={project.maintenanceStartDate ?? '部署验证后自动开始'} disabled />
          </Field>
        </div>
        {mode === 'until' ? (
          <Field label="运维结束日期" hint="到期后停止新建运维请求、计划和自动化">
            <Input type="date" value={endDate} onChange={(event) => setEndDate(event.target.value)} />
          </Field>
        ) : null}
        <Field label="备注">
          <Textarea rows={3} value={note} onChange={(event) => setNote(event.target.value)} placeholder="例如：合同维护到 2027-12-31，每季度复盘一次。" />
        </Field>
        <div className="callout">
          <CheckCircle2 size={15} />
          <p>到期不会删除任何数据；已有任务仍可完成。需要继续维护时，在这里延长周期即可。</p>
        </div>
      </Modal>
    </section>
  );
}
