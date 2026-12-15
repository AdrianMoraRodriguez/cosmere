// Combate: el mapa y los enemigos en una sola ventana.
//   · DM: mapa grande y, al lado, sus enemigos con PV, daño y estados (en el
//     móvil, dos pestañas). Cada enemigo del combate es una ficha del mapa.
//     «¡Combate!» lo abre a los jugadores al momento.
//   · Jugadores: el mapa del combate en curso; mueven su ficha.
// Todo llega en tiempo real (Supabase Realtime) o, si no hay, cada 2,5 s.

import { useRouter } from 'next/router';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import CampaignShell from '../../../components/CampaignShell';
import MapBoard, { tokenColor } from '../../../components/map/MapBoard';
import {
  LightPanel, MapSettings, MovementField, NewTokenModal, PING_COOLDOWN_MS, PING_MODES, PING_MS, POLL_MS, TokenLightControls, namedImage, subGroup, toolBtn,
} from '../../../components/map/MapTools';
import { AddEnemiesModal, CONDITIONS, CombatantCard, EditCombatantModal, chip, uid } from '../../../components/combat/Enemies';
import { Button, ErrorText, Input, Label, Loading, Modal } from '../../../components/ui';
import { api } from '../../../lib/client';
import { nextColors } from '../../../lib/enemies';
import { onLive, sendLive, setActiveMapLocally, useLive } from '../../../lib/live';
import { isVisibleAt } from '../../../lib/vision';

const WIDE = '(min-width: 1000px)';

function useWide() {
  const [wide, setWide] = useState(true);
  useEffect(() => {
    const mq = window.matchMedia(WIDE);
    const update = () => setWide(mq.matches);
    update();
    mq.addEventListener?.('change', update);
    return () => mq.removeEventListener?.('change', update);
  }, []);
  return wide;
}

