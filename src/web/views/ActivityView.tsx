import { Activity, Bot, UserRound } from 'lucide-react';
import type { ProjectDetail } from '../../shared/types';
import { formatDate, relativeTime } from '../lib/format';
import { Badge, EmptyState, Panel } from '../components/ui';

export function ActivityView({ detail }: { detail: ProjectDetail }) {
  return (
    <div className="stage-view">
      <div className="stage-banner">
        <div className="stage-banner-main">
          <span className="stage-number tone-bg-neutral"><Activity size={18} /></span>
          <div>
            <div className="kicker">AUDIT TRAIL · EVERY DECISION LEAVES A TRACE</div>
            <h2>活动记录</h2>
            <p>模型任务、人工审核、材料上传、阶段迁移都在这里按时间排列。</p>
          </div>
        </div>
        <div className="stage-banner-status">
          <Badge tone="neutral">{detail.events.length} 条记录</Badge>
        </div>
      </div>

      <Panel title="时间线" subtitle="只追加，不覆盖。">
        {detail.events.length === 0 ? (
          <EmptyState icon={<Activity size={24} />} title="还没有活动" description="创建项目之后，所有动作会出现在这里。" />
        ) : (
          <div className="timeline">
            {detail.events.map((event) => (
              <div className="timeline-item" key={event.id}>
                <span className="timeline-dot">{event.actorRole === 'system' ? <Bot size={12} /> : <UserRound size={12} />}</span>
                <div className="timeline-body">
                  <div className="timeline-head">
                    <strong>{event.summary}</strong>
                    <span>{relativeTime(event.createdAt)}</span>
                  </div>
                  <div className="timeline-meta">
                    <code>{event.type}</code>
                    <span>{event.actorRole}</span>
                    <span>{formatDate(event.createdAt)}</span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </Panel>
    </div>
  );
}
