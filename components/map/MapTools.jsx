// Piezas del mapa de combate para el DM: ajustes (imagen, cuadrícula, niebla)
// y fichas sueltas.

import { useEffect, useRef, useState } from 'react';
import { Button, ErrorText, Input, Label, Modal } from '../ui';
import { api } from '../../lib/client';
import { COMBAT_COLORS } from '../../lib/enemies';

export const POLL_MS = 2500;
export const PING_MS = 3200;
// Cada jugador puede señalar como mucho una vez cada 3 s.
export const PING_COOLDOWN_MS = 3000;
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

// Grupo de botones secundarios de una herramienta (en la barra del mapa).
export const subGroup = {
  display: 'inline-flex', gap: '4px', padding: '3px', borderRadius: '14px', background: 'rgba(12,10,20,0.55)',
  border: '1px solid rgba(255,255,255,0.08)', flexWrap: 'wrap',
};

const mini = active => ({
  padding: '3px 9px', borderRadius: '99px', fontSize: '12px', cursor: 'pointer', whiteSpace: 'nowrap', fontFamily: 'inherit',
  border: `1px solid ${active ? '#fbbf24' : 'rgba(255,255,255,0.18)'}`, background: active ? 'rgba(251,191,36,0.2)' : 'transparent',
  color: active ? '#fde68a' : '#d1d5db', fontWeight: active ? 700 : 500,
});

// Movimiento de una ficha (por acción), editable.
export function MovementField({ token, unit, onSave }) {
  const [value, setValue] = useState(token.movement ?? '');
  useEffect(() => { setValue(token.movement ?? ''); }, [token.id, token.movement]);
  const commit = () => {
    const n = Number(String(value).replace(',', '.'));
    const next = value === '' ? null : Number.isFinite(n) && n >= 0 ? n : token.movement ?? null;
    if (next !== (token.movement ?? null)) onSave(next);
  };
  return (
    <label title="Movimiento por acción (la regla lo usa para contar acciones)" style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', color: '#d1d5db', fontSize: '12px' }}>
      🏃
      <input value={value} onChange={e => setValue(e.target.value)} onBlur={commit} onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur(); }}
        inputMode="decimal" placeholder="—" aria-label="Movimiento por acción"
        style={{ width: 46, padding: '3px 6px', borderRadius: '8px', border: '1px solid rgba(255,255,255,0.2)', background: 'rgba(0,0,0,0.35)', color: '#fff', fontSize: '12.5px', textAlign: 'center' }} />
      <span style={{ color: '#9ca3af' }}>{unit || ''}/acc.</span>
    </label>
  );
}

// Luz que lleva una ficha (antorcha, linterna…).
export function TokenLightControls({ light, onChange }) {
  const on = Boolean(light?.on);
  const base = light || { radius: 4, on: true, cone: false, dir: 0, angle: 60, color: '#ffcf6e' };
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', flexWrap: 'wrap' }}>
      <button type="button" style={mini(on)} onClick={() => onChange(on ? { ...base, on: false } : { ...base, on: true })} title="Luz que lleva la ficha">🔥 {on ? 'Luz' : 'Sin luz'}</button>
      {on && [2, 4, 6, 8].map(r => <button key={r} type="button" style={mini(base.radius === r)} onClick={() => onChange({ ...base, radius: r })}>{r}</button>)}
      {on && <button type="button" style={mini(base.cone)} onClick={() => onChange({ ...base, cone: !base.cone })} title="Luz en cono (linterna)">◣</button>}
      {on && base.cone && (
        <input type="range" min="-180" max="180" step="15" value={base.dir} onChange={e => onChange({ ...base, dir: Number(e.target.value) })}
          aria-label="Hacia dónde apunta" title="Hacia dónde apunta" style={{ width: 80, accentColor: '#fbbf24' }} />
      )}
    </span>
  );
}

const LIGHT_COLORS = ['#ffcf6e', '#ff8a3d', '#fef3c7', '#93c5fd', '#a7f3d0', '#c4b5fd', '#f87171'];

