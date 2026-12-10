import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  FlaskConical,
  Layers,
  Rocket,
  ShieldCheck,
  Sparkles,
  Wrench,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { Button, Modal } from './ui';

const STORAGE_KEY = 'fpe.onboarding.v1';

const steps = [
  {
    kicker: '01 · 全局视角',
    title: '五阶段，一条可审计的流水线',
    icon: <Layers size={22} />,
    body: 'FPE 把一次软件交付拆成需求、开发、测试、部署、运维五个阶段。模型负责执行，你负责在关键门禁上做判断。',
    points: [
      '每个阶段都有输入、产物、审核人和失败回落。',
      '产物按版本保留，需求变更会让下游阶段显式失效。',
      '超级管理员可以推进所有门禁；其他身份按职责限制。',
    ],
    visual: 'pipeline',
  },
  {
    kicker: '02 · 需求区',
    title: '先建工作区，再让 M1 → M2 帮你读长文',
    icon: <Sparkles size={22} />,
    body: '新工作区从客户材料开始。M1 把材料转成面向代码模型的规格，M2 审查并生成人类可读需求，最后交给 PM 审核。',
    points: [
      '上传 Markdown、TXT、PDF、DOCX、JSON、CSV 等材料。',
      '需求文档采用「速读摘要 + 目录 + 折叠章节」，不会被长文淹没。',
      '驳回时写上具体意见，下一轮生成会自动带上这些意见。',
    ],
    visual: 'reading',
  },
  {
    kicker: '03 · 开发与测试',
    title: '计划先审，代码后写；测试失败回到开发区',
    icon: <FlaskConical size={22} />,
    body: '开发计划必须经过 DEV 审核，代码写入真实工作区，完成度审计通过后 DEV 验收，再提交测试。测试失败会自动创建缺陷。',
    points: [
      '计划、代码、审计、验收都有明确门禁。',
      '工作区可以直接在线编辑，也可以用 VS Code 打开。',
      '需求批准后自动生成测试用例，QA 审核后执行真实测试命令。',
    ],
    visual: 'devtest',
  },
  {
    kicker: '04 · 部署与运维',
    title: '上线之后，资料、模型和自动化都要可控',
    icon: <Rocket size={22} />,
    body: '部署计划通过后执行发布与健康验证。运维区提供加密资料库、AI 运维助手和受控命令执行，Azure publish settings 等凭据不会明文暴露。',
    points: [
      '配置项与文档加密保存，模型默认只看到脱敏信息。',
      '自动化执行把配置注入为环境变量，命令不包含密钥。',
      '维护周期可以是长期或截止日期；证书、域名、密钥有到期倒计时。',
      '复盘会沉淀到跨项目经验库，反哺下一个项目。',
    ],
    visual: 'ops',
  },
  {
    kicker: '05 · 身份与模型',
    title: '切换身份做审核，按项目替换模型',
    icon: <ShieldCheck size={22} />,
    body: '顶栏可以切换身份。默认是超级管理员，拥有所有权限；实际使用时可以切换成 PM、DEV、QA、DEP、RUN 走真实门禁。模型可以在全局设置和每个项目里分别配置。',
    points: [
      '全局设置提供 11 个模型角色的默认路由。',
      '项目模型可以逐角色覆盖，不影响其他项目。',
      '本地模拟模型可离线走完整流程；接真实模型前先测试连接。',
    ],
    visual: 'roles',
  },
];

