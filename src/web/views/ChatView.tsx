import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowUp, MessageSquare, Sparkles, Trash2 } from 'lucide-react';
import type { ChatMessage, ChatQuestion, ChatThread } from '../../shared/types';
import { useApi } from '../lib/useApi';
import { api, ApiError } from '../lib/api';
import { Button, EmptyState, Markdown, Panel, Spinner } from '../components/ui';
import { cn, relativeTime } from '../lib/format';

interface Props {
  projectId: string;
  projectName: string;
  notify: (message: string, tone?: 'success' | 'error' | 'info') => void;
  onPromoted: () => void;
  onOpenMaterials: () => void;
}

function answerLabel(question: ChatQuestion, value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return '';
  return '关于「' + question.text + '」：' + trimmed;
}

export function ChatView({ projectId, projectName, notify, onPromoted, onOpenMaterials }: Props) {
  const { data, error, reload } = useApi<ChatThread>('/projects/' + projectId + '/chat', {
    pollMs: 2500,
  });
  const [draft, setDraft] = useState('');
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [sending, setSending] = useState(false);
  const [promoting, setPromoting] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);

  const messages = data?.messages ?? [];
  const pending = data?.pendingRun ?? null;
  const openQuestions = useMemo(() => {
    const last = [...messages].reverse().find((message) => message.author === 'assistant');
    return last && last.questions.length > 0 ? last : null;
  }, [messages]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ block: 'end', behavior: 'smooth' });
  }, [messages.length, pending]);

  const send = async (text: string) => {
    const content = text.trim();
    if (!content || sending) return;
    setSending(true);
    try {
      await api('/projects/' + projectId + '/chat', { method: 'POST', body: { message: content } });
      setDraft('');
      setAnswers({});
      await reload(true);
    } catch (caught) {
      notify(caught instanceof ApiError ? caught.message : '发送失败', 'error');
    } finally {
      setSending(false);
    }
  };

  const sendAnswers = async (message: ChatMessage) => {
    const parts = message.questions
      .map((question) => answerLabel(question, answers[question.id] ?? ''))
      .filter(Boolean);
    if (parts.length === 0) {
      notify('先回答至少一个问题。', 'error');
      return;
    }
    await send(parts.join('\n'));
  };

  const promote = async () => {
    if (!window.confirm('把这段对话的结论作为需求生成的补充输入，触发 M1？中途仍可在需求页审核。'))
      return;
    setPromoting(true);
    try {
      await api('/projects/' + projectId + '/chat/promote', { method: 'POST', body: {} });
      notify('已把对话结论喂给 M1，正在生成需求规格。', 'success');
      onPromoted();
    } catch (caught) {
      notify(caught instanceof ApiError ? caught.message : '操作失败', 'error');
    } finally {
      setPromoting(false);
    }
  };

  const clear = async () => {
    if (!window.confirm('清空这个项目的对话？消息会从历史里移除，已生成的需求产物不受影响。')) return;
    try {
      await api('/projects/' + projectId + '/chat', { method: 'DELETE' });
      notify('对话已清空', 'success');
      await reload(true);
    } catch (caught) {
      notify(caught instanceof ApiError ? caught.message : '清空失败', 'error');
    }
  };

  return (
    <div className="stage-view chat-view">
      <div className="stage-banner">
        <div className="stage-banner-main">
          <span className="stage-number tone-bg-neutral">
            <MessageSquare size={18} />
          </span>
          <div>
            <div className="kicker">DIALOGUE · ASK BACK BEFORE PROPOSING</div>
            <h2>对话</h2>
            <p>
              在「{projectName}」的语境里聊。助手会先问清目标、约束与成功标准，再把结论交回流程。
              每一轮都存在 runs 与活动记录里，可审计。
            </p>
          </div>
        </div>
        <div className="stage-banner-status">
          <span className="subnav-meta">{messages.length} 条消息</span>
          <Button variant="ghost" size="sm" onClick={onOpenMaterials}>
            去材料库
          </Button>
        </div>
      </div>

      <Panel
        title="对话线程"
        subtitle="模型可以反问；你的回答会作为下一轮上下文。"
        actions={
          <div className="chat-actions">
            {data?.canPromote ? (
              <Button variant="primary" size="sm" loading={promoting} onClick={() => void promote()}>
                <Sparkles size={14} /> 用结论生成需求
              </Button>
            ) : null}
            <Button variant="ghost" size="sm" onClick={() => void clear()}>
              <Trash2 size={14} /> 清空
            </Button>
          </div>
        }
      >
        {error ? <p className="form-error">{error}</p> : null}
        {messages.length === 0 && !pending ? (
          <EmptyState
            icon={<MessageSquare size={24} />}
            title="先说清楚想做什么"
            description="比如：我想给客服门户加一个工单状态页，但不确定权限怎么分。助手会先问几个问题。"
            action={
              <div className="chat-starters">
                {['我想先聊聊这个项目的范围', '帮我把模糊的想法问清楚', '这个需求有哪些风险？'].map(
                  (starter) => (
                    <button
                      key={starter}
                      className="btn btn-ghost btn-sm"
                      onClick={() => void send(starter)}
                    >
                      {starter}
                    </button>
                  ),
                )}
              </div>
            }
          />
        ) : (
          <div className="chat-thread">
            {messages.map((message) => (
              <article
                key={message.id}
                className={cn(
                  'chat-bubble',
                  'chat-bubble-' + message.author,
                  message.questions.length > 0 && 'chat-bubble-asks',
                )}
              >
                <header className="chat-meta">
                  <strong>
                    {message.author === 'user'
                      ? '你'
                      : message.author === 'assistant'
                        ? '对话助手'
                        : '系统'}
                  </strong>
                  <span>{relativeTime(message.createdAt)}</span>
                </header>
                {message.content ? (
                  message.author === 'assistant' ? (
                    <Markdown content={message.content} className="chat-text" />
                  ) : (
                    <div className="chat-text chat-text-plain">{message.content}</div>
                  )
                ) : null}
                {message.questions.length > 0 ? (
                  <div className="chat-questions">
                    {message.questions.map((question) => (
                      <div className="chat-question" key={question.id}>
                        <label className="chat-question-text" htmlFor={'q-' + message.id + '-' + question.id}>
                          {question.text}
                        </label>
                        {question.why ? (
                          <p className="chat-question-why">为什么问：{question.why}</p>
                        ) : null}
                        {question.kind === 'choice' && question.options ? (
                          <div className="chat-options">
                            {question.options.map((option) => (
                              <button
                                key={option}
                                className={cn(
                                  'chat-option',
                                  answers[question.id] === option && 'active',
                                )}
                                onClick={() =>
                                  setAnswers((current) => ({ ...current, [question.id]: option }))
                                }
                              >
                                {option}
                              </button>
                            ))}
                          </div>
                        ) : question.kind === 'confirm' ? (
                          <div className="chat-options">
                            {['是', '否'].map((option) => (
                              <button
                                key={option}
                                className={cn(
                                  'chat-option',
                                  answers[question.id] === option && 'active',
                                )}
                                onClick={() =>
                                  setAnswers((current) => ({ ...current, [question.id]: option }))
                                }
                              >
                                {option}
                              </button>
                            ))}
                          </div>
                        ) : (
                          <input
                            id={'q-' + message.id + '-' + question.id}
                            className="input"
                            value={answers[question.id] ?? ''}
                            placeholder="简短回答"
                            onChange={(event) =>
                              setAnswers((current) => ({
                                ...current,
                                [question.id]: event.target.value,
                              }))
                            }
                          />
                        )}
                      </div>
                    ))}
                    {message === openQuestions ? (
                      <Button
                        variant="primary"
                        size="sm"
                        loading={sending}
                        onClick={() => void sendAnswers(message)}
                      >
                        发送回答
                      </Button>
                    ) : null}
                  </div>
                ) : null}
              </article>
            ))}

            {pending ? (
              <article className="chat-bubble chat-bubble-assistant chat-thinking">
                <Spinner size={14} />
                <span>{pending.step === 'chat' ? '助手正在想…' : '处理中…'}</span>
              </article>
            ) : null}
            <div ref={bottomRef} />
          </div>
        )}

        <div className="chat-composer">
          <textarea
            className="input textarea"
            rows={3}
            value={draft}
            placeholder="写你的问题或补充。Enter 发送，Shift+Enter 换行。"
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && !event.shiftKey) {
                event.preventDefault();
                void send(draft);
              }
            }}
          />
          <div className="chat-composer-foot">
            <span className="subnav-meta">
              {pending ? '等助手回复…' : '回答会进入下一轮上下文'}
            </span>
            <Button
              variant="primary"
              size="sm"
              loading={sending}
              disabled={!draft.trim()}
              onClick={() => void send(draft)}
            >
              <ArrowUp size={14} /> 发送
            </Button>
          </div>
        </div>
      </Panel>
    </div>
  );
}
