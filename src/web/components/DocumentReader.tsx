import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import { ChevronDown, Clock3, FileText, List, Maximize2, Minimize2, Minus, Plus, Sparkles } from 'lucide-react';
import { cn } from '../lib/format';
import { Markdown } from './ui';

interface Section {
  index: number;
  id: string;
  title: string;
  body: string;
}

interface ParsedDocument {
  intro: string;
  summary: Section | null;
  sections: Section[];
}

function parseDocument(content: string): ParsedDocument {
  const lines = content.replace(/\r/g, '').split('\n');
  const introLines: string[] = [];
  const raw: Array<{ title: string; body: string[] }> = [];
  let current: { title: string; body: string[] } | null = null;
  let inFence = false;
  let fenceMarker = '';

  for (const line of lines) {
    const trimmed = line.trim();
    if (trimmed.startsWith('~~~') || trimmed.startsWith('```')) {
      const marker = trimmed.slice(0, 3);
      if (!inFence) {
        inFence = true;
        fenceMarker = marker;
      } else if (marker === fenceMarker) {
        inFence = false;
      }
      (current ? current.body : introLines).push(line);
      continue;
    }
    if (!inFence && /^##\s+/.test(line)) {
      if (current) raw.push(current);
      current = { title: line.replace(/^##\s+/, '').trim(), body: [] };
      continue;
    }
    (current ? current.body : introLines).push(line);
  }
  if (current) raw.push(current);

  const sections: Section[] = raw
    .map((section, index) => ({
      index,
      id: 'reader-section-' + index,
      title: section.title,
      body: section.body.join('\n').trim(),
    }))
    .filter((section) => section.body.length > 0);

  const summary = sections.find((section) => /摘要|概览|summary|overview/i.test(section.title)) ?? null;
  const rest = summary ? sections.filter((section) => section.index !== summary.index) : sections;
  return {
    intro: introLines.join('\n').trim(),
    summary: summary ?? (sections[0] ?? null),
    sections: summary ? rest : rest.slice(1),
  };
}

export function DocumentReader({ content }: { content: string }) {
  const parsed = useMemo(() => parseDocument(content), [content]);
  const [openSections, setOpenSections] = useState<Set<number>>(new Set());
  const [showMeta, setShowMeta] = useState(false);
  const [fontScale, setFontScale] = useState(() => {
    const stored = Number(window.localStorage.getItem('fpe.reader.scale'));
    return stored >= 0.9 && stored <= 1.4 ? stored : 1;
  });

  useEffect(() => {
    window.localStorage.setItem('fpe.reader.scale', String(fontScale));
  }, [fontScale]);

  const adjustScale = (delta: number) => {
    setFontScale((current) => Math.min(1.4, Math.max(0.9, Math.round((current + delta) * 100) / 100)));
  };

  const allIndices = parsed.sections.map((section) => section.index);
  const frCount = useMemo(() => new Set(content.match(/FR-\d+/g) ?? []).size, [content]);
  const p0Count = useMemo(() => {
    const ids = new Set<string>();
    for (const line of content.split('\n')) {
      if (!/\bP0\b/.test(line)) continue;
      for (const match of line.match(/FR-\d+/g) ?? []) ids.add(match);
    }
    return ids.size;
  }, [content]);
  const readMinutes = Math.max(1, Math.ceil(content.length / 450));
  const summaryText = parsed.summary?.body ?? parsed.intro;

  const focusSection = (section: Section | null) => {
    if (!section) {
      document.getElementById('reader-summary')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    }
    setOpenSections((current) => new Set(current).add(section.index));
    setTimeout(() => {
      document.getElementById(section.id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 40);
  };

  if (!content.trim()) {
    return <p className="muted small">（暂无内容）</p>;
  }

  return (
    <div className="reader" style={{ '--reader-scale': fontScale } as CSSProperties}>
      <aside className="reader-toc">
        <div className="reader-toc-head">
          <span><List size={13} /> 阅读目录</span>
          <span className="reader-toc-count">{parsed.sections.length + 1} 节</span>
        </div>
        <div className="reader-scale-controls">
          <span>正文字号</span>
          <button onClick={() => adjustScale(-0.05)} aria-label="缩小正文字号"><Minus size={12} /></button>
          <strong>{Math.round(fontScale * 100)}%</strong>
          <button onClick={() => adjustScale(0.05)} aria-label="放大正文字号"><Plus size={12} /></button>
        </div>
        <button className="reader-toc-item active" onClick={() => focusSection(null)}>
          <span>00</span>
          <strong>速读摘要</strong>
        </button>
        {parsed.sections.map((section, index) => (
          <button
            className="reader-toc-item"
            key={section.id}
            onClick={() => focusSection(section)}
          >
            <span>{String(index + 1).padStart(2, '0')}</span>
            <strong>{section.title}</strong>
          </button>
        ))}
        <div className="reader-toc-actions">
          <button onClick={() => setOpenSections(new Set(allIndices))}><Maximize2 size={12} /> 展开全部</button>
          <button onClick={() => setOpenSections(new Set())}><Minimize2 size={12} /> 仅看摘要</button>
        </div>
      </aside>

      <div className="reader-main">
        <section className="reader-summary" id="reader-summary">
          <div className="reader-summary-top">
            <div className="reader-summary-label"><Sparkles size={14} /> 速读摘要</div>
            <div className="reader-facts">
              <span><FileText size={12} /> FR {frCount} 条</span>
              <span>{p0Count} 个 P0</span>
              <span><Clock3 size={12} /> 约 {readMinutes} 分钟</span>
            </div>
          </div>
          <div className="reader-summary-body">
            <Markdown content={summaryText} />
          </div>
          <div className="reader-summary-actions">
            {parsed.sections.some((section) => /功能|范围|需求/i.test(section.title)) ? (
              <button
                className="text-link"
                onClick={() => focusSection(parsed.sections.find((section) => /功能|范围|需求/i.test(section.title)) ?? null)}
              >
                查看功能范围
              </button>
            ) : null}
            <button className="text-link" onClick={() => setShowMeta((value) => !value)}>
              {showMeta ? '收起文档信息' : '文档信息'}
            </button>
          </div>
          {showMeta ? (
            <div className="reader-meta">
              <Markdown content={parsed.intro || '（无额外文档头信息）'} />
            </div>
          ) : null}
        </section>

        {parsed.sections.length > 0 ? (
          <div className="reader-sections">
            {parsed.sections.map((section, index) => {
              const open = openSections.has(section.index);
              return (
                <details
                  className="reader-section"
                  id={section.id}
                  key={section.id}
                  open={open}
                  onToggle={(event) => {
                    const nextOpen = event.currentTarget.open;
                    setOpenSections((current) => {
                      const next = new Set(current);
                      if (nextOpen) next.add(section.index);
                      else next.delete(section.index);
                      return next;
                    });
                  }}
                >
                  <summary>
                    <span className="reader-section-index">{String(index + 1).padStart(2, '0')}</span>
                    <strong>{section.title}</strong>
                    <span className="reader-section-size">{section.body.length.toLocaleString()} 字</span>
                    <ChevronDown size={15} className={cn('reader-chevron', open && 'open')} />
                  </summary>
                  <div className="reader-section-body">
                    <Markdown content={section.body} />
                  </div>
                </details>
              );
            })}
          </div>
        ) : (
          <div className="reader-single">
            <Markdown content={content} />
          </div>
        )}
      </div>
    </div>
  );
}
