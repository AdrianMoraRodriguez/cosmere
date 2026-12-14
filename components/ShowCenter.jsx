// «Enseñar ahora».
//   · DM: ventana para enseñar una imagen, un texto o una página a los jugadores.
//     Se abre con window.dispatchEvent(new CustomEvent('arcanum:show', { detail })).
//   · Jugadores: miran cada pocos segundos si el DM les ha enseñado algo y lo
//     muestran a pantalla completa. ?ensenar=<id> (desde un aviso) lo abre.

import { useRouter } from 'next/router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Avatar, Button, ErrorText, Input, Label, Modal } from './ui';
import { api } from '../lib/client';
import { wikiHref } from '../lib/wiki';

const POLL_MS = 5000;

const EXT_BY_TYPE = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/gif': 'gif' };
const isImageUrl = text => /^https:\/\/\S+$/i.test(String(text || '').trim()) && String(text).trim().length < 2000;

// Imagen pegada o arrastrada: a veces llega sin nombre o con uno raro.
function namedImage(file) {
  if (!file) return null;
  if (/\.(png|jpe?g|webp|gif|heic|heif|avif|bmp)$/i.test(file.name || '')) return file;
  return new File([file], `pegada.${EXT_BY_TYPE[file.type] || 'png'}`, { type: file.type || 'image/png' });
}

const tabStyle = active => ({
  flex: 1, padding: '9px 8px', borderRadius: '10px', cursor: 'pointer', fontSize: '13.5px', fontWeight: active ? 700 : 500,
  background: active ? 'var(--bg-active)' : 'var(--bg-input)', color: active ? 'var(--text-1)' : 'var(--text-4)',
  border: `1px solid ${active ? 'var(--accent)' : 'var(--border-input)'}`,
});

// ── DM ───────────────────────────────────────────────────────────────────────

