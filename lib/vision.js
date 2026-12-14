// Visión y niebla de guerra del mapa de combate. Se usa en el servidor (para
// decidir qué fichas ve cada jugador y qué queda explorado) y en el navegador
// (para dibujarlo). Sin dependencias.
//
// Coordenadas: píxeles de la imagen del mapa. Los radios de visión y de las
// luces se guardan en casillas y aquí se pasan a píxeles.
//
// Lo que ven los jugadores (todos comparten la visión del grupo):
//   visible = (alrededor de cada PJ ∪ zonas iluminadas ∪ formas «revelar»)
//             − formas «tapar»
// Las paredes (y las puertas cerradas) cortan la visión y la luz.
// Lo que alguna vez fue visible queda «explorado»: se ve el mapa en penumbra,
// pero no las fichas que haya allí.

const TAU = Math.PI * 2;
const DEG = Math.PI / 180;
const r1 = n => Math.round(n * 10) / 10;

// ── Formas ───────────────────────────────────────────────────────────────────

export function circlePoints(cx, cy, r, steps = 48) {
  const pts = [];
  for (let i = 0; i < steps; i++) {
    const a = (i / steps) * TAU;
    pts.push({ x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r });
  }
  return pts;
}

export function conePoints(x, y, r, dirDeg, angleDeg, steps = 24) {
  const a0 = (dirDeg - angleDeg / 2) * DEG;
  const span = angleDeg * DEG;
  const pts = [{ x, y }];
  for (let i = 0; i <= steps; i++) {
    const a = a0 + (i / steps) * span;
    pts.push({ x: x + Math.cos(a) * r, y: y + Math.sin(a) * r });
  }
  return pts;
}

// Forma guardada (rect, circle, poly, cone) → polígono.
export function shapePolygon(s) {
  if (!s) return [];
  if (s.type === 'rect') return [{ x: s.x, y: s.y }, { x: s.x + s.w, y: s.y }, { x: s.x + s.w, y: s.y + s.h }, { x: s.x, y: s.y + s.h }];
  if (s.type === 'circle') return circlePoints(s.x, s.y, s.r);
  if (s.type === 'cone') return conePoints(s.x, s.y, s.r, s.dir, s.angle);
  if (s.type === 'poly') return s.points || [];
  return [];
}

