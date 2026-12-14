import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { BookOpen, Boxes, Compass, Search, Settings, Workflow } from 'lucide-react';
import type { ProjectSummary } from '../../shared/types';
import { phaseMeta, relativeTime } from '../lib/format';
import { useDialogFocus } from '../lib/useDialogFocus';

interface Props {
  open: boolean;
  onClose: () => void;
  projects: ProjectSummary[];
}

const pages = [
  { to: '/', label: '项目总览', detail: '所有工作区与最近动态', icon: <Boxes size={16} /> },
  { to: '/knowledge', label: '经验库', detail: '跨项目复盘与可复用做法', icon: <BookOpen size={16} /> },
  { to: '/guide', label: '使用指南', detail: '第一次使用与流程说明', icon: <Compass size={16} /> },
  { to: '/settings', label: '全局设置', detail: '模型路由与工程技能', icon: <Settings size={16} /> },
];

export function CommandPalette({ open, onClose, projects }: Props) {
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  useDialogFocus(open, dialogRef, 'first');

  useEffect(() => {
    if (!open) return;
    setQuery('');
    const timer = window.setTimeout(() => inputRef.current?.focus(), 30);
    return () => window.clearTimeout(timer);
  }, [open]);

  const filteredPages = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return pages;
    return pages.filter((page) => (page.label + ' ' + page.detail).toLowerCase().includes(q));
  }, [query]);

  const filteredProjects = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return projects.slice(0, 8);
    return projects
      .filter((item) => {
        const project = item.project;
        return (project.name + ' ' + project.client + ' ' + project.description + ' ' + project.techStack)
          .toLowerCase()
          .includes(q);
      })
      .slice(0, 10);
  }, [projects, query]);

  if (!open) return null;

  const go = (path: string) => {
    navigate(path);
    onClose();
  };

  return (
    <div className="command-backdrop" onMouseDown={onClose}>
      <div
        ref={dialogRef}
        className="command-palette"
        onMouseDown={(event) => event.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label="命令面板"
        tabIndex={-1}
      >
        <div className="command-search">
          <Search size={18} />
          <input
            ref={inputRef}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Escape') onClose();
              if (event.key === 'Enter') {
                if (filteredProjects[0]) go('/projects/' + filteredProjects[0].project.id);
                else if (filteredPages[0]) go(filteredPages[0].to);
              }
            }}
            placeholder="搜索项目、页面或功能..."
          />
          <kbd>ESC</kbd>
        </div>
        <div className="command-body">
          {filteredPages.length > 0 ? (
            <section>
              <div className="command-label">页面</div>
              {filteredPages.map((page) => (
                <button className="command-item" key={page.to} onClick={() => go(page.to)}>
                  <span className="command-icon">{page.icon}</span>
                  <span className="command-copy"><strong>{page.label}</strong><small>{page.detail}</small></span>
                </button>
              ))}
            </section>
          ) : null}
          {filteredProjects.length > 0 ? (
            <section>
              <div className="command-label">工作区</div>
              {filteredProjects.map(({ project }) => {
                const phase = phaseMeta(project.currentStage, project.stages[project.currentStage].phase);
                return (
                  <button className="command-item" key={project.id} onClick={() => go('/projects/' + project.id)}>
                    <span className="command-icon"><Workflow size={16} /></span>
                    <span className="command-copy">
                      <strong>{project.name}</strong>
                      <small>{project.client || '未填写客户'} · {phase.label} · {relativeTime(project.updatedAt)}</small>
                    </span>
                  </button>
                );
              })}
            </section>
          ) : null}
          {filteredPages.length === 0 && filteredProjects.length === 0 ? (
            <div className="command-empty">没有匹配的项目或页面。</div>
          ) : null}
        </div>
        <footer className="command-foot"><span>Enter 打开</span><span>Esc 关闭</span></footer>
      </div>
    </div>
  );
}