// Luz fija seleccionada (DM).
export function LightPanel({ light, onChange, onDelete, onClose }) {
  return (
    <div style={{
      pointerEvents: 'auto', display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', padding: '8px 12px', borderRadius: '14px',
      background: 'rgba(12,10,20,0.92)', border: `1px solid ${light.color}`, backdropFilter: 'blur(8px)', maxWidth: '100%', color: '#e5e7eb', fontSize: '12.5px',
    }}>
      <button type="button" style={mini(light.on)} onClick={() => onChange({ on: !light.on })}>{light.on ? '💡 Encendida' : '🌑 Apagada'}</button>
      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
        Radio
        <input type="range" min="0.5" max="20" step="0.5" value={light.radius} onChange={e => onChange({ radius: Number(e.target.value) })} style={{ width: 90, accentColor: light.color }} />
        <span style={{ minWidth: 52 }}>{light.radius} cas.</span>
      </span>
      <button type="button" style={mini(light.cone)} onClick={() => onChange({ cone: !light.cone })} title="Luz en cono">◣ Cono</button>
      {light.cone && (
        <>
          <input type="range" min="-180" max="180" step="5" value={light.dir} onChange={e => onChange({ dir: Number(e.target.value) })} aria-label="Dirección" title="Dirección" style={{ width: 90, accentColor: light.color }} />
          {[30, 60, 90, 120].map(a => <button key={a} type="button" style={mini(light.angle === a)} onClick={() => onChange({ angle: a })}>{a}°</button>)}
        </>
      )}
      <span style={{ display: 'inline-flex', gap: '3px' }}>
        {LIGHT_COLORS.map(c => (
          <button key={c} type="button" aria-label={`Color ${c}`} onClick={() => onChange({ color: c })} style={{
            width: 18, height: 18, borderRadius: '50%', background: c, cursor: 'pointer', border: light.color === c ? '2px solid #fff' : '1px solid rgba(0,0,0,0.5)',
          }} />
        ))}
      </span>
      <button type="button" style={{ ...mini(false), color: '#fca5a5' }} onClick={onDelete}>Quitar</button>
      <button type="button" onClick={onClose} aria-label="Cerrar" style={{ background: 'none', border: 'none', color: '#9ca3af', cursor: 'pointer', fontSize: '14px' }}>✕</button>
    </div>
  );
}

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

const segBtn = on => ({
  flex: '1 1 auto', padding: '7px 10px', borderRadius: '8px', fontSize: '13px', fontWeight: 600, cursor: 'pointer', whiteSpace: 'nowrap',
  border: `1px solid ${on ? 'var(--accent)' : 'var(--border)'}`,
  background: on ? 'color-mix(in srgb, var(--accent) 18%, transparent)' : 'var(--bg-2, transparent)',
  color: on ? 'var(--text-1)' : 'var(--text-3)',
});

