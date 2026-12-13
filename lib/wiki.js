// Utilidades de contenido de la wiki. Funciones puras: se usan tanto en el
// servidor (filtrar lo que ve cada jugador) como en el navegador (renderizar).

// ─── Secciones DM ───────────────────────────────────────────────────────────
// Dos sintaxis equivalentes:
//   · <!-- DM texto -->            (la de Obsidian; cualquier comentario HTML
//                                    cuenta como sección DM, igual que en updater.py)
//   · <dm-section>texto</dm-section> (la que inserta el editor web)

const DM_TAG_BLOCK = /<dm-section\b[^>]*>[\s\S]*?<\/dm-section\s*>/gi;
const DM_TAG_UNCLOSED = /<dm-section\b[^>]*>[\s\S]*$/i;
const COMMENT_BLOCK = /<!--[\s\S]*?-->/g;
const COMMENT_UNCLOSED = /<!--[\s\S]*$/;

// Quita todo lo que es solo para el DM. Una sección sin cerrar se corta hasta
// el final: es preferible ocultar de más que filtrar un secreto.
export function stripDmSections(content) {
  return (content || '')
    .replace(DM_TAG_BLOCK, '')
    .replace(COMMENT_BLOCK, '')
    .replace(DM_TAG_UNCLOSED, '')
    .replace(COMMENT_UNCLOSED, '');
}

// Para el DM: convierte los comentarios de Obsidian en <dm-section>.
export function normalizeDmSections(content) {
  return (content || '').replace(/<!--\s*(?:DM\b\s*)?([\s\S]*?)-->/gi, (_m, inner) => {
    const text = inner.trim();
    return text ? `<dm-section>\n\n${text}\n\n</dm-section>` : '';
  });
}

export function contentForRole(content, role) {
  return role === 'dm' ? normalizeDmSections(content) : stripDmSections(content);
}

// ─── Visibilidad ────────────────────────────────────────────────────────────

export function canViewPage(page, member) {
  if (!member) return false;
  if (member.role === 'dm') return true;
  if (page.visibility === 'all') return true;
  if (page.visibility === 'players') return (page.allowed_users || []).includes(member.username);
  return false;
}

export const VISIBILITY_LABELS = {
  all: 'Todos',
  dm: 'Solo DM',
  players: 'Jugadores concretos',
};

// ─── Imágenes ───────────────────────────────────────────────────────────────

export const IMAGE_EXTENSIONS = ['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'avif', 'bmp'];
const EXT = IMAGE_EXTENSIONS.join('|');

// ![[imagen.png]]  ·  ![[imagen.png|300]]  ·  ![[carpeta/imagen.png]]
export const WIKI_IMAGE_RE = new RegExp(`!\\[\\[([^\\]|]+?\\.(?:${EXT}))(?:\\|([^\\]]*))?\\]\\]`, 'gi');
// ![alt](imagen.png)  ·  ![alt](/carpeta/imagen.png)  ·  ![alt](<imagen con espacios.png>)
export const MD_IMAGE_RE = new RegExp(`!\\[([^\\]]*)\\]\\(<?([^)>]+?\\.(?:${EXT}))>?(?:\\s+"[^"]*")?\\)`, 'gi');

function isExternal(ref) {
  return /^(https?:)?\/\//i.test(ref) || /^data:/i.test(ref);
}

// Nombre con el que la imagen se guarda en Storage: solo el nombre de archivo.
// (updater.py ya buscaba las imágenes por nombre en toda la carpeta Multimedia.)
export function imageBaseName(ref) {
  let clean = String(ref).trim();
  try { clean = decodeURIComponent(clean); } catch { /* ya estaba decodificado */ }
  const parts = clean.split(/[\\/]/);
  return parts[parts.length - 1];
}

// Nombres de todas las imágenes locales que usa el contenido, en orden.
export function extractImageNames(content) {
  const names = [];
  const text = content || '';
  for (const m of text.matchAll(WIKI_IMAGE_RE)) names.push(imageBaseName(m[1]));
  for (const m of text.matchAll(MD_IMAGE_RE)) {
    if (!isExternal(m[2])) names.push(imageBaseName(m[2]));
  }
  return [...new Set(names)];
}

// Primera imagen (en orden de aparición) de un contenido ya filtrado por rol.
export function firstImageName(content) {
  const text = content || '';
  let best = null;
  for (const re of [WIKI_IMAGE_RE, MD_IMAGE_RE]) {
    re.lastIndex = 0;
    for (const m of text.matchAll(re)) {
      const ref = re === WIKI_IMAGE_RE ? m[1] : m[2];
      if (isExternal(ref)) continue;
      if (!best || m.index < best.index) best = { index: m.index, name: imageBaseName(ref) };
      break;
    }
  }
  return best ? best.name : null;
}

export function imageUrl(campaignId, name) {
  return `/api/campaigns/${encodeURIComponent(campaignId)}/images/${encodeURIComponent(name)}`;
}

// ─── Slugs ──────────────────────────────────────────────────────────────────

export function encodeWikiSlug(slug) {
  return slug.split('/').map(encodeURIComponent).join('/');
}

// Valida y limpia un slug ("Carpeta/Sub carpeta/Página"). Devuelve null si no
// es válido. Prohíbe los caracteres que Obsidian no admite en enlaces.
export function normalizeSlug(input) {
  if (typeof input !== 'string') return null;
  const segments = input.split('/').map(s => s.trim()).filter(Boolean);
  if (segments.length === 0) return null;
  for (const s of segments) {
    if (s === '.' || s === '..') return null;
    if (/[[\]|#^\\\u0000-\u001f]/.test(s)) return null;
  }
  const slug = segments.join('/');
  return slug.length <= 300 ? slug : null;
}

export function campaignBase(campaignId) {
  return `/c/${encodeURIComponent(campaignId)}`;
}

export function wikiHref(campaignId, slug) {
  return `${campaignBase(campaignId)}/wiki/${encodeWikiSlug(slug)}`;
}

// Convierte el icon_url guardado en una URL que el navegador puede cargar.
export function resolveCampaignIcon(campaign) {
  const icon = campaign?.icon_url;
  if (!icon) return null;
  if (icon.startsWith('storage:')) return `/api/campaigns/${encodeURIComponent(campaign.id)}/icon`;
  return icon;
}

// ─── Enlaces entre páginas ──────────────────────────────────────────────────

// Busca la página a la que apunta un [[enlace]] (por título, ruta o nombre).
export function resolveWikiLink(pages, target) {
  const t = target.trim().toLowerCase();
  let page = pages.find(p =>
    p.title.toLowerCase() === t ||
    p.slug.toLowerCase() === t ||
    p.slug.split('/').at(-1).toLowerCase() === t
  );
  if (!page) {
    const re = new RegExp(`(^|/)${t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(/|$)`, 'i');
    page = pages.find(p => re.test(p.slug));
  }
  return page || null;
}

// Destinos de los [[enlaces]] de un texto (sin las imágenes ![[…]]).
export function wikiLinkTargets(content) {
  const out = [];
  const re = /(!?)\[\[([^\]|#^]+)(?:[#^][^\]|]*)?(?:\|[^\]]*)?\]\]/g;
  let m;
  while ((m = re.exec(content || ''))) {
    if (!m[1]) out.push(m[2]);
  }
  return out;
}
