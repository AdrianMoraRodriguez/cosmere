// Piezas del mapa de combate para el DM: ajustes (imagen, cuadrícula, niebla)
// y fichas sueltas.

import { useEffect, useRef, useState } from 'react';
import { Button, ErrorText, Input, Label, Modal } from '../ui';
import { api } from '../../lib/client';
import { COMBAT_COLORS } from '../../lib/enemies';

export const POLL_MS = 2500;
export const PING_MS = 3200;
const EXT_BY_TYPE = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/gif': 'gif' };

export function namedImage(file) {
  if (!file) return null;
  if (/\.(png|jpe?g|webp|gif|heic|heif|avif|bmp)$/i.test(file.name || '')) return file;
  return new File([file], `mapa.${EXT_BY_TYPE[file.type] || 'png'}`, { type: file.type || 'image/png' });
}

export const toolBtn = active => ({
  minWidth: 44, height: 44, padding: '0 12px', borderRadius: '12px', cursor: 'pointer', fontSize: '13px', fontWeight: 700,
  display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '6px', whiteSpace: 'nowrap',
  background: active ? 'var(--accent)' : 'rgba(12,10,20,0.85)', color: active ? 'var(--accent-contrast)' : '#e5e7eb',
  border: `1px solid ${active ? 'var(--accent)' : 'rgba(255,255,255,0.14)'}`, backdropFilter: 'blur(8px)',
});

const pill = active => ({
  padding: '6px 12px', borderRadius: '99px', fontSize: '13px', cursor: 'pointer', whiteSpace: 'nowrap',
  border: `1px solid ${active ? 'var(--accent)' : 'var(--border-input)'}`,
  background: active ? 'var(--bg-active)' : 'var(--bg-input)', color: active ? 'var(--text-1)' : 'var(--text-3)', fontWeight: active ? 700 : 500,
});

function Row({ label, children }) {
  return <div><Label>{label}</Label>{children}</div>;
}

function Slider({ value, min, max, step = 1, onChange }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
      <input type="range" min={min} max={max} step={step} value={value} onChange={e => onChange(Number(e.target.value))} style={{ flex: 1, accentColor: 'var(--accent)' }} />
      <input type="number" value={Math.round(value * 10) / 10} step={step} onChange={e => onChange(Number(e.target.value))}
        style={{ width: '70px', background: 'var(--bg-input)', border: '1px solid var(--border-input)', borderRadius: '8px', padding: '5px 8px', color: 'var(--text-1)', fontSize: '14px' }} />
    </div>
  );
}

// ── Ajustes del mapa (DM) ────────────────────────────────────────────────────

