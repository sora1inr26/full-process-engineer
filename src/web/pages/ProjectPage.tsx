import { useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  Archive,
  CheckCircle2,
  ExternalLink,
  BookOpen,
  FolderOpen,
  GitBranch,
  History,
  MessageSquare,
  MoreHorizontal,
  Settings2,
  SlidersHorizontal,
  Trash2,
} from 'lucide-react';
import type { ProjectDetail, Stage } from '../../shared/types';
import { STAGES, STAGE_META } from '../../shared/constants';
import { useApp } from '../context/AppContext';
import { useApi } from '../lib/useApi';
import { api, ApiError } from '../lib/api';
import { cn, phaseMeta, relativeTime, vscodeUri } from '../lib/format';
import { Badge, Button, Pipeline, Spinner } from '../components/ui';
import { RequirementsView } from '../views/RequirementsView';
import { DevelopmentView } from '../views/DevelopmentView';
import { TestingView } from '../views/TestingView';
import { DeploymentView } from '../views/DeploymentView';
import { OperationsView } from '../views/OperationsView';
import { ChangesView } from '../views/ChangesView';
import { ModelsView } from '../views/ModelsView';
import { ChatView } from '../views/ChatView';
import { MaterialsView } from '../views/MaterialsView';
import { ActivityView } from '../views/ActivityView';
import { ProjectSettingsModal } from '../components/ProjectSettingsModal';
import { nextStep } from '../lib/nextStep';
import { DeleteProjectModal } from '../components/DeleteProjectModal';

type ExtraTab = 'chat' | 'materials' | 'changes' | 'models' | 'activity';
type Tab = Stage | ExtraTab;

const extraTabs: Array<{ key: ExtraTab; label: string; icon: React.ReactNode }> = [
  { key: 'chat', label: '对话', icon: <MessageSquare size={14} /> },
  { key: 'materials', label: '材料', icon: <FolderOpen size={14} /> },
  { key: 'changes', label: '需求变更', icon: <GitBranch size={14} /> },
  { key: 'models', label: '项目模型', icon: <SlidersHorizontal size={14} /> },
  { key: 'activity', label: '活动记录', icon: <History size={14} /> },
];

