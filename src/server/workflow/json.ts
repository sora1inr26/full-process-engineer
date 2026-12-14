import { z } from 'zod';
import { badRequest } from '../http/errors';

export function parseJsonObject(text: string): unknown {
  let cleaned = text.trim();
  cleaned = cleaned.replace(/^~~~(?:json)?\s*/i, '').replace(/\s*~~~$/i, '');
  cleaned = cleaned.replace(/^\x60\x60\x60(?:json)?\s*/i, '').replace(/\s*\x60\x60\x60$/i, '');
  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');
  if (start >= 0 && end > start) cleaned = cleaned.slice(start, end + 1);
  try {
    return JSON.parse(cleaned) as unknown;
  } catch (error) {
    throw badRequest(
      '模型返回的内容不是合法 JSON，无法落盘。可以重试，或在设置中换用更擅长结构化输出的模型。',
      { detail: error instanceof Error ? error.message : String(error) },
    );
  }
}

const generatedFileSchema = z.object({
  path: z.string().min(1).max(500),
  content: z.string().max(1_000_000),
});

export const codegenSchema = z.object({
  summary: z.string().min(1).max(4000),
  testCommand: z.string().max(500).optional(),
  files: z.array(generatedFileSchema).min(1).max(120),
  notes: z.array(z.string().max(2000)).max(20).optional(),
});

export type CodegenResult = z.infer<typeof codegenSchema>;

const defectItemSchema = z.object({
  title: z.string().min(1).max(300),
  description: z.string().min(1).max(8000),
  severity: z.enum(['low', 'medium', 'high', 'critical']).default('medium'),
});

export const defectAnalysisSchema = z.object({
  summary: z.string().max(2000).default(''),
  defects: z.array(defectItemSchema).min(1).max(8),
});

export const retroSchema = z.object({
  title: z.string().min(1).max(200),
  summary: z.string().min(1).max(1000),
  content: z.string().min(1).max(30000),
  tags: z.array(z.string().min(1).max(40)).min(1).max(12),
});

export function parseOpsTasks(markdown: string): { title: string; detail: string; done: boolean }[] {
  const tasks: { title: string; detail: string; done: boolean }[] = [];
  for (const line of markdown.split(/\r?\n/)) {
    const match = line.match(/^\s*[-*]\s+\[( |x|X)\]\s+(.+)$/);
    if (!match) continue;
    const text = match[2]?.trim() ?? '';
    if (!text) continue;
    tasks.push({
      title: text.slice(0, 180),
      detail: '',
      done: (match[1] ?? ' ').toLowerCase() === 'x',
    });
    if (tasks.length >= 20) break;
  }
  return tasks;
}

export function stripFence(text: string): string {
  return text.trim().replace(/^\x60\x60\x60(?:\w+)?\s*/i, '').replace(/\s*\x60\x60\x60$/i, '').trim();
}

const chatQuestionSchema = z.object({
  id: z.string().max(40).optional(),
  text: z.string().min(1).max(300),
  kind: z.enum(['text', 'choice', 'confirm']).default('text'),
  options: z.array(z.string().min(1).max(120)).max(6).optional(),
  why: z.string().max(300).optional(),
});

export const chatReplySchema = z.object({
  reply: z.string().max(8000).default(''),
  questions: z.array(chatQuestionSchema).max(5).optional(),
});

export interface ParsedChatReply {
  reply: string;
  questions: Array<{
    id: string;
    text: string;
    kind: 'text' | 'choice' | 'confirm';
    options?: string[];
    why?: string;
  }>;
}

/**
 * Chat replies are usually prose; a structured question set is opt-in. Anything that is not a
 * JSON object falls back to plain text, so a malformed envelope never loses the model's answer.
 */
export function parseChatReply(text: string): ParsedChatReply {
  const trimmed = text.trim();
  const looksStructured = trimmed.startsWith('{') || /^\x60\x60\x60|^~~~/.test(trimmed);
  if (looksStructured) {
    try {
      const parsed = chatReplySchema.parse(parseJsonObject(trimmed));
      const reply = parsed.reply.trim() || stripFence(trimmed);
      const questions = (parsed.questions ?? []).map((question, index) => ({
        id: question.id ?? 'q' + (index + 1),
        text: question.text.trim(),
        kind: question.kind,
        ...(question.kind === 'choice' && question.options && question.options.length > 0
          ? { options: question.options }
          : {}),
        ...(question.why ? { why: question.why } : {}),
      }));
      return { reply, questions };
    } catch {
      return { reply: stripFence(trimmed), questions: [] };
    }
  }
  return { reply: trimmed, questions: [] };
}
