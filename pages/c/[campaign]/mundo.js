// Mapa del mundo: mapas con chinchetas enlazadas a la wiki, la posición del
// grupo y su ruta. El DM los prepara y decide qué ve cada uno.

import Link from 'next/link';
import { useRouter } from 'next/router';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import CampaignShell from '../../../components/CampaignShell';
import WorldBoard from '../../../components/world/WorldBoard';
import { namedImage, toolBtn } from '../../../components/map/MapTools';
import { Button, ErrorText, Input, Label, Loading, Modal } from '../../../components/ui';
import { api } from '../../../lib/client';
import { onLive, useLive } from '../../../lib/live';
import { wikiHref } from '../../../lib/wiki';

const ICONS = ['📍', '🏰', '🏙️', '🏘️', '⛺', '🌲', '⛰️', '🌋', '🌊', '🏝️', '⚓', '🗿', '🏛️', '⛩️', '🕳️', '💀', '⚔️', '🐉', '💎', '🔥', '✨', '❓', '⭐', '🚪'];
const COLORS = ['#d4a24c', '#ef4444', '#f97316', '#22c55e', '#14b8a6', '#3b82f6', '#8b5cf6', '#ec4899', '#94a3b8', '#1f2937'];
const VIS = [['dm', 'Solo DM'], ['all', 'Todos'], ['players', 'Jugadores concretos']];

const textarea = {
  width: '100%', minHeight: '90px', background: 'var(--bg-input)', border: '1px solid var(--border-input)', borderRadius: '8px',
  padding: '10px 12px', color: 'var(--text-2)', fontSize: '14px', fontFamily: 'inherit', lineHeight: 1.55, resize: 'vertical',
  outline: 'none', boxSizing: 'border-box',
};
const chip = active => ({
  padding: '6px 12px', borderRadius: '99px', fontSize: '13px', cursor: 'pointer', whiteSpace: 'nowrap', fontFamily: 'inherit',
  background: active ? 'var(--accent)' : 'var(--bg-hover)', color: active ? 'var(--accent-contrast, #fff)' : 'var(--text-3)',
  border: `1px solid ${active ? 'var(--accent)' : 'var(--border-input)'}`, fontWeight: active ? 700 : 500,
});
const panel = {
  background: 'linear-gradient(var(--bg-panel), var(--bg-panel)), var(--body-gradient), #08070c',
  border: '1px solid var(--border)', borderRadius: '12px', boxShadow: '0 12px 40px rgba(0,0,0,0.5)',
};

const readPref = (k, d) => { try { const v = localStorage.getItem(k); return v === null ? d : v === '1'; } catch { return d; } };
const writePref = (k, v) => { try { localStorage.setItem(k, v ? '1' : '0'); } catch { /* nada */ } };

// ── Visibilidad (chips) ─────────────────────────────────────────────────────

function VisibilityPicker({ ctx, value, allowed, onChange }) {
  const players = ctx.members.filter(m => m.role === 'player');
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
      <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
        {VIS.map(([v, l]) => <button key={v} type="button" style={chip(value === v)} onClick={() => onChange(v, allowed)}>{l}</button>)}
      </div>
      {value === 'players' && (
        <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
          {players.map(p => {
            const on = allowed.includes(p.username);
            return (
              <button key={p.username} type="button" style={chip(on)}
                onClick={() => onChange('players', on ? allowed.filter(u => u !== p.username) : [...allowed, p.username])}>
                {p.username}
              </button>
            );
          })}
          {!players.length && <span style={{ color: 'var(--text-6)', fontSize: '12.5px' }}>No hay jugadores en la campaña.</span>}
        </div>
      )}
    </div>
  );
}

// ── Crear / editar chincheta (DM) ───────────────────────────────────────────