function Combat({ ctx }) {
  const router = useRouter();
  const campaignId = ctx.campaign.id;
  const isDM = ctx.isDM;
  const me = ctx.me.username;
  const base = `/api/campaigns/${encodeURIComponent(campaignId)}`;
  const live = useLive(campaignId);
  const wide = useWide();
  const storeKey = `arcanum-combate:${campaignId}`;

  // Enemigos de la wiki (para añadir) y retratos.
  const enemies = useMemo(
    () => ctx.pages.filter(p => p.kind === 'enemy' && p.enemy).sort((a, b) => a.title.localeCompare(b.title, 'es')),
    [ctx.pages]
  );
  const imageFor = useMemo(() => Object.fromEntries(ctx.pages.map(p => [p.slug, p.image])), [ctx.pages]);

  // ── Estado
  const [list, setList] = useState(null);             // DM: combates
  const [encounter, setEncounter] = useState(null);   // DM: { id, name, combatants, mapId }
  const [mapId, setMapId] = useState(null);
  const [map, setMap] = useState(null);
  const [tokens, setTokens] = useState([]);
  const [error, setError] = useState(null);
  const [saveState, setSaveState] = useState('saved');
  const [tab, setTab] = useState('map');              // móvil del DM: 'map' | 'enemies'
  const [mode, setMode] = useState('move');
  const [fogOp, setFogOp] = useState('reveal');        // revelar | tapar
  const [fogShape, setFogShape] = useState('rect');    // rect | circle | poly | cone
  const [coneAngle, setConeAngle] = useState(60);
  const [wallDoor, setWallDoor] = useState(false);
  const [eraser, setEraser] = useState(false);
  const [selectedLightId, setSelectedLightId] = useState(null);
  const [notice, setNotice] = useState(null);
  const [selectedId, setSelectedId] = useState(null);
  const [remoteDrags, setRemoteDrags] = useState({});
  const [pings, setPings] = useState([]);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [newTokenOpen, setNewTokenOpen] = useState(false);
  const [adding, setAdding] = useState(false);
  const [preselect, setPreselect] = useState(null);
  const [editing, setEditing] = useState(null);
  const [newOpen, setNewOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [renaming, setRenaming] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [height, setHeight] = useState(500);
  const [uploading, setUploading] = useState(false);
  const [dropping, setDropping] = useState(false);

  const wrapRef = useRef(null);
  const boardRef = useRef(null);
  const quickFileRef = useRef(null);
  const mapRef = useRef(null);
  mapRef.current = map;
  const encRef = useRef(null);
  encRef.current = encounter;
  const saveTimer = useRef(null);
  const latest = useRef(null);
  const patchTimer = useRef(null);
  const pendingPatch = useRef({});
  const pendingMoves = useRef(new Map());
  const lastPing = useRef(0);
  const pingFrom = useRef(new Map());

  // Alto disponible.
  useLayoutEffect(() => {
    const measure = () => {
      const top = wrapRef.current?.getBoundingClientRect().top ?? 0;
      setHeight(Math.max(340, window.innerHeight - top - 10));
    };
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [map?.id, list, tab, wide, encounter?.id]);

  // ── Carga
  const loadMap = useCallback(async id => {
    if (!id) { setMap(null); setTokens([]); return; }
    try {
      const data = await api(`${base}/maps/${id}`, { redirectOn401: false });
      setMap(data.map);
      setTokens(data.tokens.map(t => {
        const mine = pendingMoves.current.get(t.id);
        return mine ? { ...t, ...mine } : t;
      }));
      setError(null);
    } catch (err) {
      if (err.status === 404) { setMap(null); setTokens([]); } else setError(err.message);
    }
  }, [base]);

  const loadList = useCallback(async () => {
    const data = await api(`${base}/encounters`);
    setList(data.encounters);
    return data.encounters;
  }, [base]);

  const openEncounter = useCallback(async id => {
    try {
      const e = await api(`${base}/encounters/${id}`);
      setEncounter(e);
      latest.current = null;
      setSaveState('saved');
      setMapId(e.mapId);
      try { localStorage.setItem(storeKey, id); } catch { /* nada */ }
    } catch (err) { setError(err.message); }
  }, [base, storeKey]);

  const createEncounter = useCallback(async (name, copyOf) => {
    const { id } = await api(`${base}/encounters`, { method: 'POST', body: { name, copyOf } });
    await loadList();
    await openEncounter(id);
    return id;
  }, [base, loadList, openEncounter]);

  useEffect(() => {
    if (!isDM) { setList([]); return; }
    (async () => {
      try {
        const all = await loadList();
        const activeEnc = all.find(e => e.mapId && e.mapId === live.activeMapId);
        let id = activeEnc?.id || null;
        if (!id) { try { id = localStorage.getItem(storeKey); } catch { /* nada */ } }
        if (!all.some(e => e.id === id)) id = all[0]?.id || null;
        const wanted = typeof router.query.anadir === 'string' ? router.query.anadir : null;
        if (!id && wanted) id = await createEncounter('Combate');
        else if (id) await openEncounter(id);
        if (wanted) {
          setPreselect(wanted); setAdding(true);
          const { anadir, ...rest } = router.query;
          router.replace({ pathname: router.pathname, query: rest }, undefined, { shallow: true });
        }
      } catch (err) { setError(err.message); setList([]); }
    })();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Jugadores: el mapa del combate en curso.
  useEffect(() => { if (!isDM) setMapId(live.activeMapId); }, [isDM, live.activeMapId]);
  useEffect(() => { setSelectedId(null); setRemoteDrags({}); loadMap(mapId); }, [mapId]); // eslint-disable-line react-hooks/exhaustive-deps

  // ── Tiempo real
  const addPing = useCallback(p => {
    // Cada jugador, como mucho una señal cada ~3 s (aunque su app no lo respete).
    if (p.user && !p.dm) {
      // Si el DM ha quitado las señales, las de los jugadores no se muestran.
      if (mapRef.current?.pings?.mode === 'off') return;
      const now = Date.now();
      if (now - (pingFrom.current.get(p.user) || 0) < PING_COOLDOWN_MS - 500) return;
      pingFrom.current.set(p.user, now);
    }
    const id = Math.random().toString(36).slice(2);
    setPings(l => [...l, { ...p, id }]);
    setTimeout(() => setPings(l => l.filter(x => x.id !== id)), PING_MS);
  }, []);

  useEffect(() => onLive((event, p) => {
    const current = mapRef.current?.id;
    if (event === 'resync') { if (current) loadMap(current); return; }
    if (event === 'encounter') { if (isDM && p?.encounterId === encRef.current?.id) openEncounter(p.encounterId); return; }
    if (!p || p.mapId !== current) return;
    if (event === 'map' || event === 'tokens') loadMap(current);
    else if (event === 'token') {
      const t = p.token;
      if (!t || (t.hidden && !isDM)) return;
      pendingMoves.current.delete(t.id);
      setTokens(l => (l.some(x => x.id === t.id) ? l.map(x => (x.id === t.id ? t : x)) : [...l, t]));
      setRemoteDrags(d => { if (!d[t.id]) return d; const n = { ...d }; delete n[t.id]; return n; });
    } else if (event === 'token-del') setTokens(l => l.filter(x => x.id !== p.id));
    else if (event === 'drag') setRemoteDrags(d => ({ ...d, [p.id]: { x: p.x, y: p.y } }));
    else if (event === 'ping') addPing(p);
  }), [isDM, loadMap, openEncounter, addPing]);

  useEffect(() => {
    if (live.status === 'live' || !mapId) return undefined;
    const t = setInterval(() => { if (document.visibilityState === 'visible') loadMap(mapId); }, POLL_MS);
    return () => clearInterval(t);
  }, [live.status, mapId, loadMap]);

  // ── Enemigos (guardado automático; el servidor pone/quita sus fichas)
  const flush = useCallback(async () => {
    const e = latest.current;
    if (!e) return;
    latest.current = null;
    saveTimer.current = null;
    setSaveState('saving');
    try {
      const spawn = boardRef.current?.center() || null;
      const res = await api(`${base}/encounters/${e.id}`, { method: 'PUT', body: { combatants: e.combatants, spawn } });
      setSaveState(s => (s === 'saving' ? 'saved' : s));
      if (res.tokensChanged && mapRef.current && live.status !== 'live') loadMap(mapRef.current.id);
    } catch (err) { setSaveState('error'); setError(`No se pudo guardar: ${err.message}`); }
  }, [base, live.status, loadMap]);

  const update = useCallback(fn => {
    setEncounter(cur => {
      if (!cur) return cur;
      const next = { ...cur, combatants: fn(cur.combatants) };
      latest.current = next;
      return next;
    });
    setSaveState('pending');
    clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(flush, 500);
  }, [flush]);

  useEffect(() => {
    const onHide = () => { if (saveTimer.current) { clearTimeout(saveTimer.current); flush(); } };
    window.addEventListener('pagehide', onHide);
    return () => { window.removeEventListener('pagehide', onHide); onHide(); };
  }, [flush]);

  const addItems = items => {
    update(l0 => {
      const all = [...l0, ...items].map(c => ({ ...c }));
      for (const name of new Set(items.map(i => i.name))) {
        const same = all.filter(c => c.name === name);
        if (same.length < 2) continue;
        const missing = same.filter(c => !c.color);
        const colors = nextColors(all, name, missing.length);
        missing.forEach((c, i) => { c.color = colors[i]; });
      }
      return all;
    });
    setAdding(false); setPreselect(null);
    // Las fichas aparecen en el centro de lo que se ve del mapa.
    if (!wide) setTab('map');
  };
  const changeOne = next => update(l => l.map(c => (c.id === next.id ? next : c)));

  // ── Mapa
  const canMove = useCallback(t => isDM || (t.kind === 'pc' && t.owner === me), [isDM, me]);

  const moveToken = async (id, x, y) => {
    const before = tokens.find(t => t.id === id);
    pendingMoves.current.set(id, { x, y });
    setTokens(l => l.map(t => (t.id === id ? { ...t, x, y } : t)));
    try {
      const { token } = await api(`${base}/maps/${map.id}/tokens/${id}`, { method: 'PATCH', body: { x, y } });
      pendingMoves.current.delete(id);
      setTokens(l => l.map(t => (t.id === id ? token : t)));
      // Con niebla, moverse cambia lo que se ve.
      if (map.fog?.enabled) loadMap(map.id);
    } catch (err) {
      pendingMoves.current.delete(id);
      if (before) setTokens(l => l.map(t => (t.id === id ? before : t)));
      setError(err.message);
    }
  };

  const patchToken = async (id, body) => {
    setTokens(l => l.map(t => (t.id === id ? { ...t, ...body } : t)));
    try {
      const { token } = await api(`${base}/maps/${map.id}/tokens/${id}`, { method: 'PATCH', body });
      setTokens(l => l.map(t => (t.id === id ? token : t)));
      if (map.fog?.enabled && (body.light !== undefined || body.hidden !== undefined)) loadMap(map.id);
    } catch (err) { setError(err.message); }
  };

  const removeToken = async token => {
    // Un enemigo del combate se quita de la lista (y su ficha con él).
    if (token.combatantId) {
      update(l => l.filter(c => c.id !== token.combatantId));
      setTokens(l => l.filter(t => t.id !== token.id));
      setSelectedId(null);
      return;
    }
    try {
      await api(`${base}/maps/${map.id}/tokens/${token.id}`, { method: 'DELETE' });
      setTokens(l => l.filter(t => t.id !== token.id));
      setSelectedId(null);
    } catch (err) { setError(err.message); }
  };

  const addTokens = async body => {
    try {
      const center = boardRef.current?.center() || { x: 0, y: 0 };
      const { tokens: added } = await api(`${base}/maps/${map.id}/tokens`, { method: 'POST', body: { ...center, ...body } });
      if (added.length) setTokens(l => [...l, ...added]);
      else if (body.players) setError('Ya están todos los PJ en el mapa.');
    } catch (err) { setError(err.message); }
  };

  const patchMap = useCallback(patch => {
    const { resetExplored, ...visible } = patch;
    setMap(m => (m ? { ...m, ...visible, grid: patch.grid ? { ...m.grid, ...patch.grid } : m.grid, fog: patch.fog ? { ...m.fog, ...patch.fog } : m.fog, pings: patch.pings ? { ...m.pings, ...patch.pings } : m.pings, ...(resetExplored ? { explored: null } : {}) } : m));
    pendingPatch.current = { ...pendingPatch.current, ...patch, ...(patch.pings ? { pings: { ...pendingPatch.current.pings, ...patch.pings } } : {}) };
    clearTimeout(patchTimer.current);
    return new Promise(resolve => {
      patchTimer.current = setTimeout(async () => {
        const body = pendingPatch.current;
        pendingPatch.current = {};
        try {
          const { map: saved } = await api(`${base}/maps/${mapRef.current.id}`, { method: 'PATCH', body });
          setMap(saved);
        } catch (err) { setError(err.message); }
        resolve();
      }, 350);
    });
  }, [base]);

  const uploadMapImage = async file => {
    if (!file || !map) return;
    if (!String(file.type).startsWith('image/') && !/\.(png|jpe?g|webp|gif|heic|heif|avif|bmp)$/i.test(file.name || '')) { setError('Eso no es una imagen'); return; }
    setUploading(true); setError(null);
    try { await api(`${base}/maps/${map.id}/image`, { method: 'POST', file: namedImage(file) }); await loadMap(map.id); loadList(); }
    catch (err) { setError(err.message); }
    finally { setUploading(false); }
  };
  useEffect(() => {
    if (!isDM || !map || map.imageUrl) return undefined;
    const onPaste = e => {
      const item = Array.from(e.clipboardData?.items || []).find(i => i.kind === 'file' && i.type.startsWith('image/'));
      if (item) { e.preventDefault(); uploadMapImage(item.getAsFile()); }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [isDM, map?.id, map?.imageUrl]); // eslint-disable-line react-hooks/exhaustive-deps

  // Niebla, paredes y luces (DM).
  const onFogShape = shape => { const fog = mapRef.current.fog; patchMap({ fog: { ...fog, shapes: [...(fog.shapes || []), shape] } }); };
  const onFogErase = id => { const fog = mapRef.current.fog; patchMap({ fog: { ...fog, shapes: (fog.shapes || []).filter(x => x.id !== id) } }); };
  const onWallsChange = walls => patchMap({ walls });
  const onLightsChange = lights => patchMap({ lights });
  const patchLight = (id, patch) => onLightsChange((mapRef.current.lights || []).map(l => (l.id === id ? { ...l, ...patch } : l)));
  const onSize = size => {
    const cur = mapRef.current?.size;
    if (isDM && (!cur || cur.w !== size.w || cur.h !== size.h)) patchMap({ size });
  };

  // Movimiento para la regla: el de la ficha desde la que se mide; si no, el
  // de tu PJ (o el de la ficha seleccionada).
  const movementFor = fromId => {
    const from = fromId && tokens.find(t => t.id === fromId);
    if (from?.movement > 0) return from.movement;
    const mine = tokens.find(t => t.kind === 'pc' && t.owner === me);
    if (!isDM && mine?.movement > 0) return mine.movement;
    const sel = tokens.find(t => t.id === selectedId);
    return sel?.movement > 0 ? sel.movement : null;
  };

  // Lo que se arrastra en vivo solo se anuncia si los jugadores pueden verlo.
  const dragLive = (id, x, y) => {
    const t = tokens.find(k => k.id === id);
    const fogOn = mapRef.current?.fog?.enabled;
    if (t && fogOn && t.kind !== 'pc' && (t.hidden || !isVisibleAt({ x, y }, mapRef.current.vision) || !isVisibleAt({ x: t.x, y: t.y }, mapRef.current.vision))) return;
    if (t?.hidden) return;
    sendLive('drag', { mapId: map.id, id, x, y });
  };

  const pingMode = map?.pings?.mode || 'on';
  useEffect(() => { if (!isDM && pingMode === 'off' && mode === 'ping') setMode('move'); }, [isDM, pingMode, mode]);
  const ping = (x, y) => {
    const now = Date.now();
    if (!isDM && pingMode === 'off') {
      setNotice('El DM ha desactivado las señales');
      setTimeout(() => setNotice(null), 1500);
      return;
    }
    if (!isDM && now - lastPing.current < PING_COOLDOWN_MS) {
      const left = Math.ceil((PING_COOLDOWN_MS - (now - lastPing.current)) / 1000);
      setNotice(`Espera ${left} s para volver a señalar`);
      setTimeout(() => setNotice(null), 1500);
      return;
    }
    lastPing.current = now;
    // Señales imprecisas: caen en un punto al azar dentro del margen.
    if (!isDM && pingMode === 'fuzzy') {
      const R = (map.pings.radius || 3) * (map.grid?.size || 70);
      const r = R * Math.sqrt(Math.random());
      const a = Math.random() * Math.PI * 2;
      x += Math.cos(a) * r; y += Math.sin(a) * r;
    }
    const p = { mapId: map.id, x, y, user: me, dm: isDM, by: isDM ? 'DM' : (tokens.find(t => t.owner === me)?.label || me), color: isDM ? '#f87171' : '#fbbf24' };
    addPing(p);
    sendLive('ping', p);
  };

  const toggleCombat = async () => {
    const start = live.activeMapId !== map.id;
    if (!start && !confirm('¿Terminar el combate? Los jugadores dejarán de ver el mapa.')) return;
    try {
      const res = await api(`${base}/combat`, { method: 'POST', body: { mapId: start ? map.id : null } });
      setActiveMapLocally(res.activeMapId);
      if (res.added) loadMap(map.id);
      setError(null);
    } catch (err) { setError(err.message); }
  };

  // ── Combates (DM)
  const rename = async name => {
    if (!encounter || !name.trim() || name.trim() === encounter.name) return;
    try {
      await api(`${base}/encounters/${encounter.id}`, { method: 'PUT', body: { name: name.trim() } });
      setEncounter(e => ({ ...e, name: name.trim() }));
      setMap(m => (m ? { ...m, name: name.trim() } : m));
      loadList();
    } catch (err) { setError(err.message); }
  };

  const removeEncounter = async () => {
    if (!encounter || !confirm(`¿Borrar el combate «${encounter.name}» con su mapa y sus fichas?`)) return;
    try {
      clearTimeout(saveTimer.current); saveTimer.current = null; latest.current = null;
      await api(`${base}/encounters/${encounter.id}`, { method: 'DELETE' });
      if (live.activeMapId === map?.id) setActiveMapLocally(null);
      const all = await loadList();
      setEncounter(null); setMapId(null);
      if (all[0]) openEncounter(all[0].id);
    } catch (err) { setError(err.message); }
  };

  // ── Render
  if (!list) return <Loading />;

  if (!isDM && !live.activeMapId) {
    return (
      <div style={{ padding: '60px 24px', textAlign: 'center' }}>
        <div style={{ fontSize: '48px', marginBottom: '10px' }}>⚔️</div>
        <div style={{ color: 'var(--text-1)', fontWeight: 700, fontSize: '18px', marginBottom: '6px' }}>Ahora no hay combate</div>
        <div style={{ color: 'var(--text-5)', fontSize: '14px' }}>Cuando el DM empiece uno, el mapa aparecerá aquí al momento.</div>
      </div>
    );
  }

  const combatants = encounter?.combatants || [];
  const alive = combatants.filter(c => c.hp > 0).length;
  const active = Boolean(map && live.activeMapId === map.id);
  const selected = tokens.find(t => t.id === selectedId) || null;
  const selectedCombatant = selected?.combatantId ? combatants.find(c => c.id === selected.combatantId) : null;
  const myToken = tokens.find(t => t.kind === 'pc' && t.owner === me);
  const showMap = !isDM || wide || tab === 'map';
  const showPanel = isDM && encounter && (wide || tab === 'enemies');

  const pingHint = isDM || pingMode === 'on' ? ' · Ctrl+clic o mantén pulsado para señalar'
    : pingMode === 'fuzzy' ? ' · Ctrl+clic o mantén pulsado para señalar (imprecisas)' : '';
  const modes = [
    ['move', '✋', 'Mover'],
    ['ruler', '📏', 'Regla'],
    ...(isDM || pingMode !== 'off' ? [['ping', '📍', 'Señalar']] : []),
    ...(isDM && map?.fog?.enabled ? [['fog', '🌫️', 'Niebla'], ['walls', '🧱', 'Paredes'], ['lights', '💡', 'Luces']] : []),
  ];
  const selectedLight = isDM && mode === 'lights' ? (map?.lights || []).find(l => l.id === selectedLightId) : null;
  const canEditToken = t => t && (isDM || (t.kind === 'pc' && t.owner === me));

  const pickCombatant = c => {
    const t = tokens.find(x => x.combatantId === c.id);
    if (t) { setSelectedId(t.id); if (!wide) setTab('map'); }
  };

  return (
    <div className="arcanum-fullheight" style={{ padding: '12px clamp(8px, 2vw, 20px) 0' }}>
      <datalist id="arcanum-conditions">{CONDITIONS.map(c => <option key={c} value={c} />)}</datalist>

      {/* Cabecera */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginBottom: '10px' }}>
        <h1 style={{ color: 'var(--text-1)', fontSize: '20px', fontWeight: 700, margin: 0, fontFamily: 'var(--font-display, inherit)', marginRight: '4px' }}>
          ⚔️ {isDM ? 'Combate' : map?.name || 'Combate'}
        </h1>
        {isDM && (
          <div style={{ display: 'flex', gap: '6px', overflowX: 'auto', flex: '1 1 260px', minWidth: 0, paddingBottom: '2px' }}>
            {list.map(e => (
              <button key={e.id} type="button" style={chip(e.id === encounter?.id)} onClick={() => e.id !== encounter?.id && openEncounter(e.id)}>
                {e.mapId && e.mapId === live.activeMapId ? '🔴 ' : ''}{e.name}
                <span style={{ color: 'var(--text-6)', fontWeight: 500 }}> · {e.id === encounter?.id ? `${alive}/${combatants.length}` : `${e.alive}/${e.count}`}</span>
              </button>
            ))}
            <button type="button" style={chip(false)} onClick={() => { setNewName(''); setNewOpen(true); }}>＋ Nuevo</button>
          </div>
        )}
        <span title={live.status === 'live' ? 'Conectado en tiempo real' : 'Sin tiempo real: se actualiza cada pocos segundos'} style={{
          marginLeft: isDM ? 0 : 'auto', fontSize: '11.5px', fontWeight: 700, padding: '3px 9px', borderRadius: '99px',
          color: live.status === 'live' ? '#86efac' : '#fcd34d', border: `1px solid ${live.status === 'live' ? 'rgba(34,197,94,0.4)' : 'rgba(234,179,8,0.4)'}`,
        }}>● {live.status === 'live' ? 'En directo' : live.status === 'connecting' ? 'Conectando…' : 'Cada 2 s'}</span>
      </div>

      <ErrorText>{error}</ErrorText>

      {isDM && !encounter && (
        <div style={{ textAlign: 'center', padding: '56px 20px', border: '1px dashed var(--border-input)', borderRadius: '16px' }}>
          <div style={{ fontSize: '44px', marginBottom: '8px' }}>⚔️</div>
          <div style={{ color: 'var(--text-2)', fontWeight: 600, marginBottom: '14px' }}>Todavía no hay combates</div>
          <Button variant="primary" onClick={() => { setNewName(''); setNewOpen(true); }}>Crear el primero</Button>
          {enemies.length === 0 && (
            <div style={{ color: 'var(--text-6)', fontSize: '12.5px', marginTop: '14px' }}>
              Consejo: crea páginas de tipo <strong>👹 Enemigo</strong> en la wiki para añadirlos con sus PV de un toque.
            </div>
          )}
        </div>
      )}

      {/* Pestañas (DM en pantalla estrecha) */}
      {isDM && encounter && !wide && (
        <div style={{ display: 'flex', gap: '6px', marginBottom: '8px' }}>
          <button type="button" style={{ ...chip(tab === 'map'), flex: 1, padding: '9px' }} onClick={() => setTab('map')}>🗺️ Mapa</button>
          <button type="button" style={{ ...chip(tab === 'enemies'), flex: 1, padding: '9px' }} onClick={() => setTab('enemies')}>👹 Enemigos · {alive}/{combatants.length}</button>
        </div>
      )}

      {(map || encounter) && (
        <div ref={wrapRef} style={{ display: 'flex', gap: '12px', height }}>
          {/* ── Mapa */}
          {showMap && map && (
            <div
              style={{ position: 'relative', flex: 1, minWidth: 0, height: '100%' }}
              onDragOver={e => { if (isDM) { e.preventDefault(); setDropping(true); } }}
              onDragLeave={() => setDropping(false)}
              onDrop={e => {
                if (!isDM) return;
                e.preventDefault(); setDropping(false);
                const f = Array.from(e.dataTransfer?.files || []).find(x => x.type.startsWith('image/'));
                if (f) { if (map.imageUrl && !confirm('¿Cambiar la imagen del mapa por esta?')) return; uploadMapImage(f); }
              }}
            >
              <MapBoard
                ref={boardRef} imageUrl={map.imageUrl} grid={map.grid} fog={map.fog} tokens={tokens} isDM={isDM} me={me}
                walls={map.walls || []} lights={map.lights || []} vision={map.vision} explored={map.explored}
                mode={mode} fogOp={fogOp} fogShape={fogShape} coneAngle={coneAngle} wallDoor={wallDoor} eraser={eraser}
                selectedId={selectedId} selectedLightId={selectedLightId} remoteDrags={remoteDrags} pings={pings} canMove={canMove}
                movementFor={movementFor} onSize={onSize}
                onSelect={setSelectedId} onMove={moveToken} onPing={ping}
                onFogShape={onFogShape} onFogErase={onFogErase} onWallsChange={onWallsChange} onLightsChange={onLightsChange} onSelectLight={setSelectedLightId}
                onDragLive={dragLive}
              />

              <input ref={quickFileRef} type="file" accept="image/*" hidden onChange={e => { uploadMapImage(e.target.files?.[0]); e.target.value = ''; }} />
              {isDM && (!map.imageUrl || dropping || uploading) && (
                <div style={{
                  position: 'absolute', inset: 0, zIndex: 110, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '12px',
                  borderRadius: '12px', textAlign: 'center', padding: '20px',
                  background: dropping ? 'rgba(232,176,74,0.12)' : map.imageUrl ? 'rgba(6,5,10,0.6)' : 'transparent',
                  border: dropping ? '2px dashed var(--accent)' : 'none', pointerEvents: map.imageUrl && !dropping ? 'none' : 'auto',
                }}>
                  <div style={{ fontSize: '46px' }}>🗺️</div>
                  {uploading ? <div style={{ color: 'var(--text-1)', fontWeight: 700 }}>Subiendo la imagen…</div>
                    : dropping ? <div style={{ color: 'var(--text-1)', fontWeight: 700 }}>Suelta la imagen aquí</div>
                      : (
                        <>
                          <Button variant="primary" onClick={() => quickFileRef.current?.click()} style={{ padding: '12px 22px', fontSize: '15px' }}>🖼️ Subir imagen del mapa</Button>
                          <div style={{ color: 'var(--text-5)', fontSize: '13px', maxWidth: '360px', lineHeight: 1.5 }}>
                            Cada combate tiene su mapa. Súbelo, arrástralo aquí o pégalo (Ctrl+V). Las fotos muy grandes se reducen solas.
                          </div>
                        </>
                      )}
                </div>
              )}

              {/* Herramientas */}
              <div style={{ position: 'absolute', left: 10, top: 10, right: 10, display: 'flex', gap: '6px', flexWrap: 'wrap', pointerEvents: 'none', zIndex: 100 }}>
                <div style={{ display: 'flex', gap: '6px', pointerEvents: 'auto', flexWrap: 'wrap' }}>
                  {modes.map(([k, icon, label]) => (
                    <button key={k} type="button" style={toolBtn(mode === k)} onClick={() => setMode(k)} title={label}>
                      <span>{icon}</span><span className="wl-hide-mobile">{label}</span>
                      {k === 'ping' && pingMode !== 'on' && <span aria-hidden style={{ fontSize: '11px' }}>{pingMode === 'off' ? '🚫' : '🎲'}</span>}
                    </button>
                  ))}
                  {mode === 'fog' && (
                    <>
                      <span style={subGroup}>
                        <button type="button" style={toolBtn(fogOp === 'reveal' && !eraser)} onClick={() => { setFogOp('reveal'); setEraser(false); }}>Revelar</button>
                        <button type="button" style={toolBtn(fogOp === 'hide' && !eraser)} onClick={() => { setFogOp('hide'); setEraser(false); }}>Tapar</button>
                        <button type="button" style={toolBtn(eraser)} onClick={() => setEraser(e => !e)} title="Borrar una forma (clic dentro)">🧽</button>
                      </span>
                      {!eraser && (
                        <span style={subGroup}>
                          {[['rect', '▭', 'Rectángulo'], ['circle', '◯', 'Círculo'], ['poly', '⬠', 'Polígono: clic en cada punto, doble clic o Intro para cerrar'], ['cone', '◣', 'Cono: arrastra desde el vértice']].map(([k, icon, label]) => (
                            <button key={k} type="button" style={toolBtn(fogShape === k)} onClick={() => setFogShape(k)} title={label} aria-label={label}>{icon}</button>
                          ))}
                          {fogShape === 'cone' && [30, 60, 90, 120].map(a => (
                            <button key={a} type="button" style={{ ...toolBtn(coneAngle === a), minWidth: 40, padding: '0 8px' }} onClick={() => setConeAngle(a)}>{a}°</button>
                          ))}
                        </span>
                      )}
                    </>
                  )}
                  {mode === 'ping' && isDM && (
                    <span style={subGroup} role="group" aria-label="Señales de los jugadores">
                      <span style={{ color: 'var(--text-4)', fontSize: '12px', fontWeight: 600, padding: '0 4px 0 6px', alignSelf: 'center' }} className="wl-hide-mobile">Jugadores:</span>
                      {PING_MODES.map(([k, icon, label, help]) => (
                        <button key={k} type="button" style={toolBtn(pingMode === k)} onClick={() => patchMap({ pings: { mode: k } })}
                          title={`${help} · tú siempre señalas con precisión`} aria-label={`Señales ${label.toLowerCase()}`} aria-pressed={pingMode === k}>
                          <span>{icon}</span><span className="wl-hide-mobile">{label}</span>
                        </button>
                      ))}
                    </span>
                  )}
                  {mode === 'walls' && (
                    <span style={subGroup}>
                      <button type="button" style={toolBtn(!wallDoor && !eraser)} onClick={() => { setWallDoor(false); setEraser(false); }}>🧱 Pared</button>
                      <button type="button" style={toolBtn(wallDoor && !eraser)} onClick={() => { setWallDoor(true); setEraser(false); }}>🚪 Puerta</button>
                      <button type="button" style={toolBtn(eraser)} onClick={() => setEraser(e => !e)} title="Borrar paredes (clic encima)">🧽</button>
                    </span>
                  )}
                </div>
                {isDM && (
                  <div style={{ marginLeft: 'auto', display: 'flex', gap: '6px', pointerEvents: 'auto', flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                    <button type="button" style={toolBtn(false)} onClick={() => addTokens({ players: true })} title="Poner las fichas de los PJ que falten">🧝<span className="wl-hide-mobile">PJ</span></button>
                    <button type="button" style={toolBtn(false)} onClick={() => setNewTokenOpen(true)} title="Ficha suelta: PNJ, objeto, trampa…">＋<span className="wl-hide-mobile">Ficha</span></button>
                    <button type="button" style={toolBtn(settingsOpen)} onClick={() => setSettingsOpen(o => !o)} title="Imagen, cuadrícula y niebla">⚙️<span className="wl-hide-mobile">Ajustes</span></button>
                    <button type="button" onClick={toggleCombat} style={{
                      ...toolBtn(false), fontWeight: 800,
                      background: active ? 'rgba(127,29,29,0.92)' : 'linear-gradient(135deg, #b91c1c, #7f1d1d)', color: '#fff',
                      border: `1px solid ${active ? '#f87171' : '#ef4444'}`, boxShadow: active ? 'none' : '0 0 18px rgba(239,68,68,0.45)',
                    }}>{active ? '■ Terminar' : '⚔️ ¡Combate!'}</button>
                  </div>
                )}
              </div>

              {map.imageUrl && <div style={{ position: 'absolute', right: 10, top: '50%', transform: 'translateY(-50%)', display: 'flex', flexDirection: 'column', gap: '6px', zIndex: 100 }}>
                <button type="button" style={toolBtn(false)} onClick={() => boardRef.current?.zoom(1.25)} aria-label="Acercar">＋</button>
                <button type="button" style={toolBtn(false)} onClick={() => boardRef.current?.zoom(0.8)} aria-label="Alejar">−</button>
                <button type="button" style={toolBtn(false)} onClick={() => boardRef.current?.fit()} aria-label="Ver todo el mapa" title="Ver todo">⤢</button>
              </div>}

              {/* Ficha seleccionada / ayuda */}
              <div style={{ position: 'absolute', left: 10, bottom: 10, right: 90, zIndex: 100, display: 'flex', pointerEvents: 'none' }}>
                {selectedLight ? (
                  <LightPanel light={selectedLight} onChange={patch => patchLight(selectedLight.id, patch)}
                    onDelete={() => { onLightsChange((map.lights || []).filter(l => l.id !== selectedLight.id)); setSelectedLightId(null); }}
                    onClose={() => setSelectedLightId(null)} />
                ) : selected ? (
                  <div style={{
                    pointerEvents: 'auto', display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap', padding: '8px 12px', borderRadius: '14px',
                    background: 'rgba(12,10,20,0.92)', border: `1px solid ${tokenColor(selected)}`, backdropFilter: 'blur(8px)', maxWidth: '100%',
                  }}>
                    <span style={{ color: '#fff', fontWeight: 700, fontSize: '14px' }}>{selected.label}</span>
                    <span style={{ color: '#9ca3af', fontSize: '12px' }}>
                      {selected.kind === 'pc' ? `PJ de ${selected.owner}` : selected.combatantId ? 'Enemigo' : 'Ficha'}
                      {isDM && selectedCombatant ? ` · PV ${selectedCombatant.hp}/${selectedCombatant.hpMax}` : ''}
                      {selected.defeated ? ' · derrotado' : ''}
                    </span>
                    {canEditToken(selected) ? (
                      <MovementField token={selected} unit={map.grid?.unitLabel} onSave={v => patchToken(selected.id, { movement: v })} />
                    ) : selected.movement > 0 && (
                      <span style={{ color: '#9ca3af', fontSize: '12px' }}>🏃 {selected.movement} {map.grid?.unitLabel || ''}</span>
                    )}
                    {canEditToken(selected) && map.fog?.enabled && (
                      <TokenLightControls light={selected.light} onChange={light => patchToken(selected.id, { light })} />
                    )}
                    {isDM && (
                      <>
                        <span style={{ display: 'inline-flex', gap: '4px' }}>
                          {[0.5, 1, 2, 3].map(s => (
                            <button key={s} type="button" onClick={() => patchToken(selected.id, { size: s })} style={{ ...chip(selected.size === s), padding: '3px 9px' }}>{s === 0.5 ? '½' : `${s}×`}</button>
                          ))}
                        </span>
                        <button type="button" style={{ ...chip(selected.hidden), padding: '3px 9px' }} onClick={() => patchToken(selected.id, { hidden: !selected.hidden })}>{selected.hidden ? '👁️ Mostrar' : '🙈 Ocultar'}</button>
                        {selectedCombatant && (
                          <button type="button" style={{ ...chip(false), padding: '3px 9px' }} onClick={() => { setEditing(selectedCombatant); }}>❤️ PV</button>
                        )}
                        <button type="button" style={{ ...chip(false), padding: '3px 9px', color: '#fca5a5' }} onClick={() => removeToken(selected)}>Quitar</button>
                      </>
                    )}
                    <button type="button" onClick={() => setSelectedId(null)} aria-label="Deseleccionar" style={{ background: 'none', border: 'none', color: '#9ca3af', cursor: 'pointer', fontSize: '14px' }}>✕</button>
                  </div>
                ) : (
                  <div style={{ color: 'rgba(255,255,255,0.55)', fontSize: '11.5px', padding: '6px 10px', borderRadius: '10px', background: 'rgba(12,10,20,0.6)' }}>
                    {notice || (
                      <>
                        {mode === 'move' && ((isDM ? 'Arrastra cualquier ficha' : myToken ? 'Arrastra tu ficha' : 'Mira el mapa') + pingHint)}
                        {mode === 'ruler' && 'Arrastra para medir (desde una ficha: acciones con su movimiento)'}
                        {mode === 'ping' && (!isDM && pingMode === 'fuzzy' ? `Toca para señalar: caerá al azar a ±${map.pings.radius} casillas` : 'Toca para que todos lo vean')}
                        {mode === 'fog' && (eraser ? 'Toca dentro de una forma para quitarla'
                          : fogShape === 'poly' ? 'Toca cada esquina · doble clic, Intro o tocar el primer punto para cerrar'
                            : fogShape === 'cone' ? 'Arrastra desde el vértice hacia donde mira el cono'
                              : `Arrastra para ${fogOp === 'reveal' ? 'revelar' : 'tapar'} una zona`)}
                        {mode === 'walls' && (eraser ? 'Toca una pared o puerta para quitarla'
                          : wallDoor ? 'Toca los dos extremos de la puerta · clic en 🚪 para abrirla o cerrarla'
                            : 'Toca para ir poniendo esquinas · doble clic o Esc para terminar')}
                        {mode === 'lights' && 'Toca para poner una luz · arrastra una luz para moverla'}
                      </>
                    )}
                  </div>
                )}
              </div>

              {isDM && (
                <MapSettings open={settingsOpen} onClose={() => setSettingsOpen(false)} campaignId={campaignId} map={map}
                  onPatch={patchMap} onUploaded={() => { loadMap(map.id); loadList(); }} />
              )}
            </div>
          )}

          {/* ── Enemigos (DM) */}
          {showPanel && (
            <div style={{ width: wide ? 340 : '100%', flexShrink: 0, height: '100%', display: 'flex', flexDirection: 'column', gap: '10px', minWidth: 0 }}>
              <div style={{ padding: '10px 12px', borderRadius: '12px', background: 'var(--bg-card)', border: '1px solid var(--border-card)', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  {renaming ? (
                    <input autoFocus defaultValue={encounter.name} maxLength={120}
                      onBlur={e => { rename(e.target.value); setRenaming(false); }}
                      onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur(); if (e.key === 'Escape') setRenaming(false); }}
                      style={{ flex: 1, minWidth: 0, background: 'var(--bg-input)', border: '1px solid var(--border-input)', borderRadius: '8px', padding: '5px 9px', color: 'var(--text-1)', fontSize: '16px', fontWeight: 700, outline: 'none' }} />
                  ) : (
                    <button type="button" onClick={() => setRenaming(true)} title="Cambiar nombre" style={{ flex: 1, minWidth: 0, textAlign: 'left', background: 'none', border: 'none', color: 'var(--text-1)', fontSize: '16px', fontWeight: 700, cursor: 'text', padding: '2px 0', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {encounter.name}
                    </button>
                  )}
                  <div style={{ position: 'relative' }}>
                    <button type="button" onClick={() => setMenuOpen(o => !o)} aria-label="Más opciones" style={{ background: 'none', border: '1px solid var(--border-input)', borderRadius: '8px', color: 'var(--text-3)', width: 34, height: 32, cursor: 'pointer' }}>⋯</button>
                    {menuOpen && (
                      <div onMouseLeave={() => setMenuOpen(false)} style={{ position: 'absolute', right: 0, top: 36, zIndex: 300, minWidth: '200px', padding: '6px', borderRadius: '10px', background: 'linear-gradient(var(--bg-panel), var(--bg-panel)), #0d0b12', border: '1px solid var(--border)', boxShadow: '0 16px 48px rgba(0,0,0,0.5)', display: 'flex', flexDirection: 'column' }}>
                        {[
                          ['↺ Reiniciar PV y estados', () => { if (confirm('¿Reiniciar? Todos vuelven a sus PV máximos y sin estados.')) update(l => l.map(c => ({ ...c, hp: c.hpMax, conditions: [] }))); }],
                          ...(combatants.length > alive ? [['Quitar derrotados', () => update(l => l.filter(c => c.hp > 0))]] : []),
                          ['Duplicar combate', () => createEncounter(`${encounter.name} (copia)`, encounter.id)],
                          ['Borrar combate', removeEncounter, true],
                        ].map(([label, fn, danger]) => [
                          danger && <div key={`${label}-sep`} style={{ height: 1, background: 'var(--border)', margin: '4px 6px' }} />,
                          <button key={label} type="button" onClick={() => { setMenuOpen(false); fn(); }} style={{ textAlign: 'left', padding: '8px 10px', borderRadius: '8px', background: 'none', border: 'none', color: danger ? '#fca5a5' : 'var(--text-2)', fontSize: '13.5px', cursor: 'pointer' }}>{label}</button>,
                        ])}
                      </div>
                    )}
                  </div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <span style={{ flex: 1, color: 'var(--text-5)', fontSize: '12.5px' }}>
                    {alive} en pie de {combatants.length} · <span style={{ color: saveState === 'error' ? '#fca5a5' : 'var(--text-6)' }}>{saveState === 'saved' ? '✓ Guardado' : saveState === 'error' ? 'Sin guardar' : 'Guardando…'}</span>
                  </span>
                  <Button variant="primary" size="sm" onClick={() => { setPreselect(null); setAdding(true); }}>＋ Enemigos</Button>
                </div>
              </div>

              <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '10px', paddingBottom: wide ? '150px' : '20px', overscrollBehavior: 'contain' }}>
                {combatants.length === 0 ? (
                  <div style={{ textAlign: 'center', padding: '30px 16px', border: '1px dashed var(--border-input)', borderRadius: '14px', color: 'var(--text-4)', fontSize: '13.5px', lineHeight: 1.5 }}>
                    Añade enemigos de la wiki o crea uno desde 0. Aparecerán en el mapa, en el centro de lo que estés viendo.
                  </div>
                ) : combatants.map(c => {
                  const t = tokens.find(x => x.combatantId === c.id);
                  return (
                    <CombatantCard key={c.id} c={c} image={c.slug ? imageFor[c.slug] : null} campaignId={campaignId}
                      highlighted={Boolean(t && t.id === selectedId)} onPick={() => pickCombatant(c)}
                      onChange={changeOne} onEdit={() => setEditing(c)} />
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {isDM && (
        <>
          <AddEnemiesModal open={adding} onClose={() => { setAdding(false); setPreselect(null); }} enemies={enemies} preselect={preselect} onAdd={addItems} campaignId={campaignId} />
          <EditCombatantModal
            combatant={editing}
            onClose={() => setEditing(null)}
            onSave={next => { changeOne(next); setEditing(null); }}
            onRemove={() => { update(l => l.filter(c => c.id !== editing.id)); setEditing(null); }}
            onDuplicate={() => { addItems([{ ...editing, id: uid(), hp: editing.hpMax, conditions: [], color: null }]); setEditing(null); }}
          />
          <NewTokenModal open={newTokenOpen} onClose={() => setNewTokenOpen(false)} onCreate={async t => { setNewTokenOpen(false); await addTokens(t); }} />
          <Modal open={newOpen} onClose={() => setNewOpen(false)} title="Nuevo combate" width={400}>
            <form onSubmit={async e => { e.preventDefault(); if (!newName.trim()) return; setNewOpen(false); try { await createEncounter(newName.trim()); } catch (err) { setError(err.message); } }}
              style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div><Label>Nombre</Label><Input autoFocus value={newName} onChange={e => setNewName(e.target.value)} placeholder="Emboscada en el puente" maxLength={120} /></div>
              <Button variant="primary" type="submit" disabled={!newName.trim()}>Crear combate</Button>
            </form>
          </Modal>
        </>
      )}
    </div>
  );
}

export default function CombatPage() {
  return <CampaignShell>{ctx => <Combat ctx={ctx} />}</CampaignShell>;
}