export const PING_MODES = [
  ['on', '📍', 'Normales', 'Señalan donde tocan'],
  ['fuzzy', '🎲', 'Imprecisas', 'Caen al azar dentro de un radio'],
  ['off', '🚫', 'Desactivadas', 'No pueden señalar'],
];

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

      <div style={{ borderTop: '1px solid var(--border)', paddingTop: '14px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
        <label style={{ display: 'flex', alignItems: 'center', gap: '10px', color: 'var(--text-1)', fontWeight: 600, cursor: 'pointer' }}>
          <input type="checkbox" checked={map.fog.enabled} onChange={e => onPatch({ fog: { ...map.fog, enabled: e.target.checked } })} style={{ width: 18, height: 18, accentColor: 'var(--accent)' }} />
          Niebla de guerra
        </label>
        <div style={{ color: 'var(--text-6)', fontSize: '12px', marginTop: '-6px', lineHeight: 1.5 }}>
          Los jugadores ven alrededor de sus PJ y lo que esté iluminado. Las paredes (🧱) cortan la visión; las luces (💡) iluminan.
          Con 🌫️ puedes revelar o tapar zonas a mano.
        </div>
        {map.fog.enabled && (
          <>
            <Row label={`Visión de los PJ: ${map.fog.pcVision > 0 ? `${map.fog.pcVision} casillas` : 'sin límite (de día)'}`}>
              <Slider value={map.fog.pcVision} min={0} max={30} step={0.5} onChange={v => onPatch({ fog: { ...map.fog, pcVision: Math.max(0, v) } })} />
            </Row>
            <div style={{ color: 'var(--text-6)', fontSize: '12px', marginTop: '-6px' }}>0 = ven hasta donde les dejen las paredes (exteriores de día).</div>
            <div>
              <div style={{ color: 'var(--text-3)', fontSize: '13px', marginBottom: '6px' }}>Visión del grupo</div>
              <div style={{ display: 'flex', gap: '6px' }}>
                <button type="button" style={segBtn(map.fog.shared !== false)} onClick={() => onPatch({ fog: { ...map.fog, shared: true } })}>👥 Compartida</button>
                <button type="button" style={segBtn(map.fog.shared === false)} onClick={() => onPatch({ fog: { ...map.fog, shared: false } })}>👤 Individual</button>
              </div>
              <div style={{ color: 'var(--text-6)', fontSize: '12px', marginTop: '6px', lineHeight: 1.5 }}>
                {map.fog.shared === false
                  ? 'Cada jugador ve solo lo que ve su PJ (y recuerda solo lo que él ha explorado). Las fichas de los otros PJ se siguen viendo.'
                  : 'Todos ven lo que ve cualquiera de los PJ.'}
              </div>
            </div>
            <label style={{ display: 'flex', alignItems: 'center', gap: '10px', color: 'var(--text-2)', fontSize: '14px', cursor: 'pointer' }}>
              <input type="checkbox" checked={map.fog.explore} onChange={e => onPatch({ fog: { ...map.fog, explore: e.target.checked } })} style={{ width: 18, height: 18, accentColor: 'var(--accent)' }} />
              Recordar lo explorado (se ve en penumbra)
            </label>
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              <Button size="sm" onClick={() => confirm('¿Olvidar todo lo explorado? Volverá a estar a oscuras lo que no se vea ahora.') && onPatch({ resetExplored: true })}>Olvidar explorado</Button>
              <Button size="sm" disabled={!map.fog.shapes?.length} onClick={() => confirm('¿Quitar todas las zonas reveladas y tapadas a mano?') && onPatch({ fog: { ...map.fog, shapes: [] } })}>Quitar formas ({map.fog.shapes?.length || 0})</Button>
              <Button size="sm" onClick={() => onPatch({ fog: { ...map.fog, shapes: [...(map.fog.shapes || []), { id: Math.random().toString(36).slice(2, 10), op: 'reveal', type: 'rect', x: -50000, y: -50000, w: 100000, h: 100000 }] } })}>Revelar todo</Button>
            </div>
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              <Button size="sm" disabled={!map.walls?.length} onClick={() => confirm('¿Quitar todas las paredes y puertas?') && onPatch({ walls: [] })}>Quitar paredes ({map.walls?.length || 0})</Button>
              <Button size="sm" disabled={!map.lights?.length} onClick={() => confirm('¿Quitar todas las luces del mapa?') && onPatch({ lights: [] })}>Quitar luces ({map.lights?.length || 0})</Button>
            </div>
          </>
        )}
      </div>

      <div style={{ borderTop: '1px solid var(--border)', paddingTop: '14px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
        <div style={{ color: 'var(--text-1)', fontWeight: 600 }}>Señales de los jugadores</div>
        <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
          {PING_MODES.map(([k, icon, label]) => (
            <button key={k} type="button" style={segBtn((map.pings?.mode || 'on') === k)} onClick={() => onPatch({ pings: { mode: k } })}>{icon} {label}</button>
          ))}
        </div>
        {map.pings?.mode === 'fuzzy' && (
          <Row label={`Margen: ${map.pings.radius} ${map.pings.radius === 1 ? 'casilla' : 'casillas'}`}>
            <Slider value={map.pings.radius} min={0.5} max={15} step={0.5} onChange={v => onPatch({ pings: { radius: v } })} />
          </Row>
        )}
        <div style={{ color: 'var(--text-6)', fontSize: '12px', lineHeight: 1.5, marginTop: '-2px' }}>
          {PING_MODES.find(([k]) => k === (map.pings?.mode || 'on'))[3]}. Tú siempre señalas con precisión.
        </div>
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

