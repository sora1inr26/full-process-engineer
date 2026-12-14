import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import {
  Activity,
  BookOpen,
  Boxes,
  ChevronDown,
  ChevronRight,
  Compass,
  CircleDot,
  ExternalLink,
  Menu,
  Plus,
  Search,
  Settings,
  Shield,
  X,
} from 'lucide-react';
import { ROLES, ROLE_META } from '../../shared/constants';
import type { Role } from '../../shared/types';
import { useApp } from '../context/AppContext';
import { useApi } from '../lib/useApi';
import { cn, phaseMeta, relativeTime } from '../lib/format';
import type { ProjectSummary } from '../../shared/types';
import { Spinner } from './ui';
import { NewProjectModal } from './NewProjectModal';
import { CommandPalette } from './CommandPalette';

export function Shell() {
  const { role, setRole, bootstrap, openNewProject } = useApp();
  const [menuOpen, setMenuOpen] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);
  const location = useLocation();
  const { data, loading } = useApi<{ projects: ProjectSummary[] }>('/projects', { pollMs: 10_000 });
  const isDesktop = document.documentElement.dataset.runtime === 'desktop';
  const pageRef = useRef<HTMLElement>(null);
  const lastPath = useRef<string | null>(null);

  useEffect(() => {
    setMenuOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    pageRef.current?.scrollTo({ top: 0, left: 0, behavior: 'auto' });
    // The first render keeps the document's own tab order, so the skip link is reachable.
    // Later route changes move focus into the content region.
    const changed = lastPath.current !== null && lastPath.current !== location.pathname;
    lastPath.current = location.pathname;
    if (changed) pageRef.current?.focus({ preventScroll: true });
  }, [location.pathname]);

  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setCommandOpen((value) => !value);
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, []);

  const projects = data?.projects ?? [];
  const active = projects.filter((item) => item.project.status === 'active');
  const other = projects.filter((item) => item.project.status !== 'active');

  useEffect(() => {
    const routeProject = projects.find((item) => location.pathname === '/projects/' + item.project.id);
    const routeLabel = location.pathname === '/'
      ? '项目总览'
      : location.pathname === '/knowledge'
        ? '经验库'
        : location.pathname === '/guide'
          ? '使用指南'
          : location.pathname === '/settings'
            ? '全局设置'
            : routeProject?.project.name;
    document.title = routeLabel ? routeLabel + ' · FPE' : 'FPE · 全流程工程工作台';
  }, [location.pathname, projects]);

  return (
    <div className="app-shell">
      <a className="skip-link" href="#main-content">跳到主内容</a>
      <aside className={cn('sidebar', menuOpen && 'sidebar-open')}>
        <div className="brand">
          <Link to="/" className="brand-mark" aria-label="FPE home">
            <span>F</span>
            <span>P</span>
            <span>E</span>
          </Link>
          <div className="brand-copy">
            <strong>FPE</strong>
            <span>Full Process Engineer</span>
          </div>
          <button className="mobile-close" onClick={() => setMenuOpen(false)} aria-label="关闭菜单">
            <X size={18} />
          </button>
        </div>

        <button className="new-project" onClick={openNewProject}>
          <Plus size={16} />
          新建工作区
        </button>

        <nav className="nav">
          <NavLink to="/" end className={({ isActive }) => cn('nav-link', isActive && 'active')}>
            <Boxes size={16} />
            项目总览
          </NavLink>
          <NavLink to="/knowledge" className={({ isActive }) => cn('nav-link', isActive && 'active')}>
            <BookOpen size={16} />
            经验库
          </NavLink>
          <NavLink to="/guide" className={({ isActive }) => cn('nav-link', isActive && 'active')}>
            <Compass size={16} />
            使用指南
          </NavLink>
          <NavLink to="/settings" className={({ isActive }) => cn('nav-link', isActive && 'active')}>
            <Settings size={16} />
            全局设置
          </NavLink>
        </nav>

        <div className="sidebar-section">
          <div className="sidebar-label">
            <span>进行中的工作区</span>
            <span className="sidebar-count">{active.length}</span>
          </div>
          <div className="project-nav">
            {loading && active.length === 0 ? (
              <div className="sidebar-loading"><Spinner size={14} /> 加载中</div>
            ) : null}
            {active.map((item) => {
              const project = item.project;
              const phase = phaseMeta(project.currentStage, project.stages[project.currentStage].phase);
              return (
                <NavLink
                  key={project.id}
                  to={'/projects/' + project.id}
                  className={({ isActive }) => cn('project-link', isActive && 'active')}
                >
                  <span className={cn('project-dot', 'tone-bg-' + phase.tone)} />
                  <span className="project-link-copy">
                    <strong>{project.name}</strong>
                    <span>{project.stages[project.currentStage].phase ? phase.label : ''} · {relativeTime(project.updatedAt)}</span>
                  </span>
                </NavLink>
              );
            })}
            {!loading && active.length === 0 ? (
              <p className="sidebar-empty">还没有进行中的项目。新建一个，从需求开始。</p>
            ) : null}
          </div>
        </div>

        {other.length > 0 ? (
          <details className="sidebar-archive">
            <summary>已结束 / 归档 <span>{other.length}</span></summary>
            {other.map((item) => (
              <NavLink key={item.project.id} to={'/projects/' + item.project.id} className="project-link muted">
                <CircleDot size={12} />
                <span className="project-link-copy">
                  <strong>{item.project.name}</strong>
                  <span>{item.project.status === 'completed' ? '已完成' : '已归档'}</span>
                </span>
              </NavLink>
            ))}
          </details>
        ) : null}

        <div className="sidebar-foot">
          <div className="local-pill"><Activity size={12} /> local-first · v{bootstrap?.version ?? '0.1.0'}</div>
          <p>你的数据保存在本机 data 目录。模型密钥加密存储。</p>
        </div>
      </aside>

      {menuOpen ? <div className="sidebar-scrim" onClick={() => setMenuOpen(false)} /> : null}

      <div className="app-main">
        <header className="topbar">
          <button className="mobile-menu" onClick={() => setMenuOpen(true)} aria-label="打开菜单">
            <Menu size={20} />
          </button>
          <div className="topbar-crumb">
            <span>FPE</span>
            <ChevronRight size={13} />
            <strong>工作台</strong>
          </div>
          <button className="command-trigger" onClick={() => setCommandOpen(true)}>
            <Search size={15} />
            <span>搜索或跳转</span>
            <kbd>Ctrl K</kbd>
          </button>
          <div className="topbar-actions">
            {isDesktop ? (
              <a
                className="topbar-web"
                href={window.location.origin + '/'}
                target="_blank"
                rel="noreferrer"
                title="在默认浏览器中打开 FPE 网页版"
              >
                <ExternalLink size={15} />
                <span>网页打开</span>
              </a>
            ) : (
              <span className="web-runtime-pill">网页版</span>
            )}
            <span className="connection-pill"><i /> 本地</span>
            <label className="role-picker">
              <Shield size={14} />
              <span className="hide-small">当前身份</span>
              <select value={role} onChange={(event) => setRole(event.target.value as Role)}>
                {ROLES.map((item) => (
                  <option key={item} value={item}>
                    {ROLE_META[item].label}
                  </option>
                ))}
              </select>
              <ChevronDown size={13} />
            </label>
          </div>
        </header>
        <main className="page" id="main-content" ref={pageRef} tabIndex={-1}>
          <Outlet />
        </main>
        <footer className="statusbar">
          <span className="statusbar-item"><i /> 本地运行</span>
          <span>FPE v{bootstrap?.version ?? '1.7.0'}</span>
          <span className="statusbar-data">数据保存在 data/</span>
          <span className="statusbar-right"><kbd>Ctrl K</kbd> 搜索或跳转</span>
        </footer>
      </div>

      <NewProjectModal />
      <CommandPalette open={commandOpen} onClose={() => setCommandOpen(false)} projects={projects} />
    </div>
  );
}
