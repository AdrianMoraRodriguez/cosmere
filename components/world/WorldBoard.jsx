// Tablero del mapa del mundo: imagen con zoom y desplazamiento, chinchetas,
// el grupo y la ruta que ha seguido. No guarda nada: avisa a quien lo usa.
//
// Coordenadas: fracciones de la imagen (0–1).

import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react';

const MOVE_SLOP = 6;
const clamp01 = v => Math.max(0, Math.min(1, v));

const WorldBoard = forwardRef(function WorldBoard({
  imageUrl, pins = [], party, route = [], selectedId, isDM,
  draggable = false, crosshair = false, showLabels = true,
  onTap, onPinClick, onPinMove, onPartyMove,
}, ref) {
  const boxRef = useRef(null);
  const [img, setImg] = useState(null);           // { w, h }
  const [imgError, setImgError] = useState(false);
  const [view, setView] = useState({ x: 0, y: 0, s: 1 });
  const viewRef = useRef(view);
  viewRef.current = view;
  const [drag, setDrag] = useState(null);          // { id, x, y } (id 'party' para el grupo)
  const act = useRef(null);
  const pointers = useRef(new Map());
  const fitted = useRef(false);
  const pending = useRef(null);                    // focus pedido antes de cargar la imagen

  const fit = useCallback(() => {
    const box = boxRef.current;
    if (!box || !img) return;
    const { width, height } = box.getBoundingClientRect();
    const s = Math.min(width / img.w, height / img.h) * 0.96;
    setView({ s, x: (width - img.w * s) / 2, y: (height - img.h * s) / 2 });
  }, [img]);

  const focus = useCallback((fx, fy, minScale = 1) => {
    const box = boxRef.current;
    if (!box || !img) { pending.current = { fx, fy, minScale }; return; }
    const { width, height } = box.getBoundingClientRect();
    const fitS = Math.min(width / img.w, height / img.h) * 0.96;
    const s = Math.max(viewRef.current.s, fitS * 2.2, minScale * fitS);
    setView({ s, x: width / 2 - fx * img.w * s, y: height / 2 - fy * img.h * s });
  }, [img]);

  useImperativeHandle(ref, () => ({
    fit,
    focus,
    zoom: factor => {
      const box = boxRef.current?.getBoundingClientRect();
      if (box) zoomAt(box.width / 2, box.height / 2, factor);
    },
  }), [fit, focus]); // eslint-disable-line react-hooks/exhaustive-deps

  const lastUrl = useRef(imageUrl);
  useEffect(() => {
    if (lastUrl.current === imageUrl) return;
    lastUrl.current = imageUrl;
    fitted.current = false;
    setImgError(false);
    if (!imageUrl) setImg(null);
  }, [imageUrl]);
  useEffect(() => {
    if (!img || fitted.current) return;
    fitted.current = true;
    fit();
    if (pending.current) {
      const p = pending.current;
      pending.current = null;
      requestAnimationFrame(() => focus(p.fx, p.fy, p.minScale));
    }
  }, [img, fit, focus]);
  useEffect(() => {
    const onResize = () => fit();
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [fit]);

  function zoomAt(px, py, factor) {
    setView(v => {
      const s = Math.max(0.03, Math.min(12, v.s * factor));
      const k = s / v.s;
      return { s, x: px - (px - v.x) * k, y: py - (py - v.y) * k };
    });
  }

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

  const toFrac = (clientX, clientY) => {
    const r = boxRef.current.getBoundingClientRect();
    const v = viewRef.current;
    if (!img) return null;
    return { x: (clientX - r.left - v.x) / v.s / img.w, y: (clientY - r.top - v.y) / v.s / img.h };
  };

  const startPinch = () => {
    const [p1, p2] = [...pointers.current.values()];
    const r = boxRef.current.getBoundingClientRect();
    act.current = {
      type: 'pinch',
      dist: Math.hypot(p1.x - p2.x, p1.y - p2.y) || 1,
      cx: (p1.x + p2.x) / 2 - r.left, cy: (p1.y + p2.y) / 2 - r.top,
      view: viewRef.current,
    };
    setDrag(null);
  };

  const onPointerDown = (e, target = null) => {
    if (e.button !== undefined && e.button > 0) return;
    e.stopPropagation();
    boxRef.current.setPointerCapture?.(e.pointerId);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.current.size === 2) { startPinch(); return; }
    if (pointers.current.size > 2) return;
    act.current = {
      type: target ? 'item' : 'pan', target, sx: e.clientX, sy: e.clientY, moved: false, view: viewRef.current,
    };
  };

  const onPointerMove = e => {
    if (!pointers.current.has(e.pointerId)) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const a = act.current;
    if (!a) return;
    if (a.type === 'pinch') {
      const pts = [...pointers.current.values()];
      if (pts.length < 2) return;
      const [p1, p2] = pts;
      const r = boxRef.current.getBoundingClientRect();
      const k = Math.hypot(p1.x - p2.x, p1.y - p2.y) / a.dist;
      const s = Math.max(0.03, Math.min(12, a.view.s * k));
      const cx = (p1.x + p2.x) / 2 - r.left;
      const cy = (p1.y + p2.y) / 2 - r.top;
      const kk = s / a.view.s;
      setView({ s, x: cx - (a.cx - a.view.x) * kk, y: cy - (a.cy - a.view.y) * kk });
      return;
    }
    const dx = e.clientX - a.sx;
    const dy = e.clientY - a.sy;
    if (!a.moved && Math.hypot(dx, dy) < MOVE_SLOP) return;
    a.moved = true;
    if (a.type === 'item' && draggable) {
      const f = toFrac(e.clientX, e.clientY);
      if (f) setDrag({ id: a.target.id, x: clamp01(f.x), y: clamp01(f.y) });
      return;
    }
    setView({ ...a.view, x: a.view.x + dx, y: a.view.y + dy });
  };

  const onPointerUp = e => {
    const had = pointers.current.delete(e.pointerId);
    const a = act.current;
    if (!had || !a) return;
    if (a.type === 'pinch') {
      if (pointers.current.size === 0) act.current = null;
      else {
        const [p] = [...pointers.current.values()];
        act.current = { type: 'pan', sx: p.x, sy: p.y, moved: true, view: viewRef.current };
      }
      return;
    }
    act.current = null;
    if (a.type === 'item') {
      if (a.moved && draggable && drag) {
        if (a.target.id === 'party') onPartyMove?.(drag.x, drag.y);
        else onPinMove?.(a.target.id, drag.x, drag.y);
        // Se deja en su sitio hasta que llega la respuesta.
        setTimeout(() => setDrag(null), 400);
      } else if (!a.moved) {
        if (a.target.id === 'party') onTap?.(party.x, party.y, { party: true });
        else onPinClick?.(a.target.id);
      }
      return;
    }
    if (!a.moved) {
      const f = toFrac(e.clientX, e.clientY);
      if (f && f.x >= 0 && f.x <= 1 && f.y >= 0 && f.y <= 1) onTap?.(f.x, f.y);
      else onTap?.(null, null);
    }
  };

  const W = img?.w || 1;
  const H = img?.h || 1;
  const pos = (fx, fy) => ({ left: view.x + fx * W * view.s, top: view.y + fy * H * view.s });
  const partyPos = drag?.id === 'party' ? drag : party;
  const routePts = route.length > 1 ? route : [];
  // La ruta acaba donde está el grupo, aunque se esté arrastrando.
  const routeLine = routePts.map((p, i) => (i === routePts.length - 1 && partyPos ? partyPos : p));

  return (
    <div
      ref={boxRef}
      onPointerDown={e => onPointerDown(e)}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      style={{
        position: 'absolute', inset: 0, overflow: 'hidden', touchAction: 'none', userSelect: 'none',
        cursor: crosshair ? 'crosshair' : act.current?.type === 'pan' ? 'grabbing' : 'grab',
        background: 'radial-gradient(circle at 50% 40%, rgba(255,255,255,0.04), transparent 70%), #0b0a10',
      }}
    >
      {imageUrl && (
        <img
          key={imageUrl}
          src={imageUrl}
          alt=""
          draggable={false}
          onLoad={e => { setImg({ w: e.currentTarget.naturalWidth || 1000, h: e.currentTarget.naturalHeight || 1000 }); setImgError(false); }}
          onError={() => setImgError(true)}
          style={{
            position: 'absolute', left: 0, top: 0, transformOrigin: '0 0',
            transform: `translate(${view.x}px, ${view.y}px) scale(${view.s})`,
            maxWidth: 'none', pointerEvents: 'none', visibility: img ? 'visible' : 'hidden',
            boxShadow: '0 20px 80px rgba(0,0,0,0.6)',
          }}
        />
      )}
      {imgError && (
        <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', color: 'var(--text-4)', fontSize: '14px', padding: '20px', textAlign: 'center' }}>
          No se pudo cargar la imagen del mapa.
        </div>
      )}

      {img && routeLine.length > 1 && (
        <svg style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none', overflow: 'visible' }}>
          <polyline
            points={routeLine.map(p => { const q = pos(p.x, p.y); return `${q.left},${q.top}`; }).join(' ')}
            fill="none" stroke="rgba(0,0,0,0.55)" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round"
          />
          <polyline
            points={routeLine.map(p => { const q = pos(p.x, p.y); return `${q.left},${q.top}`; }).join(' ')}
            fill="none" stroke="#f3c969" strokeWidth="3" strokeDasharray="2 8" strokeLinecap="round" strokeLinejoin="round"
          />
          {routeLine.slice(0, -1).map((p, i) => { const q = pos(p.x, p.y); return <circle key={i} cx={q.left} cy={q.top} r="3.5" fill="#f3c969" stroke="#000" strokeWidth="1" />; })}
        </svg>
      )}

      {img && pins.map(pin => {
        const at = drag?.id === pin.id ? drag : pin;
        const p = pos(at.x, at.y);
        const sel = pin.id === selectedId;
        return (
          <div
            key={pin.id}
            data-pin={pin.id}
            onPointerDown={e => onPointerDown(e, { id: pin.id })}
            style={{
              position: 'absolute', left: p.left, top: p.top, transform: 'translate(-50%, -100%)',
              display: 'flex', flexDirection: 'column', alignItems: 'center', zIndex: sel ? 30 : 10,
              cursor: draggable ? 'move' : 'pointer', opacity: pin.hidden ? 0.55 : 1,
            }}
          >
            <div style={{
              width: 34, height: 34, borderRadius: '50% 50% 50% 0', transform: 'rotate(-45deg)',
              background: pin.color || 'var(--accent)', display: 'grid', placeItems: 'center',
              border: `2px solid ${sel ? '#fff' : 'rgba(0,0,0,0.55)'}`,
              boxShadow: sel ? '0 0 0 4px rgba(255,255,255,0.25), 0 4px 14px rgba(0,0,0,0.6)' : '0 3px 10px rgba(0,0,0,0.55)',
              outline: pin.hidden ? '2px dashed rgba(255,255,255,0.7)' : 'none', outlineOffset: '2px',
            }}>
              <span style={{ transform: 'rotate(45deg)', fontSize: '16px', lineHeight: 1 }}>{pin.icon || '📍'}</span>
            </div>
            {pin.targetMap && (
              <span title={`Lleva a «${pin.targetMap.name}»`} style={{
                position: 'absolute', top: -6, right: -10, width: 18, height: 18, borderRadius: '50%', display: 'grid', placeItems: 'center',
                fontSize: '10px', background: '#0b0a10', border: '1.5px solid #f3c969', boxShadow: '0 2px 6px rgba(0,0,0,0.6)',
              }}>🗺️</span>
            )}
            {(showLabels || sel) && (
              <div style={{
                marginTop: 6, padding: '2px 8px', borderRadius: 6, background: 'rgba(8,7,12,0.82)', color: '#f5f0e6',
                fontSize: '12px', fontWeight: 600, whiteSpace: 'nowrap', maxWidth: 180, overflow: 'hidden', textOverflow: 'ellipsis',
                border: '1px solid rgba(255,255,255,0.12)',
              }}>
                {pin.hidden && isDM ? '🙈 ' : ''}{pin.label}
              </div>
            )}
          </div>
        );
      })}

      {img && partyPos && (
        <div
          data-party="1"
          onPointerDown={e => onPointerDown(e, { id: 'party' })}
          title="El grupo"
          style={{
            position: 'absolute', ...pos(partyPos.x, partyPos.y), transform: 'translate(-50%, -50%)', zIndex: 40,
            width: 40, height: 40, borderRadius: '50%', display: 'grid', placeItems: 'center', fontSize: '20px',
            background: 'radial-gradient(circle, #fde68a, #d97706)', border: '3px solid #fff',
            boxShadow: '0 0 0 6px rgba(253,230,138,0.25), 0 4px 16px rgba(0,0,0,0.6)',
            cursor: draggable ? 'move' : 'pointer', opacity: party?.visible === false ? 0.6 : 1,
            animation: 'arcanum-pulse 2.4s ease-in-out infinite',
          }}
        >
          🚩
        </div>
      )}
    </div>
  );
});

export default WorldBoard;
