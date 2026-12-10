import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BookOpen,
  Bot,
  CalendarClock,
  CheckCircle2,
  Database,
  FileText,
  FlaskConical,
  KeyRound,
  Layers,
  Plus,
  Rocket,
  ShieldCheck,
  Sparkles,
  Wrench,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { Badge, Button, Panel } from '../components/ui';

const stages = [
  { icon: <FileText size={18} />, label: '需求', detail: '客户材料 → M1 规格 → M2 审查 → PM 基线' },
  { icon: <Layers size={18} />, label: '开发', detail: '计划审核 → 代码写入 → 完成度审计 → DEV 验收' },
  { icon: <FlaskConical size={18} />, label: '测试', detail: '用例 → QA 审核 → 执行 → 缺陷 → 回归' },
  { icon: <Rocket size={18} />, label: '部署', detail: '计划 → DEP 审核 → 发布 → 验证' },
  { icon: <Wrench size={18} />, label: '运维', detail: '资料 → 模型方案 → 受控执行 → 巡检' },
];

const steps = [
  {
    title: '新建工作区',
    body: '点左上角「新建工作区」，填写项目名、客户、技术栈和测试命令。之后可以在项目设置里改。',
    link: null,
  },
  {
    title: '上传客户材料',
    body: '进入项目「需求」页，把访谈、会议纪要、旧系统说明拖进材料区。文本类、PDF、DOCX 会自动提取。',
    link: null,
  },
  {
    title: '生成需求基线',
    body: '点击「生成需求基线」。M1 转译规格，M2 审查并生成可读需求，完成后进入 PM 审核。',
    link: null,
  },
  {
    title: '读摘要，做审核',
    body: '需求文档默认只展开「速读摘要」。左侧目录跳转章节，看完关键章节再批准或驳回。',
    link: null,
  },
  {
    title: '开发 → 测试 → 部署',
    body: '批准需求后，按页面提示生成计划、审核计划、生成代码、提交测试。测试通过后生成部署计划并验证。',
    link: null,
  },
  {
    title: '上线后记录运维资料',
    body: '在运维「资料」里记录 Azure 配置、secret、publish settings。需要时让模型分析，再受控执行命令。',
    link: null,
  },
];

