// Limpia un SVG subido por un usuario para poder guardarlo y servirlo sin
// riesgo. Un SVG puede llevar código (<script>, onload=…, enlaces
// javascript:, <foreignObject> con HTML…), así que NO se intenta quitar lo
// peligroso: se reconstruye el archivo dejando solo una lista cerrada de
// elementos y atributos de dibujo. Todo lo demás se descarta.
//
// Además, al servirlo se manda una cabecera que impide ejecutar nada (ver
// SVG_HEADERS), por si acaso.

const ELEMENTS = new Set([
  'svg', 'g', 'path', 'circle', 'ellipse', 'rect', 'line', 'polyline', 'polygon',
  'defs', 'lineargradient', 'radialgradient', 'stop', 'clippath', 'mask', 'symbol', 'use',
  'title', 'desc',
]);

// Atributos de geometría y pintura. Nada de on*, style, href externos, etc.
const ATTRIBUTES = new Set([
  'xmlns', 'xmlns:xlink', 'version', 'viewbox', 'width', 'height', 'x', 'y', 'x1', 'y1', 'x2', 'y2',
  'cx', 'cy', 'r', 'rx', 'ry', 'fx', 'fy', 'd', 'points', 'transform', 'preserveaspectratio',
  'fill', 'fill-opacity', 'fill-rule', 'stroke', 'stroke-width', 'stroke-opacity', 'stroke-linecap',
  'stroke-linejoin', 'stroke-miterlimit', 'stroke-dasharray', 'stroke-dashoffset', 'opacity',
  'clip-path', 'clip-rule', 'mask', 'id', 'offset', 'stop-color', 'stop-opacity',
  'gradientunits', 'gradienttransform', 'spreadmethod', 'clippathunits', 'maskunits', 'maskcontentunits',
  'vector-effect', 'shape-rendering', 'visibility', 'display', 'href', 'xlink:href',
]);

// Nombres de atributo en su forma correcta (SVG distingue mayúsculas).
const CASE = {
  viewbox: 'viewBox', preserveaspectratio: 'preserveAspectRatio', lineargradient: 'linearGradient',
  radialgradient: 'radialGradient', clippath: 'clipPath', gradientunits: 'gradientUnits',
  gradienttransform: 'gradientTransform', spreadmethod: 'spreadMethod', clippathunits: 'clipPathUnits',
  maskunits: 'maskUnits', maskcontentunits: 'maskContentUnits',
};

