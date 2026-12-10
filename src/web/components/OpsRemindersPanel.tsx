import { useState } from 'react';
import {
  AlarmClock,
  CalendarDays,
  CheckCircle2,
  Plus,
  ShieldAlert,
  Trash2,
} from 'lucide-react';
import type { ProjectDetail } from '../../shared/types';
import { useApp } from '../context/AppContext';
import { api, ApiError } from '../lib/api';
import { cn, relativeTime } from '../lib/format';
import { Badge, Button, EmptyState, Field, Input, Modal, Panel, Select, Textarea } from '../components/ui';

interface Props {
  detail: ProjectDetail;
  projectId: string;
  reload: () => Promise<void>;
  notify: (message: string, tone?: 'success' | 'error' | 'info') => void;
}

const categories = [
  { value: 'certificate', label: '证书' },
  { value: 'domain', label: '域名' },
  { value: 'credential', label: '密钥/凭据' },
  { value: 'license', label: 'License' },
  { value: 'contract', label: '合同' },
  { value: 'backup', label: '备份' },
  { value: 'other', label: '其他' },
];

function categoryLabel(value: string): string {
  return categories.find((item) => item.value === value)?.label ?? value;
}

function countdownTone(daysLeft: number, done: boolean): string {
  if (done) return 'neutral';
  if (daysLeft < 0) return 'danger';
  if (daysLeft <= 7) return 'danger';
  if (daysLeft <= 30) return 'review';
  return 'success';
}

function countdownText(daysLeft: number, done: boolean): string {
  if (done) return '已完成';
  if (daysLeft < 0) return '已过期 ' + Math.abs(daysLeft) + ' 天';
  if (daysLeft === 0) return '今天到期';
  return '剩余 ' + daysLeft + ' 天';
}