export function pointInPolygon(p, pts) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const a = pts[i];
    const b = pts[j];
    if ((a.y > p.y) !== (b.y > p.y) && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

// ── Línea de visión ─────────────────────────────────────────────────────────

// Distancia (t) a la que el rayo o + t·d choca con el segmento, o Infinity.
function raySegment(ox, oy, dx, dy, s) {
  const sx = s.b.x - s.a.x;
  const sy = s.b.y - s.a.y;
  const den = dx * sy - dy * sx;
  if (Math.abs(den) < 1e-12) return Infinity;
  const ax = s.a.x - ox;
  const ay = s.a.y - oy;
  const t = (ax * sy - ay * sx) / den;
  const u = (ax * dy - ay * dx) / den;
  return t >= 0 && u >= -1e-9 && u <= 1 + 1e-9 ? t : Infinity;
}

// Polígono de lo que se ve desde `o` hasta `radius` píxeles, cortado por los
// segmentos que bloquean. Con `cone` ({ dir, angle } en grados) solo ese cono.
export function visibilityPolygon(o, radius, segments, cone = null, steps = 90) {
  // Solo importan los segmentos que pueden estar a menos de `radius`.
  const near = segments.filter(s => {
    const minX = Math.min(s.a.x, s.b.x) - radius;
    const maxX = Math.max(s.a.x, s.b.x) + radius;
    const minY = Math.min(s.a.y, s.b.y) - radius;
    const maxY = Math.max(s.a.y, s.b.y) + radius;
    return o.x >= minX && o.x <= maxX && o.y >= minY && o.y <= maxY;
  });

  const start = cone ? (cone.dir - cone.angle / 2) * DEG : 0;
  const span = cone ? Math.min(360, Math.max(1, cone.angle)) * DEG : TAU;
  // Ángulo relativo al principio del cono, en [0, 2π).
  const rel = a => ((a - start) % TAU + TAU) % TAU;

  const angles = [];
  for (let i = 0; i <= steps; i++) angles.push(start + (i / steps) * span);
  for (const s of near) {
    for (const p of [s.a, s.b]) {
      const a = Math.atan2(p.y - o.y, p.x - o.x);
      angles.push(a - 1e-4, a, a + 1e-4);
    }
  }

  const hits = [];
  for (const a of angles) {
    const ra = rel(a);
    if (cone && ra > span + 1e-9) continue;
    const dx = Math.cos(a);
    const dy = Math.sin(a);
    let t = radius;
    for (const s of near) {
      const h = raySegment(o.x, o.y, dx, dy, s);
      if (h < t) t = h;
    }
    hits.push({ k: cone ? ra : ((a % TAU) + TAU) % TAU, x: o.x + dx * t, y: o.y + dy * t });
  }
  hits.sort((p, q) => p.k - q.k);
  const pts = hits.map(h => ({ x: r1(h.x), y: r1(h.y) }));
  return cone ? [{ x: r1(o.x), y: r1(o.y) }, ...pts] : pts;
}

// ── Visión del mapa ─────────────────────────────────────────────────────────

export const DEFAULT_SIZE = { w: 4000, h: 4000 };

// Segmentos que bloquean: paredes y puertas cerradas, más el borde del mapa.
export function blockers(walls, size) {
  const { w, h } = size || DEFAULT_SIZE;
  const segs = (walls || []).filter(x => !(x.door && x.open)).map(x => ({ a: x.a, b: x.b }));
  segs.push(
    { a: { x: 0, y: 0 }, b: { x: w, y: 0 } }, { a: { x: w, y: 0 }, b: { x: w, y: h } },
    { a: { x: w, y: h }, b: { x: 0, y: h } }, { a: { x: 0, y: h }, b: { x: 0, y: 0 } },
  );
  return segs;
}

// Fuentes de visión: PJ (radio de visión) y luces encendidas (fijas o de fichas).
export function visionSources({ fog, lights, grid, size }, tokens) {
  const cell = grid?.size || 70;
  const { w, h } = size || DEFAULT_SIZE;
  const far = Math.hypot(w, h) + 10;
  const out = [];
  for (const t of tokens || []) {
    if (t.kind === 'pc') out.push({ x: t.x, y: t.y, radius: fog.pcVision > 0 ? fog.pcVision * cell : far, kind: 'pc' });
    const l = t.light;
    if (l && l.on && l.radius > 0 && !t.hidden) {
      out.push({ x: t.x, y: t.y, radius: l.radius * cell, cone: l.cone ? { dir: l.dir || 0, angle: l.angle || 60 } : null, kind: 'light' });
    }
  }
  for (const l of lights || []) {
    if (!l.on || !(l.radius > 0)) continue;
    out.push({ x: l.x, y: l.y, radius: l.radius * cell, cone: l.cone ? { dir: l.dir || 0, angle: l.angle || 60 } : null, kind: 'light' });
  }
  return out;
}

// Todo lo necesario para saber qué se ve. null si no hay niebla.
//   polygons: lo que ven los PJ por sí mismos (su radio de visión).
//   lit + sight: lo iluminado solo cuenta donde algún PJ tiene línea de visión
//     (sin límite de distancia), así una sala con luz tras un muro no se ve.
//   reveals / hides: formas del DM (tapar gana a todo).
export function computeVision(map, tokens) {
  const fog = map.fog || {};
  if (!fog.enabled) return null;
  const segs = blockers(map.walls, map.size);
  const sources = visionSources(map, tokens);
  const pcs = sources.filter(s => s.kind === 'pc');
  const lights = sources.filter(s => s.kind === 'light');
  const polygons = pcs.map(s => visibilityPolygon({ x: s.x, y: s.y }, s.radius, segs, s.cone));
  const lit = pcs.length ? lights.map(s => visibilityPolygon({ x: s.x, y: s.y }, s.radius, segs, s.cone)) : [];
  const unlimited = !(fog.pcVision > 0);
  const { w, h } = map.size || DEFAULT_SIZE;
  const sight = lit.length && !unlimited ? pcs.map(s => visibilityPolygon({ x: s.x, y: s.y }, Math.hypot(w, h) + 10, segs, null)) : (lit.length ? polygons : []);
  const shapes = fog.shapes || [];
  return {
    polygons,
    lit,
    sight,
    reveals: shapes.filter(s => s.op === 'reveal').map(shapePolygon),
    hides: shapes.filter(s => s.op === 'hide').map(shapePolygon),
  };
}

const inAny = (p, list) => (list || []).some(poly => pointInPolygon(p, poly));

export function isVisibleAt(p, vision) {
  if (!vision) return true;
  if (inAny(p, vision.hides)) return false;
  return inAny(p, vision.reveals) || inAny(p, vision.polygons) || (inAny(p, vision.lit) && inAny(p, vision.sight));
}

// ── Explorado (mapa de bits por casillas) ───────────────────────────────────

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
function toB64(bytes) {
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const n = (bytes[i] << 16) | ((bytes[i + 1] || 0) << 8) | (bytes[i + 2] || 0);
    out += B64[(n >> 18) & 63] + B64[(n >> 12) & 63] + (i + 1 < bytes.length ? B64[(n >> 6) & 63] : '=') + (i + 2 < bytes.length ? B64[n & 63] : '=');
  }
  return out;
}
function fromB64(str, length) {
  const bytes = new Uint8Array(length);
  let j = 0;
  for (let i = 0; i < str.length && j < length; i += 4) {
    const n = (B64.indexOf(str[i]) << 18) | (B64.indexOf(str[i + 1]) << 12) | ((B64.indexOf(str[i + 2]) & 63) << 6) | (B64.indexOf(str[i + 3]) & 63);
    bytes[j++] = (n >> 16) & 255;
    if (j < length) bytes[j++] = (n >> 8) & 255;
    if (j < length) bytes[j++] = n & 255;
  }
  return bytes;
}