const SAFE_VALUE = /^[\w\s.,:;#%()+\-/'"]*$/;
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const decodeEntities = s => String(s)
  .replace(/&#x([0-9a-f]+);?/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
  .replace(/&#(\d+);?/g, (_, d) => String.fromCodePoint(Number(d)))
  .replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');

function cleanValue(name, raw) {
  const value = decodeEntities(raw).replace(/[\u0000-\u001f]/g, ' ').trim();
  if (value.length > 200000) return null;
  if (name === 'href' || name === 'xlink:href') return /^#[\w-]+$/.test(value) ? value : null;  // solo referencias internas
  if (/url\s*\(/i.test(value)) {
    // Solo url(#id): degradados, máscaras y recortes del propio archivo.
    const stripped = value.replace(/url\(\s*#[\w-]+\s*\)/gi, '');
    if (/url\s*\(/i.test(stripped)) return null;
  }
  if (/javascript|data:|expression|@import|<|>/i.test(value)) return null;
  if (!SAFE_VALUE.test(value)) return null;
  return value;
}

export class SvgError extends Error {}

export function sanitizeSvg(input) {
  let src = String(input || '');
  if (src.length > 1024 * 1024) throw new SvgError('El SVG es demasiado grande (máx. 1 MB)');
  // Fuera comentarios, CDATA, instrucciones de proceso y DOCTYPE (con sus entidades).
  src = src
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<!\[CDATA\[[\s\S]*?\]\]>/g, '')
    .replace(/<\?[\s\S]*?\?>/g, '')
    .replace(/<!DOCTYPE[\s\S]*?(\[[\s\S]*?\])?\s*>/gi, '');

  const out = [];
  const stack = [];          // elementos abiertos que se conservan
  let skip = 0;              // profundidad dentro de un elemento descartado
  let svgCount = 0;
  const tagRe = /<\s*(\/)?\s*([a-zA-Z][\w:.-]*)((?:\s+[^\s=>/]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+))?)*)\s*(\/)?\s*>|([^<]+)|(<)/g;
  let m;
  while ((m = tagRe.exec(src))) {
    const [, closing, rawName, rawAttrs, selfClose, text, strayLt] = m;
    if (strayLt) continue;
    if (text !== undefined) {
      const parent = stack[stack.length - 1];
      if (!skip && (parent === 'title' || parent === 'desc')) out.push(esc(decodeEntities(text)));
      continue;
    }
    const name = rawName.toLowerCase().replace(/^svg:/, '');
    if (closing) {
      if (skip) { skip--; continue; }
      if (stack[stack.length - 1] === name) { stack.pop(); out.push(`</${CASE[name] || name}>`); }
      continue;
    }
    if (skip || !ELEMENTS.has(name)) {
      if (!selfClose) skip++;
      continue;
    }
    if (name === 'svg') svgCount++;
    if (!stack.length && name !== 'svg') continue; // todo tiene que ir dentro de <svg>

    const attrs = [];
    const styleAttrs = [];
    const seen = new Set();
    const attrRe = /([^\s=>/]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g;
    let a;
    while ((a = attrRe.exec(rawAttrs || ''))) {
      const an = a[1].toLowerCase();
      // style="fill:#c00;stroke-width:2" → atributos sueltos (los permitidos).
      if (an === 'style') {
        for (const decl of decodeEntities(a[2] ?? a[3] ?? a[4] ?? '').split(';')) {
          const i = decl.indexOf(':');
          if (i < 0) continue;
          const prop = decl.slice(0, i).trim().toLowerCase();
          if (!ATTRIBUTES.has(prop) || ['href', 'xlink:href', 'id', 'd', 'points', 'transform'].includes(prop)) continue;
          const v = cleanValue(prop, decl.slice(i + 1));
          if (v !== null && !seen.has(prop)) { seen.add(prop); styleAttrs.push(`${prop}="${esc(v)}"`); }
        }
        continue;
      }
      if (!ATTRIBUTES.has(an)) continue;
      if (an === 'xmlns' || an === 'xmlns:xlink') continue; // se ponen bien abajo
      const v = cleanValue(an, a[2] ?? a[3] ?? a[4] ?? '');
      if (v === null || seen.has(an)) continue;
      seen.add(an);
      attrs.push(`${CASE[an] || an}="${esc(v)}"`);
    }
    // Lo del style manda sobre el atributo (como en CSS).
    for (const sa of styleAttrs) {
      const prop = sa.slice(0, sa.indexOf('='));
      const i = attrs.findIndex(x => x.startsWith(`${prop}=`));
      if (i >= 0) attrs[i] = sa; else attrs.push(sa);
    }
    if (name === 'svg' && stack.length === 0) {
      // Sin viewBox no se escala bien: se deduce del ancho y alto.
      if (!attrs.some(x => x.startsWith('viewBox='))) {
        const num = k => Number.parseFloat((attrs.find(x => x.startsWith(`${k}=`)) || '').split('"')[1]);
        const w = num('width');
        const h = num('height');
        if (w > 0 && h > 0) attrs.push(`viewBox="0 0 ${w} ${h}"`);
      }
      attrs.unshift('xmlns="http://www.w3.org/2000/svg"', 'xmlns:xlink="http://www.w3.org/1999/xlink"');
    }
    const tag = CASE[name] || name;
    if (selfClose) out.push(`<${tag}${attrs.length ? ` ${attrs.join(' ')}` : ''}/>`);
    else { out.push(`<${tag}${attrs.length ? ` ${attrs.join(' ')}` : ''}>`); stack.push(name); }
  }
  while (stack.length) {
    const open = stack.pop();
    out.push(`</${CASE[open] || open}>`);
  }

  const result = out.join('');
  if (!svgCount || !/^<svg[\s>]/.test(result)) throw new SvgError('No parece un SVG válido');
  if (!/<(path|circle|ellipse|rect|line|polyline|polygon|use)\b/.test(result)) throw new SvgError('El SVG no tiene ningún dibujo que se pueda usar');
  return result;
}

// Cabeceras para servir un SVG: aunque alguien lo abra directamente, el
// navegador no ejecuta nada.
export const SVG_HEADERS = {
  'Content-Type': 'image/svg+xml; charset=utf-8',
  'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; sandbox",
  'X-Content-Type-Options': 'nosniff',
};
