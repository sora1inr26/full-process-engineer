import { STAGE_PHASE_META, STAGE_META } from '../../shared/constants';
import type { Role, Stage } from '../../shared/types';

export function cn(...values: Array<string | false | null | undefined>): string {
  return values.filter(Boolean).join(' ');
}

export function formatDate(value: string | null | undefined): string {
  if (!value) return '—';
  const date = new Date(value);
  return date.toLocaleString('zh-CN', {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function relativeTime(value: string | null | undefined): string {
  if (!value) return '—';
  const diff = Date.now() - new Date(value).getTime();
  const seconds = Math.floor(diff / 1000);
  if (seconds < 60) return '刚刚';
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return minutes + ' 分钟前';
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return hours + ' 小时前';
  const days = Math.floor(hours / 24);
  if (days < 30) return days + ' 天前';
  return formatDate(value);
}

export function bytes(value: number): string {
  if (value < 1024) return value + ' B';
  if (value < 1024 * 1024) return (value / 1024).toFixed(1) + ' KB';
  return (value / 1024 / 1024).toFixed(1) + ' MB';
}

export function phaseMeta(stage: Stage, phase: string) {
  const stageMeta = STAGE_PHASE_META[stage] as Record<string, { label: string; tone: string }>;
  return stageMeta[phase] ?? { label: phase, tone: 'neutral' };
}

export function stageLabel(stage: Stage): string {
  return STAGE_META[stage].label;
}

export const ROLE_LABELS: Record<Role, string> = {
  admin: '超级管理员',
  pm: '需求管理员',
  dev: '开发',
  tester: '测试',
  deployer: '部署',
  runner: '运维',
};

export const SEVERITY_LABELS: Record<string, string> = {
  low: '低',
  medium: '中',
  high: '高',
  critical: '致命',
};

export const DEFECT_STATUS_LABELS: Record<string, string> = {
  open: '待修复',
  fixing: '修复中',
  fixed: '已修复',
  verified: '已验证',
  closed: '已关闭',
};

export function vscodeUri(target: string): string {
  return 'vscode://file/' + encodeURI(target.replace(/\\/g, '/'));
}

export function shortId(id: string): string {
  return id.slice(0, 8);
}

export function scoreTone(tone: string): string {
  return 'tone-' + tone;
}
