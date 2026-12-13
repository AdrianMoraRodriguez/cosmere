// Grafo de la wiki (como el de Obsidian): cada página es un punto y cada
// [[enlace]] una línea. Se puede mover, acercar, buscar y pulsar para abrir.

import { useEffect, useRef, useState } from 'react';
import { forceCenter, forceCollide, forceLink, forceManyBody, forceSimulation, forceX, forceY } from 'd3-force';

const PALETTE = ['#e0b45a', '#7c9cff', '#5ad1a4', '#ff7a9a', '#b48cff', '#f2994a', '#4fc3f7', '#c0d860', '#ff8a65', '#9fa8da'];

function cssVar(name, fallback) {
  if (typeof window === 'undefined') return fallback;
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback;
}

export default function WikiGraph({ nodes, edges, onOpen, search = '', showLabels = true, height = 640 }) {
  const wrapRef = useRef(null);
  const canvasRef = useRef(null);
  const state = useRef({ transform: { x: 0, y: 0, k: 1 }, hover: null, drag: null, pan: null, sim: null, nodes: [], links: [], adj: new Map() });
  const [hoverTitle, setHoverTitle] = useState(null);
  const [legend, setLegend] = useState([]);
  const searchRef = useRef(search);
  const labelsRef = useRef(showLabels);
  searchRef.current = search.trim().toLowerCase();
  labelsRef.current = showLabels;

  useEffect(() => {
    const canvas = canvasRef.current;
    const wrap = wrapRef.current;
    const ctx = canvas.getContext('2d');
    const st = state.current;
    const dpr = window.devicePixelRatio || 1;
    let width = wrap.clientWidth;
    let frame = 0;

    const folders = [...new Set(nodes.map(n => n.folder || '(raíz)'))];
    const color = Object.fromEntries(folders.map((f, i) => [f, PALETTE[i % PALETTE.length]]));
    setLegend(folders.map(f => [f, color[f]]));

    st.nodes = nodes.map(n => ({ ...n, color: color[n.folder || '(raíz)'] }));
    const byId = new Map(st.nodes.map(n => [n.id, n]));
    st.links = edges.filter(e => byId.has(e.source) && byId.has(e.target)).map(e => ({ source: e.source, target: e.target }));
    st.adj = new Map(st.nodes.map(n => [n.id, new Set()]));
    for (const l of st.links) { st.adj.get(l.source).add(l.target); st.adj.get(l.target).add(l.source); }
    for (const n of st.nodes) n.degree = st.adj.get(n.id).size;

    const resize = () => {
      width = wrap.clientWidth;
      canvas.width = width * dpr; canvas.height = height * dpr;
      canvas.style.width = `${width}px`; canvas.style.height = `${height}px`;
      draw();
    };

    const radius = n => 4 + Math.min(10, Math.sqrt(n.degree) * 2.2) + (n.index ? 2 : 0);
    const accent = cssVar('--accent', '#d9b45a');
    const text1 = cssVar('--text-2', 'rgba(255,255,255,0.9)');

    function draw() {
      const { x, y, k } = st.transform;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);
      ctx.save();
      ctx.translate(width / 2 + x, height / 2 + y);
      ctx.scale(k, k);

      const q = searchRef.current;
      const hover = st.hover;
      const near = hover ? st.adj.get(hover.id) : null;
      const isLit = n => (!hover || n === hover || near.has(n.id)) && (!q || n.title.toLowerCase().includes(q));

      ctx.lineWidth = 1 / k;
      for (const l of st.links) {
        const lit = hover && (l.source === hover || l.target === hover);
        ctx.strokeStyle = lit ? accent : 'rgba(255,255,255,0.12)';
        ctx.globalAlpha = hover && !lit ? 0.25 : 1;
        ctx.beginPath(); ctx.moveTo(l.source.x, l.source.y); ctx.lineTo(l.target.x, l.target.y); ctx.stroke();
      }
      ctx.globalAlpha = 1;
      for (const n of st.nodes) {
        const lit = isLit(n);
        ctx.globalAlpha = lit ? 1 : 0.18;
        ctx.beginPath(); ctx.arc(n.x, n.y, radius(n), 0, Math.PI * 2);
        ctx.fillStyle = n.color; ctx.fill();
        if (n.hidden) { ctx.strokeStyle = '#d8b4fe'; ctx.lineWidth = 2 / k; ctx.setLineDash([3 / k, 2 / k]); ctx.stroke(); ctx.setLineDash([]); }
        if (n === hover) { ctx.strokeStyle = '#fff'; ctx.lineWidth = 2 / k; ctx.stroke(); }
      }
      // Etiquetas: siempre las del punto señalado y sus vecinos; el resto al acercar.
      ctx.font = `${12 / k}px -apple-system, "Segoe UI", sans-serif`;
      ctx.textAlign = 'center';
      for (const n of st.nodes) {
        const lit = isLit(n);
        const show = n === hover || (near && near.has(n.id)) || (q && lit) || (labelsRef.current && (k > 1.6 || n.degree >= 18 || (k > 1.1 && n.degree >= 6)));
        if (!show) continue;
        ctx.globalAlpha = lit ? 0.95 : 0.15;
        ctx.fillStyle = text1;
        ctx.fillText(n.title, n.x, n.y + radius(n) + 13 / k);
      }
      ctx.restore();
    }

    const sim = forceSimulation(st.nodes)
      .force('link', forceLink(st.links).id(d => d.id).distance(60).strength(0.4))
      .force('charge', forceManyBody().strength(-220).distanceMax(500))
      .force('center', forceCenter(0, 0))
      .force('x', forceX(0).strength(0.04))
      .force('y', forceY(0).strength(0.04))
      .force('collide', forceCollide(d => radius(d) + 3))
      .on('tick', () => {
        // Cuando se ha colocado lo suficiente, se encuadra todo (solo la primera vez).
        if (!st.fitted && sim.alpha() < 0.12) { st.fitted = true; fit(); }
        cancelAnimationFrame(frame); frame = requestAnimationFrame(draw);
      });
    st.sim = sim;

    function fit() {
      if (!st.nodes.length) return;
      const xs = st.nodes.map(n => n.x); const ys = st.nodes.map(n => n.y);
      const minX = Math.min(...xs); const maxX = Math.max(...xs); const minY = Math.min(...ys); const maxY = Math.max(...ys);
      const k = Math.max(0.2, Math.min(2, 0.9 * Math.min(width / (maxX - minX + 80), height / (maxY - minY + 80))));
      st.transform = { k, x: -((minX + maxX) / 2) * k, y: -((minY + maxY) / 2) * k };
    }
    st.fit = fit;

    const toWorld = (px, py) => {
      const { x, y, k } = st.transform;
      return [(px - width / 2 - x) / k, (py - height / 2 - y) / k];
    };
    const pick = (px, py) => {
      const [wx, wy] = toWorld(px, py);
      let best = null; let bestD = Infinity;
      for (const n of st.nodes) {
        const d = Math.hypot(n.x - wx, n.y - wy);
        if (d < radius(n) + 6 / st.transform.k && d < bestD) { best = n; bestD = d; }
      }
      return best;
    };
    const pos = e => { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };

    const onDown = e => {
      const [px, py] = pos(e);
      const n = pick(px, py);
      canvas.setPointerCapture(e.pointerId);
      if (n) { st.drag = { n, moved: false }; n.fx = n.x; n.fy = n.y; sim.alphaTarget(0.25).restart(); }
      else st.pan = { sx: px, sy: py, ox: st.transform.x, oy: st.transform.y };
    };
    const onMove = e => {
      const [px, py] = pos(e);
      if (st.drag) {
        const [wx, wy] = toWorld(px, py);
        st.drag.n.fx = wx; st.drag.n.fy = wy; st.drag.moved = true;
        return;
      }
      if (st.pan) {
        st.transform.x = st.pan.ox + (px - st.pan.sx);
        st.transform.y = st.pan.oy + (py - st.pan.sy);
        draw();
        return;
      }
      const n = pick(px, py);
      if (n !== st.hover) { st.hover = n; setHoverTitle(n ? n.title : null); canvas.style.cursor = n ? 'pointer' : 'grab'; draw(); }
    };
    const onUp = () => {
      if (st.drag) {
        const { n, moved } = st.drag;
        n.fx = null; n.fy = null; sim.alphaTarget(0);
        if (!moved) onOpen?.(n.id);
      }
      st.drag = null; st.pan = null;
    };
    const onWheel = e => {
      e.preventDefault();
      const [px, py] = pos(e);
      const t = st.transform;
      const k2 = Math.max(0.2, Math.min(4, t.k * Math.exp(-e.deltaY * 0.0015)));
      // Acercar hacia donde está el ratón.
      const cx = px - width / 2; const cy = py - height / 2;
      t.x = cx - ((cx - t.x) * k2) / t.k;
      t.y = cy - ((cy - t.y) * k2) / t.k;
      t.k = k2;
      draw();
    };
    const onLeave = () => { if (st.hover) { st.hover = null; setHoverTitle(null); draw(); } };

    canvas.addEventListener('pointerdown', onDown);
    canvas.addEventListener('pointermove', onMove);
    canvas.addEventListener('pointerup', onUp);
    canvas.addEventListener('pointerleave', onLeave);
    canvas.addEventListener('wheel', onWheel, { passive: false });
    const ro = new ResizeObserver(resize);
    ro.observe(wrap);
    resize();
    st.redraw = draw;

    return () => {
      sim.stop(); cancelAnimationFrame(frame); ro.disconnect();
      canvas.removeEventListener('pointerdown', onDown);
      canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerup', onUp);
      canvas.removeEventListener('pointerleave', onLeave);
      canvas.removeEventListener('wheel', onWheel);
    };
  }, [nodes, edges, height]); // eslint-disable-line react-hooks/exhaustive-deps

  // Redibujar al cambiar la búsqueda o las etiquetas.
  useEffect(() => { state.current.redraw?.(); }, [search, showLabels]);

  const zoom = f => {
    const t = state.current.transform;
    t.k = Math.max(0.2, Math.min(4, t.k * f)); t.x *= f; t.y *= f;
    state.current.redraw?.();
  };
  const reset = () => { state.current.fit?.(); state.current.redraw?.(); };

  const btn = { width: '32px', height: '32px', borderRadius: '8px', background: 'var(--bg-panel)', border: '1px solid var(--border-input)', color: 'var(--text-2)', cursor: 'pointer', fontSize: '15px' };

  return (
    <div ref={wrapRef} style={{ position: 'relative', width: '100%', height, borderRadius: '14px', overflow: 'hidden', border: '1px solid var(--border-card)', background: 'rgba(0,0,0,0.25)' }}>
      <canvas ref={canvasRef} style={{ display: 'block', cursor: 'grab', touchAction: 'none' }} />
      <div style={{ position: 'absolute', right: '10px', top: '10px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
        <button type="button" style={btn} onClick={() => zoom(1.25)} title="Acercar">＋</button>
        <button type="button" style={btn} onClick={() => zoom(0.8)} title="Alejar">－</button>
        <button type="button" style={btn} onClick={reset} title="Ver todo">⤢</button>
      </div>
      {hoverTitle && (
        <div style={{ position: 'absolute', left: '12px', top: '10px', padding: '5px 10px', borderRadius: '8px', background: 'var(--bg-panel)', border: '1px solid var(--border)', color: 'var(--text-1)', fontSize: '13px', fontWeight: 600, pointerEvents: 'none' }}>
          {hoverTitle}
        </div>
      )}
      <div style={{ position: 'absolute', left: '10px', bottom: '10px', display: 'flex', flexWrap: 'wrap', gap: '6px 12px', maxWidth: 'calc(100% - 20px)', pointerEvents: 'none' }}>
        {legend.map(([f, c]) => (
          <span key={f} style={{ display: 'flex', alignItems: 'center', gap: '5px', color: 'var(--text-4)', fontSize: '11.5px' }}>
            <span style={{ width: '9px', height: '9px', borderRadius: '50%', background: c }} />{f}
          </span>
        ))}
      </div>
    </div>
  );
}
