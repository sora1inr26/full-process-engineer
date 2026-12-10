import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, BookOpen, CheckCircle2, Sparkles, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { Button } from './ui';

const DISMISS_KEY = 'fpe.guideCard.dismissed';

export function GettingStartedCard() {
  const { openNewProject } = useApp();
  const navigate = useNavigate();
  const [hidden, setHidden] = useState(() => localStorage.getItem(DISMISS_KEY) === '1');

  const dismiss = () => {
    localStorage.setItem(DISMISS_KEY, '1');
    setHidden(true);
  };

  if (hidden) return null;

  return (
    <section className="panel side-panel getting-started">
      <header className="panel-head">
        <div>
          <div className="kicker">NEW TO FPE</div>
          <h2 className="panel-title">第一次用？从这里开始</h2>
        </div>
        <button className="icon-btn" onClick={dismiss} aria-label="关闭"><X size={14} /></button>
      </header>
      <div className="getting-started-body">
        <p>先建工作区 → 上传材料 → 生成需求 → PM 审核。后面的开发、测试、部署都会按门禁提示你。</p>
        <div className="getting-started-steps">
          <div><span>01</span>新建工作区</div>
          <div><span>02</span>上传客户材料</div>
          <div><span>03</span>M1 → M2 → PM</div>
          <div><span>04</span>按「下一步」推进</div>
        </div>
        <div className="getting-started-actions">
          <Button size="sm" variant="primary" onClick={openNewProject}>新建工作区</Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => window.dispatchEvent(new Event('fpe:open-onboarding'))}
          >
            <Sparkles size={13} /> 3 分钟导览
          </Button>
          <button className="text-link" onClick={() => navigate('/guide')}>
            <BookOpen size={13} /> 完整指南
          </button>
        </div>
        <div className="getting-started-foot">
          <CheckCircle2 size={12} /> 默认超级管理员，可随时切换身份
          <ArrowRight size={12} />
        </div>
      </div>
    </section>
  );
}
