// Temas: predefinidos y personalizados por campaña.
//
// Un tema se describe con unos pocos colores ("spec") y de ahí se generan
// todas las variables CSS que usa la web (--accent, --bg-panel, etc.).
// Lo usan el servidor (para validar lo que guarda el DM) y el navegador
// (para aplicarlo).

export const FONTS = {
  cinzel: { label: 'Grimorio (Cinzel)', css: "'Cinzel', 'Trajan Pro', Georgia, serif" },
  garamond: { label: 'Libro antiguo (Cormorant)', css: "'Cormorant Garamond', Georgia, serif" },
  medieval: { label: 'Medieval (MedievalSharp)', css: "'MedievalSharp', Georgia, serif" },
  pirata: { label: 'Gótica (Pirata One)', css: "'Pirata One', 'Cinzel', Georgia, serif" },
  typewriter: { label: 'Máquina de escribir (Special Elite)', css: "'Special Elite', 'Courier New', monospace" },
  scifi: { label: 'Ciencia ficción (Orbitron)', css: "'Orbitron', 'Segoe UI', sans-serif" },
  sans: { label: 'Normal (la del sistema)', css: 'inherit' },
};

// style: 'radial' (fondo oscuro con dos luces) o 'diagonal' (degradado de 3 colores).
// glass: 'tinted' (paneles teñidos del color de acento) o 'neutral' (cristal blanco).
export const PRESETS = {
  arcanum: {
    name: 'Arcanum', group: 'Arcanum',
    bg: '#0d0a15', bg2: '#07060b', glow: '#582e96', glow2: '#d67828', accent: '#d9b45a', accent2: '#f3dc9a',
    font: 'cinzel', style: 'radial', glass: 'tinted',
  },
  mythos: {
    name: 'Mythos', group: 'Ambientaciones',
    bg: '#0a1210', bg2: '#040706', glow: '#1f6b5a', glow2: '#4a2a5e', accent: '#7fd1b9',
    font: 'typewriter', style: 'radial', glass: 'tinted',
  },
  infernal: {
    name: 'Infernal', group: 'Ambientaciones',
    bg: '#160707', bg2: '#070202', glow: '#8a1a0a', glow2: '#ff6a1a', accent: '#ff8a4c',
    font: 'pirata', style: 'radial', glass: 'tinted',
  },
  feerico: {
    name: 'Bosque Feérico', group: 'Ambientaciones',
    bg: '#08130d', bg2: '#030805', glow: '#2f7a4a', glow2: '#b48cff', accent: '#b8e986',
    font: 'garamond', style: 'radial', glass: 'tinted',
  },
  escarcha: {
    name: 'Escarcha Eterna', group: 'Ambientaciones',
    bg: '#0a1420', bg2: '#040911', glow: '#3c7fb8', glow2: '#c8e6ff', accent: '#a8d8ff',
    font: 'cinzel', style: 'radial', glass: 'tinted',
  },
  desierto: {
    name: 'Arenas de Ámbar', group: 'Ambientaciones',
    bg: '#1a1008', bg2: '#0a0603', glow: '#c2621f', glow2: '#f2c14e', accent: '#f2b54e',
    font: 'medieval', style: 'radial', glass: 'tinted',
  },
  cripta: {
    name: 'Necrópolis', group: 'Ambientaciones',
    bg: '#0c0f0a', bg2: '#040503', glow: '#4f7a22', glow2: '#5a5a5a', accent: '#a6d65a',
    font: 'medieval', style: 'radial', glass: 'tinted',
  },
  abismo: {
    name: 'Abismo Marino', group: 'Ambientaciones',
    bg: '#04121a', bg2: '#01070b', glow: '#0e6b80', glow2: '#3df2c8', accent: '#3df2c8',
    font: 'garamond', style: 'radial', glass: 'tinted',
  },
  cosmico: {
    name: 'Vacío Cósmico', group: 'Ambientaciones',
    bg: '#070818', bg2: '#020309', glow: '#3b3fbf', glow2: '#ff7ad9', accent: '#c6b8ff',
    font: 'cinzel', style: 'radial', glass: 'tinted',
  },
  neon: {
    name: 'Neón', group: 'Ambientaciones',
    bg: '#0b0716', bg2: '#04020a', glow: '#ff2bd6', glow2: '#00e5ff', accent: '#00e5ff',
    font: 'scifi', style: 'radial', glass: 'tinted',
  },
};

