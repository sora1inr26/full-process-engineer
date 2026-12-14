import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BookOpen,
  Boxes,
  Bug,
  ChevronDown,
  ChevronUp,
  ClipboardList,
  Clock3,
  Compass,
  Plus,
  Sparkles,
  Workflow,
} from 'lucide-react';
import type { Dashboard, ProjectSummary, Stage } from '../../shared/types';
import { STAGES, STAGE_META } from '../../shared/constants';
import { useApp } from '../context/AppContext';
import { useApi } from '../lib/useApi';
import { cn, phaseMeta, relativeTime } from '../lib/format';
import { Badge, Button, EmptyState, Spinner } from '../components/ui';

function completedStages(project: ProjectSummary['project']): number {
  return STAGES.filter((stage: Stage) => {
    const phase = project.stages[stage].phase;
    return phase === 'approved' || phase === 'done';
  }).length;
}

function Stat({ label, value, detail, icon, tone }: {
  label: string;
  value: number;
  detail: string;
  icon: React.ReactNode;
  tone: string;
}) {
  return (
    <div className={cn('workspace-stat', 'workspace-stat-' + tone)}>
      <div className="workspace-stat-icon">{icon}</div>
      <div>
        <span>{label}</span>
        <strong>{value}</strong>
        <small>{detail}</small>
      </div>
    </div>
  );
}

