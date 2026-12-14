import type { ChatThread, Role } from '../../shared/types';
import type { ChatMessageInput, ChatPromoteInput } from '../../shared/schemas';
import {
  clearChatMessages,
  insertChatMessage,
  listChatMessages,
  recentChatMessages,
} from '../db/repositories/chat';
import { logEvent } from '../db/repositories/events';
import { latestRunForStep } from '../db/repositories/runs';
import { can, requireRole } from '../domain/permissions';
import { badRequest } from '../http/errors';
import { enqueueTask } from '../workflow/queue';
import { ensureProject } from './projects';

const HISTORY_TURNS = 12;

export function chatThread(role: Role, projectId: string): ChatThread {
  ensureProject(projectId);
  const latest = latestRunForStep(projectId, 'chat');
  const pendingRun =
    latest && (latest.status === 'queued' || latest.status === 'running') ? latest : null;
  return {
    projectId,
    messages: listChatMessages(projectId),
    pendingRun,
    canPromote: can(role, 'requirements:generate'),
  };
}

export function sendChatMessage(role: Role, projectId: string, input: ChatMessageInput) {
  ensureProject(projectId);
  const text = input.message.trim();
  if (!text) badRequest('请先写点什么再发送。');
  const history = recentChatMessages(projectId, HISTORY_TURNS).map((message) => ({
    author: message.author,
    content: message.content,
  }));
  const message = insertChatMessage({ projectId, author: 'user', content: text });
  const run = enqueueTask({
    projectId,
    task: 'chat',
    chatMessage: text,
    chatHistory: history,
  });
  logEvent({
    projectId,
    type: 'chat.sent',
    actorRole: role,
    summary: '在对话区发起了新一轮提问。',
    payload: { messageId: message.id, runId: run.id },
  });
  return { message, runId: run.id };
}

export function clearChat(role: Role, projectId: string) {
  ensureProject(projectId);
  const removed = clearChatMessages(projectId);
  logEvent({
    projectId,
    type: 'chat.cleared',
    actorRole: role,
    summary: `清空了对话区（${removed} 条消息）。`,
    payload: { removed },
  });
  return { removed };
}

export function chatDigest(projectId: string): string {
  const messages = listChatMessages(projectId).filter((message) => message.author !== 'system');
  if (messages.length === 0) return '';
  const lines = messages.slice(-20).map((message) => {
    const who = message.author === 'user' ? '用户' : '助手';
    return '- ' + who + '：' + message.content.replace(/\s+/g, ' ').slice(0, 400);
  });
  return [
    '# 对话结论（来自项目对话区）',
    '',
    '以下内容由用户与对话助手在对话区逐步确认，作为本轮需求生成的补充输入。请把它当作已知约束，不要另行发明。',
    '',
    ...lines,
  ]
    .join('\n')
    .slice(0, 7000);
}

export function promoteChatToRequirements(
  role: Role,
  projectId: string,
  input: ChatPromoteInput,
) {
  requireRole(role, 'requirements:generate');
  ensureProject(projectId);
  const digest = (input.summary ?? '').trim() || chatDigest(projectId);
  if (!digest) badRequest('对话区还没有内容。先和助手聊几轮，再把结论用于需求。');
  const run = enqueueTask({
    projectId,
    task: 'requirements_spec',
    feedback: digest,
    notes: digest,
  });
  logEvent({
    projectId,
    type: 'chat.promoted',
    actorRole: role,
    summary: '把对话结论作为需求生成的补充输入，触发 M1。',
    payload: { runId: run.id, chars: digest.length },
  });
  return { runId: run.id, digest };
}