export const DEFAULT_PRESET = 'arcanum';

// Temas que antes eran generales y ahora son de Caminapiedras (ver migración 002).
export const MOVED_TO_CAMPAIGN = ['caminapiedras', 'odium', 'honor', 'cultivacion', 'sangre-espectral', 'ojos-de-palah'];
const COLOR_FIELDS = ['bg', 'bg2', 'glow', 'glow2', 'accent'];
const HEX = /^#[0-9a-f]{6}$/i;

// ── Colores ─────────────────────────────────────────────────────────────────

function rgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function toHex([r, g, b]) {
  return `#${[r, g, b].map(v => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('')}`;
}
function mix(a, b, t) {
  const A = rgb(a);
  const B = rgb(b);
  return toHex(A.map((v, i) => v + (B[i] - v) * t));
}
function rgba(hex, alpha) {
  return `rgba(${rgb(hex).join(',')},${alpha})`;
}
function luminance(hex) {
  const [r, g, b] = rgb(hex).map(v => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

// ── Variables CSS ───────────────────────────────────────────────────────────

export function buildVars(spec, { imageUrl = null, imageDim = 0.6 } = {}) {
  const accent = spec.accent;
  const accent2 = spec.accent2 || mix(accent, '#ffffff', 0.45);
  const accentDim = mix(accent, '#000000', 0.45);
  const contrast = luminance(accent) > 0.4 ? mix(accent, '#000000', 0.86) : '#ffffff';

  let gradient = spec.style === 'diagonal'
    ? `linear-gradient(135deg, ${spec.bg} 0%, ${spec.glow} 50%, ${spec.bg2} 100%)`
    : `radial-gradient(ellipse 70% 55% at 50% 30%, ${rgba(spec.glow, 0.32)} 0%, transparent 70%), `
      + `radial-gradient(ellipse 90% 45% at 50% 110%, ${rgba(spec.glow2, 0.17)} 0%, transparent 70%), `
      + `linear-gradient(180deg, ${spec.bg} 0%, ${spec.bg2} 100%)`;
  if (imageUrl) {
    const dim = Math.max(0, Math.min(0.92, Number(imageDim) || 0));
    gradient = `linear-gradient(rgba(0,0,0,${dim}), rgba(0,0,0,${Math.min(0.96, dim + 0.12)})), `
      + `url("${imageUrl}") center / cover no-repeat, ${gradient}`;
  }

  const tinted = spec.glass !== 'neutral';
  const panelBase = mix(spec.bg, '#000000', 0.25);
  const vars = {
    '--body-gradient': gradient,
    '--accent': accent,
    '--accent-2': accent2,
    '--accent-dim': accentDim,
    '--accent-contrast': contrast,
    '--nav-border': accent,
    '--logo-color': spec.logo || accent2,
    '--font-display': (FONTS[spec.font] || FONTS.sans).css,
    '--avatar-end': mix(spec.glow, '#000000', 0.3),
    '--notes-btn': `linear-gradient(135deg, ${accentDim}, ${mix(accent, '#000000', 0.15)})`,
    '--strong': tinted ? mix(accent, '#ffffff', 0.2) : '#f59e0b',
  };
  if (tinted) {
    Object.assign(vars, {
      '--bg-panel': rgba(panelBase, 0.8),
      '--bg-card': rgba(accent, 0.045),
      '--bg-input': 'rgba(0,0,0,0.42)',
      '--bg-hover': rgba(accent, 0.08),
      '--bg-active': rgba(accent, 0.15),
      '--border': rgba(accent, 0.18),
      '--border-card': rgba(accent, 0.12),
      '--border-input': rgba(accent, 0.24),
      '--text-1': mix('#ffffff', accent, 0.06),
      '--text-2': rgba(mix('#ffffff', accent, 0.06), 0.92),
      '--text-3': rgba(mix('#ffffff', accent, 0.06), 0.78),
    });
  } else {
    Object.assign(vars, {
      '--bg-panel': 'rgba(0,0,0,0.45)',
      '--bg-card': 'rgba(255,255,255,0.07)',
      '--bg-input': 'rgba(0,0,0,0.28)',
      '--bg-hover': 'rgba(255,255,255,0.1)',
      '--bg-active': 'rgba(255,255,255,0.17)',
      '--border': 'rgba(255,255,255,0.13)',
      '--border-card': 'rgba(255,255,255,0.1)',
      '--border-input': 'rgba(255,255,255,0.2)',
      '--text-1': '#ffffff',
      '--text-2': 'rgba(255,255,255,0.92)',
      '--text-3': 'rgba(255,255,255,0.78)',
    });
  }
  return vars;
}

// Temas que se pueden elegir dentro de una campaña: los generales y los que
// creó el DM para ella. Clave: 'arcanum', 'mythos'… o 'c:<id>' para los de la campaña.
export const campaignThemeKey = id => `c:${id}`;

export function findCustom(choice, campaignThemes = []) {
  if (!choice?.startsWith('c:')) return null;
  return campaignThemes.find(t => t.id === choice.slice(2)) || null;
}

export function isValidChoice(choice, campaignThemes = []) {
  return Boolean(PRESETS[choice] || findCustom(choice, campaignThemes));
}

export function varsForChoice(choice, campaignThemes = []) {
  const custom = findCustom(choice, campaignThemes);
  if (custom) return buildVars(custom, { imageUrl: custom.imageUrl, imageDim: custom.imageDim });
  return buildVars(PRESETS[choice] || PRESETS[DEFAULT_PRESET]);
}

export function swatch(spec) {
  return spec.style === 'diagonal'
    ? `linear-gradient(135deg, ${spec.bg}, ${spec.glow}, ${spec.bg2})`
    : `linear-gradient(135deg, ${spec.bg} 0%, ${spec.glow} 55%, ${spec.accent} 100%)`;
}

// ── Navegador: aplicar ──────────────────────────────────────────────────────

const CACHE_PREFIX = 'arcanum-theme-vars:';

export function applyVars(vars, cacheKey) {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  for (const [k, v] of Object.entries(vars)) root.style.setProperty(k, v);
  // Para que al recargar se pinte ya con el tema (ver pages/_document.js).
  if (cacheKey) {
    try { localStorage.setItem(CACHE_PREFIX + cacheKey, JSON.stringify(vars)); } catch {}
  }
}

export function clearVars() {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  for (const k of Object.keys(buildVars(PRESETS[DEFAULT_PRESET]))) root.style.removeProperty(k);
}

// ── Servidor: validar lo que manda el DM ────────────────────────────────────

export const MAX_CAMPAIGN_THEMES = 30;

// Tema creado por el DM: { name, bg, bg2, glow, glow2, accent, font, style, glass, imageDim }.
export function normalizeCustomTheme(input) {
  if (!input || typeof input !== 'object') throw new Error('Tema no válido');
  const name = String(input.name || '').trim().replace(/\s+/g, ' ');
  if (!name) throw new Error('Ponle un nombre al tema');
  if (name.length > 40) throw new Error('El nombre del tema es demasiado largo (máx. 40)');
  const out = { name };
  for (const f of COLOR_FIELDS) {
    if (!HEX.test(String(input[f] || ''))) throw new Error('Los colores deben ser del tipo #a1b2c3');
    out[f] = input[f].toLowerCase();
  }
  out.font = FONTS[input.font] ? input.font : 'cinzel';
  out.style = input.style === 'diagonal' ? 'diagonal' : 'radial';
  out.glass = input.glass === 'neutral' ? 'neutral' : 'tinted';
  out.imageDim = Number.isFinite(Number(input.imageDim)) ? Math.max(0, Math.min(0.92, Number(input.imageDim))) : 0.6;
  return out;
}

// Lo que se manda al navegador: sin la ruta interna de las imágenes.
export function publicThemes(list, campaignId) {
  if (!Array.isArray(list)) return [];
  return list.map(({ image, ...t }) => ({
    ...t,
    imageUrl: image
      ? `/api/campaigns/${encodeURIComponent(campaignId)}/theme-bg?id=${encodeURIComponent(t.id)}&v=${encodeURIComponent(image.split('/').pop())}`
      : null,
  }));
}
