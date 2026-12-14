import { AppError } from '../http/errors';
import { buildMockResponse } from './mock';
import type { CompletionRequest, CompletionResult, ModelRoute } from './types';

function completionUrl(baseUrl: string): string {
  const trimmed = baseUrl.trim().replace(/\/+$/, '');
  if (!trimmed) return 'https://api.openai.com/v1/chat/completions';
  if (trimmed.endsWith('/chat/completions')) return trimmed;
  return trimmed + '/chat/completions';
}

interface ChatResponse {
  choices?: Array<{
    message?: { content?: string | Array<{ type?: string; text?: string }> };
    text?: string;
  }>;
  usage?: { prompt_tokens?: number; completion_tokens?: number };
  error?: { message?: string };
}

function extractContent(data: ChatResponse): string {
  const content = data.choices?.[0]?.message?.content ?? data.choices?.[0]?.text ?? '';
  if (typeof content === 'string') return content;
  if (Array.isArray(content)) {
    return content
      .map((part) => (typeof part === 'string' ? part : part.text ?? ''))
      .filter(Boolean)
      .join('');
  }
  return '';
}

export async function complete(
  route: ModelRoute,
  request: CompletionRequest,
): Promise<CompletionResult> {
  if (route.provider === 'mock') {
    return {
      text: buildMockResponse(request.task, request.context),
      usage: { inputTokens: 0, outputTokens: 0 },
    };
  }

  if (!route.apiKey) {
    throw new AppError(
      422,
      'missing_api_key',
      `模型路由 ${route.role} 使用 OpenAI 兼容提供商，但尚未配置 API Key。请在设置中补充，或切换到本地模拟模型。`,
    );
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 240_000);
  const messages = request.messages?.length
    ? request.messages
    : [
        { role: 'system' as const, content: request.system },
        { role: 'user' as const, content: request.user },
      ];
  try {
    const response = await fetch(completionUrl(route.baseUrl), {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${route.apiKey}`,
      },
      body: JSON.stringify({
        model: request.model,
        temperature: request.temperature,
        max_tokens: 8000,
        stream: false,
        messages,
      }),
      signal: controller.signal,
    });
    const raw = await response.text();
    let data: ChatResponse = {};
    try {
      data = JSON.parse(raw) as ChatResponse;
    } catch {
      data = {};
    }
    if (!response.ok) {
      const message =
        data.error?.message || raw.slice(0, 1200) || `模型供应商返回 HTTP ${response.status}`;
      throw new AppError(502, 'model_provider_error', message);
    }
    const text = extractContent(data).trim();
    if (!text) {
      throw new AppError(502, 'empty_model_response', '模型返回了空内容。');
    }
    return {
      text,
      usage: {
        inputTokens: data.usage?.prompt_tokens,
        outputTokens: data.usage?.completion_tokens,
      },
    };
  } catch (error) {
    if (error instanceof AppError) throw error;
    if (error instanceof DOMException && error.name === 'AbortError') {
      throw new AppError(504, 'model_timeout', '模型调用超时（240 秒）。');
    }
    throw new AppError(
      502,
      'model_network_error',
      `无法连接模型供应商：${error instanceof Error ? error.message : '未知错误'}`,
    );
  } finally {
    clearTimeout(timeout);
  }
}