function Visual({ type }: { type: string }) {
  if (type === 'pipeline') {
    return (
      <div className="onboarding-pipeline">
        {['需求', '开发', '测试', '部署', '运维'].map((label, index) => (
          <div key={label} className="onboarding-pipeline-step">
            <span>{index + 1}</span>
            <strong>{label}</strong>
          </div>
        ))}
      </div>
    );
  }
  if (type === 'reading') {
    return (
      <div className="onboarding-reading">
        <div className="onboarding-reading-summary">速读摘要 <span>FR 6 · P0 4</span></div>
        <div className="onboarding-reading-row"><span>01</span><div>功能范围</div><small>折叠</small></div>
        <div className="onboarding-reading-row"><span>02</span><div>验收标准</div><small>折叠</small></div>
        <div className="onboarding-reading-row"><span>03</span><div>开放问题</div><small>折叠</small></div>
      </div>
    );
  }
  if (type === 'devtest') {
    return (
      <div className="onboarding-split">
        <div><span>DEV</span><strong>计划 → 代码 → 审计 → 验收</strong></div>
        <div><span>QA</span><strong>用例 → 执行 → 缺陷 → 回归</strong></div>
      </div>
    );
  }
  if (type === 'ops') {
    return (
      <div className="onboarding-ops">
        <div><ShieldCheck size={16} /><span>加密资料</span></div>
        <div><Wrench size={16} /><span>AI 方案</span></div>
        <div><Rocket size={16} /><span>受控执行</span></div>
      </div>
    );
  }
  return (
    <div className="onboarding-roles">
      <span>ADMIN</span><span>PM</span><span>DEV</span><span>QA</span><span>DEP</span><span>RUN</span>
    </div>
  );
}

export function Onboarding() {
  const { openNewProject } = useApp();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState(0);

  useEffect(() => {
    if (new URLSearchParams(window.location.search).has('skip-onboarding')) return;
    if (localStorage.getItem(STORAGE_KEY) === 'done') return;
    setOpen(true);
  }, []);

  useEffect(() => {
    const reopen = () => {
      setStep(0);
      setOpen(true);
    };
    window.addEventListener('fpe:open-onboarding', reopen);
    return () => window.removeEventListener('fpe:open-onboarding', reopen);
  }, []);

  const complete = () => {
    localStorage.setItem(STORAGE_KEY, 'done');
    setOpen(false);
  };

  const next = () => {
    if (step < steps.length - 1) setStep(step + 1);
    else complete();
  };

  const startProject = () => {
    complete();
    openNewProject();
  };

  const current = steps[step]!;

  return (
    <Modal
      open={open}
      onClose={complete}
      title="欢迎使用 FPE"
      subtitle="这是一条人机协作的软件交付流水线。先花 2 分钟看一遍，再开始你的第一个项目。"
      width="780px"
      footer={
        <div className="onboarding-footer">
          <button className="text-link" onClick={complete}>跳过，直接开始</button>
          <div className="onboarding-footer-actions">
            {step > 0 ? (
              <Button variant="ghost" onClick={() => setStep(step - 1)}>
                <ArrowLeft size={14} /> 上一步
              </Button>
            ) : null}
            <span className="onboarding-progress">{step + 1} / {steps.length}</span>
            <Button variant="primary" onClick={next}>
              {step === steps.length - 1 ? '完成导览' : '下一步'} <ArrowRight size={14} />
            </Button>
          </div>
        </div>
      }
    >
      <div className="onboarding-body">
        <div className="onboarding-visual">
          <div className="onboarding-icon">{current.icon}</div>
          <Visual type={current.visual} />
        </div>
        <div className="onboarding-copy">
          <div className="kicker">{current.kicker}</div>
          <h3>{current.title}</h3>
          <p>{current.body}</p>
          <ul>
            {current.points.map((point) => (
              <li key={point}><CheckCircle2 size={14} /> {point}</li>
            ))}
          </ul>
          {step === steps.length - 1 ? (
            <div className="onboarding-actions">
              <Button variant="primary" onClick={startProject}>创建第一个工作区</Button>
              <Button variant="ghost" onClick={() => { complete(); navigate('/guide'); }}>查看完整指南</Button>
            </div>
          ) : null}
        </div>
      </div>
      <div className="onboarding-dots">
        {steps.map((item, index) => (
          <button
            key={item.title}
            className={index === step ? 'active' : ''}
            onClick={() => setStep(index)}
            aria-label={'第 ' + (index + 1) + ' 步'}
          />
        ))}
      </div>
    </Modal>
  );
}