function PinModal({ open, onClose, ctx, pin, mapVisible, maps = [], currentMapId, onSave, onDelete }) {
  const [f, setF] = useState(null);
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!open) return;
    setError(null); setQ('');
    setF({
      label: pin?.label || '', icon: pin?.icon || '📍', color: pin?.color || '', pageSlug: pin?.pageSlug || '',
      targetMapId: pin?.targetMap?.id || '',
      note: pin?.note || '', hidden: pin?.hidden ?? false, notify: true,
    });
  }, [open, pin]);
  if (!open || !f) return null;
  const set = patch => setF(x => ({ ...x, ...patch }));
  const isNew = !pin?.id;
  const matches = q.trim()
    ? ctx.pages.filter(p => (p.title + ' ' + p.slug).toLowerCase().includes(q.trim().toLowerCase())).slice(0, 8)
    : [];
  const linked = f.pageSlug ? ctx.pages.find(p => p.slug === f.pageSlug) : null;
  // Si el lugar enlaza a una página y no tiene nombre, se usa su título.
  const pick = p => { set({ pageSlug: p.slug, label: f.label || p.title }); setQ(''); };

  const save = async () => {
    setBusy(true); setError(null);
    try { await onSave(f); onClose(); } catch (err) { setError(err.message); } finally { setBusy(false); }
  };

  return (
    <Modal open={open} onClose={onClose} title={isNew ? 'Nuevo lugar' : 'Editar lugar'} width={560}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
        <div><Label>Nombre</Label><Input value={f.label} onChange={e => set({ label: e.target.value })} maxLength={80} autoFocus placeholder="Ej.: Las Llanuras Quebradas" /></div>

        <div>
          <Label hint="opcional">Página de la wiki</Label>
          {linked ? (
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '8px 10px', borderRadius: '8px', background: 'var(--bg-hover)', border: '1px solid var(--border-input)' }}>
              <span style={{ flex: 1, minWidth: 0, color: 'var(--text-1)', fontSize: '14px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>📄 {linked.title}</span>
              <Button size="sm" variant="ghost" onClick={() => set({ pageSlug: '' })}>Quitar</Button>
            </div>
          ) : (
            <>
              <Input value={q} onChange={e => setQ(e.target.value)} placeholder="Busca una página para enlazarla…" />
              {matches.length > 0 && (
                <div style={{ marginTop: '6px', display: 'flex', flexDirection: 'column', gap: '2px', maxHeight: '180px', overflowY: 'auto' }}>
                  {matches.map(p => (
                    <button key={p.slug} type="button" onClick={() => pick(p)} style={{
                      textAlign: 'left', background: 'var(--bg-hover)', border: '1px solid var(--border)', borderRadius: '6px',
                      padding: '7px 10px', color: 'var(--text-2)', fontSize: '13.5px', cursor: 'pointer', fontFamily: 'inherit',
                    }}>{p.title}</button>
                  ))}
                </div>
              )}
            </>
          )}
        </div>

        {maps.some(m => m.id !== currentMapId) && (
          <div>
            <Label hint="opcional">Lleva a otro mapa</Label>
            <select value={f.targetMapId} onChange={e => {
              const t = maps.find(m => m.id === e.target.value);
              set({ targetMapId: e.target.value, label: f.label || t?.name || '', icon: e.target.value && f.icon === '📍' ? '🗺️' : f.icon });
            }} style={{
              width: '100%', background: 'var(--bg-input)', border: '1px solid var(--border-input)', borderRadius: '8px',
              padding: '9px 10px', color: 'var(--text-1)', fontSize: '14px', fontFamily: 'inherit',
            }}>
              <option value="">— Ninguno —</option>
              {maps.filter(m => m.id !== currentMapId).map(m => (
                <option key={m.id} value={m.id}>{m.name}{m.visibility === 'dm' ? ' (solo DM)' : ''}</option>
              ))}
            </select>
            {f.targetMapId && maps.find(m => m.id === f.targetMapId)?.visibility === 'dm' && (
              <div style={{ color: '#fbbf24', fontSize: '12px', marginTop: '4px' }}>Ese mapa aún es solo tuyo: los jugadores verán el lugar, pero no podrán entrar hasta que lo compartas.</div>
            )}
          </div>
        )}

        <div>
          <Label>Icono</Label>
          <div style={{ display: 'flex', gap: '4px', flexWrap: 'wrap', alignItems: 'center' }}>
            {ICONS.map(i => (
              <button key={i} type="button" onClick={() => set({ icon: i })} aria-label={`Icono ${i}`} style={{
                width: 36, height: 36, borderRadius: '8px', fontSize: '18px', cursor: 'pointer',
                background: f.icon === i ? 'var(--bg-active)' : 'transparent',
                border: `1px solid ${f.icon === i ? 'var(--accent)' : 'var(--border)'}`,
              }}>{i}</button>
            ))}
            <Input value={f.icon} onChange={e => set({ icon: e.target.value.slice(0, 16) })} aria-label="Otro icono" style={{ width: '64px', textAlign: 'center' }} />
          </div>
        </div>

        <div>
          <Label>Color</Label>
          <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
            <button type="button" onClick={() => set({ color: '' })} style={{ ...chip(!f.color), padding: '4px 10px' }}>Del tema</button>
            {COLORS.map(c => (
              <button key={c} type="button" onClick={() => set({ color: c })} aria-label={`Color ${c}`} style={{
                width: 28, height: 28, borderRadius: '50%', background: c, cursor: 'pointer',
                border: f.color === c ? '3px solid #fff' : '2px solid rgba(0,0,0,0.4)',
              }} />
            ))}
          </div>
        </div>

        <div>
          <Label hint="la ven quienes ven el lugar">Nota</Label>
          <textarea style={textarea} value={f.note} maxLength={2000} onChange={e => set({ note: e.target.value })} placeholder="Qué se sabe de este sitio…" />
        </div>

        <label style={{ display: 'flex', alignItems: 'center', gap: '10px', color: 'var(--text-2)', fontSize: '14px', cursor: 'pointer' }}>
          <input type="checkbox" checked={f.hidden} onChange={e => set({ hidden: e.target.checked })} style={{ width: 18, height: 18, accentColor: 'var(--accent)' }} />
          🙈 Oculto: solo lo ves tú hasta que lo reveles
        </label>
        {mapVisible && !f.hidden && (isNew || pin?.hidden) && (
          <label style={{ display: 'flex', alignItems: 'center', gap: '10px', color: 'var(--text-2)', fontSize: '14px', cursor: 'pointer' }}>
            <input type="checkbox" checked={f.notify} onChange={e => set({ notify: e.target.checked })} style={{ width: 18, height: 18, accentColor: 'var(--accent)' }} />
            🔔 Avisar a los jugadores
          </label>
        )}

        <ErrorText>{error}</ErrorText>
        <div style={{ display: 'flex', gap: '8px', justifyContent: 'space-between', flexWrap: 'wrap' }}>
          {!isNew ? <Button variant="ghost" onClick={async () => { if (confirm(`¿Borrar «${pin.label}»?`)) { await onDelete(); onClose(); } }}>🗑️ Borrar</Button> : <span />}
          <div style={{ display: 'flex', gap: '8px' }}>
            <Button onClick={onClose}>Cancelar</Button>
            <Button variant="primary" onClick={save} disabled={busy || !f.label.trim()}>{busy ? 'Guardando…' : 'Guardar'}</Button>
          </div>
        </div>
      </div>
    </Modal>
  );
}

