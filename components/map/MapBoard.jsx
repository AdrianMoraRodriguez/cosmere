// Tablero del mapa: imagen con zoom y desplazamiento, cuadrícula, niebla de
// guerra, fichas que se arrastran, regla y señales. No guarda nada: avisa a
// quien lo usa (onMove, onPing, onFogRect…).
//
// Coordenadas: píxeles de la imagen original. El zoom solo cambia la vista.

import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { colorByKey } from '../../lib/enemies';

const KIND_COLOR = { pc: '#e8b04a', npc: '#94a3b8', enemy: '#ef4444' };
const LONG_PRESS_MS = 550;
const MOVE_SLOP = 6;

export const tokenColor = t => colorByKey(t.color)?.hex || KIND_COLOR[t.kind] || '#94a3b8';

function initials(label) {
  const words = String(label || '?').trim().split(/\s+/).filter(Boolean);
  return (words.length > 1 ? words[0][0] + words[1][0] : (words[0] || '?').slice(0, 2)).toUpperCase();
}

export function snapToGrid(x, y, grid, size = 1) {
  if (!grid?.enabled) return { x, y };
  const g = grid.size;
  const even = Math.round(size) === size && size % 2 === 0;
  const snap = (v, off) => (even
    ? off + Math.round((v - off) / g) * g
    : off + (Math.floor((v - off) / g) + 0.5) * g);
  return { x: snap(x, grid.offsetX), y: snap(y, grid.offsetY) };
}

const inRect = (x, y, r) => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
export const isRevealed = (x, y, fog) => !fog?.enabled || fog.revealed.some(r => inRect(x, y, r));

function rectFrom(a, b) {
  return { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(a.x - b.x), h: Math.abs(a.y - b.y) };
}