// Rejilla del explorado: casillas de media casilla del mapa (máx. ~320 de lado).
export function exploredLayout(size, grid) {
  const { w, h } = size || DEFAULT_SIZE;
  const cell = Math.max((grid?.size || 70) / 2, Math.max(w, h) / 320, 4);
  return { cell, cols: Math.ceil(w / cell), rows: Math.ceil(h / cell) };
}

export function decodeExplored(raw, layout) {
  const n = layout.cols * layout.rows;
  const bits = new Uint8Array(Math.ceil(n / 8));
  if (raw && raw.cols === layout.cols && raw.rows === layout.rows && Math.abs(raw.cell - layout.cell) < 1e-6 && typeof raw.data === 'string') {
    bits.set(fromB64(raw.data, bits.length));
  }
  return bits;
}

export const encodeExplored = (bits, layout) => ({ cell: layout.cell, cols: layout.cols, rows: layout.rows, data: toB64(bits) });
export const exploredAt = (bits, layout, col, row) => (bits[(row * layout.cols + col) >> 3] >> ((row * layout.cols + col) & 7)) & 1;

// Marca como explorado lo que se ve ahora. Devuelve { explored, changed }.
export function markExplored(raw, vision, size, grid) {
  const layout = exploredLayout(size, grid);
  const bits = decodeExplored(raw, layout);
  if (!vision) return { explored: encodeExplored(bits, layout), changed: false };
  let changed = !raw || raw.cols !== layout.cols || raw.rows !== layout.rows;
  for (const poly of [...vision.polygons, ...vision.reveals, ...(vision.lit || [])]) {
    if (poly.length < 3) continue;
    let minX = Infinity; let minY = Infinity; let maxX = -Infinity; let maxY = -Infinity;
    for (const p of poly) { minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x); minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y); }
    const c0 = Math.max(0, Math.floor(minX / layout.cell));
    const c1 = Math.min(layout.cols - 1, Math.floor(maxX / layout.cell));
    const r0 = Math.max(0, Math.floor(minY / layout.cell));
    const r1_ = Math.min(layout.rows - 1, Math.floor(maxY / layout.cell));
    for (let row = r0; row <= r1_; row++) {
      for (let col = c0; col <= c1; col++) {
        const i = row * layout.cols + col;
        if ((bits[i >> 3] >> (i & 7)) & 1) continue;
        const p = { x: (col + 0.5) * layout.cell, y: (row + 0.5) * layout.cell };
        if (pointInPolygon(p, poly) && isVisibleAt(p, vision)) {
          bits[i >> 3] |= 1 << (i & 7);
          changed = true;
        }
      }
    }
  }
  return { explored: encodeExplored(bits, layout), changed };
}
