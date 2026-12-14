import crypto from 'node:crypto';
import type { ChatAuthor, ChatMessage, ChatQuestion } from '../../../shared/types';
import { all, get, now, run } from '../client';

interface ChatRow {
  id: string;
  project_id: string;
  author: ChatAuthor;
  content: string;
  questions: string;
  run_id: string | null;
  created_at: string;
}

const authors: ChatAuthor[] = ['user', 'assistant', 'system'];
const kinds: ChatQuestion['kind'][] = ['text', 'choice', 'confirm'];

function parseQuestions(raw: string): ChatQuestion[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return [];
  }
  if (!Array.isArray(parsed)) return [];
  const questions: ChatQuestion[] = [];
  for (const item of parsed) {
    if (!item || typeof item !== 'object') continue;
    const value = item as Record<string, unknown>;
    const text = typeof value.text === 'string' ? value.text.trim() : '';
    if (!text) continue;
    const kind = kinds.includes(value.kind as ChatQuestion['kind'])
      ? (value.kind as ChatQuestion['kind'])
      : 'text';
    const options = Array.isArray(value.options)
      ? value.options.filter((option): option is string => typeof option === 'string').slice(0, 6)
      : undefined;
    questions.push({
      id: typeof value.id === 'string' && value.id ? value.id : 'q' + (questions.length + 1),
      text: text.slice(0, 300),
      kind,
      ...(kind === 'choice' && options && options.length > 0 ? { options } : {}),
      ...(typeof value.why === 'string' && value.why.trim() ? { why: value.why.trim().slice(0, 300) } : {}),
    });
    if (questions.length >= 5) break;
  }
  return questions;
}

function mapMessage(row: ChatRow): ChatMessage {
  return {
    id: row.id,
    projectId: row.project_id,
    author: authors.includes(row.author) ? row.author : 'system',
    content: row.content,
    questions: parseQuestions(row.questions),
    runId: row.run_id,
    createdAt: row.created_at,
  };
}

export function listChatMessages(projectId: string, limit = 200): ChatMessage[] {
  return all<ChatRow>(
    'SELECT * FROM chat_messages WHERE project_id = ? ORDER BY created_at ASC, rowid ASC LIMIT ?',
    projectId,
    limit,
  ).map(mapMessage);
}

export function recentChatMessages(projectId: string, limit = 12): ChatMessage[] {
  return all<ChatRow>(
    'SELECT * FROM chat_messages WHERE project_id = ? ORDER BY created_at DESC, rowid DESC LIMIT ?',
    projectId,
    limit,
  )
    .map(mapMessage)
    .reverse();
}

export interface NewChatMessage {
  projectId: string;
  author: ChatAuthor;
  content: string;
  questions?: ChatQuestion[];
  runId?: string | null;
}

export function insertChatMessage(input: NewChatMessage): ChatMessage {
  const id = crypto.randomUUID();
  run(
    `INSERT INTO chat_messages (id, project_id, author, content, questions, run_id, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    id,
    input.projectId,
    input.author,
    input.content,
    JSON.stringify(input.questions ?? []),
    input.runId ?? null,
    now(),
  );
  return mapMessage(get<ChatRow>('SELECT * FROM chat_messages WHERE id = ?', id)!);
}

export function clearChatMessages(projectId: string): number {
  const result = run('DELETE FROM chat_messages WHERE project_id = ?', projectId);
  return Number(result.changes);
}