// ── Nuevo mapa (DM) ─────────────────────────────────────────────────────────

function NewMapModal({ open, onClose, ctx, onCreated }) {
  const [name, setName] = useState('');
  const [vis, setVis] = useState({ v: 'dm', a: [] });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  useEffect(() => { if (open) { setName(''); setVis({ v: 'dm', a: [] }); setError(null); } }, [open]);
  const create = async () => {
    setBusy(true); setError(null);
    try {
      const { id } = await api(`/api/campaigns/${encodeURIComponent(ctx.campaign.id)}/world`, {
        method: 'POST', body: { name, visibility: vis.v, allowedUsers: vis.a },
      });
      await onCreated(id);
      onClose();
    } catch (err) { setError(err.message); } finally { setBusy(false); }
  };
  return (
    <Modal open={open} onClose={onClose} title="Nuevo mapa del mundo" width={480}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
        <div><Label>Nombre</Label><Input value={name} onChange={e => setName(e.target.value)} maxLength={120} autoFocus placeholder="Ej.: Roshar, Kholinar, Luthadel…" onKeyDown={e => { if (e.key === 'Enter' && name.trim()) create(); }} /></div>
        <div>
          <Label>¿Quién lo ve?</Label>
          <VisibilityPicker ctx={ctx} value={vis.v} allowed={vis.a} onChange={(v, a) => setVis({ v, a })} />
          <div style={{ color: 'var(--text-6)', fontSize: '12px', marginTop: '6px' }}>Puedes empezar en «Solo DM», prepararlo y compartirlo después.</div>
        </div>
        <ErrorText>{error}</ErrorText>
        <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end' }}>
          <Button onClick={onClose}>Cancelar</Button>
          <Button variant="primary" onClick={create} disabled={busy || !name.trim()}>{busy ? 'Creando…' : 'Crear mapa'}</Button>
        </div>
      </div>
    </Modal>
  );
}

// ── Ajustes del mapa (DM) ───────────────────────────────────────────────────