export function GuidePage() {
  const { openNewProject } = useApp();
  return (
    <div className="guide-page page-enter">
      <section className="guide-hero">
        <div>
          <div className="kicker"><BookOpen size={13} /> GETTING STARTED</div>
          <h1>3 分钟上手 FPE</h1>
          <p>先理解一条主线：材料进入需求，需求变成计划和代码，代码通过测试与部署，最后进入可持续运维。你只需要在关键门禁上做判断。</p>
          <div className="hero-actions">
            <Button variant="primary" onClick={openNewProject}><Plus size={16} /> 新建工作区</Button>
            <Link className="btn btn-ghost btn-lg" to="/">回到项目总览 <ArrowRight size={15} /></Link>
          </div>
        </div>
        <div className="guide-hero-card">
          <ShieldCheck size={24} />
          <strong>你是最终决策者</strong>
          <p>模型负责生成，审核门负责质量。所有批准、驳回、删除都会留下记录。</p>
        </div>
      </section>

      <section className="guide-stages">
        {stages.map((stage, index) => (
          <div className="guide-stage" key={stage.label}>
            <div className="guide-stage-icon">{stage.icon}</div>
            <span>0{index + 1}</span>
            <strong>{stage.label}</strong>
            <p>{stage.detail}</p>
          </div>
        ))}
      </section>

      <div className="guide-layout">
        <main className="guide-main">
          <Panel title="第一次使用：按顺序做这六件事" subtitle="不用一次记全，做完一步再回来看下一步。">
            <div className="guide-step-list">
              {steps.map((item, index) => (
                <div className="guide-step" key={item.title}>
                  <span className="guide-step-number">{String(index + 1).padStart(2, '0')}</span>
                  <div>
                    <h3>{item.title}</h3>
                    <p>{item.body}</p>
                  </div>
                </div>
              ))}
            </div>
          </Panel>

          <Panel title="需求怎么读" subtitle="长文不是用来一次读完的。">
            <div className="guide-reading">
              <div>
                <Sparkles size={18} />
                <strong>先看速读摘要</strong>
                <p>确认问题、目标和 P0 范围，判断这份需求值不值得进入开发。</p>
              </div>
              <div>
                <Layers size={18} />
                <strong>按目录抽查</strong>
                <p>功能范围、验收标准、开放问题是最值得 PM 花时间的三个章节。</p>
              </div>
              <div>
                <CheckCircle2 size={18} />
                <strong>再批准或驳回</strong>
                <p>批准会解锁开发区并自动生成测试用例；驳回意见会自动进入下一轮生成。</p>
              </div>
            </div>
          </Panel>

          <Panel title="身份与门禁" subtitle="默认超级管理员；真实使用时可以切换身份走流程。">
            <div className="guide-role-table">
              <div className="guide-role-row guide-role-head"><span>身份</span><span>负责</span><span>典型审核</span></div>
              <div className="guide-role-row"><span>ADMIN</span><span>全流程</span><span>所有门禁、项目模型、删除项目</span></div>
              <div className="guide-role-row"><span>PM</span><span>需求</span><span>需求基线、变更决策</span></div>
              <div className="guide-role-row"><span>DEV</span><span>开发</span><span>开发计划、DEV 验收、缺陷修复</span></div>
              <div className="guide-role-row"><span>QA</span><span>测试</span><span>测试用例、执行、关闭缺陷</span></div>
              <div className="guide-role-row"><span>DEP</span><span>部署</span><span>部署计划、执行、验证</span></div>
              <div className="guide-role-row"><span>RUN</span><span>运维</span><span>运维请求、资料、自动化</span></div>
            </div>
          </Panel>

          <Panel title="模型怎么配" subtitle="全局默认，项目覆盖。">
            <div className="guide-model-grid">
              <div><Layers size={18} /><strong>全局设置</strong><p>11 个模型角色的默认路由。适合作为你的常用模型组合。</p></div>
              <div><Bot size={18} /><strong>项目模型</strong><p>单个工作区覆盖任意角色，不影响其他项目。可以给需求、编码、测试分别用不同模型。</p></div>
              <div><KeyRound size={18} /><strong>密钥</strong><p>API Key 加密存储。模型密钥不会出现在前端列表或提示词中。</p></div>
            </div>
          </Panel>
        </main>

        <aside className="guide-side">
          <Panel title="上线后别忘了" subtitle="运维不是可选项。">
            <div className="guide-ops-list">
              <div><CalendarClock size={16} /><span>设置长期维护或截止日期，别让运维悄悄过期</span></div>
              <div><Database size={16} /><span>记录 Azure 订阅、资源组、端点与环境变量名</span></div>
              <div><FileText size={16} /><span>把 publish settings、证书存为敏感文档</span></div>
              <div><ShieldCheck size={16} /><span>为证书、域名、密钥设置到期倒计时</span></div>
              <div><Bot size={16} /><span>用 AI 运维助手生成发布/回滚方案</span></div>
              <div><Wrench size={16} /><span>挑选配置注入环境变量，执行受控命令</span></div>
            </div>
            <Link to="/knowledge" className="text-link">去经验库看看 <ArrowRight size={13} /></Link>
          </Panel>

          <Panel title="快捷提醒" subtitle="随时可以从左侧「使用指南」回来。">
            <div className="guide-tips">
              <div><CheckCircle2 size={14} /><span>按钮变灰通常是：角色不对、门禁未通过，或还有任务在执行。</span></div>
              <div><CheckCircle2 size={14} /><span>需求变更会让下游阶段失效，这是保护，不是报错。</span></div>
              <div><CheckCircle2 size={14} /><span>测试与部署命令在项目工作区执行，只导入可信项目。</span></div>
              <div><CheckCircle2 size={14} /><span>项目模型可以单独替换某个角色，不必全部重配。</span></div>
            </div>
          </Panel>

          <Panel title="开始" subtitle="先建一个工作区，剩下的边做边学。">
            <Button variant="primary" onClick={openNewProject}><Plus size={15} /> 新建工作区</Button>
            <div className="guide-side-note">已有项目？直接从左侧选择项目，按「下一步」提示推进。</div>
          </Panel>
        </aside>
      </div>
    </div>
  );
}
