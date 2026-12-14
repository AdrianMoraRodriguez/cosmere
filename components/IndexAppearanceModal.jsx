// Elegir cómo se ve una página índice: icono (automático, dibujo, emoji o
// imagen propia), subtítulo de la portada y en qué sección del menú va.

import { useEffect, useRef, useState } from 'react';
import { BUILTIN_ICONS, IndexPageIcon, getPageMeta, isMainIndexPage } from './WikiLayout';
import { Button, ErrorText, Input, Label, Modal } from './ui';
import { api } from '../lib/client';

const EMOJIS = [
  '⚔️', '🛡️', '🗡️', '🏹', '🔮', '✨', '🌀', '⚡', '🔥', '💧', '🌪️', '❄️', '🌙', '☀️', '⭐', '💎',
  '👑', '🏰', '🏛️', '⛪', '🗺️', '🧭', '📜', '📖', '📚', '🕯️', '🗝️', '⚙️', '🧪', '💀', '🐉', '🦅',
  '🐺', '🦀', '🌿', '🌲', '⛰️', '🌊', '🎭', '🎲', '👁️', '🩸', '🪙', '⚖️', '🕊️', '🧙', '🧝', '👤',
];

const tab = active => ({
  flex: 1, padding: '8px 6px', borderRadius: '8px', cursor: 'pointer', fontFamily: 'inherit', fontSize: '13px', whiteSpace: 'nowrap',
  fontWeight: active ? 700 : 500, color: active ? 'var(--text-1)' : 'var(--text-4)',
  background: active ? 'var(--bg-active)' : 'transparent', border: `1px solid ${active ? 'var(--accent)' : 'var(--border-input)'}`,
});
const cell = active => ({
  width: 48, height: 48, borderRadius: '10px', cursor: 'pointer', display: 'grid', placeItems: 'center',
  background: active ? 'var(--bg-active)' : 'var(--bg-hover)', color: active ? 'var(--accent-2)' : 'var(--text-3)',
  border: `1.5px solid ${active ? 'var(--accent)' : 'var(--border)'}`,
});