export function OpsRemindersPanel({ detail, projectId, reload, notify }: Props) {
  const { role } = useApp();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({
    title: '',
    category: 'certificate',
    dueDate: '',
    notes: '',
  });

  const canEdit = role === 'admin' || role === 'pm' || role === 'runner';
  const reminders = detail.opsReminders;
  const active = reminders.filter((reminder) => reminder.status === 'active');
  const done = reminders.filter((reminder) => reminder.status === 'done');
  const overdue = active.filter((reminder) => reminder.daysLeft < 0).length;
  const due7 = active.filter((reminder) => reminder.daysLeft >= 0 && reminder.daysLeft <= 7).length;
  const due30 = active.filter((reminder) => reminder.daysLeft > 7 && reminder.daysLeft <= 30).length;

  const create = async () => {
    if (form.title.trim().length < 2 || !form.dueDate) {
      notify('请填写标题和到期日期', 'error');
      return;
    }
    setBusy(true);
    try {
      await api('/projects/' + projectId + '/operations/reminders', {
        method: 'POST',
        body: form,
      });
      notify('到期提醒已创建', 'success');
      setForm({ title: '', category: 'certificate', dueDate: '', notes: '' });
      setOpen(false);
      await reload();
    } catch (caught) {
      notify(caught instanceof ApiError ? caught.message : '创建失败', 'error');
    } finally {
      setBusy(false);
    }
  };

  const toggle = async (reminderId: string, doneValue: boolean) => {
    try {
      await api('/projects/' + projectId + '/operations/reminders/' + reminderId, {
        method: 'PATCH',
        body: { done: doneValue },
      });
      await reload();
    } catch (caught) {
      notify(caught instanceof ApiError ? caught.message : '更新失败', 'error');
    }
  };

  const remove = async (reminderId: string, title: string) => {
    if (!window.confirm('删除到期提醒「' + title + '」？')) return;
    try {
      await api('/projects/' + projectId + '/operations/reminders/' + reminderId, {
        method: 'DELETE',
      });
      notify('到期提醒已删除', 'success');
      await reload();
    } catch (caught) {
      notify(caught instanceof ApiError ? caught.message : '删除失败', 'error');
    }
  };

  return (
    <div className="ops-reminders">
      <div className="ops-assets-intro">
        <div>
          <div className="kicker">COUNTDOWN · CERTIFICATES · DOMAINS · RENEWALS</div>
          <h2>到期倒计时</h2>
          <p>记录证书、域名、密钥、License、合同和备份的到期日。过期或临近时会在运维页醒目提示，也会进入模型上下文。</p>
        </div>
        <div className="ops-assets-actions">
          <Button variant="primary" onClick={() => setOpen(true)} disabled={!canEdit}>
            <Plus size={15} /> 新增倒计时
          </Button>
        </div>
      </div>

      <div className="reminder-summary">
        <div className={cn('reminder-stat', overdue > 0 && 'danger')}>
          <span>已过期</span><strong>{overdue}</strong><small>需要立即处理</small>
        </div>
        <div className={cn('reminder-stat', due7 > 0 && 'warn')}>
          <span>7 天内</span><strong>{due7}</strong><small>本周到期</small>
        </div>
        <div className="reminder-stat">
          <span>30 天内</span><strong>{due30}</strong><small>近期安排</small>
        </div>
        <div className="reminder-stat">
          <span>已完成</span><strong>{done.length}</strong><small>历史记录</small>
        </div>
      </div>

      {overdue > 0 ? (
        <div className="callout callout-danger">
          <ShieldAlert size={16} />
          <p>有 {overdue} 项已经过期。请优先处理证书/域名/密钥，避免服务中断；处理完成后勾选完成。</p>
        </div>
      ) : null}

      <Panel title="未完成" subtitle="按到期日排序，越紧急越靠前。" actions={<Badge tone="neutral">{active.length} 项</Badge>}>
        {active.length === 0 ? (
          <EmptyState
            icon={<AlarmClock size={24} />}
            title="没有待处理的倒计时"
            description="从证书或域名开始，给长期维护的项目加一条提醒。"
            action={canEdit ? <Button variant="primary" size="sm" onClick={() => setOpen(true)}><Plus size={14} /> 新增</Button> : undefined}
          />
        ) : (
          <div className="reminder-list">
            {active.map((reminder) => (
              <article className={cn('reminder-card', reminder.daysLeft < 0 && 'overdue')} key={reminder.id}>
                <div className="reminder-icon"><CalendarDays size={17} /></div>
                <div className="reminder-copy">
                  <div className="reminder-title">
                    <strong>{reminder.title}</strong>
                    <Badge tone={countdownTone(reminder.daysLeft, false)}>{countdownText(reminder.daysLeft, false)}</Badge>
                    <span>{categoryLabel(reminder.category)}</span>
                  </div>
                  <p>到期日 {reminder.dueDate} {reminder.notes ? '· ' + reminder.notes : ''}</p>
                </div>
                <div className="reminder-actions">
                  {canEdit ? (
                    <>
                      <Button size="sm" variant="ghost" onClick={() => void toggle(reminder.id, true)}>
                        <CheckCircle2 size={13} /> 完成
                      </Button>
                      <Button size="sm" variant="quiet" onClick={() => void remove(reminder.id, reminder.title)}>
                        <Trash2 size={13} />
                      </Button>
                    </>
                  ) : null}
                </div>
              </article>
            ))}
          </div>
        )}
      </Panel>

      {done.length > 0 ? (
        <details className="reminder-done">
          <summary>已完成 {done.length} 项</summary>
          {done.map((reminder) => (
            <div className="reminder-done-row" key={reminder.id}>
              <CheckCircle2 size={13} />
              <span>{reminder.title}</span>
              <small>{reminder.dueDate}</small>
              <button className="text-link" onClick={() => void toggle(reminder.id, false)}>重新打开</button>
            </div>
          ))}
        </details>
      ) : null}

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="新增到期倒计时"
        subtitle="用于证书、域名、密钥、License、合同和备份等需要提前处理的运维事项。"
        width="640px"
        footer={
          <>
            <Button variant="ghost" onClick={() => setOpen(false)}>取消</Button>
            <Button variant="primary" loading={busy} onClick={() => void create()}>保存倒计时</Button>
          </>
        }
      >
        <div className="form-grid">
          <Field label="事项">
            <Input value={form.title} onChange={(event) => setForm((current) => ({ ...current, title: event.target.value }))} placeholder="例如：生产 TLS 证书到期" />
          </Field>
          <Field label="分类">
            <Select value={form.category} onChange={(event) => setForm((current) => ({ ...current, category: event.target.value }))}>
              {categories.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
            </Select>
          </Field>
        </div>
        <Field label="到期日期">
          <Input type="date" value={form.dueDate} onChange={(event) => setForm((current) => ({ ...current, dueDate: event.target.value }))} />
        </Field>
        <Field label="备注">
          <Textarea rows={3} value={form.notes} onChange={(event) => setForm((current) => ({ ...current, notes: event.target.value }))} placeholder="轮换负责人、操作手册链接、续费账号..." />
        </Field>
      </Modal>
    </div>
  );
}
