import type { Role } from '../../shared/types';
import { forbidden } from '../http/errors';

export type Command =
  | 'project:create'
  | 'project:update'
  | 'project:archive'
  | 'project:delete'
  | 'project:complete'
  | 'document:upload'
  | 'document:delete'
  | 'requirements:generate'
  | 'requirements:review'
  | 'requirements:reopen'
  | 'development:plan'
  | 'development:plan-review'
  | 'development:code'
  | 'development:audit'
  | 'development:submit'
  | 'testing:cases'
  | 'testing:cases-review'
  | 'testing:run'
  | 'testing:manual-fail'
  | 'testing:fix'
  | 'testing:defect-close'
  | 'deployment:plan'
  | 'deployment:review'
  | 'deployment:execute'
  | 'deployment:verify'
  | 'operations:request'
  | 'operations:plan'
  | 'operations:review'
  | 'operations:task'
  | 'operations:assets'
  | 'operations:advice'
  | 'operations:automate'
  | 'operations:maintenance'
  | 'operations:reminders'
  | 'change:create'
  | 'change:analyze'
  | 'change:review'
  | 'retro:generate'
  | 'settings:update'
  | 'project:models'
  | 'workspace:edit';

const allowed: Record<Command, Role[]> = {
  'project:create': ['pm', 'dev'],
  'project:update': ['pm'],
  'project:archive': ['pm'],
  'project:delete': ['admin'],
  'project:complete': ['pm'],
  'document:upload': ['pm', 'dev'],
  'document:delete': ['pm'],
  'requirements:generate': ['pm'],
  'requirements:review': ['pm'],
  'requirements:reopen': ['pm'],
  'development:plan': ['dev'],
  'development:plan-review': ['dev'],
  'development:code': ['dev'],
  'development:audit': ['dev'],
  'development:submit': ['dev'],
  'testing:cases': ['tester'],
  'testing:cases-review': ['tester'],
  'testing:run': ['tester'],
  'testing:manual-fail': ['tester'],
  'testing:fix': ['dev'],
  'testing:defect-close': ['tester'],
  'deployment:plan': ['deployer'],
  'deployment:review': ['deployer'],
  'deployment:execute': ['deployer'],
  'deployment:verify': ['deployer'],
  'operations:request': ['runner'],
  'operations:plan': ['runner'],
  'operations:review': ['runner'],
  'operations:task': ['runner'],
  'operations:assets': ['runner'],
  'operations:advice': ['runner'],
  'operations:automate': ['runner'],
  'operations:maintenance': ['pm', 'runner'],
  'operations:reminders': ['pm', 'runner'],
  'change:create': ['pm', 'dev', 'tester', 'deployer', 'runner'],
  'change:analyze': ['pm'],
  'change:review': ['pm'],
  'retro:generate': ['pm', 'dev'],
  'settings:update': ['pm', 'dev'],
  'project:models': ['pm'],
  'workspace:edit': ['dev'],
};

export function can(role: Role, command: Command): boolean {
  if (role === 'admin') return true;
  return allowed[command].includes(role);
}

export function requireRole(role: Role, command: Command): void {
  if (!can(role, command)) {
    const names = allowed[command].join(', ');
    forbidden(`该操作需要角色：${names}。当前角色为 ${role}。`);
  }
}