export function DashboardPage() {
  const { openNewProject } = useApp();
  const { data, loading, error } = useApi<Dashboard>('/dashboard', { pollMs: 8000 });
  const [showAllEvents, setShowAllEvents] = useState(false);

  if (loading && !data) {
    return <div className="loading-block"><Spinner size={22} /> 正在读取工作台...</div>;
  }
  if (error && !data) {
    return <div className="error-block">{error}</div>;
  }
  if (!data) return null;

  const stats = data.stats;
  const projects = data.projects;
  const visibleEvents = showAllEvents ? data.recentEvents : data.recentEvents.slice(0, 2);

  return (
    <div className="dashboard page-enter">
      <header className="workspace-header">
        <div>
          <div className="eyebrow">PROJECTS / WORKSPACE</div>
          <h1>项目总览</h1>
          <p>所有工作区、当前门禁和最近活动。模型执行，人做判断。</p>
        </div>
        <div className="workspace-header-actions">
          <Link to="/guide" className="btn btn-ghost btn-md"><Compass size={15} /> 使用指南</Link>
          <Button variant="primary" size="md" onClick={openNewProject}><Plus size={16} /> 新建工作区</Button>
        </div>
      </header>

      <section className="workspace-stats">
        <Stat label="进行中" value={stats.activeProjects} detail="个活跃工作区" icon={<Boxes size={17} />} tone="lime" />
        <Stat label="等待审核" value={stats.awaitingReview} detail="个门禁需要判断" icon={<Clock3 size={17} />} tone="amber" />
        <Stat label="未关闭缺陷" value={stats.openDefects} detail="条测试反馈" icon={<Bug size={17} />} tone="red" />
        <Stat label="经验沉淀" value={stats.lessons} detail="条跨项目知识" icon={<BookOpen size={17} />} tone="blue" />
      </section>

      <div className="workspace-layout">
        <section className="surface workspace-main">
          <header className="surface-head">
            <div>
              <div className="eyebrow">ACTIVE WORKSPACES</div>
              <h2>项目工作区</h2>
            </div>
            <span className="surface-meta">{projects.length} 个总项目</span>
          </header>

          {projects.length === 0 ? (
            <EmptyState
              icon={<Workflow size={24} />}
              title="从第一份客户材料开始"
              description="新建一个工作区，上传需求文档，让 M1/M2 生成第一版需求基线。"
              action={<Button variant="primary" onClick={openNewProject}><Plus size={16} /> 新建工作区</Button>}
            />
          ) : (
            <div className="project-table" role="list" aria-label="项目工作区">
              <div className="project-table-head" aria-hidden="true">
                <span>工作区</span>
                <span>当前阶段</span>
                <span>进度</span>
                <span>材料</span>
                <span>缺陷</span>
                <span>更新</span>
                <span />
              </div>
              {projects.map(({ project, documentCount, openDefects, latestRun }) => {
                const phase = phaseMeta(project.currentStage, project.stages[project.currentStage].phase);
                const done = completedStages(project);
                return (
                  <Link to={'/projects/' + project.id} className="project-table-row" key={project.id} role="listitem">
                    <div className="project-table-title">
                      <strong>{project.name}</strong>
                      <span>{project.client || '未填写客户'} · {project.techStack || '未指定技术栈'}</span>
                      <p>{project.description || '还没有项目描述。'}</p>
                      {latestRun?.status === 'running' ? (
                        <small className="project-running"><Spinner size={11} /> {latestRun.step}</small>
                      ) : null}
                    </div>
                    <div><Badge tone={phase.tone} dot>{phase.label}</Badge></div>
                    <div className="project-progress" role="img" aria-label={done + '/5 阶段完成'}>
                      {STAGES.map((stage: Stage) => (
                        <span
                          key={stage}
                          className={cn(
                            'project-progress-segment',
                            project.stages[stage].phase === 'approved' || project.stages[stage].phase === 'done'
                              ? 'done'
                              : stage === project.currentStage
                                ? 'current'
                                : '',
                          )}
                        />
                      ))}
                      <em>{done}/5</em>
                    </div>
                    <div className="project-table-number"><ClipboardList size={14} /> {documentCount}</div>
                    <div className={cn('project-table-number', openDefects > 0 && 'text-danger')}><Bug size={14} /> {openDefects}</div>
                    <div className="project-table-date">{relativeTime(project.updatedAt)}</div>
                    <ArrowRight size={15} className="project-table-arrow" />
                  </Link>
                );
              })}
            </div>
          )}

          <div className="workspace-pipeline">
            <div className="workspace-pipeline-head">
              <div>
                <div className="eyebrow">PIPELINE DISTRIBUTION</div>
                <h2>流程分布</h2>
              </div>
              <span>按当前阶段</span>
            </div>
            <div className="pipeline-board">
              {STAGES.map((stage: Stage, index: number) => {
                const stageProjects = projects.filter((item) => item.project.currentStage === stage);
                const meta = STAGE_META[stage];
                return (
                  <div className={cn('pipeline-board-stage', stageProjects.length > 0 && 'has-projects')} key={stage}>
                    <div className="pipeline-board-top">
                      <span>{String(index + 1).padStart(2, '0')}</span>
                      <strong>{meta.label}</strong>
                      <em>{stageProjects.length}</em>
                    </div>
                    <p>{stageProjects.length > 0 ? stageProjects.map((item) => item.project.name).join(' · ') : '暂无项目'}</p>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        <aside className="workspace-rail">
          <section className="surface rail-panel">
            <header className="surface-head compact">
              <div>
                <div className="eyebrow">LESSONS</div>
                <h2>经验复利</h2>
              </div>
              <Link to="/knowledge" className="text-link">全部 <ArrowRight size={13} /></Link>
            </header>
            <div className="lesson-mini-list">
              {data.recentLessons.map((lesson) => (
                <Link to="/knowledge" className="lesson-mini" key={lesson.id}>
                  <strong>{lesson.title}</strong>
                  <p>{lesson.summary}</p>
                  <div>{lesson.tags.slice(0, 3).map((tag) => <span key={tag}>{tag}</span>)}</div>
                </Link>
              ))}
              {data.recentLessons.length === 0 ? (
                <div className="side-empty">
                  <Sparkles size={16} />
                  <p>完成复盘后，经验会进入这里，并被新项目需求生成引用。</p>
                </div>
              ) : null}
            </div>
          </section>

          <section className="surface rail-panel">
            <header className="surface-head compact">
              <h2>最近动态</h2>
              <button className="text-link activity-toggle" onClick={() => setShowAllEvents((value) => !value)}>
                {showAllEvents ? <>收起 <ChevronUp size={12} /></> : <>全部 {data.recentEvents.length} 条 <ChevronDown size={12} /></>}
              </button>
            </header>
            <div className={cn('activity-list', showAllEvents && 'is-expanded')}>
              {visibleEvents.map((event) => (
                <div className="activity-item" key={event.id}>
                  <span className={cn('activity-dot', event.actorRole === 'system' ? 'dot-system' : 'dot-human')} />
                  <div>
                    <p title={event.summary}>{event.summary}</p>
                    <span>{relativeTime(event.createdAt)} · {event.actorRole}</span>
                  </div>
                </div>
              ))}
              {data.recentEvents.length === 0 ? <p className="muted small">暂无动态。</p> : null}
            </div>
          </section>
        </aside>
      </div>
    </div>
  );
}
