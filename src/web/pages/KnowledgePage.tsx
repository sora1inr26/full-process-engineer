import { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  Calendar,
  Plus,
  Search,
  Sparkles,
  Tag,
} from 'lucide-react';
import type { Lesson } from '../../shared/types';
import { useApp } from '../context/AppContext';
import { useApi } from '../lib/useApi';
import { api, ApiError } from '../lib/api';
import { formatDate } from '../lib/format';
import {
  Badge,
  Button,
  EmptyState,
  Field,
  Input,
  Markdown,
  Modal,
  Panel,
  Textarea,
} from '../components/ui';

export function KnowledgePage() {
  const { role, notify } = useApp();
  const [query, setQuery] = useState('');
  const [activeTag, setActiveTag] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ title: '', summary: '', content: '', tags: '' });
  const [saving, setSaving] = useState(false);

  const path = query.trim() ? '/knowledge?q=' + encodeURIComponent(query.trim()) : '/knowledge';
  const { data, loading, reload } = useApi<{ lessons: Lesson[]; recent: Lesson[] }>(path);

  useEffect(() => {
    setActiveTag(null);
  }, [query]);

  const lessons = data?.lessons ?? [];
  const tags = useMemo(() => {
    const counts = new Map<string, number>();
    for (const lesson of lessons) {
      for (const tag of lesson.tags) counts.set(tag, (counts.get(tag) ?? 0) + 1);
    }
    return [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 14);
  }, [lessons]);
  const filtered = activeTag ? lessons.filter((lesson) => lesson.tags.includes(activeTag)) : lessons;
  const canWrite = role === 'admin' || role === 'pm' || role === 'dev';

  const create = async () => {
    if (form.title.trim().length < 2 || form.summary.trim().length < 4 || form.content.trim().length < 4) {
      notify('标题、摘要和正文都需要填写', 'error');
      return;
    }
    setSaving(true);
    try {
      await api('/knowledge', {
        method: 'POST',
        body: {
          title: form.title,
          summary: form.summary,
          content: form.content,
          tags: form.tags.split(/[,，\s]+/).map((tag) => tag.trim()).filter(Boolean),
          projectId: null,
        },
      });
      notify('经验已加入知识库', 'success');
      setForm({ title: '', summary: '', content: '', tags: '' });
      setOpen(false);
      await reload();
    } catch (caught) {
      notify(caught instanceof ApiError ? caught.message : '保存失败', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="knowledge-page page-enter">
      <section className="knowledge-hero">
        <div>
          <div className="kicker"><BookOpen size={13} /> TRANSFERABLE KNOWLEDGE</div>
          <h1>经验库</h1>
          <p>
            每个项目结束后的复盘，会变成下个项目可检索的经验。新项目的需求生成会自动引用相关条目。
          </p>
        </div>
        <div className="knowledge-stats">
          <div><strong>{lessons.length}</strong><span>条经验</span></div>
          <div><strong>{tags.length}</strong><span>个主题</span></div>
          <Button variant="primary" onClick={() => setOpen(true)} disabled={!canWrite}>
            <Plus size={15} /> 手动沉淀
          </Button>
        </div>
      </section>

      <div className="knowledge-toolbar">
        <div className="search-box">
          <Search size={16} />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="搜索项目、技术栈、流程问题、可复用做法..."
          />
        </div>
        <div className="tag-filter">
          <button className={!activeTag ? 'active' : ''} onClick={() => setActiveTag(null)}>全部</button>
          {tags.map(([tag, count]) => (
            <button key={tag} className={activeTag === tag ? 'active' : ''} onClick={() => setActiveTag(tag)}>
              {tag} <span>{count}</span>
            </button>
          ))}
        </div>
      </div>

      {loading && !data ? (
        <div className="loading-block">正在读取知识库...</div>
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={<Sparkles size={28} />}
          title={query ? '没有匹配的经验' : '经验库还是空的'}
          description={query ? '换一个关键词，或清空搜索。' : '完成一个项目后生成复盘，或手动写入一条可复用经验。'}
          action={canWrite ? <Button variant="primary" onClick={() => setOpen(true)}><Plus size={15} /> 手动沉淀</Button> : undefined}
        />
      ) : (
        <div className="lesson-grid">
          {filtered.map((lesson) => (
            <article className="lesson-card" key={lesson.id}>
              <header>
                <div className="lesson-icon"><Sparkles size={16} /></div>
                <div>
                  <h2>{lesson.title}</h2>
                  <p className="lesson-source">
                    {lesson.projectName || '跨项目'} · {lesson.source === 'retro' ? '项目复盘' : '手动沉淀'} · {formatDate(lesson.createdAt)}
                  </p>
                </div>
              </header>
              <p className="lesson-summary">{lesson.summary}</p>
              <div className="lesson-tags">
                {lesson.tags.map((tag) => <span key={tag}><Tag size={11} /> {tag}</span>)}
              </div>
              <details className="lesson-detail">
                <summary>展开复盘全文</summary>
                <Markdown content={lesson.content} />
              </details>
            </article>
          ))}
        </div>
      )}

      <Panel title="经验如何被复用" subtitle="不是收藏夹，而是下一次生成的上下文。">
        <div className="knowledge-flow">
          <div><span>01</span><strong>项目复盘</strong><p>从需求、计划、测试、部署结果中提炼做法与教训。</p></div>
          <div><span>02</span><strong>结构化标签</strong><p>按技术栈与流程主题打标签，便于检索。</p></div>
          <div><span>03</span><strong>自动召回</strong><p>新项目生成需求时，按技术栈与文本相关度引用经验。</p></div>
        </div>
      </Panel>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="沉淀一条经验"
        subtitle="写可执行、可复用的规则，而不是项目流水账。"
        width="680px"
        footer={
          <>
            <Button variant="ghost" onClick={() => setOpen(false)}>取消</Button>
            <Button variant="primary" loading={saving} onClick={() => void create()}>保存经验</Button>
          </>
        }
      >
        <Field label="标题">
          <Input value={form.title} onChange={(event) => setForm((current) => ({ ...current, title: event.target.value }))} placeholder="例如：需求评审必须检查状态迁移" />
        </Field>
        <Field label="一句话摘要">
          <Input value={form.summary} onChange={(event) => setForm((current) => ({ ...current, summary: event.target.value }))} placeholder="这条经验在什么情况下最有用？" />
        </Field>
        <Field label="正文" hint="支持 Markdown。写清背景、做法和验证方式。">
          <Textarea rows={7} value={form.content} onChange={(event) => setForm((current) => ({ ...current, content: event.target.value }))} placeholder="## 背景\n...\n## 做法\n..." />
        </Field>
        <Field label="标签" hint="逗号或空格分隔">
          <Input value={form.tags} onChange={(event) => setForm((current) => ({ ...current, tags: event.target.value }))} placeholder="需求治理, 状态机, TypeScript" />
        </Field>
      </Modal>
    </div>
  );
}
