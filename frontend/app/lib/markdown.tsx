import { Fragment, type ReactNode } from 'react';

// Tiny safe Markdown renderer: headings, bold/italic, links, lists, paragraphs and
// [product:slug] chips. Produces React elements only (HTML in the source is escaped by React).

const INLINE = /\[product:([a-z0-9-]+)\]|\[([^\]]+)\]\(([^)\s]+)\)|\*\*([^*]+)\*\*|\*([^*]+)\*|_([^_]+)_/gi;

function safeHref(url: string) {
  return /^(https?:\/\/|\/|#|mailto:)/i.test(url) ? url : '#';
}

export function renderInline(text: string, keyPrefix = 'i'): ReactNode[] {
  const out: ReactNode[] = [];
  let last = 0;
  let n = 0;
  for (const m of text.matchAll(INLINE)) {
    const idx = m.index ?? 0;
    if (idx > last) out.push(text.slice(last, idx));
    const key = `${keyPrefix}-${n++}`;
    if (m[1]) {
      out.push(<span key={key} className="badge badge-primary badge-outline mx-0.5 align-middle">📦 {m[1]}</span>);
    } else if (m[2]) {
      out.push(<a key={key} href={safeHref(m[3])} className="link link-primary" target="_blank" rel="noopener noreferrer nofollow">{renderInline(m[2], key)}</a>);
    } else if (m[4]) {
      out.push(<strong key={key}>{renderInline(m[4], key)}</strong>);
    } else {
      out.push(<em key={key}>{renderInline(m[5] ?? m[6], key)}</em>);
    }
    last = idx + m[0].length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

export function Markdown({ source }: { source: string }) {
  const lines = source.replace(/\r\n?/g, '\n').split('\n');
  const blocks: ReactNode[] = [];
  let para: string[] = [];
  let list: { ordered: boolean; items: string[] } | null = null;
  let k = 0;

  const flushPara = () => {
    if (para.length) blocks.push(<p key={k++} className="my-2">{renderInline(para.join(' '), `p${k}`)}</p>);
    para = [];
  };
  const flushList = () => {
    if (!list) return;
    const items = list.items.map((t, i) => <li key={i}>{renderInline(t, `l${k}-${i}`)}</li>);
    blocks.push(list.ordered
      ? <ol key={k++} className="my-2 list-decimal pl-6">{items}</ol>
      : <ul key={k++} className="my-2 list-disc pl-6">{items}</ul>);
    list = null;
  };

  for (const line of lines) {
    const h = /^(#{1,3})\s+(.*)$/.exec(line);
    const li = /^\s*([-*]|\d+\.)\s+(.*)$/.exec(line);
    if (h) {
      flushPara(); flushList();
      const cls = ['text-2xl font-bold mt-4', 'text-xl font-bold mt-4', 'text-lg font-semibold mt-3'][h[1].length - 1];
      const Tag = (`h${h[1].length}`) as 'h1' | 'h2' | 'h3';
      blocks.push(<Tag key={k++} className={cls}>{renderInline(h[2], `h${k}`)}</Tag>);
    } else if (li) {
      flushPara();
      const ordered = /\d/.test(li[1]);
      if (list && list.ordered !== ordered) flushList();
      if (!list) list = { ordered, items: [] };
      list.items.push(li[2]);
    } else if (!line.trim()) {
      flushPara(); flushList();
    } else {
      flushList();
      para.push(line.trim());
    }
  }
  flushPara(); flushList();
  return <Fragment>{blocks}</Fragment>;
}