function ShowSender({ ctx }) {
  const { campaign, pages, members } = ctx;
  const base = `/api/campaigns/${encodeURIComponent(campaign.id)}/show`;
  const players = members.filter(m => m.role === 'player');

  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState('image');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState(null);
  const [link, setLink] = useState('');          // enlace a una imagen de internet
  const [linkBroken, setLinkBroken] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [duration, setDuration] = useState(0);   // segundos; 0 = sin límite
  const [customDuration, setCustomDuration] = useState('');
  const [slug, setSlug] = useState('');
  const [query, setQuery] = useState('');
  const [to, setTo] = useState([]); // vacío = todos
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [done, setDone] = useState(null);
  const fileRef = useRef(null);

  useEffect(() => {
    const onShow = e => {
      const d = e.detail || {};
      setKind(d.kind || 'image');
      setSlug(d.slug || '');
      setQuery('');
      setTitle(''); setBody(''); setFile(null); setPreview(null); setLink(''); setLinkBroken(false);
      setTo([]); setError(null); setDone(null); setDuration(0); setCustomDuration('');
      setOpen(true);
    };
    window.addEventListener('arcanum:show', onShow);
    return () => window.removeEventListener('arcanum:show', onShow);
  }, []);

  useEffect(() => {
    if (!file) { setPreview(null); return undefined; }
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  // Pegar (Ctrl+V / mantener pulsado → Pegar): una imagen copiada o un enlace.
  useEffect(() => {
    if (!open) return undefined;
    const onPaste = e => {
      const items = Array.from(e.clipboardData?.items || []);
      const img = items.find(i => i.kind === 'file' && i.type.startsWith('image/'));
      if (img) {
        e.preventDefault();
        setKind('image'); setLink(''); setFile(namedImage(img.getAsFile()));
        return;
      }
      const text = e.clipboardData?.getData('text/plain') || '';
      const typing = e.target instanceof HTMLElement && e.target.matches('input, textarea') && e.target.dataset.link !== '1';
      if (!typing && isImageUrl(text) && kind === 'image') {
        e.preventDefault();
        setFile(null); setLink(text.trim()); setLinkBroken(false);
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [open, kind]);

  const pickFile = f => { if (f && f.type.startsWith('image/')) { setLink(''); setFile(namedImage(f)); } };

  const page = pages.find(p => p.slug === slug);
  const audience = to.length ? to : players.map(p => p.username);
  const hiddenFor = page
    ? audience.filter(u => !(page.visibility === 'all' || (page.visibility === 'players' && (page.allowed_users || []).includes(u))))
    : [];

  const shownImage = file ? preview : (isImageUrl(link) && !linkBroken ? link.trim() : null);
  const ready = kind === 'image' ? !!(file || (isImageUrl(link) && !linkBroken)) : kind === 'text' ? !!(title.trim() || body.trim()) : !!page;

  const send = async () => {
    if (!ready || busy) return;
    setBusy(true); setError(null);
    try {
      const extra = {};
      if (kind === 'image' && file) {
        const up = await api(`${base}/image`, { method: 'POST', file });
        extra.image = up.image;
      } else if (kind === 'image') {
        extra.imageUrl = link.trim();
      }
      if (kind === 'page') extra.slug = page.slug;
      const res = await api(base, {
        method: 'POST',
        body: { kind, title: title.trim(), body: body.trim(), to: to.length ? to : 'all', duration: kind === 'page' ? 0 : duration, ...extra },
      });
      if (kind === 'page' && hiddenFor.length) ctx.reload({ pages: true });
      setDone(res.notified.length ? `Enseñado a ${res.notified.join(', ')}.` : 'Enseñado (todavía no hay jugadores en la campaña).');
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  };

  const pageList = pages
    .filter(p => !query.trim() || p.title.toLowerCase().includes(query.trim().toLowerCase()))
    .slice(0, 40);

  return (
    <Modal open={open} onClose={() => setOpen(false)} title="📣 Enseñar ahora" width={520}>
      {done ? (
        <div style={{ textAlign: 'center', padding: '10px 0' }}>
          <div style={{ fontSize: '40px' }}>📣</div>
          <div style={{ color: 'var(--text-1)', fontWeight: 700, margin: '8px 0 4px' }}>¡Hecho!</div>
          <div style={{ color: 'var(--text-4)', fontSize: '13.5px', marginBottom: '16px' }}>{done}</div>
          <div style={{ display: 'flex', gap: '8px', justifyContent: 'center' }}>
            <Button onClick={() => { setDone(null); setFile(null); setLink(''); setTitle(''); setBody(''); }}>Enseñar otra cosa</Button>
            <Button variant="primary" onClick={() => setOpen(false)}>Cerrar</Button>
          </div>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          <div style={{ display: 'flex', gap: '6px' }}>
            <button type="button" style={tabStyle(kind === 'image')} onClick={() => setKind('image')}>🖼️ Imagen</button>
            <button type="button" style={tabStyle(kind === 'text')} onClick={() => setKind('text')}>✍️ Texto</button>
            <button type="button" style={tabStyle(kind === 'page')} onClick={() => setKind('page')}>📄 Página</button>
          </div>

          {kind === 'image' && (
            <>
              <input ref={fileRef} type="file" accept="image/*" hidden onChange={e => { pickFile(e.target.files?.[0]); e.target.value = ''; }} />
              <button
                type="button" onClick={() => fileRef.current?.click()}
                onDragOver={e => { e.preventDefault(); setDragging(true); }}
                onDragLeave={() => setDragging(false)}
                onDrop={e => {
                  e.preventDefault(); setDragging(false);
                  const f = Array.from(e.dataTransfer?.files || []).find(x => x.type.startsWith('image/'));
                  if (f) { pickFile(f); return; }
                  const url = e.dataTransfer?.getData('text/uri-list') || e.dataTransfer?.getData('text/plain');
                  if (isImageUrl(url)) { setFile(null); setLink(url.trim()); setLinkBroken(false); }
                }}
                style={{
                  minHeight: '150px', borderRadius: '12px', border: `1px dashed ${dragging ? 'var(--accent)' : 'var(--border-input)'}`,
                  background: dragging ? 'var(--bg-active)' : 'var(--bg-input)', cursor: 'pointer', color: 'var(--text-4)', fontSize: '14px',
                  display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden', padding: shownImage ? 0 : '16px', lineHeight: 1.5,
                }}>
                {shownImage
                  ? <img src={shownImage} alt="" referrerPolicy="no-referrer" onError={() => !file && setLinkBroken(true)} onLoad={() => setLinkBroken(false)} style={{ maxWidth: '100%', maxHeight: '240px', objectFit: 'contain', display: 'block' }} />
                  : <span>Toca para elegir una imagen<br /><span style={{ fontSize: '12.5px', color: 'var(--text-6)' }}>o cópiala de internet y pégala aquí (Ctrl+V), o arrástrala</span></span>}
              </button>
              <div>
                <Label hint="opcional">O pega el enlace de una imagen</Label>
                <Input
                  data-link="1" value={link} placeholder="https://…/mapa.jpg" inputMode="url"
                  onChange={e => { setLink(e.target.value); setLinkBroken(false); if (e.target.value) setFile(null); }}
                />
                {link && !isImageUrl(link) && <div style={{ color: '#fbbf24', fontSize: '12px', marginTop: '4px' }}>Tiene que ser un enlace que empiece por https://</div>}
                {link && isImageUrl(link) && linkBroken && <div style={{ color: '#fca5a5', fontSize: '12px', marginTop: '4px' }}>Ese enlace no carga una imagen. Prueba con «Copiar imagen» y pégala, o con «Copiar dirección de la imagen».</div>}
              </div>
              <div><Label hint="opcional">Título</Label><Input value={title} onChange={e => setTitle(e.target.value)} maxLength={200} placeholder="El mapa del contrabandista" /></div>
            </>
          )}

          {kind === 'text' && (
            <>
              <div><Label hint="opcional">Título</Label><Input value={title} onChange={e => setTitle(e.target.value)} maxLength={200} placeholder="Una carta sin firma" /></div>
              <div>
                <Label>Texto</Label>
                <textarea value={body} onChange={e => setBody(e.target.value)} maxLength={5000} rows={6} placeholder="«Si leéis esto, ya es tarde…»" style={{
                  width: '100%', boxSizing: 'border-box', background: 'var(--bg-input)', border: '1px solid var(--border-input)', borderRadius: '8px',
                  padding: '10px 12px', color: 'var(--text-1)', fontSize: '15px', lineHeight: 1.5, fontFamily: 'inherit', resize: 'vertical', outline: 'none',
                }} />
              </div>
            </>
          )}

          {kind === 'page' && (
            <>
              {page ? (
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '10px 12px', borderRadius: '10px', background: 'var(--bg-active)', border: '1px solid var(--accent)' }}>
                  <span style={{ flex: 1, minWidth: 0, color: 'var(--text-1)', fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>📄 {page.title}</span>
                  <Button size="sm" onClick={() => setSlug('')}>Cambiar</Button>
                </div>
              ) : (
                <>
                  <Input value={query} onChange={e => setQuery(e.target.value)} placeholder="Buscar página…" autoFocus />
                  <div style={{ maxHeight: '220px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '4px' }}>
                    {pageList.map(p => (
                      <button key={p.slug} type="button" onClick={() => setSlug(p.slug)} style={{
                        textAlign: 'left', padding: '8px 10px', borderRadius: '8px', cursor: 'pointer', background: 'var(--bg-card)',
                        border: '1px solid var(--border-card)', color: 'var(--text-2)', fontSize: '14px',
                      }}>
                        {p.title} <span style={{ color: 'var(--text-6)', fontSize: '12px' }}>{p.visibility === 'all' ? '' : '· oculta'}</span>
                      </button>
                    ))}
                  </div>
                </>
              )}
              {page && hiddenFor.length > 0 && (
                <div style={{ color: '#fbbf24', fontSize: '12.5px' }}>
                  👁️ {hiddenFor.join(', ')} no la {hiddenFor.length === 1 ? 'veía' : 'veían'}: se le{hiddenFor.length === 1 ? '' : 's'} revelará al enseñarla.
                </div>
              )}
            </>
          )}

          {kind !== 'page' && (
            <div>
              <Label hint="para darle urgencia">¿Cuánto tiempo se ve?</Label>
              <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', alignItems: 'center' }}>
                {[[0, 'Sin límite'], [5, '5 s'], [10, '10 s'], [30, '30 s'], [60, '1 min']].map(([v, l]) => (
                  <button key={v} type="button" onClick={() => { setDuration(v); setCustomDuration(''); }}
                    style={{ ...tabStyle(duration === v && !customDuration), flex: '0 0 auto', padding: '6px 12px', borderRadius: '99px' }}>
                    {v ? `⏳ ${l}` : l}
                  </button>
                ))}
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                  <input
                    type="number" inputMode="numeric" min="3" max="600" placeholder="otro" value={customDuration}
                    onChange={e => { setCustomDuration(e.target.value); const n = Math.round(Number(e.target.value)); setDuration(n >= 3 && n <= 600 ? n : 0); }}
                    style={{ width: '64px', background: 'var(--bg-input)', border: `1px solid ${customDuration ? 'var(--accent)' : 'var(--border-input)'}`, borderRadius: '99px', padding: '6px 10px', color: 'var(--text-1)', fontSize: '14px', outline: 'none' }}
                  />
                  <span style={{ color: 'var(--text-5)', fontSize: '12.5px' }}>s</span>
                </span>
              </div>
              {duration > 0 && (
                <div style={{ color: 'var(--text-6)', fontSize: '12px', marginTop: '6px' }}>
                  Les sale con cuenta atrás y desaparece al acabar. Pasado el tiempo ya no se puede volver a abrir.
                </div>
              )}
            </div>
          )}

          <div>
            <Label>¿A quién?</Label>
            <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
              <button type="button" onClick={() => setTo([])} style={{ ...tabStyle(to.length === 0), flex: '0 0 auto', padding: '6px 12px', borderRadius: '99px' }}>Todos</button>
              {players.map(p => {
                const on = to.includes(p.username);
                return (
                  <button key={p.username} type="button" onClick={() => setTo(t => (on ? t.filter(u => u !== p.username) : [...t, p.username]))}
                    style={{ ...tabStyle(on), flex: '0 0 auto', padding: '4px 12px 4px 4px', borderRadius: '99px', display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                    <Avatar name={p.username} url={p.avatarUrl} size={24} /> {p.username}
                  </button>
                );
              })}
            </div>
            {players.length === 0 && <div style={{ color: 'var(--text-6)', fontSize: '12.5px', marginTop: '6px' }}>Todavía no hay jugadores en la campaña.</div>}
          </div>

          <ErrorText>{error}</ErrorText>
          <Button variant="primary" onClick={send} disabled={!ready || busy} style={{ padding: '12px', fontSize: '15px' }}>
            {busy ? 'Enseñando…' : `📣 Enseñar ${to.length ? `a ${to.length === 1 ? to[0] : `${to.length} jugadores`}` : 'a todos'}${kind !== 'page' && duration ? ` · ${duration} s` : ''}`}
          </Button>
        </div>
      )}
    </Modal>
  );
}

// ── Jugadores ────────────────────────────────────────────────────────────────

function ShowOverlay({ item, onClose, campaignId }) {
  const router = useRouter();
  // Cuenta atrás: la que te queda según el servidor (empezó la primera vez
  // que lo abriste; reabrirlo no la reinicia).
  const total = item.duration && !item.expired ? (item.remaining ?? item.duration) : 0;
  const [left, setLeft] = useState(total);
  const [timeUp, setTimeUp] = useState(Boolean(item.expired));
  useEffect(() => {
    if (!total) return undefined;
    const end = Date.now() + total * 1000;
    const t = setInterval(() => {
      const ms = end - Date.now();
      setLeft(Math.max(0, ms / 1000));
      if (ms <= 0) { clearInterval(t); setTimeUp(true); try { navigator.vibrate?.([80, 60, 80]); } catch { /* nada */ } }
    }, 100);
    return () => clearInterval(t);
  }, [total]);
  // Al acabarse, se ve «Se acabó el tiempo» un momento y se cierra solo.
  useEffect(() => {
    if (!timeUp || !total) return undefined;
    const t = setTimeout(onClose, 2200);
    return () => clearTimeout(t);
  }, [timeUp, total, onClose]);
  const urgent = total > 0 && !timeUp && left <= Math.min(5, total / 2);
  useEffect(() => {
    const onKey = e => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { window.removeEventListener('keydown', onKey); document.body.style.overflow = prev; };
  }, [onClose]);

  const openPage = () => {
    onClose();
    router.push(wikiHref(campaignId, item.page.slug));
  };

  return (
    <div role="dialog" aria-label="El DM te enseña algo" style={{
      position: 'fixed', inset: 0, zIndex: 900, background: 'rgba(4,3,8,0.94)', backdropFilter: 'blur(6px)',
      display: 'flex', flexDirection: 'column', padding: 'calc(12px + env(safe-area-inset-top)) 14px calc(14px + env(safe-area-inset-bottom))',
      animation: 'arcanum-show-in 0.35s ease-out',
    }}>
      <style>{'@keyframes arcanum-show-in { from { opacity: 0; transform: scale(0.97); } to { opacity: 1; transform: none; } } @keyframes arcanum-urgent { 0%, 100% { transform: scale(1); } 50% { transform: scale(1.12); } }'}</style>
      {total > 0 && (
        <div style={{ position: 'absolute', left: 0, right: 0, top: 0, height: '5px', background: 'rgba(255,255,255,0.08)' }}>
          <div style={{ height: '100%', width: `${(left / total) * 100}%`, background: urgent ? '#ef4444' : 'var(--accent)', transition: 'width 0.1s linear, background 0.3s', boxShadow: urgent ? '0 0 12px #ef4444' : 'none' }} />
        </div>
      )}
      <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '12px' }}>
        <span style={{ fontSize: '20px' }}>📣</span>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ color: 'var(--accent-2)', fontSize: '11.5px', fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase' }}>El DM te enseña</div>
          {item.title && <div style={{ color: '#fff', fontSize: '18px', fontWeight: 700, fontFamily: 'var(--font-display, inherit)', overflow: 'hidden', textOverflow: 'ellipsis' }}>{item.title}</div>}
        </div>
        {total > 0 && !timeUp && (
          <span aria-label={`Quedan ${Math.ceil(left)} segundos`} style={{
            minWidth: 54, height: 44, padding: '0 10px', borderRadius: '99px', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '4px',
            background: urgent ? 'rgba(239,68,68,0.2)' : 'rgba(255,255,255,0.08)', border: `1px solid ${urgent ? '#ef4444' : 'rgba(255,255,255,0.2)'}`,
            color: urgent ? '#fecaca' : '#fff', fontWeight: 800, fontSize: '17px', fontVariantNumeric: 'tabular-nums', flexShrink: 0,
            animation: urgent ? 'arcanum-urgent 0.5s ease-in-out infinite' : 'none',
          }}>⏳ {Math.ceil(left)}</span>
        )}
        <button type="button" onClick={onClose} aria-label="Cerrar" style={{ width: 44, height: 44, borderRadius: '50%', border: '1px solid rgba(255,255,255,0.2)', background: 'rgba(255,255,255,0.08)', color: '#fff', fontSize: '18px', cursor: 'pointer', flexShrink: 0 }}>✕</button>
      </div>

      <div style={{ flex: 1, minHeight: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        {timeUp ? (
          <div style={{ textAlign: 'center', animation: 'arcanum-show-in 0.3s ease-out' }}>
            <div style={{ fontSize: '56px', marginBottom: '8px' }}>⌛</div>
            <div style={{ color: '#fff', fontSize: '22px', fontWeight: 700, fontFamily: 'var(--font-display, inherit)' }}>Se acabó el tiempo</div>
            {item.expired && (
              <div style={{ color: 'rgba(255,255,255,0.6)', fontSize: '14px', marginTop: '6px' }}>
                {item.alreadySeen ? 'Ya lo viste: solo se podía ver una vez.' : `Solo se podía ver durante ${item.duration} segundos.`}
              </div>
            )}
          </div>
        ) : null}
        {!timeUp && item.kind === 'image' && item.imageUrl && (
          <a href={item.imageUrl} target="_blank" rel="noreferrer" title="Abrir en grande" style={{ display: 'contents' }}>
            <img src={item.imageUrl} alt={item.title || 'Imagen'} referrerPolicy="no-referrer" style={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain', borderRadius: '10px', boxShadow: '0 20px 60px rgba(0,0,0,0.6)' }} />
          </a>
        )}
        {!timeUp && item.kind === 'text' && (
          <div style={{
            maxWidth: '640px', width: '100%', maxHeight: '100%', overflowY: 'auto', padding: '28px 26px', borderRadius: '14px',
            background: 'linear-gradient(160deg, #f3e7c9, #e2cfa1)', color: '#2b2014', boxShadow: '0 20px 60px rgba(0,0,0,0.6)',
            fontFamily: "'Cormorant Garamond', Georgia, serif", fontSize: '20px', lineHeight: 1.55, whiteSpace: 'pre-wrap',
          }}>
            {item.body || item.title}
          </div>
        )}
        {!timeUp && item.kind === 'page' && item.page && (
          <div style={{ textAlign: 'center', maxWidth: '420px' }}>
            <div style={{ fontSize: '52px', marginBottom: '10px' }}>📜</div>
            <div style={{ color: '#fff', fontSize: '22px', fontWeight: 700, marginBottom: '18px' }}>{item.page.title}</div>
            <Button variant="primary" onClick={openPage} style={{ padding: '12px 22px', fontSize: '16px' }}>Abrir la página</Button>
          </div>
        )}
      </div>
    </div>
  );
}

function ShowReceiver({ ctx }) {
  const router = useRouter();
  const campaignId = ctx.campaign.id;
  const base = `/api/campaigns/${encodeURIComponent(campaignId)}/show`;
  const sinceKey = `arcanum-show-since:${campaignId}`;
  const [queue, setQueue] = useState([]);
  const sinceRef = useRef(null);
  const seenRef = useRef(new Set());
  const busyRef = useRef(false);

  // Cada cosa se enseña una sola vez (aunque llegue por dos caminos).
  const push = useCallback((items, { again = false } = {}) => {
    const fresh = items.filter(i => again || !seenRef.current.has(i.id));
    if (!fresh.length) return;
    fresh.forEach(i => seenRef.current.add(i.id));
    setQueue(q => [...q, ...fresh.filter(i => !q.some(x => x.id === i.id))]);
    try { navigator.vibrate?.(180); } catch { /* sin vibración */ }
  }, []);

  const poll = useCallback(async () => {
    if (busyRef.current) return; // nunca dos consultas a la vez
    busyRef.current = true;
    try {
      if (!sinceRef.current) {
        try { sinceRef.current = localStorage.getItem(sinceKey); } catch { /* nada */ }
      }
      const q = sinceRef.current ? `?since=${encodeURIComponent(sinceRef.current)}` : '';
      const data = await api(`${base}${q}`, { redirectOn401: false });
      const last = data.items?.length ? data.items[data.items.length - 1].createdAt : null;
      sinceRef.current = last || sinceRef.current || data.now;
      try { localStorage.setItem(sinceKey, sinceRef.current); } catch { /* nada */ }
      push(data.items || []);
    } catch { /* sin conexión: se reintenta */ }
    finally { busyRef.current = false; }
  }, [base, sinceKey, push]);

  // Cada pocos segundos mientras la pestaña está a la vista, y al volver a ella.
  useEffect(() => {
    poll();
    const t = setInterval(() => { if (document.visibilityState === 'visible') poll(); }, POLL_MS);
    const onVisible = () => { if (document.visibilityState === 'visible') poll(); };
    document.addEventListener('visibilitychange', onVisible);
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', onVisible); };
  }, [poll]);

  // ?ensenar=<id> (desde la notificación).
  useEffect(() => {
    const id = router.query.ensenar;
    if (typeof id !== 'string' || !id) return;
    api(`${base}?id=${encodeURIComponent(id)}`).then(d => d.item && push([d.item], { again: true })).catch(() => {});
    const { ensenar, ...rest } = router.query;
    router.replace({ pathname: router.pathname, query: rest }, undefined, { shallow: true });
  }, [router.query.ensenar]); // eslint-disable-line react-hooks/exhaustive-deps

  // Al cerrar algo con tiempo, se avisa al servidor: ya no se podrá reabrir.
  const head = queue[0];
  const close = useCallback(() => {
    if (head?.duration && !head.expired && !ctx.viewAs) api(`${base}/${head.id}/seen`, { method: 'POST' }).catch(() => {});
    setQueue(q => (q[0]?.id === head?.id ? q.slice(1) : q));
  }, [base, ctx.viewAs, head]);

  const current = queue[0];
  if (!current) return null;
  return <ShowOverlay key={current.id} item={current} campaignId={campaignId} onClose={close} />;
}

export default function ShowCenter({ ctx }) {
  return ctx.isDM ? <ShowSender ctx={ctx} /> : <ShowReceiver ctx={ctx} />;
}