export default function IndexAppearanceModal({ open, onClose, ctx, page, onSaved }) {
  const fileRef = useRef(null);
  const [kind, setKind] = useState('auto');      // auto | builtin | emoji | image
  const [builtin, setBuiltin] = useState('page');
  const [emoji, setEmoji] = useState('');
  const [image, setImage] = useState(null);       // { url, tint } ya subida
  const [tint, setTint] = useState(true);
  const [subtitle, setSubtitle] = useState('');
  const [section, setSection] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const base = `/api/campaigns/${encodeURIComponent(ctx.campaign.id)}/page-appearance?slug=${encodeURIComponent(page.slug)}`;
  const auto = getPageMeta({ ...page, appearance: null });

  useEffect(() => {
    if (!open) return;
    const a = page.appearance || {};
    setError(null);
    setKind(a.icon?.type || 'auto');
    setBuiltin(a.icon?.type === 'builtin' ? a.icon.value : auto.iconKey);
    setEmoji(a.icon?.type === 'emoji' ? a.icon.value : '');
    setImage(a.icon?.type === 'image' ? a.icon : null);
    setTint(a.icon?.type === 'image' ? a.icon.tint : true);
    setSubtitle(a.subtitle || '');
    setSection(a.section || '');
  }, [open, page]); // eslint-disable-line react-hooks/exhaustive-deps

  const upload = async file => {
    if (!file) return;
    if (!file.type.startsWith('image/') && !/\.svg$/i.test(file.name || '')) { setError('Tiene que ser una imagen (SVG, PNG, JPG, WebP o GIF).'); return; }
    setBusy(true); setError(null);
    try {
      const ext = (file.type.split('/')[1] || 'png').replace('jpeg', 'jpg').replace('svg+xml', 'svg');
      const named = file.name && /\.[a-z0-9]+$/i.test(file.name) ? file : new File([file], `icono.${ext}`, { type: file.type });
      const d = await api(`${base}&tint=${tint ? 1 : 0}`, { method: 'POST', file: named });
      setImage(d.appearance.icon);
      setKind('image');
      onSaved?.(d.appearance, { keepOpen: true });
    } catch (err) { setError(err.message); } finally { setBusy(false); }
  };

  useEffect(() => {
    if (!open) return undefined;
    const onPaste = e => {
      const item = Array.from(e.clipboardData?.items || []).find(i => i.kind === 'file' && i.type.startsWith('image/'));
      if (item) { e.preventDefault(); upload(item.getAsFile()); }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [open, tint]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!open) return null;

  const icon = kind === 'builtin' ? { type: 'builtin', value: builtin }
    : kind === 'emoji' && emoji.trim() ? { type: 'emoji', value: emoji.trim() }
    : kind === 'image' && image ? { type: 'image', url: image.url, tint }
    : null;
  const draft = { ...page, appearance: { ...(icon ? { icon } : {}), ...(subtitle.trim() ? { subtitle: subtitle.trim() } : {}), ...(section ? { section } : {}) } };
  const draftMeta = getPageMeta(draft);

  const save = async () => {
    setBusy(true); setError(null);
    try {
      const d = await api(base, {
        method: 'PUT',
        body: { icon: icon && icon.type === 'image' ? { type: 'image', tint } : icon, subtitle: subtitle.trim(), section: section || null },
      });
      onSaved?.(d.appearance);
      onClose();
    } catch (err) { setError(err.message); } finally { setBusy(false); }
  };

  return (
    <Modal open={open} onClose={onClose} title={`Icono de «${page.title}»`} width={600}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
        {/* Vista previa: el menú y la tarjeta de la portada */}
        <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap', alignItems: 'stretch' }}>
          <div style={{ flex: '1 1 200px', padding: '10px', borderRadius: '10px', background: 'var(--bg-sidebar, rgba(0,0,0,0.25))', border: '1px solid var(--border)' }}>
            <div style={{ color: 'var(--text-6)', fontSize: '10px', fontWeight: 700, letterSpacing: '0.12em', textTransform: 'uppercase', padding: '0 6px 6px' }}>
              {isMainIndexPage(draft) ? 'Páginas índice' : 'Más'}
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '9px', padding: '6px', color: 'var(--text-4)', fontSize: '13px' }}>
              <span style={{ color: 'var(--text-5)', display: 'flex' }}><IndexPageIcon page={draft} /></span>{page.title}
            </div>
          </div>
          <div style={{ flex: '1 1 200px', padding: '14px 16px', borderRadius: '10px', background: 'var(--bg-card)', border: '1px solid var(--border-card)', display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <span style={{ color: 'var(--accent-2)', display: 'flex' }}><IndexPageIcon page={draft} size={22} /></span>
            <span style={{ color: 'var(--text-1)', fontWeight: 700, fontSize: '15px' }}>{page.title}</span>
            {draftMeta.subtitle && <span style={{ color: 'var(--text-5)', fontSize: '12.5px' }}>{draftMeta.subtitle}</span>}
          </div>
        </div>

        <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
          {[['auto', 'Automático'], ['builtin', 'Dibujo'], ['emoji', 'Emoji'], ['image', 'Imagen']].map(([k, l]) => (
            <button key={k} type="button" style={tab(kind === k)} onClick={() => setKind(k)}>{l}</button>
          ))}
        </div>

        {kind === 'auto' && (
          <div style={{ color: 'var(--text-5)', fontSize: '13px', lineHeight: 1.6 }}>
            Se elige solo según el título de la página (como hasta ahora).
          </div>
        )}

        {kind === 'builtin' && (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(48px, 1fr))', gap: '8px', justifyItems: 'center' }}>
            {BUILTIN_ICONS.map(([key, label]) => (
              <button key={key} type="button" title={label} aria-label={label} onClick={() => setBuiltin(key)} style={cell(builtin === key)}>
                <IndexPageIcon page={{ ...page, appearance: { icon: { type: 'builtin', value: key } } }} size={22} />
              </button>
            ))}
          </div>
        )}

        {kind === 'emoji' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
              <Input value={emoji} onChange={e => setEmoji(e.target.value.slice(0, 16))} placeholder="Escribe o pega un emoji" style={{ maxWidth: '220px' }} />
              <span style={{ color: 'var(--text-6)', fontSize: '12px' }}>o elige uno:</span>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(40px, 1fr))', gap: '6px' }}>
              {EMOJIS.map(e => (
                <button key={e} type="button" onClick={() => setEmoji(e)} aria-label={`Emoji ${e}`} style={{ ...cell(emoji === e), width: 40, height: 40, fontSize: '20px' }}>{e}</button>
              ))}
            </div>
          </div>
        )}

        {kind === 'image' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            <input ref={fileRef} type="file" accept="image/svg+xml,.svg,image/png,image/jpeg,image/webp,image/gif" hidden onChange={e => { upload(e.target.files?.[0]); e.target.value = ''; }} />
            <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap' }}>
              <Button onClick={() => fileRef.current?.click()} disabled={busy}>{busy ? 'Subiendo…' : image ? '🖼️ Cambiar imagen' : '🖼️ Subir imagen'}</Button>
              <span style={{ color: 'var(--text-6)', fontSize: '12.5px' }}>SVG, PNG, JPG… o pégala con Ctrl+V</span>
            </div>
            <label style={{ display: 'flex', alignItems: 'flex-start', gap: '10px', color: 'var(--text-2)', fontSize: '14px', cursor: 'pointer' }}>
              <input type="checkbox" checked={tint} onChange={e => setTint(e.target.checked)} style={{ width: 18, height: 18, marginTop: 2, accentColor: 'var(--accent)' }} />
              <span>
                Teñir con el color del tema
                <span style={{ display: 'block', color: 'var(--text-6)', fontSize: '12.5px', marginTop: '2px' }}>
                  Para glifos o siluetas (SVG, o PNG con fondo transparente): se verá del mismo color que el resto de iconos. Quítalo para mostrar la imagen con sus colores.
                </span>
              </span>
            </label>
          </div>
        )}

        <div style={{ borderTop: '1px solid var(--border)', paddingTop: '14px', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '12px' }}>
          <div>
            <Label hint="en la portada">Subtítulo</Label>
            <Input value={subtitle} maxLength={80} onChange={e => setSubtitle(e.target.value)} placeholder={auto.subtitle || 'Sin subtítulo'} />
          </div>
          <div>
            <Label>En el menú, dentro de</Label>
            <select value={section} onChange={e => setSection(e.target.value)} style={{
              width: '100%', background: 'var(--bg-input)', border: '1px solid var(--border-input)', borderRadius: '8px',
              padding: '9px 10px', color: 'var(--text-1)', fontSize: '14px', fontFamily: 'inherit',
            }}>
              <option value="">Automático ({isMainIndexPage({ ...page, appearance: null }) ? 'Páginas índice' : 'Más'})</option>
              <option value="main">Páginas índice</option>
              <option value="more">Más</option>
            </select>
          </div>
        </div>

        <ErrorText>{error}</ErrorText>
        <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end' }}>
          <Button onClick={onClose}>Cancelar</Button>
          <Button variant="primary" onClick={save} disabled={busy || (kind === 'image' && !image) || (kind === 'emoji' && !emoji.trim())}>
            {busy ? 'Guardando…' : 'Guardar'}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