const MapBoard = forwardRef(function MapBoard({
  imageUrl, grid, fog, tokens, isDM, me,
  mode, fogTool = 'reveal', selectedId, remoteDrags = {}, pings = [],
  onSelect, onMove, onDragLive, onPing, onFogRect, canMove,
}, ref) {
  const boxRef = useRef(null);
  const [img, setImg] = useState(null);             // { w, h }
  const [imgError, setImgError] = useState(false);
  const [view, setView] = useState({ x: 0, y: 0, s: 1 });
  const viewRef = useRef(view);
  viewRef.current = view;
  const [drag, setDrag] = useState(null);           // { id, x, y }
  const [ruler, setRuler] = useState(null);         // { a, b }
  const [fogDraft, setFogDraft] = useState(null);   // { a, b }
  const act = useRef(null);                         // gesto en curso
  const pointers = useRef(new Map());
  const lastLive = useRef(0);
  const fitted = useRef(false);

  const tokenPx = grid?.size || 70;

  const fit = useCallback(() => {
    const box = boxRef.current;
    if (!box || !img) return;
    const { width, height } = box.getBoundingClientRect();
    const s = Math.min(width / img.w, height / img.h) * 0.96;
    setView({ s, x: (width - img.w * s) / 2, y: (height - img.h * s) / 2 });
  }, [img]);

  useImperativeHandle(ref, () => ({
    fit,
    // Centro de lo que se ve ahora, en coordenadas del mapa.
    center: () => {
      const r = boxRef.current?.getBoundingClientRect();
      const v = viewRef.current;
      if (!r) return null;
      return { x: Math.round((r.width / 2 - v.x) / v.s), y: Math.round((r.height / 2 - v.y) / v.s) };
    },
    zoom: factor => {
      const box = boxRef.current?.getBoundingClientRect();
      if (!box) return;
      zoomAt(box.width / 2, box.height / 2, factor);
    },
  }), [fit]); // eslint-disable-line react-hooks/exhaustive-deps

  // Imagen nueva: se encaja al cargar. Mientras carga, se sigue viendo la anterior
  // con su cuadrícula y sus fichas (nada desaparece).
  const lastUrl = useRef(imageUrl);
  useEffect(() => {
    if (lastUrl.current === imageUrl) return;
    lastUrl.current = imageUrl;
    fitted.current = false;
    setImgError(false);
    if (!imageUrl) setImg(null);
  }, [imageUrl]);
  useEffect(() => { if (img && !fitted.current) { fitted.current = true; fit(); } }, [img, fit]);
  useEffect(() => {
    const onResize = () => fit();
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [fit]);

  const toWorld = (clientX, clientY) => {
    const r = boxRef.current.getBoundingClientRect();
    const v = viewRef.current;
    return { x: (clientX - r.left - v.x) / v.s, y: (clientY - r.top - v.y) / v.s };
  };

  function zoomAt(px, py, factor) {
    setView(v => {
      const s = Math.max(0.05, Math.min(8, v.s * factor));
      const k = s / v.s;
      return { s, x: px - (px - v.x) * k, y: py - (py - v.y) * k };
    });
  }

  // Rueda del ratón: zoom hacia el cursor.
  useEffect(() => {
    const box = boxRef.current;
    if (!box) return undefined;
    const onWheel = e => {
      e.preventDefault();
      const r = box.getBoundingClientRect();
      zoomAt(e.clientX - r.left, e.clientY - r.top, Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015)));
    };
    box.addEventListener('wheel', onWheel, { passive: false });
    return () => box.removeEventListener('wheel', onWheel);
  }, []);

  const clearLongPress = () => { if (act.current?.timer) { clearTimeout(act.current.timer); act.current.timer = null; } };

  const startPinch = () => {
    const [p1, p2] = [...pointers.current.values()];
    clearLongPress();
    const r = boxRef.current.getBoundingClientRect();
    act.current = {
      type: 'pinch',
      dist: Math.hypot(p1.x - p2.x, p1.y - p2.y),
      cx: (p1.x + p2.x) / 2 - r.left, cy: (p1.y + p2.y) / 2 - r.top,
      view: viewRef.current,
    };
  };

  const onPointerDown = e => {
    if (e.button !== undefined && e.button > 1) return;
    boxRef.current.setPointerCapture?.(e.pointerId);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.current.size === 2) { if (act.current?.type !== 'token') startPinch(); return; }
    if (pointers.current.size > 2) return;

    const w = toWorld(e.clientX, e.clientY);
    const tokenEl = e.target.closest?.('[data-token]');
    const token = tokenEl && tokens.find(t => t.id === tokenEl.dataset.token);

    if (mode === 'move' && token) {
      onSelect?.(token.id);
      if (canMove(token)) {
        act.current = { type: 'token', id: token.id, start: w, origin: { x: token.x, y: token.y }, moved: false, sx: e.clientX, sy: e.clientY };
      } else {
        act.current = { type: 'pan', sx: e.clientX, sy: e.clientY, view: viewRef.current, moved: false };
      }
      return;
    }
    if (mode === 'ruler') { setRuler({ a: w, b: w }); act.current = { type: 'ruler', a: w }; return; }
    if (mode === 'fog' && isDM) { setFogDraft({ a: w, b: w }); act.current = { type: 'fog', a: w }; return; }
    if (mode === 'ping') { onPing?.(w.x, w.y); act.current = null; return; }

    // Mover el mapa; pulsación larga = señalar.
    if (!token) onSelect?.(null);
    act.current = {
      type: 'pan', sx: e.clientX, sy: e.clientY, view: viewRef.current, moved: false,
      timer: setTimeout(() => {
        if (act.current?.type === 'pan' && !act.current.moved) { onPing?.(w.x, w.y); act.current = { type: 'done' }; try { navigator.vibrate?.(40); } catch { /* nada */ } }
      }, LONG_PRESS_MS),
    };
  };

  const onPointerMove = e => {
    if (!pointers.current.has(e.pointerId)) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const a = act.current;
    if (!a) return;

    if (a.type === 'pinch' && pointers.current.size >= 2) {
      const [p1, p2] = [...pointers.current.values()];
      const r = boxRef.current.getBoundingClientRect();
      const dist = Math.hypot(p1.x - p2.x, p1.y - p2.y);
      const cx = (p1.x + p2.x) / 2 - r.left;
      const cy = (p1.y + p2.y) / 2 - r.top;
      const s = Math.max(0.05, Math.min(8, a.view.s * (dist / a.dist)));
      const k = s / a.view.s;
      setView({ s, x: cx - (a.cx - a.view.x) * k, y: cy - (a.cy - a.view.y) * k });
      return;
    }
    if (a.type === 'pan') {
      const dx = e.clientX - a.sx;
      const dy = e.clientY - a.sy;
      if (!a.moved && Math.hypot(dx, dy) > MOVE_SLOP) { a.moved = true; clearLongPress(); }
      if (a.moved) setView({ ...a.view, x: a.view.x + dx, y: a.view.y + dy });
      return;
    }
    if (a.type === 'token') {
      if (!a.moved && Math.hypot(e.clientX - a.sx, e.clientY - a.sy) < MOVE_SLOP) return;
      a.moved = true;
      const w = toWorld(e.clientX, e.clientY);
      const pos = { id: a.id, x: a.origin.x + (w.x - a.start.x), y: a.origin.y + (w.y - a.start.y) };
      setDrag(pos);
      const now = Date.now();
      if (now - lastLive.current > 100) { lastLive.current = now; onDragLive?.(pos.id, pos.x, pos.y); }
      return;
    }
    if (a.type === 'ruler') { setRuler({ a: a.a, b: toWorld(e.clientX, e.clientY) }); return; }
    if (a.type === 'fog') setFogDraft({ a: a.a, b: toWorld(e.clientX, e.clientY) });
  };

  const onPointerUp = e => {
    pointers.current.delete(e.pointerId);
    const a = act.current;
    if (!a) return;
    if (a.type === 'pinch') { if (pointers.current.size < 2) act.current = null; return; }
    clearLongPress();
    if (a.type === 'token' && a.moved) {
      const w = toWorld(e.clientX, e.clientY);
      const t = tokens.find(x => x.id === a.id);
      const raw = { x: a.origin.x + (w.x - a.start.x), y: a.origin.y + (w.y - a.start.y) };
      const p = snapToGrid(raw.x, raw.y, grid, t?.size || 1);
      onMove?.(a.id, p.x, p.y);
      setDrag(null);
    }
    if (a.type === 'fog' && fogDraft) {
      const r = rectFrom(fogDraft.a, fogDraft.b);
      if (r.w > 4 && r.h > 4) onFogRect?.(r, fogTool);
      setFogDraft(null);
    }
    if (pointers.current.size === 0) act.current = null;
  };

  // Regla: casillas y unidades.
  let rulerLabel = null;
  if (ruler) {
    const d = Math.hypot(ruler.b.x - ruler.a.x, ruler.b.y - ruler.a.y);
    const cells = d / (grid?.size || 70);
    const fmt = n => (Math.round(n * 10) / 10).toLocaleString('es-ES');
    rulerLabel = `${fmt(cells)} ${Math.abs(cells - 1) < 0.05 ? 'casilla' : 'casillas'}${grid?.unit ? ` · ${fmt(cells * grid.unit)} ${grid.unitLabel || ''}` : ''}`;
  }

  const inv = 1 / view.s; // para que textos y bordes no se escalen con el zoom

  const visible = tokens.filter(t => {
    if (isDM) return true;
    if (t.kind === 'pc') return true;
    return isRevealed(t.x, t.y, fog);
  });
  // Derrotados debajo; el que se arrastra, encima.
  const ordered = [...visible].sort((a, b) => (a.defeated - b.defeated) || (a.id === drag?.id) - (b.id === drag?.id));

  return (
    <div
      ref={boxRef}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onContextMenu={e => e.preventDefault()}
      style={{
        position: 'relative', width: '100%', height: '100%', overflow: 'hidden', touchAction: 'none', userSelect: 'none',
        background: 'radial-gradient(circle at 50% 40%, #1a1626, #07060b)', borderRadius: '12px',
        cursor: mode === 'ruler' || mode === 'fog' || mode === 'ping' ? 'crosshair' : act.current?.type === 'pan' ? 'grabbing' : 'grab',
      }}
    >
      {!imageUrl && !isDM && (
        <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-5)', fontSize: '14px', padding: '20px', textAlign: 'center' }}>
          El mapa todavía no tiene imagen.
        </div>
      )}
      {imgError && (
        <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fca5a5', fontSize: '14px', padding: '20px', textAlign: 'center' }}>
          No se pudo cargar la imagen del mapa.
        </div>
      )}

      <div style={{ position: 'absolute', left: 0, top: 0, transformOrigin: '0 0', transform: `translate(${view.x}px, ${view.y}px) scale(${view.s})`, width: img?.w || 0, height: img?.h || 0 }}>
        {imageUrl && (
          <img
            src={imageUrl} alt="" draggable={false} referrerPolicy="no-referrer"
            onLoad={e => {
              const w = e.currentTarget.naturalWidth;
              const h = e.currentTarget.naturalHeight;
              setImg(prev => (prev && prev.w === w && prev.h === h ? prev : { w, h }));
            }}
            onError={() => setImgError(true)}
            style={{ position: 'absolute', left: 0, top: 0, display: 'block', pointerEvents: 'none', maxWidth: 'none' }}
          />
        )}

        {img && grid?.enabled && (
          <svg width={img.w} height={img.h} style={{ position: 'absolute', left: 0, top: 0, pointerEvents: 'none' }}>
            <defs>
              <pattern id="arcanum-grid" patternUnits="userSpaceOnUse" x={grid.offsetX} y={grid.offsetY} width={grid.size} height={grid.size}>
                <path d={`M ${grid.size} 0 L 0 0 0 ${grid.size}`} fill="none" stroke="rgba(255,255,255,0.32)" strokeWidth={Math.max(1, inv)} />
              </pattern>
            </defs>
            <rect width={img.w} height={img.h} fill="url(#arcanum-grid)" />
          </svg>
        )}

        {/* Fichas */}
        {img && ordered.map(t => {
          const remote = remoteDrags[t.id];
          const pos = drag?.id === t.id ? drag : remote || t;
          const d = tokenPx * (t.size || 1);
          const color = tokenColor(t);
          const mine = t.kind === 'pc' && t.owner === me;
          const selected = selectedId === t.id;
          const movable = canMove(t);
          return (
            <div
              key={t.id}
              data-token={t.id}
              title={t.label}
              style={{
                position: 'absolute', left: pos.x - d / 2, top: pos.y - d / 2, width: d, height: d,
                transition: drag?.id === t.id ? 'none' : 'left 0.18s ease-out, top 0.18s ease-out',
                cursor: mode === 'move' && movable ? 'grab' : 'inherit', zIndex: drag?.id === t.id ? 30 : t.defeated ? 1 : 10,
                opacity: t.hidden ? 0.5 : 1,
              }}
            >
              <div style={{
                width: '100%', height: '100%', borderRadius: '50%', overflow: 'hidden', boxSizing: 'border-box',
                border: `${Math.max(3, d * 0.06)}px ${t.hidden ? 'dashed' : 'solid'} ${color}`,
                background: t.image ? `#111 center / cover no-repeat url("${t.image}")` : `radial-gradient(circle at 35% 30%, ${color}, #111)`,
                boxShadow: selected
                  ? `0 0 0 ${3 * inv}px #fff, 0 0 ${18 * inv}px ${color}`
                  : `0 ${3 * inv}px ${10 * inv}px rgba(0,0,0,0.6)`,
                filter: t.defeated ? 'grayscale(1) brightness(0.6)' : 'none',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                color: '#fff', fontWeight: 800, fontSize: d * 0.34, textShadow: '0 1px 3px rgba(0,0,0,0.8)',
              }}>
                {!t.image && initials(t.label)}
              </div>
              {t.defeated && <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: d * 0.5, pointerEvents: 'none' }}>💀</div>}
              {mine && !t.defeated && (
                <div style={{ position: 'absolute', inset: -d * 0.12, borderRadius: '50%', border: `${2 * inv}px solid ${color}`, opacity: 0.7, animation: 'arcanum-mine 2s ease-in-out infinite', pointerEvents: 'none' }} />
              )}
              {(d * view.s >= 26 || selected) && <div style={{
                position: 'absolute', left: '50%', top: '100%', transform: `translate(-50%, ${3 * inv}px) scale(${inv})`, transformOrigin: 'top center',
                whiteSpace: 'nowrap', padding: '1px 7px', borderRadius: '99px', fontSize: '12px', fontWeight: 700,
                background: 'rgba(8,6,14,0.82)', color: '#fff', border: `1px solid ${color}`, pointerEvents: 'none',
                fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
              }}>
                {t.label}{t.hidden ? ' · oculta' : ''}
              </div>}
            </div>
          );
        })}

        {/* Niebla de guerra (encima de las fichas; los PJ se ven igualmente) */}
        {img && fog?.enabled && (
          <svg width={img.w} height={img.h} style={{ position: 'absolute', left: 0, top: 0, pointerEvents: 'none', zIndex: 40 }}>
            <defs>
              <mask id="arcanum-fog">
                <rect width={img.w} height={img.h} fill="#fff" />
                {fog.revealed.map((r, i) => <rect key={i} x={r.x} y={r.y} width={r.w} height={r.h} fill="#000" />)}
              </mask>
            </defs>
            <rect width={img.w} height={img.h} fill={isDM ? 'rgba(20,10,40,0.55)' : '#06050a'} mask="url(#arcanum-fog)" />
          </svg>
        )}
        {/* Los PJ siempre por encima de la niebla (cada uno ve el suyo y los de sus compañeros) */}
        {img && fog?.enabled && !isDM && visible.filter(t => t.kind === 'pc' && !isRevealed(t.x, t.y, fog)).map(t => {
          const pos = drag?.id === t.id ? drag : remoteDrags[t.id] || t;
          const d = tokenPx * (t.size || 1);
          return (
            <div key={`fog-${t.id}`} data-token={t.id} title={t.label} style={{
              position: 'absolute', left: pos.x - d / 2, top: pos.y - d / 2, width: d, height: d, zIndex: 41, borderRadius: '50%',
              border: `${Math.max(3, d * 0.06)}px solid ${tokenColor(t)}`, boxSizing: 'border-box',
              background: t.image ? `#111 center / cover no-repeat url("${t.image}")` : `radial-gradient(circle at 35% 30%, ${tokenColor(t)}, #111)`,
              display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff', fontWeight: 800, fontSize: d * 0.34,
            }}>{!t.image && initials(t.label)}</div>
          );
        })}

        {fogDraft && (() => {
          const r = rectFrom(fogDraft.a, fogDraft.b);
          return <div style={{ position: 'absolute', left: r.x, top: r.y, width: r.w, height: r.h, zIndex: 45, border: `${2 * inv}px dashed ${fogTool === 'reveal' ? '#a3e635' : '#f87171'}`, background: fogTool === 'reveal' ? 'rgba(163,230,53,0.12)' : 'rgba(248,113,113,0.15)' }} />;
        })()}

        {/* Señales */}
        {pings.map(p => (
          <div key={p.id} style={{ position: 'absolute', left: p.x, top: p.y, zIndex: 50, pointerEvents: 'none' }}>
            {[0, 0.5].map(delay => (
              <div key={delay} style={{
                position: 'absolute', left: -60 * inv, top: -60 * inv, width: 120 * inv, height: 120 * inv, borderRadius: '50%',
                border: `${4 * inv}px solid ${p.color || '#fbbf24'}`, animation: `arcanum-ping 1.2s ease-out ${delay}s 2 both`,
              }} />
            ))}
            <div style={{ position: 'absolute', left: -7 * inv, top: -7 * inv, width: 14 * inv, height: 14 * inv, borderRadius: '50%', background: p.color || '#fbbf24', boxShadow: `0 0 ${12 * inv}px ${p.color || '#fbbf24'}` }} />
            {p.by && (
              <div style={{ position: 'absolute', left: 0, top: 14 * inv, transform: `translateX(-50%) scale(${inv})`, transformOrigin: 'top center', whiteSpace: 'nowrap', padding: '2px 8px', borderRadius: '99px', background: 'rgba(8,6,14,0.85)', color: '#fff', fontSize: '12px', fontWeight: 700 }}>
                {p.by}
              </div>
            )}
          </div>
        ))}

        {/* Regla */}
        {ruler && (
          <>
            <svg style={{ position: 'absolute', left: 0, top: 0, overflow: 'visible', pointerEvents: 'none', zIndex: 60 }} width="1" height="1">
              <line x1={ruler.a.x} y1={ruler.a.y} x2={ruler.b.x} y2={ruler.b.y} stroke="#fde047" strokeWidth={3 * inv} strokeDasharray={`${10 * inv} ${6 * inv}`} />
              <circle cx={ruler.a.x} cy={ruler.a.y} r={6 * inv} fill="#fde047" />
              <circle cx={ruler.b.x} cy={ruler.b.y} r={6 * inv} fill="#fde047" />
            </svg>
            <div style={{
              position: 'absolute', left: (ruler.a.x + ruler.b.x) / 2, top: (ruler.a.y + ruler.b.y) / 2, zIndex: 61, pointerEvents: 'none',
              transform: `translate(-50%, -130%) scale(${inv})`, transformOrigin: 'center', whiteSpace: 'nowrap',
              padding: '4px 10px', borderRadius: '8px', background: 'rgba(8,6,14,0.9)', color: '#fde047', fontWeight: 800, fontSize: '14px', border: '1px solid #fde047',
            }}>{rulerLabel}</div>
          </>
        )}
      </div>
      <style>{`
        @keyframes arcanum-ping { from { transform: scale(0.2); opacity: 1; } to { transform: scale(1); opacity: 0; } }
        @keyframes arcanum-mine { 0%, 100% { transform: scale(1); opacity: 0.7; } 50% { transform: scale(1.08); opacity: 0.25; } }
      `}</style>
    </div>
  );
});

export default MapBoard;