export function ProjectPage() {
  const { projectId } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const { notify, role } = useApp();
  const navigate = useNavigate();
  const { data, loading, error, reload } = useApi<ProjectDetail>(
    projectId ? '/projects/' + projectId : null,
    { pollMs: 2600 },
  );
  const [busy, setBusy] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);

  if (loading && !data) {
    return <div className="loading-block"><Spinner size={22} /> 正在打开工作区...</div>;
  }
  if (error && !data) {
    return <div className="error-block">{error}</div>;
  }
  if (!data || !projectId) return null;

  const project = data.project;
  const rawTab = searchParams.get('tab') as Tab | null;
  const activeTab: Tab = rawTab && (STAGES.includes(rawTab as Stage) || rawTab === 'chat' || rawTab === 'materials' || rawTab === 'changes' || rawTab === 'models' || rawTab === 'activity')
    ? rawTab
    : 'requirements';

  const setTab = (tab: Tab) => {
    const next = new URLSearchParams(searchParams);
    next.set('tab', tab);
    setSearchParams(next, { replace: false });
  };

  const action = async (path: string, body?: unknown, message?: string) => {
    setBusy(true);
    try {
      await api(path, { method: 'POST', body });
      notify(message ?? '操作已完成', 'success');
      await reload();
    } catch (caught) {
      notify(caught instanceof ApiError ? caught.message : '操作失败', 'error');
    } finally {
      setBusy(false);
    }
  };

  const completeProject = async () => {
    if (!window.confirm('标记项目完成？完成后仍可生成复盘、查看历史。')) return;
    await action('/projects/' + project.id + '/complete', { note: '从工作台标记完成' }, '项目已完成');
  };

  const archiveProject = async () => {
    if (!window.confirm('归档项目？归档后不会出现在进行中列表。')) return;
    await action('/projects/' + project.id + '/archive', {}, '项目已归档');
  };

  const generateRetro = async () => {
    await action('/projects/' + project.id + '/retro', {}, '经验总结已启动，完成后会进入经验库');
  };

  const stageTone = phaseMeta(project.currentStage, project.stages[project.currentStage].phase);
  const next = nextStep(project);

  return (
    <div className="project-page page-enter">
      <div className="project-breadcrumb">
        <Link to="/"><ArrowLeft size={14} /> 项目总览</Link>
        <span>/</span>
        <span>{project.name}</span>
      </div>

      <header className="project-header">
        <div className="project-heading">
          <div className="project-title-row">
            <h1>{project.name}</h1>
            <Badge tone={stageTone.tone} dot>{stageTone.label}</Badge>
            {project.status !== 'active' ? (
              <Badge tone={project.status === 'completed' ? 'success' : 'neutral'}>
                {project.status === 'completed' ? '已完成' : '已归档'}
              </Badge>
            ) : null}
          </div>
          <p>
            {project.client || '未填写客户'} · {project.techStack || '未指定技术栈'} · 更新于 {relativeTime(project.updatedAt)}
          </p>
        </div>
        <div className="project-head-actions">
          <a className="btn btn-ghost btn-md" href={vscodeUri(project.workspacePath)}>
            <ExternalLink size={15} /> VS Code
          </a>
          <button className="btn btn-ghost btn-md" onClick={() => setTab('models')}>
            <Settings2 size={15} /> 项目模型
          </button>
          <details className="menu">
            <summary className="btn btn-quiet btn-icon" aria-label="更多操作"><MoreHorizontal size={18} /></summary>
            <div className="menu-pop">
              <button onClick={() => setSettingsOpen(true)}><Settings2 size={14} /> 项目设置</button>
              {project.stages.requirements.phase === 'approved' ? (
                <button onClick={() => void generateRetro()}><BookOpen size={14} /> 生成经验总结</button>
              ) : null}
              {project.status === 'active' ? (
                <button onClick={() => void completeProject()}><CheckCircle2 size={14} /> 标记完成</button>
              ) : null}
              {project.status !== 'archived' ? (
                <button onClick={() => void archiveProject()}><Archive size={14} /> 归档项目</button>
              ) : null}
              {role === 'admin' ? (
                <button className="menu-danger" onClick={() => setDeleteOpen(true)}><Trash2 size={14} /> 删除项目</button>
              ) : null}
              <div className="menu-meta">工作区：{project.workspacePath}</div>
            </div>
          </details>
        </div>
      </header>

      <Pipeline project={project} active={STAGES.includes(activeTab as Stage) ? (activeTab as Stage) : project.currentStage} onSelect={(stage) => setTab(stage)} />

      <nav className="project-subnav" aria-label="项目页签">
        {extraTabs.map((tab) => (
          <button
            key={tab.key}
            className={cn('subnav-item', activeTab === tab.key && 'active')}
            onClick={() => setTab(tab.key)}
            aria-current={activeTab === tab.key ? 'page' : undefined}
          >
            {tab.icon} {tab.label}
            {tab.key === 'changes' && data.changeRequests.some((change) => change.status === 'in_review') ? (
              <span className="subnav-dot" />
            ) : null}
          </button>
        ))}
        <span className="subnav-spacer" />
        <span className="subnav-meta">阶段 {stageTone.label}</span>
      </nav>

      {next && next.tab !== activeTab ? (
        <div className="next-step-bar">
          <span className="next-step-kicker">NEXT</span>
          <div className="next-step-copy">
            <strong>{next.title}</strong>
            <span>{next.detail}</span>
          </div>
          <button className="btn btn-primary btn-sm" onClick={() => setTab(next.tab)}>
            前往{STAGE_META[next.tab].label} <ArrowRight size={14} />
          </button>
        </div>
      ) : null}

      <ProjectSettingsModal
        open={settingsOpen}
        project={project}
        onClose={() => setSettingsOpen(false)}
        onSaved={reload}
      />
      <DeleteProjectModal
        open={deleteOpen}
        project={project}
        onClose={() => setDeleteOpen(false)}
        onDeleted={() => navigate('/')}
      />

      <div className="project-content">
        {activeTab === 'chat' ? (
          <ChatView
            projectId={projectId}
            projectName={project.name}
            notify={notify}
            onPromoted={() => setTab('requirements')}
            onOpenMaterials={() => setTab('materials')}
          />
        ) : null}
        {activeTab === 'materials' ? <MaterialsView detail={data} projectId={projectId} reload={reload} notify={notify} /> : null}
        {activeTab === 'requirements' ? <RequirementsView detail={data} reload={reload} notify={notify} projectId={projectId} busy={busy} /> : null}
        {activeTab === 'development' ? <DevelopmentView detail={data} reload={reload} notify={notify} projectId={projectId} busy={busy} /> : null}
        {activeTab === 'testing' ? <TestingView detail={data} reload={reload} notify={notify} projectId={projectId} busy={busy} /> : null}
        {activeTab === 'deployment' ? <DeploymentView detail={data} reload={reload} notify={notify} projectId={projectId} busy={busy} /> : null}
        {activeTab === 'operations' ? <OperationsView detail={data} reload={reload} notify={notify} projectId={projectId} busy={busy} /> : null}
        {activeTab === 'changes' ? <ChangesView detail={data} reload={reload} notify={notify} projectId={projectId} /> : null}
        {activeTab === 'models' ? <ModelsView detail={data} reload={reload} notify={notify} /> : null}
        {activeTab === 'activity' ? <ActivityView detail={data} /> : null}
      </div>
    </div>
  );
}