export function MapSettings({ open, onClose, campaignId, map, onPatch, onUploaded }) {
  const fileRef = useRef(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [link, setLink] = useState('');
  const base = `/api/campaigns/${encodeURIComponent(campaignId)}/maps/${map.id}`;

  const upload = async file => {
    if (!file) return;
    setBusy(true); setError(null);
    try { await api(`${base}/image`, { method: 'POST', file: namedImage(file) }); onUploaded(); }
    catch (err) { setError(err.message); }
    finally { setBusy(false); }
  };

  // Pegar una imagen copiada mientras están abiertos los ajustes.
  useEffect(() => {
    if (!open) return undefined;
    const onPaste = e => {
      const item = Array.from(e.clipboardData?.items || []).find(i => i.kind === 'file' && i.type.startsWith('image/'));
      if (item) { e.preventDefault(); upload(item.getAsFile()); }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  const g = map.grid;
  const setGrid = patch => onPatch({ grid: { ...g, ...patch } });

  if (!open) return null;
  return (
    <div style={{
      position: 'absolute', top: 0, right: 0, bottom: 0, width: 'min(360px, 100%)', zIndex: 120, overflowY: 'auto',
      background: 'linear-gradient(var(--bg-panel), var(--bg-panel)), var(--body-gradient), #08070c', borderLeft: '1px solid var(--border)',
      boxShadow: '-10px 0 40px rgba(0,0,0,0.5)', padding: '14px 16px 30px', display: 'flex', flexDirection: 'column', gap: '16px',
    }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
        <div style={{ flex: 1, color: 'var(--text-1)', fontWeight: 700, fontSize: '16px' }}>⚙️ Ajustes del mapa</div>
        <button type="button" onClick={onClose} aria-label="Cerrar ajustes" style={{ background: 'none', border: 'none', color: 'var(--text-4)', fontSize: '20px', cursor: 'pointer', width: 40, height: 40 }}>✕</button>
      </div>

      <Row label="Imagen">
        <input ref={fileRef} type="file" accept="image/*" hidden onChange={e => { upload(e.target.files?.[0]); e.target.value = ''; }} />
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          <Button onClick={() => fileRef.current?.click()} disabled={busy}>{busy ? 'Subiendo…' : map.imageUrl ? '🖼️ Cambiar imagen' : '🖼️ Subir imagen'}</Button>
          <div style={{ color: 'var(--text-6)', fontSize: '12px' }}>También puedes copiar una imagen y pegarla aquí (Ctrl+V), o pegar su enlace:</div>
          <div style={{ display: 'flex', gap: '6px' }}>
            <Input value={link} onChange={e => setLink(e.target.value)} placeholder="https://…/mapa.jpg" inputMode="url" style={{ minWidth: 0 }} />
            <Button disabled={!/^https:\/\//i.test(link.trim())} onClick={async () => { await onPatch({ imageUrl: link.trim() }); setLink(''); }}>Usar</Button>
          </div>
        </div>
      </Row>

      <div style={{ borderTop: '1px solid var(--border)', paddingTop: '14px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
        <label style={{ display: 'flex', alignItems: 'center', gap: '10px', color: 'var(--text-1)', fontWeight: 600, cursor: 'pointer' }}>
          <input type="checkbox" checked={g.enabled} onChange={e => setGrid({ enabled: e.target.checked })} style={{ width: 18, height: 18, accentColor: 'var(--accent)' }} />
          Cuadrícula
        </label>
        <div style={{ color: 'var(--text-6)', fontSize: '12px', marginTop: '-6px' }}>
          Ajusta el tamaño hasta que encaje con las casillas del mapa. Las fichas miden una casilla y se colocan en el centro.
        </div>
        <Row label="Tamaño de casilla (px)"><Slider value={g.size} min={10} max={300} onChange={v => setGrid({ size: v })} /></Row>
        <Row label="Desplazar horizontal"><Slider value={g.offsetX} min={0} max={Math.round(g.size)} onChange={v => setGrid({ offsetX: v })} /></Row>
        <Row label="Desplazar vertical"><Slider value={g.offsetY} min={0} max={Math.round(g.size)} onChange={v => setGrid({ offsetY: v })} /></Row>
        <Row label="Cada casilla son">
          <div style={{ display: 'flex', gap: '6px' }}>
            <Input type="number" step="0.5" min="0" value={g.unit} onChange={e => setGrid({ unit: Number(e.target.value) })} style={{ width: '90px' }} />
            <Input value={g.unitLabel} onChange={e => setGrid({ unitLabel: e.target.value })} placeholder="m" maxLength={12} style={{ width: '90px' }} />
          </div>
        </Row>
      </div>

      <div style={{ borderTop: '1px solid var(--border)', paddingTop: '14px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
        <label style={{ display: 'flex', alignItems: 'center', gap: '10px', color: 'var(--text-1)', fontWeight: 600, cursor: 'pointer' }}>
          <input type="checkbox" checked={map.fog.enabled} onChange={e => onPatch({ fog: { ...map.fog, enabled: e.target.checked } })} style={{ width: 18, height: 18, accentColor: 'var(--accent)' }} />
          Niebla de guerra
        </label>
        <div style={{ color: 'var(--text-6)', fontSize: '12px', marginTop: '-4px' }}>
          Los jugadores solo ven las zonas descubiertas. Usa la herramienta 🌫️ del mapa para descubrir o tapar arrastrando.
        </div>
        {map.fog.enabled && (
          <div style={{ display: 'flex', gap: '8px' }}>
            <Button size="sm" onClick={() => onPatch({ fog: { ...map.fog, revealed: [] } })}>Tapar todo</Button>
            <Button size="sm" onClick={() => onPatch({ fog: { ...map.fog, revealed: [{ x: -50000, y: -50000, w: 100000, h: 100000 }] } })}>Descubrir todo</Button>
          </div>
        )}
      </div>

      <ErrorText>{error}</ErrorText>
    </div>
  );
}

// ── Añadir ficha suelta (DM) ─────────────────────────────────────────────────

export function NewTokenModal({ open, onClose, onCreate }) {
  const [label, setLabel] = useState('');
  const [color, setColor] = useState('');
  const [image, setImage] = useState('');
  const [kind, setKind] = useState('npc');
  const [hidden, setHidden] = useState(false);
  useEffect(() => { if (open) { setLabel(''); setColor(''); setImage(''); setKind('npc'); setHidden(false); } }, [open]);
  return (
    <Modal open={open} onClose={onClose} title="Ficha suelta (PNJ, objeto, trampa…)" width={420}>
      <form onSubmit={e => { e.preventDefault(); if (label.trim()) onCreate({ label: label.trim(), color: color || null, image: image.trim() || null, kind, hidden }); }}
        style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
        <Row label="Nombre"><Input autoFocus value={label} onChange={e => setLabel(e.target.value)} placeholder="Cofre, Mercader, Trampa…" maxLength={60} /></Row>
        <Row label="Color">
          <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
            <button type="button" onClick={() => setColor('')} style={{ ...pill(!color), padding: '4px 10px' }}>Por defecto</button>
            {COMBAT_COLORS.map(c => (
              <button key={c.key} type="button" title={c.name} onClick={() => setColor(c.key)} style={{
                width: 28, height: 28, borderRadius: '50%', background: c.hex, cursor: 'pointer',
                border: color === c.key ? '3px solid var(--text-1)' : '2px solid rgba(0,0,0,0.4)',
              }} />
            ))}
          </div>
        </Row>
        <Row label="Imagen (enlace, opcional)"><Input value={image} onChange={e => setImage(e.target.value)} placeholder="https://…" inputMode="url" /></Row>
        <label style={{ display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--text-2)', fontSize: '14px' }}>
          <input type="checkbox" checked={hidden} onChange={e => setHidden(e.target.checked)} style={{ accentColor: 'var(--accent)' }} />
          Oculta (solo la ves tú hasta que la muestres)
        </label>
        <Button variant="primary" type="submit" disabled={!label.trim()}>Añadir al centro del mapa</Button>
      </form>
    </Modal>
  );
}