function WorldSettings({ open, onClose, ctx, map, onPatch, onUploaded, onDeleted }) {
  const fileRef = useRef(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [link, setLink] = useState('');
  const [name, setName] = useState(map.name);
  const [desc, setDesc] = useState(map.description || '');
  const [notifyShare, setNotifyShare] = useState(true);
  const base = `/api/campaigns/${encodeURIComponent(ctx.campaign.id)}/world/${map.id}`;
  useEffect(() => { setName(map.name); setDesc(map.description || ''); }, [map.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const run = async fn => {
    setBusy(true); setError(null);
    try { await fn(); } catch (err) { setError(err.message); } finally { setBusy(false); }
  };
  const upload = file => file && run(async () => { await api(`${base}/image`, { method: 'POST', file: namedImage(file) }); await onUploaded(); });

  useEffect(() => {
    if (!open) return undefined;
    const onPaste = e => {
      const item = Array.from(e.clipboardData?.items || []).find(i => i.kind === 'file' && i.type.startsWith('image/'));
      if (item) { e.preventDefault(); upload(item.getAsFile()); }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!open) return null;
  const sec = { borderTop: '1px solid var(--border)', paddingTop: '14px', display: 'flex', flexDirection: 'column', gap: '10px' };
  return (
    <div style={{
      ...panel, position: 'absolute', top: 0, right: 0, bottom: 0, width: 'min(380px, 100%)', zIndex: 120, overflowY: 'auto',
      borderRadius: 0, borderWidth: '0 0 0 1px', padding: '14px 16px 30px', display: 'flex', flexDirection: 'column', gap: '14px',
      overscrollBehavior: 'contain',
    }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
        <div style={{ flex: 1, color: 'var(--text-1)', fontWeight: 700, fontSize: '16px' }}>⚙️ Ajustes del mapa</div>
        <button type="button" onClick={onClose} aria-label="Cerrar ajustes" style={{ background: 'none', border: 'none', color: 'var(--text-4)', fontSize: '20px', cursor: 'pointer', width: 40, height: 40 }}>✕</button>
      </div>

      <div><Label>Nombre</Label>
        <Input value={name} maxLength={120} onChange={e => setName(e.target.value)} onBlur={() => name.trim() && name !== map.name && run(() => onPatch({ name }))} />
      </div>
      <div><Label hint="opcional, la ven todos">Descripción</Label>
        <textarea style={{ ...textarea, minHeight: '70px' }} value={desc} maxLength={2000} onChange={e => setDesc(e.target.value)}
          onBlur={() => desc !== (map.description || '') && run(() => onPatch({ description: desc }))} />
      </div>

      <div style={sec}>
        <Label>Imagen</Label>
        <input ref={fileRef} type="file" accept="image/*" hidden onChange={e => { upload(e.target.files?.[0]); e.target.value = ''; }} />
        <Button onClick={() => fileRef.current?.click()} disabled={busy}>{busy ? 'Subiendo…' : map.imageUrl ? '🖼️ Cambiar imagen' : '🖼️ Subir imagen'}</Button>
        <div style={{ color: 'var(--text-6)', fontSize: '12px' }}>También puedes pegar una imagen copiada (Ctrl+V) o su enlace. Para mapas muy grandes, mejor un enlace:</div>
        <div style={{ display: 'flex', gap: '6px' }}>
          <Input value={link} onChange={e => setLink(e.target.value)} placeholder="https://…/mapa.jpg" inputMode="url" style={{ minWidth: 0 }} />
          <Button disabled={!/^https:\/\//i.test(link.trim())} onClick={() => run(async () => { await onPatch({ imageUrl: link.trim() }); setLink(''); })}>Usar</Button>
        </div>
      </div>

      <div style={sec}>
        <Label>¿Quién lo ve?</Label>
        <VisibilityPicker ctx={ctx} value={map.visibility} allowed={map.allowedUsers || []}
          onChange={(v, a) => run(() => onPatch({ visibility: v, allowedUsers: a, notify: notifyShare }))} />
        <label style={{ display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--text-4)', fontSize: '13px', cursor: 'pointer' }}>
          <input type="checkbox" checked={notifyShare} onChange={e => setNotifyShare(e.target.checked)} style={{ accentColor: 'var(--accent)' }} />
          Avisar a quien empiece a verlo
        </label>
      </div>

      <div style={sec}>
        <Label>El grupo</Label>
        {map.party ? (
          <>
            <label style={{ display: 'flex', alignItems: 'center', gap: '10px', color: 'var(--text-2)', fontSize: '14px', cursor: 'pointer' }}>
              <input type="checkbox" checked={map.party.visible} onChange={e => run(() => onPatch({ party: { visible: e.target.checked } }))} style={{ width: 18, height: 18, accentColor: 'var(--accent)' }} />
              Los jugadores ven al grupo y su ruta
            </label>
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              <Button size="sm" disabled={!map.route?.length} onClick={() => confirm('¿Borrar la ruta recorrida?') && run(() => onPatch({ route: [] }))}>🧹 Borrar ruta ({Math.max(0, (map.route?.length || 0) - 1)} tramos)</Button>
              <Button size="sm" variant="ghost" onClick={() => confirm('¿Quitar al grupo del mapa? También se borra la ruta.') && run(() => onPatch({ party: null, route: [] }))}>Quitar del mapa</Button>
            </div>
          </>
        ) : (
          <div style={{ color: 'var(--text-5)', fontSize: '13px' }}>Usa 🚩 en la barra y toca el mapa para poner al grupo.</div>
        )}
      </div>

      <div style={sec}>
        <Button variant="ghost" onClick={() => confirm(`¿Borrar el mapa «${map.name}» con todas sus chinchetas?`) && run(async () => { await api(base, { method: 'DELETE' }); await onDeleted(); })}>
          🗑️ Borrar este mapa
        </Button>
      </div>
      <ErrorText>{error}</ErrorText>
    </div>
  );
}

// ── Página ───────────────────────────────────────────────────────────────────

function World({ ctx }) {
  const router = useRouter();
  const isDM = ctx.isDM;
  const campaignId = ctx.campaign.id;
  const apiBase = `/api/campaigns/${encodeURIComponent(campaignId)}/world`;
  useLive(campaignId);

  const [maps, setMaps] = useState(null);
  const [mapId, setMapId] = useState(null);
  const [data, setData] = useState(null);        // { map, pins }
  const [error, setError] = useState(null);
  const [mode, setMode] = useState('view');      // view | pin | party | edit
  const [selected, setSelected] = useState(null);
  const [pinModal, setPinModal] = useState(null); // { pin } o { x, y }
  const [newMap, setNewMap] = useState(false);
  const [settings, setSettings] = useState(false);
  const [listOpen, setListOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [labels, setLabels] = useState(true);
  const [trail, setTrail] = useState(true);
  const [height, setHeight] = useState(500);
  const [uploading, setUploading] = useState(false);
  const wrapRef = useRef(null);
  const boardRef = useRef(null);
  const fileRef = useRef(null);
  const focusPin = useRef(null);
  const [focusReq, setFocusReq] = useState(null);
  useEffect(() => {
    if (!focusReq || !boardRef.current) return;
    boardRef.current.focus(focusReq.x, focusReq.y);
    setFocusReq(null);
  }, [focusReq, data]);

  useEffect(() => { setLabels(readPref('arcanum:world-labels', true)); setTrail(readPref('arcanum:world-trail', true)); }, []);

  useLayoutEffect(() => {
    const measure = () => {
      const top = wrapRef.current?.getBoundingClientRect().top ?? 0;
      setHeight(Math.max(320, window.innerHeight - top - 10));
    };
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [maps, data]);

  const loadMaps = useCallback(async () => {
    try {
      const d = await api(apiBase);
      setMaps(d.maps);
      return d.maps;
    } catch (err) { setError(err.message); return null; }
  }, [apiBase]);

  const loadMap = useCallback(async id => {
    if (!id) { setData(null); return; }
    try {
      const d = await api(`${apiBase}/${id}`);
      setData(d);
      if (focusPin.current) {
        const pin = d.pins.find(p => p.id === focusPin.current);
        focusPin.current = null;
        if (pin) { setSelected(pin.id); setFocusReq({ x: pin.x, y: pin.y }); }
      }
    } catch (err) {
      if (err.status === 404) { setData(null); setMapId(null); loadMaps(); } else setError(err.message);
    }
  }, [apiBase, loadMaps]);

  // Primera carga: ?mapa=…&lugar=…
  useEffect(() => {
    if (!router.isReady) return;
    loadMaps().then(list => {
      if (!list) return;
      const wanted = typeof router.query.mapa === 'string' ? router.query.mapa : null;
      if (typeof router.query.lugar === 'string') focusPin.current = router.query.lugar;
      setMapId(list.find(m => m.id === wanted)?.id || list[0]?.id || null);
    });
  }, [router.isReady, campaignId]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { setSelected(null); setSettings(false); setMode('view'); loadMap(mapId); }, [mapId]); // eslint-disable-line react-hooks/exhaustive-deps

  // La dirección refleja el mapa abierto (para recargar o compartir el enlace).
  useEffect(() => {
    if (!router.isReady || !mapId || router.query.mapa === mapId) return;
    router.replace({ pathname: router.pathname, query: { campaign: campaignId, mapa: mapId } }, undefined, { shallow: true, scroll: false });
  }, [mapId]); // eslint-disable-line react-hooks/exhaustive-deps

  // Ir a otro mapa (y, si se dice, centrar en uno de sus lugares).
  const goToMap = (id, pinId = null) => {
    focusPin.current = pinId;
    if (id === mapId) loadMap(id); else setMapId(id);
  };

  // Cambios del DM en tiempo real (y cada 30 s por si acaso).
  const mapIdRef = useRef(mapId);
  mapIdRef.current = mapId;
  useEffect(() => onLive(event => {
    if (event !== 'world' && event !== 'resync') return;
    loadMaps().then(list => {
      if (!list) return;
      const cur = mapIdRef.current;
      if (cur && !list.some(m => m.id === cur)) setMapId(list[0]?.id || null);
      else if (!cur && list.length) setMapId(list[0].id);
      else loadMap(cur);
    });
  }), [loadMaps, loadMap]);
  useEffect(() => {
    const t = setInterval(() => { if (document.visibilityState === 'visible' && mapIdRef.current) loadMap(mapIdRef.current); }, 30000);
    return () => clearInterval(t);
  }, [loadMap]);

  const map = data?.map?.id === mapId ? data.map : null;
  const pins = useMemo(() => (map ? data.pins : []), [map, data]);
  const pin = pins.find(p => p.id === selected) || null;
  const mapVisible = map && map.visibility !== 'dm';

  const patchMap = async body => {
    const d = await api(`${apiBase}/${mapId}`, { method: 'PATCH', body });
    setData(x => (x && x.map.id === d.map.id ? { ...x, map: d.map } : x));
    if (body.name !== undefined || body.visibility !== undefined) loadMaps();
  };
  const savePin = async (f, id) => {
    if (id) {
      const d = await api(`${apiBase}/${mapId}/pins/${id}`, { method: 'PATCH', body: f });
      setData(x => ({ ...x, pins: x.pins.map(p => (p.id === id ? d.pin : p)) }));
    } else {
      const d = await api(`${apiBase}/${mapId}/pins`, { method: 'POST', body: f });
      setData(x => ({ ...x, pins: [...x.pins, d.pin] }));
      setSelected(d.pin.id);
    }
    loadMaps();
  };
  const deletePin = async id => {
    await api(`${apiBase}/${mapId}/pins/${id}`, { method: 'DELETE' });
    setData(x => ({ ...x, pins: x.pins.filter(p => p.id !== id) }));
    setSelected(null);
    loadMaps();
  };

  const onTap = (x, y) => {
    if (x === null) { setSelected(null); return; }
    if (isDM && mode === 'pin') { setPinModal({ x, y }); return; }
    if (isDM && mode === 'party') {
      patchMap({ party: { x, y, visible: map.party ? map.party.visible : true }, trail: trail && !!map.party }).catch(err => setError(err.message));
      return;
    }
    setSelected(null);
  };

  const uploadQuick = async file => {
    if (!file) return;
    setUploading(true); setError(null);
    try { await api(`${apiBase}/${mapId}/image`, { method: 'POST', file: namedImage(file) }); await loadMap(mapId); }
    catch (err) { setError(err.message); } finally { setUploading(false); }
  };

  const filtered = useMemo(() => {
    const t = query.trim().toLowerCase();
    const list = [...pins].sort((a, b) => a.label.localeCompare(b.label, 'es'));
    return t ? list.filter(p => (p.label + ' ' + p.note).toLowerCase().includes(t)) : list;
  }, [pins, query]);

  if (!maps) return error ? <div style={{ padding: '40px', color: 'var(--text-4)' }}>{error}</div> : <Loading />;

  const pageOf = slug => ctx.pages.find(p => p.slug === slug);
  const modeHint = {
    pin: '📍 Toca el mapa donde quieras poner el lugar',
    party: trail ? '🚩 Toca el mapa para mover al grupo (deja rastro)' : '🚩 Toca el mapa para mover al grupo (sin rastro)',
    edit: '✋ Arrastra los lugares o el grupo para recolocarlos',
  }[mode];

  return (
    <div className="arcanum-fullheight" style={{ padding: '12px clamp(8px, 2vw, 20px) 0' }}>
      {/* Cabecera: mapas */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '10px', minWidth: 0 }}>
        <h1 style={{ color: 'var(--text-1)', fontSize: '20px', fontWeight: 700, margin: 0, fontFamily: 'var(--font-display, inherit)', whiteSpace: 'nowrap' }}>🗺️ Mundo</h1>
        <div style={{ display: 'flex', gap: '6px', overflowX: 'auto', flex: 1, minWidth: 0, padding: '2px 0', scrollbarWidth: 'thin' }}>
          {maps.map(m => (
            <button key={m.id} type="button" onClick={() => setMapId(m.id)} style={chip(m.id === mapId)}>
              {m.name}
              {isDM && m.visibility === 'dm' && <span title="Solo lo ves tú" style={{ marginLeft: 6 }}>🔒</span>}
              <span style={{ marginLeft: 6, opacity: 0.65, fontSize: '11.5px' }}>{m.pinCount}</span>
            </button>
          ))}
        </div>
        {isDM && <Button size="sm" onClick={() => setNewMap(true)}>＋ <span className="ft-hide-mobile">Nuevo mapa</span></Button>}
      </div>

      {!maps.length ? (
        <div style={{ ...panel, padding: '48px 24px', textAlign: 'center', display: 'flex', flexDirection: 'column', gap: '12px', alignItems: 'center' }}>
          <div style={{ fontSize: '44px' }}>🗺️</div>
          <div style={{ color: 'var(--text-1)', fontSize: '17px', fontWeight: 700 }}>{isDM ? 'Aún no hay mapas del mundo' : 'El DM aún no ha compartido ningún mapa'}</div>
          <div style={{ color: 'var(--text-5)', fontSize: '13.5px', maxWidth: '460px', lineHeight: 1.6 }}>
            {isDM
              ? 'Sube un mapa de tu mundo, pon chinchetas en los lugares (enlazadas a sus páginas de la wiki), ve revelándolas y marca por dónde va el grupo.'
              : 'Cuando lo haga, aquí verás los lugares que vais descubriendo y por dónde ha pasado el grupo.'}
          </div>
          {isDM && <Button variant="primary" onClick={() => setNewMap(true)}>＋ Crear el primer mapa</Button>}
        </div>
      ) : (
        <div ref={wrapRef} style={{ position: 'relative', height, borderRadius: '12px', overflow: 'hidden', border: '1px solid var(--border)' }}>
          {map && map.imageUrl && (
            <WorldBoard
              ref={boardRef}
              imageUrl={map.imageUrl}
              pins={pins}
              party={map.party}
              route={map.route}
              selectedId={selected}
              isDM={isDM}
              draggable={isDM && mode === 'edit'}
              crosshair={isDM && (mode === 'pin' || mode === 'party')}
              showLabels={labels}
              onTap={onTap}
              onPinClick={id => { setSelected(id); setListOpen(false); }}
              onPinMove={(id, x, y) => {
                setData(d => ({ ...d, pins: d.pins.map(p => (p.id === id ? { ...p, x, y } : p)) }));
                api(`${apiBase}/${mapId}/pins/${id}`, { method: 'PATCH', body: { x, y } }).catch(err => setError(err.message));
              }}
              onPartyMove={(x, y) => patchMap({ party: { x, y }, trail }).catch(err => setError(err.message))}
            />
          )}

          {map && !map.imageUrl && (
            <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', padding: '20px', textAlign: 'center' }}
              onDragOver={e => { if (isDM) e.preventDefault(); }}
              onDrop={e => { if (!isDM) return; e.preventDefault(); uploadQuick(e.dataTransfer.files?.[0]); }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', alignItems: 'center' }}>
                <div style={{ fontSize: '40px' }}>🖼️</div>
                <div style={{ color: 'var(--text-2)', fontSize: '15px', fontWeight: 600 }}>{isDM ? 'Este mapa aún no tiene imagen' : 'El DM está preparando este mapa'}</div>
                {isDM && (
                  <>
                    <input ref={fileRef} type="file" accept="image/*" hidden onChange={e => { uploadQuick(e.target.files?.[0]); e.target.value = ''; }} />
                    <Button variant="primary" onClick={() => fileRef.current?.click()} disabled={uploading}>{uploading ? 'Subiendo…' : 'Subir imagen'}</Button>
                    <div style={{ color: 'var(--text-6)', fontSize: '12.5px' }}>O arrástrala aquí, o pégala / pon un enlace en ⚙️ Ajustes.</div>
                  </>
                )}
              </div>
            </div>
          )}

          {/* Barra de herramientas */}
          {map && (
            <div style={{ position: 'absolute', top: 10, left: 10, right: 10, display: 'flex', gap: '6px', flexWrap: 'wrap', alignItems: 'flex-start', pointerEvents: 'none', zIndex: 50 }}>
              <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', pointerEvents: 'auto' }}>
                {(data?.parents || []).slice(0, 2).map(p => (
                  <button key={p.pinId} type="button" style={{ ...toolBtn(false), maxWidth: '220px' }} onClick={() => goToMap(p.mapId, p.pinId)} title={`Volver a «${p.mapName}» (${p.label})`}>
                    <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>⬆ {p.mapName}</span>
                  </button>
                ))}
                {map.imageUrl && (
                  <>
                    <button type="button" style={toolBtn(listOpen)} onClick={() => setListOpen(o => !o)} title="Lista de lugares">📋 <span className="ft-hide-mobile">Lugares</span></button>
                    <button type="button" style={toolBtn(false)} onClick={() => boardRef.current?.zoom(1.3)} aria-label="Acercar">＋</button>
                    <button type="button" style={toolBtn(false)} onClick={() => boardRef.current?.zoom(1 / 1.3)} aria-label="Alejar">－</button>
                    <button type="button" style={toolBtn(false)} onClick={() => boardRef.current?.fit()} title="Ver el mapa entero" aria-label="Ver entero">⤢</button>
                    {map.party && <button type="button" style={toolBtn(false)} onClick={() => boardRef.current?.focus(map.party.x, map.party.y)} title="Ir al grupo" aria-label="Ir al grupo">🎯</button>}
                    <button type="button" style={toolBtn(!labels)} onClick={() => { setLabels(!labels); writePref('arcanum:world-labels', !labels); }} title={labels ? 'Ocultar nombres' : 'Mostrar nombres'} aria-label="Nombres">🏷️</button>
                  </>
                )}
              </div>
              <div style={{ flex: 1 }} />
              {isDM && (
                <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', pointerEvents: 'auto', justifyContent: 'flex-end' }}>
                  {map.imageUrl && (
                    <>
                      <button type="button" style={toolBtn(mode === 'pin')} onClick={() => setMode(mode === 'pin' ? 'view' : 'pin')} title="Añadir lugar">📍 <span className="ft-hide-mobile">Lugar</span></button>
                      <button type="button" style={toolBtn(mode === 'party')} onClick={() => setMode(mode === 'party' ? 'view' : 'party')} title="Mover al grupo">🚩 <span className="ft-hide-mobile">Grupo</span></button>
                      <button type="button" style={toolBtn(mode === 'edit')} onClick={() => setMode(mode === 'edit' ? 'view' : 'edit')} title="Recolocar">✋</button>
                    </>
                  )}
                  <button type="button" style={toolBtn(settings)} onClick={() => setSettings(s => !s)} title="Ajustes del mapa" aria-label="Ajustes del mapa">⚙️</button>
                </div>
              )}
            </div>
          )}

          {isDM && modeHint && (
            <div style={{
              position: 'absolute', left: '50%', bottom: 14, transform: 'translateX(-50%)', zIndex: 50, ...panel,
              padding: '8px 12px', display: 'flex', gap: '10px', alignItems: 'center', fontSize: '13px', color: 'var(--text-2)',
              maxWidth: 'calc(100% - 20px)', flexWrap: 'wrap', justifyContent: 'center',
            }}>
              <span>{modeHint}</span>
              {mode === 'party' && (
                <label style={{ display: 'flex', gap: '6px', alignItems: 'center', cursor: 'pointer', color: 'var(--text-4)' }}>
                  <input type="checkbox" checked={trail} onChange={e => { setTrail(e.target.checked); writePref('arcanum:world-trail', e.target.checked); }} style={{ accentColor: 'var(--accent)' }} />
                  Dejar rastro
                </label>
              )}
              <button type="button" onClick={() => setMode('view')} style={{ background: 'none', border: '1px solid var(--border-input)', borderRadius: '6px', color: 'var(--text-3)', cursor: 'pointer', padding: '3px 9px', fontFamily: 'inherit' }}>Hecho</button>
            </div>
          )}

          {/* Lista de lugares */}
          {listOpen && map && (
            <div style={{
              ...panel, position: 'absolute', top: 58, left: 10, width: 'min(320px, calc(100% - 20px))', maxHeight: 'calc(100% - 72px)',
              display: 'flex', flexDirection: 'column', zIndex: 60, overflow: 'hidden',
            }}>
              <div style={{ padding: '10px', borderBottom: '1px solid var(--border)' }}>
                <Input value={query} onChange={e => setQuery(e.target.value)} placeholder={`Buscar entre ${pins.length} lugares…`} />
              </div>
              <div style={{ overflowY: 'auto', padding: '6px', overscrollBehavior: 'contain' }}>
                {filtered.map(p => (
                  <button key={p.id} type="button" onClick={() => { setSelected(p.id); boardRef.current?.focus(p.x, p.y); if (window.innerWidth < 760) setListOpen(false); }} style={{
                    display: 'flex', gap: '10px', alignItems: 'center', width: '100%', textAlign: 'left', padding: '8px 10px', borderRadius: '8px',
                    background: p.id === selected ? 'var(--bg-active)' : 'transparent', border: 'none', cursor: 'pointer', fontFamily: 'inherit',
                  }}>
                    <span style={{ fontSize: '18px' }}>{p.icon}</span>
                    <span style={{ flex: 1, minWidth: 0 }}>
                      <span style={{ display: 'block', color: 'var(--text-1)', fontSize: '13.5px', fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{p.label}</span>
                      {p.note && <span style={{ display: 'block', color: 'var(--text-5)', fontSize: '12px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{p.note}</span>}
                    </span>
                    {isDM && p.hidden && <span title="Oculto">🙈</span>}
                  </button>
                ))}
                {!filtered.length && <div style={{ color: 'var(--text-6)', fontSize: '13px', padding: '12px', textAlign: 'center' }}>{pins.length ? 'Nada coincide.' : 'Aún no hay lugares en este mapa.'}</div>}
              </div>
            </div>
          )}

          {/* Lugar seleccionado */}
          {pin && (
            <div style={{
              ...panel, position: 'absolute', zIndex: 70, left: listOpen && typeof window !== 'undefined' && window.innerWidth >= 760 ? 342 : 10, bottom: 10, width: 'min(340px, calc(100% - 20px))',
              padding: '14px', display: 'flex', flexDirection: 'column', gap: '10px', maxHeight: 'calc(100% - 80px)', overflowY: 'auto',
            }}>
              <div style={{ display: 'flex', alignItems: 'flex-start', gap: '10px' }}>
                <span style={{ fontSize: '26px', lineHeight: 1 }}>{pin.icon}</span>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ color: 'var(--text-1)', fontSize: '16px', fontWeight: 700, fontFamily: 'var(--font-display, inherit)' }}>{pin.label}</div>
                  {isDM && pin.hidden && <div style={{ color: '#fbbf24', fontSize: '12px', marginTop: '2px' }}>🙈 Oculto para los jugadores</div>}
                </div>
                <button type="button" onClick={() => setSelected(null)} aria-label="Cerrar" style={{ background: 'none', border: 'none', color: 'var(--text-4)', fontSize: '18px', cursor: 'pointer', width: 32, height: 32 }}>✕</button>
              </div>
              {pin.note && <div style={{ color: 'var(--text-3)', fontSize: '13.5px', lineHeight: 1.6, whiteSpace: 'pre-wrap' }}>{pin.note}</div>}
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                {pin.targetMap && (
                  <Button size="sm" variant="primary" onClick={() => goToMap(pin.targetMap.id)}>🗺️ Entrar en «{pin.targetMap.name}»</Button>
                )}
                {pin.pageSlug && pageOf(pin.pageSlug) && (
                  <Link href={wikiHref(campaignId, pin.pageSlug)} style={{ textDecoration: 'none' }}>
                    <Button size="sm" variant={pin.targetMap ? undefined : 'primary'}>📄 {pageOf(pin.pageSlug).title}</Button>
                  </Link>
                )}
                {isDM && (
                  <>
                    <Button size="sm" onClick={() => setPinModal({ pin })}>✏️ Editar</Button>
                    <Button size="sm" onClick={() => savePin({ hidden: !pin.hidden, notify: pin.hidden && mapVisible }, pin.id).catch(err => setError(err.message))}>
                      {pin.hidden ? '👁️ Revelar' : '🙈 Ocultar'}
                    </Button>
                  </>
                )}
              </div>
            </div>
          )}

          {settings && map && (
            <WorldSettings
              open={settings} onClose={() => setSettings(false)} ctx={ctx} map={map}
              onPatch={patchMap}
              onUploaded={() => loadMap(mapId)}
              onDeleted={async () => { setSettings(false); const list = await loadMaps(); setMapId(list?.[0]?.id || null); }}
            />
          )}
        </div>
      )}

      {map?.description && (
        <div style={{ color: 'var(--text-5)', fontSize: '13px', padding: '8px 4px 0', lineHeight: 1.5 }}>{map.description}</div>
      )}
      <ErrorText>{error}</ErrorText>

      <NewMapModal open={newMap} onClose={() => setNewMap(false)} ctx={ctx}
        onCreated={async id => { await loadMaps(); setMapId(id); setSettings(false); }} />
      <PinModal
        open={!!pinModal} onClose={() => setPinModal(null)} ctx={ctx} pin={pinModal?.pin || null} mapVisible={mapVisible}
        maps={maps} currentMapId={mapId}
        onSave={f => (pinModal.pin ? savePin(f, pinModal.pin.id) : savePin({ ...f, x: pinModal.x, y: pinModal.y }))}
        onDelete={() => deletePin(pinModal.pin.id)}
      />
    </div>
  );
}

export default function WorldPage() {
  return <CampaignShell>{ctx => <World ctx={ctx} />}</CampaignShell>;
}
