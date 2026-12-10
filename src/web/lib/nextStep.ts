import type { Project, Stage } from '../../shared/types';

export interface NextStep {
  tab: Stage;
  title: string;
  detail: string;
}

export function nextStep(project: Project): NextStep | null {
  if (project.status !== 'active') return null;
  const requirements = project.stages.requirements.phase;
  const development = project.stages.development.phase;
  const testing = project.stages.testing.phase;
  const deployment = project.stages.deployment.phase;
  const operations = project.stages.operations.phase;
  const current = project.currentStage;

  if (current === 'operations') return null;

  if (testing === 'passed' && deployment === 'ready') {
    return {
      tab: 'deployment',
      title: '测试已通过',
      detail: '下一步生成部署计划，审核后执行发布与验证。',
    };
  }
  if (deployment === 'done' && operations === 'ready') {
    return {
      tab: 'operations',
      title: '服务已上线',
      detail: '去运维区创建维护请求，建立首轮巡检计划。',
    };
  }
  if (current === 'development' && development === 'ready_to_test') {
    return {
      tab: 'testing',
      title: '开发已提交测试',
      detail: '测试区会按需求与用例执行，失败会自动回到开发区。',
    };
  }
  if (development === 'changes_requested' && testing === 'failed') {
    return {
      tab: 'development',
      title: '测试未通过',
      detail: '去开发区查看缺陷，修复后重新提交测试。',
    };
  }
  if (requirements === 'approved' && development === 'ready') {
    return {
      tab: 'development',
      title: '需求基线已通过',
      detail: '下一步生成开发计划，交给 DEV 审核。',
    };
  }
  if (deployment === 'failed') {
    return {
      tab: 'deployment',
      title: '部署或验证失败',
      detail: '查看部署输出，修复后重新执行或验证。',
    };
  }
  return null;
}
