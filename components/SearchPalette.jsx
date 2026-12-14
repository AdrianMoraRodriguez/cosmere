// Búsqueda global (Ctrl+K / ⌘K): páginas por título al instante y, desde el
// servidor, contenido de páginas, fichas, cronología y tablas.

import { useRouter } from 'next/router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { api } from '../lib/client';
import { campaignBase, wikiHref } from '../lib/wiki';

const fold = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

function Highlight({ text, q }) {
  if (!q || !text) return text || null;
  const i = fold(text).indexOf(fold(q));
  if (i === -1) return text;
  return <>{text.slice(0, i)}<mark style={{ background: 'color-mix(in srgb, var(--accent) 35%, transparent)', color: 'inherit', borderRadius: '3px', padding: '0 1px' }}>{text.slice(i, i + q.length)}</mark>{text.slice(i + q.length)}</>;
}

export default function SearchPalette({ open, onClose, ctx, initialQuery = '' }) {
  const router = useRouter();
  const [q, setQ] = useState('');
  const [remote, setRemote] = useState(null);
  const [loading, setLoading] = useState(false);
  const [active, setActive] = useState(0);
  const inputRef = useRef(null);
  const listRef = useRef(null);
  const base = campaignBase(ctx.campaign.id);

  useEffect(() => {
    if (!open) return;
    setQ(initialQuery); setRemote(null); setActive(0);
    setTimeout(() => inputRef.current?.focus(), 20);
  }, [open, initialQuery]);

  // Búsqueda en el servidor con un pequeño retraso mientras escribes.
  useEffect(() => {
    if (!open) return undefined;
    const term = q.trim();
    if (term.length < 2) { setRemote(null); return undefined; }
    setLoading(true);
    let alive = true;
    const t = setTimeout(() => {
      api(`/api/campaigns/${encodeURIComponent(ctx.campaign.id)}/search?q=${encodeURIComponent(term)}`)
        .then(d => { if (alive) setRemote(d); })
        .catch(() => { if (alive) setRemote({ pages: [], sheets: [], events: [], tables: [] }); })
        .finally(() => { if (alive) setLoading(false); });
    }, 220);
    return () => { alive = false; clearTimeout(t); };
  }, [q, open, ctx.campaign.id]);

  const term = q.trim();
  const items = useMemo(() => {
    const out = [];
    const fq = fold(term);
    if (!fq) return out;
    // Títulos al instante (las páginas que ya tiene el navegador).
    const titleHits = ctx.pages.filter(p => fold(p.title).includes(fq) || fold(p.slug).includes(fq))
      .sort((a, b) => Number(fold(b.title).startsWith(fq)) - Number(fold(a.title).startsWith(fq)) || a.title.localeCompare(b.title, 'es'))
      .slice(0, 8);
    const seen = new Set(titleHits.map(p => p.slug));
    titleHits.forEach(p => out.push({ group: 'Páginas', icon: '📄', title: p.title, sub: p.slug, href: wikiHref(ctx.campaign.id, p.slug) }));
    if (remote) {
      remote.pages.filter(p => !seen.has(p.slug)).forEach(p => out.push({ group: 'En el contenido', icon: '📝', title: p.title, sub: p.snippet, href: wikiHref(ctx.campaign.id, p.slug) }));
      remote.sheets.forEach(s => out.push({ group: 'Fichas', icon: '📋', title: s.name, sub: s.snippet || (s.username !== ctx.me.username ? `Ficha de ${s.username}` : 'Tu ficha'), href: `${base}/fichas/${s.id}` }));
      remote.events.forEach(e => out.push({ group: 'Cronología', icon: '⏳', title: e.title, sub: [e.dateLabel, e.snippet].filter(Boolean).join(' · '), href: `${base}/cronologia#evento-${e.id}` }));
      remote.tables.forEach(t => out.push({ group: 'Tablas', icon: '🎲', title: t.name, sub: t.snippet, href: `${base}/tablas` }));
    }
    return out;
  }, [term, remote, ctx.pages, ctx.campaign.id, ctx.me.username, base]);

  useEffect(() => { setActive(0); }, [term]);
  useEffect(() => {
    listRef.current?.querySelector(`[data-i="${active}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [active]);

  const go = item => { onClose(); router.push(item.href); };
  const onKey = e => {
    if (e.key === 'Escape') { e.preventDefault(); onClose(); }
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive(a => Math.min(items.length - 1, a + 1)); }
    if (e.key === 'ArrowUp') { e.preventDefault(); setActive(a => Math.max(0, a - 1)); }
    if (e.key === 'Enter' && items[active]) { e.preventDefault(); go(items[active]); }
  };

  if (!open) return null;
  let lastGroup = null;
  return (
    <>
      <div onClick={onClose} style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.55)', backdropFilter: 'blur(3px)', zIndex: 500 }} />
      <div role="dialog" aria-label="Buscar" style={{
        position: 'fixed', top: '12vh', left: '50%', transform: 'translateX(-50%)', width: 'min(640px, calc(100vw - 24px))',
        maxHeight: '70vh', display: 'flex', flexDirection: 'column', zIndex: 501, overflow: 'hidden',
        background: 'var(--bg-panel)', backdropFilter: 'blur(24px)', border: '1px solid var(--border)', borderRadius: '14px',
        boxShadow: '0 24px 80px rgba(0,0,0,0.6)',
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '14px 16px', borderBottom: '1px solid var(--border)' }}>
          <span style={{ color: 'var(--text-5)', fontSize: '16px' }}>🔍</span>
          <input ref={inputRef} value={q} onChange={e => setQ(e.target.value)} onKeyDown={onKey}
            placeholder="Buscar en toda la campaña…"
            style={{ flex: 1, minWidth: 0, background: 'transparent', border: 'none', outline: 'none', color: 'var(--text-1)', fontSize: '16px', fontFamily: 'inherit' }} />
          {loading && <span style={{ color: 'var(--text-6)', fontSize: '12px' }}>buscando…</span>}
          <button type="button" onClick={onClose} aria-label="Cerrar" style={{ flexShrink: 0, minWidth: 32, minHeight: 32, color: 'var(--text-5)', fontSize: '12px', border: '1px solid var(--border-input)', borderRadius: '8px', padding: '4px 8px', background: 'transparent', cursor: 'pointer', fontFamily: 'inherit' }}>
            <span className="wl-hide-mobile">Esc</span><span className="wl-show-mobile">✕</span>
          </button>
        </div>
        <div ref={listRef} style={{ overflowY: 'auto', padding: '6px' }}>
          {!term && <div style={{ padding: '18px 12px', color: 'var(--text-6)', fontSize: '13px' }}>Escribe para buscar. Usa ↑ ↓ y Enter para abrir.</div>}
          {term && !items.length && !loading && term.length >= 2 && (
            <div style={{ padding: '18px 12px', color: 'var(--text-6)', fontSize: '13px' }}>Nada encontrado con «{term}».</div>
          )}
          {items.map((item, i) => {
            const header = item.group !== lastGroup;
            lastGroup = item.group;
            return (
              <div key={`${item.group}-${item.href}-${i}`}>
                {header && (
                  <div style={{ padding: '10px 10px 4px', color: 'var(--text-6)', fontSize: '10.5px', fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase' }}>{item.group}</div>
                )}
                <button type="button" data-i={i} onClick={() => go(item)} onMouseMove={() => setActive(i)} style={{
                  display: 'flex', gap: '10px', width: '100%', textAlign: 'left', padding: '8px 10px', borderRadius: '8px', cursor: 'pointer',
                  background: i === active ? 'var(--bg-active)' : 'transparent', border: 'none',
                }}>
                  <span style={{ fontSize: '15px', lineHeight: 1.4 }}>{item.icon}</span>
                  <span style={{ minWidth: 0, flex: 1 }}>
                    <span style={{ display: 'block', color: 'var(--text-1)', fontSize: '14px', fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      <Highlight text={item.title} q={term} />
                    </span>
                    {item.sub && (
                      <span style={{ display: 'block', color: 'var(--text-5)', fontSize: '12.5px', marginTop: '1px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        <Highlight text={item.sub} q={term} />
                      </span>
                    )}
                  </span>
                  {i === active && <span style={{ color: 'var(--text-6)', fontSize: '12px', alignSelf: 'center' }}>↵</span>}
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </>
  );
}
