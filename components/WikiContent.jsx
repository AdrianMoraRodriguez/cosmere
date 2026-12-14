import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import rehypeRaw from 'rehype-raw';
import rehypeSanitize, { defaultSchema } from 'rehype-sanitize';
import Link from 'next/link';
import {
  MD_IMAGE_RE, WIKI_IMAGE_RE, campaignBase, imageBaseName, imageUrl, resolveWikiLink, wikiHref,
} from '../lib/wiki';

// ─── Lista blanca de HTML ─────────────────────────────────────────────────────
// El contenido lo escribe el DM de cada campaña y lo ven sus jugadores, y
// cualquiera puede crear una campaña: se quita todo lo que pueda ejecutar
// código (scripts, onclick, iframes, javascript:…). Se permiten estilos en
// línea para colores, tamaños y alineación.
const sanitizeSchema = {
  ...defaultSchema,
  tagNames: [
    ...defaultSchema.tagNames,
    'dm-section', 'index-link', 'mark', 'u', 'center', 'div', 'span', 'font', 'details', 'summary',
  ],
  attributes: {
    ...defaultSchema.attributes,
    '*': [...(defaultSchema.attributes['*'] || []), 'style'],
    div: [...(defaultSchema.attributes.div || []), 'className', 'align'],
    span: [...(defaultSchema.attributes.span || []), 'className'],
    p: [...(defaultSchema.attributes.p || []), 'align'],
    font: ['color', 'size'],
    img: [...(defaultSchema.attributes.img || []), 'width', 'height', 'loading', 'title'],
    'index-link': ['href', 'spoilers', 'private'],
  },
};

// ─── Callouts de Obsidian: > [!info] Título ──────────────────────────────────
const CALLOUT_ICONS = {
  note: '📝', info: 'ℹ️', tip: '💡', hint: '💡', important: '❗', success: '✅', check: '✅', done: '✅',
  question: '❓', help: '❓', faq: '❓', warning: '⚠️', caution: '⚠️', attention: '⚠️', danger: '🛑',
  error: '🛑', failure: '❌', fail: '❌', missing: '❌', bug: '🐛', example: '📋', quote: '💬', cite: '💬',
  abstract: '📄', summary: '📄', tldr: '📄', todo: '☑️', dm: '🔒',
};

function escapeHtml(text) {
  return String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function transformCallouts(text) {
  const lines = text.split('\n');
  const out = [];
  for (let i = 0; i < lines.length; i++) {
    const m = lines[i].match(/^>\s*\[!([a-zA-Z-]+)\][+-]?\s*(.*)$/);
    if (!m) { out.push(lines[i]); continue; }
    const type = m[1].toLowerCase();
    const title = m[2].trim() || type.charAt(0).toUpperCase() + type.slice(1);
    const body = [];
    while (i + 1 < lines.length && /^>/.test(lines[i + 1])) {
      body.push(lines[i + 1].replace(/^>\s?/, ''));
      i++;
    }
    out.push(
      '',
      `<div class="callout callout-${escapeHtml(type)}">`,
      `<div class="callout-title">${CALLOUT_ICONS[type] || '📌'} ${escapeHtml(title)}</div>`,
      '',
      ...body,
      '',
      '</div>',
      ''
    );
  }
  return out.join('\n');
}

// ─── Tablas Markdown → tarjetas ──────────────────────────────────────────────
function markdownTableToCards(content) {
  const tableRegex = /\|(.+)\n\|[-:\s|]+\n((?:\|.+\n?)*)/g;

  return content.replace(tableRegex, (match, headerLine, bodyLines) => {
    const headers = headerLine.split('|').map(h => h.trim()).filter(h => h);
    const rows = bodyLines.trim().split('\n').map(row =>
      row.split('|').map(cell => cell.trim()).filter(cell => cell)
    );

    if (rows.length === 0) return match;

    const cardsHtml = rows.map(row => {
      const cardContent = headers
        .map((header, i) => `<div style="margin-bottom: 8px;"><span style="color: rgba(59, 130, 246, 0.8); font-weight: 600; font-size: 12px;">${header}</span><div style="color: var(--text-2); margin-top: 2px;">${row[i] || '-'}</div></div>`)
        .join('');

      return `<div style="background: var(--bg-card); border: 1px solid var(--border-card); border-radius: 8px; padding: 16px; margin: 12px 0; transition: all 0.2s;" class="card-item">${cardContent}</div>`;
    }).join('');

    return `<div style="margin: 24px 0;">${cardsHtml}</div>`;
  });
}

// ─── Imágenes: ![[img.png|300]] y ![alt](img.png) → API de la campaña ────────
function transformImages(content, campaignId) {
  const imgTag = (name, alt, size) => {
    let attrs = '';
    const dims = String(size || '').match(/^(\d+)(?:x(\d+))?$/);
    if (dims) attrs = ` width="${dims[1]}"${dims[2] ? ` height="${dims[2]}"` : ''}`;
    const style = dims
      ? 'max-width:100%;height:auto;border-radius:8px;margin:12px 0;border:1px solid var(--border-card);'
      : 'max-width:100%;height:auto;border-radius:8px;margin:24px 0;border:1px solid var(--border-card);';
    return `\n\n<img src="${imageUrl(campaignId, name)}" alt="${escapeHtml(alt || '')}"${attrs} loading="lazy" style="${style}" />\n\n`;
  };

  return content
    .replace(WIKI_IMAGE_RE, (_m, ref, size) => imgTag(imageBaseName(ref), '', size))
    .replace(MD_IMAGE_RE, (m, alt, ref) => {
      if (/^(https?:)?\/\//i.test(ref) || /^data:/i.test(ref)) return m;
      return imgTag(imageBaseName(ref), alt);
    });
}

// ─── Tarjeta de colección (un subíndice dentro de otro índice) ──────────────
// Se dibuja como un montón de cartas: su portada (o un mosaico con las de lo
// que contiene), cuántas páginas hay dentro y una flecha de «entrar».
function Mosaic({ covers, height }) {
  const img = (src, extra) => (
    <img key={src} src={src} alt="" loading="lazy" style={{ width: '100%', height: '100%', objectFit: 'cover', objectPosition: 'top center', display: 'block', ...extra }} />
  );
  const n = covers.length;
  const grid = n >= 4 ? { gridTemplateColumns: '1fr 1fr', gridTemplateRows: '1fr 1fr' }
    : n === 3 ? { gridTemplateColumns: '1.3fr 1fr', gridTemplateRows: '1fr 1fr' }
    : { gridTemplateColumns: '1fr 1fr', gridTemplateRows: '1fr' };
  return (
    <div style={{ display: 'grid', gap: '2px', height, background: 'var(--border-card)', ...grid }}>
      {covers.slice(0, 4).map((src, i) => (
        <div key={src} style={{ overflow: 'hidden', minHeight: 0, ...(n === 3 && i === 0 ? { gridRow: '1 / span 2' } : {}) }}>{img(src)}</div>
      ))}
    </div>
  );
}

function CollectionCard({ href, children, page, spoilers, isPrivate }) {
  const own = page.image;
  const covers = page.collection?.covers || [];
  const count = page.collection?.count || 0;
  const H = 190;
  const layer = (inset, top, opacity) => (
    <div aria-hidden="true" style={{
      position: 'absolute', left: inset, right: inset, top, height: '20px', borderRadius: '10px 10px 0 0',
      background: 'linear-gradient(var(--bg-hover), var(--bg-hover)), var(--bg-card)', border: '1px solid var(--accent-dim, var(--border-card))',
      borderBottom: 'none', opacity, boxShadow: '0 -2px 8px rgba(0,0,0,0.3)',
    }} />
  );
  return (
    <Link href={href} className="collection-card" style={{ textDecoration: 'none', display: 'block', position: 'relative', height: '100%' }}>
      {layer('18px', '-12px', 0.45)}
      {layer('9px', '-6px', 0.8)}
      <div className="collection-card-body" style={{
        position: 'relative', background: 'var(--bg-card)', border: '1px solid var(--accent-dim, var(--border-card))',
        borderRadius: '10px', overflow: 'hidden', height: '100%', boxSizing: 'border-box', transition: 'border-color 0.2s, transform 0.2s',
        boxShadow: '0 6px 18px rgba(0,0,0,0.35)',
      }}>
        <div style={{ position: 'relative', height: `${H}px` }}>
          {own ? (
            <img src={own} alt={String(children)} loading="lazy" style={{ width: '100%', height: '100%', objectFit: 'cover', objectPosition: 'top center', display: 'block' }} />
          ) : covers.length >= 2 ? (
            <Mosaic covers={covers} height={`${H}px`} />
          ) : covers.length === 1 ? (
            <img src={covers[0]} alt="" loading="lazy" style={{ width: '100%', height: '100%', objectFit: 'cover', objectPosition: 'top center', display: 'block', filter: 'saturate(0.85)' }} />
          ) : (
            <div style={{ height: '100%', display: 'grid', placeItems: 'center', color: 'var(--accent-2)', background: 'radial-gradient(circle at 50% 40%, var(--bg-active), var(--bg-card) 70%)' }}>
              <svg width="54" height="54" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M3 7.5A1.5 1.5 0 0 1 4.5 6h4.2l1.8 2h9a1.5 1.5 0 0 1 1.5 1.5v8A1.5 1.5 0 0 1 19.5 19h-15A1.5 1.5 0 0 1 3 17.5z" />
              </svg>
            </div>
          )}
          <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(to top, rgba(8,7,12,0.85), transparent 45%)', pointerEvents: 'none' }} />
          <span style={{
            position: 'absolute', left: '10px', bottom: '9px', display: 'inline-flex', alignItems: 'center', gap: '5px',
            padding: '3px 9px', borderRadius: '99px', background: 'rgba(8,7,12,0.72)', border: '1px solid rgba(255,255,255,0.18)',
            color: '#f5f0e6', fontSize: '11px', fontWeight: 700, backdropFilter: 'blur(4px)',
          }}>
            <svg width="12" height="12" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M4 7h16M4 12h16M4 17h10" />
            </svg>
            {count === 1 ? '1 página' : `${count} páginas`}
          </span>
        </div>
        <div style={{ padding: '10px 12px 12px', display: 'flex', alignItems: 'flex-start', gap: '8px' }}>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ color: 'var(--text-1)', fontWeight: 700, fontSize: '13.5px', lineHeight: 1.3 }}>{children}</div>
            {(spoilers || isPrivate) && (
              <div style={{ display: 'flex', gap: '5px', marginTop: '7px', flexWrap: 'wrap' }}>
                {spoilers && <span style={{ background: 'rgba(245,158,11,0.12)', color: '#f59e0b', border: '1px solid rgba(245,158,11,0.25)', borderRadius: '4px', fontSize: '10px', fontWeight: '600', padding: '1px 6px' }}>Spoilers</span>}
                {isPrivate && <span style={{ background: 'rgba(239,68,68,0.12)', color: '#f87171', border: '1px solid rgba(239,68,68,0.25)', borderRadius: '4px', fontSize: '10px', fontWeight: '600', padding: '1px 6px' }}>Privado</span>}
              </div>
            )}
          </div>
          <span className="collection-arrow" aria-hidden="true" style={{ color: 'var(--accent-2)', fontSize: '16px', lineHeight: 1.1, transition: 'transform 0.2s' }}>→</span>
        </div>
      </div>
    </Link>
  );
}

// ─── Tarjeta de foto para las páginas índice de personajes ───────────────────
function PhotoCard({ href, children, imageUrl: src, spoilers, isPrivate }) {
  return (
    <Link href={href} style={{ textDecoration: 'none', display: 'block' }}>
      <div
        style={{
          background: 'var(--bg-card)',
          border: '1px solid var(--border-card)',
          borderRadius: '10px',
          overflow: 'hidden',
          transition: 'border-color 0.2s, transform 0.2s',
          cursor: 'pointer',
          height: '100%',
        }}
        onMouseEnter={e => {
          e.currentTarget.style.borderColor = 'var(--accent)';
          e.currentTarget.style.transform = 'translateY(-2px)';
        }}
        onMouseLeave={e => {
          e.currentTarget.style.borderColor = 'var(--border-card)';
          e.currentTarget.style.transform = 'translateY(0)';
        }}
      >
        {src ? (
          <img
            src={src}
            alt={String(children)}
            loading="lazy"
            style={{ width: '100%', height: '190px', objectFit: 'cover', objectPosition: 'top center', display: 'block' }}
          />
        ) : (
          <div style={{
            width: '100%', height: '190px', background: 'var(--bg-card)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
          }}>
            <svg width="48" height="48" fill="none" viewBox="0 0 24 24" stroke="var(--accent-dim)" strokeWidth="1">
              <path strokeLinecap="round" strokeLinejoin="round" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
            </svg>
          </div>
        )}
        <div style={{ padding: '10px 12px 12px' }}>
          <div style={{ color: 'var(--text-2)', fontWeight: '600', fontSize: '13px', lineHeight: '1.3' }}>
            {children}
          </div>
          {(spoilers || isPrivate) && (
            <div style={{ display: 'flex', gap: '5px', marginTop: '7px', flexWrap: 'wrap' }}>
              {spoilers && (
                <span style={{ background: 'rgba(245,158,11,0.12)', color: '#f59e0b', border: '1px solid rgba(245,158,11,0.25)', borderRadius: '4px', fontSize: '10px', fontWeight: '600', padding: '1px 6px' }}>
                  Spoilers
                </span>
              )}
              {isPrivate && (
                <span style={{ background: 'rgba(239,68,68,0.12)', color: '#f87171', border: '1px solid rgba(239,68,68,0.25)', borderRadius: '4px', fontSize: '10px', fontWeight: '600', padding: '1px 6px' }}>
                  Privado
                </span>
              )}
            </div>
          )}
        </div>
      </div>
    </Link>
  );
}

// Busca la página a la que apunta un [[enlace]]: por título, ruta completa o
// último tramo de la ruta (como Obsidian).
export { resolveWikiLink };

// ─── Componente ──────────────────────────────────────────────────────────────
// content ya llega filtrado por el servidor: un jugador nunca recibe las
// secciones DM. `pages` son solo las páginas que el usuario puede ver, así
// que los enlaces a páginas ocultas desaparecen solos.
export default function WikiContent({ content, pages, campaignId, role, currentPage }) {
  if (!content) {
    return <div style={{ padding: '16px', color: 'var(--text-4)' }}>No hay contenido disponible</div>;
  }
  const allPages = Array.isArray(pages) ? pages : [];
  const isIndexOrSubindex = currentPage?.is_index || currentPage?.is_subindex;
  const base = campaignBase(campaignId);

  // 1. Callouts y tablas
  let processed = transformCallouts(content);
  processed = markdownTableToCards(processed);

  // 2. Imágenes
  processed = transformImages(processed, campaignId);

  // 3. ==resaltado==
  processed = processed.replace(/==([^=\n]+)==/g, '<mark>$1</mark>');

  // 4. [[enlaces internos]] (y ![[nota]] incrustada, que se muestra como enlace)
  const resolvedIndexTargets = [];
  processed = processed.replace(
    /!?\[\[([^\]|#]+)(?:#([^\]|]+))?(?:\|([^\]]+))?\]\]/g,
    (match, target, anchor, alias) => {
      const text = (alias || target).trim();
      const targetPage = resolveWikiLink(allPages, target);
      // La página no existe o no la puedes ver: el enlace desaparece (igual que
      // antes), para no revelar en un índice el nombre de algo oculto.
      if (!targetPage) return '';
      const href = `${wikiHref(campaignId, targetPage.slug)}${anchor ? `#${encodeURIComponent(anchor)}` : ''}`;

      if (isIndexOrSubindex) {
        resolvedIndexTargets.push(targetPage);
        return `<index-link href="${escapeHtml(href)}" spoilers="${Boolean(targetPage.spoilers)}" private="${targetPage.visibility !== 'all'}">${escapeHtml(text)}</index-link>`;
      }
      return `[${text.replace(/[[\]]/g, '')}](<${href}>)`;
    }
  );

  // 5. Separación de las secciones DM para que su interior se lea como markdown
  processed = processed
    .replace(/<dm-section>/g, '\n\n<dm-section>\n\n')
    .replace(/<\/dm-section>/g, '\n\n</dm-section>\n\n');

  // 6. Cuadrícula de fotos si es un índice y alguna página enlazada tiene imagen
  const isPhotoGridPage = isIndexOrSubindex && resolvedIndexTargets.some(p => p.image || p.collection?.covers?.length);
  if (isPhotoGridPage) {
    const SLOT = '\n%%PHOTO_GRID%%\n';
    const collected = [];
    let slotPlaced = false;
    processed = processed.replace(/<index-link\b[^>]*>[^<]*<\/index-link>/g, m => {
      collected.push(m);
      if (!slotPlaced) { slotPlaced = true; return SLOT; }
      return '';
    });
    if (collected.length > 0) {
      const gridStyle = 'display:grid;grid-template-columns:repeat(auto-fill,minmax(155px,1fr));gap:14px;margin:24px 0';
      processed = processed.replace(SLOT, `<div style="${gridStyle}">\n${collected.join('\n')}\n</div>`);
    }
  }

  const pageBySlug = new Map(allPages.map(p => [p.slug, p]));
  const slugFromHref = href => {
    const prefix = `${base}/wiki/`;
    if (!href?.startsWith(prefix)) return '';
    return href.slice(prefix.length).split('#')[0].split('/')
      .map(s => { try { return decodeURIComponent(s); } catch { return s; } })
      .join('/');
  };

  return (
    <div className="prose prose-invert prose-lg max-w-none wiki-content">
      <style>{`
        .wiki-content .card-item { transition: all 0.2s ease; }
        .wiki-content .card-item:hover {
          border-color: var(--accent-dim) !important;
          transform: translateY(-2px);
          box-shadow: 0 4px 12px rgba(0, 0, 0, 0.2);
        }
        .wiki-content .collection-card:hover .collection-card-body { border-color: var(--accent) !important; transform: translateY(-2px); }
        .wiki-content .collection-card:hover .collection-arrow { transform: translateX(3px); }
        .wiki-content mark { background: rgba(250, 204, 21, 0.35); color: inherit; padding: 0 2px; border-radius: 3px; }
        .wiki-content .callout {
          border-left: 3px solid var(--callout-color, #60a5fa);
          background: color-mix(in srgb, var(--callout-color, #60a5fa) 12%, transparent);
          border-radius: 0 8px 8px 0; padding: 12px 18px; margin: 18px 0;
        }
        .wiki-content .callout-title { font-weight: 700; color: var(--callout-color, #60a5fa); margin-bottom: 4px; }
        .wiki-content .callout > :last-child { margin-bottom: 0; }
        .wiki-content .callout-tip, .wiki-content .callout-hint, .wiki-content .callout-success,
        .wiki-content .callout-check, .wiki-content .callout-done { --callout-color: #4ade80; }
        .wiki-content .callout-warning, .wiki-content .callout-caution, .wiki-content .callout-attention,
        .wiki-content .callout-question, .wiki-content .callout-help, .wiki-content .callout-faq { --callout-color: #fbbf24; }
        .wiki-content .callout-danger, .wiki-content .callout-error, .wiki-content .callout-failure,
        .wiki-content .callout-fail, .wiki-content .callout-bug, .wiki-content .callout-missing { --callout-color: #f87171; }
        .wiki-content .callout-example, .wiki-content .callout-dm { --callout-color: #c084fc; }
        .wiki-content .callout-quote, .wiki-content .callout-cite { --callout-color: #a1a1aa; }
        .wiki-content .callout-abstract, .wiki-content .callout-summary, .wiki-content .callout-tldr,
        .wiki-content .callout-todo { --callout-color: #22d3ee; }
        .wiki-content input[type="checkbox"] { margin-right: 6px; accent-color: var(--accent); }
        .wiki-content li:has(> input[type="checkbox"]) { list-style: none; margin-left: -1.2em; }
      `}</style>

      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        rehypePlugins={[rehypeRaw, [rehypeSanitize, sanitizeSchema]]}
        components={{
          // Sección solo para el DM (a los jugadores ya ni les llega)
          'dm-section': ({ children }) => {
            if (role !== 'dm') return null;
            return (
              <div style={{
                background: 'rgba(127,29,29,0.15)',
                borderLeft: '3px solid #991b1b',
                borderRadius: '0 8px 8px 0',
                padding: '16px 20px',
                margin: '20px 0',
              }}>
                <div style={{ display: 'flex', alignItems: 'center', color: '#fca5a5', fontWeight: '600', fontSize: '13px', marginBottom: '10px', gap: '8px' }}>
                  <svg width="14" height="14" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
                  </svg>
                  Información DM
                </div>
                <div style={{ color: 'var(--text-3)' }}>{children}</div>
              </div>
            );
          },

          // Enlace de página índice (botón o tarjeta con foto)
          'index-link': ({ href, children, spoilers, private: isPrivate }) => {
            if (isPhotoGridPage) {
              const linked = pageBySlug.get(slugFromHref(href));
              if (linked && (linked.is_subindex || linked.is_index) && linked.collection) {
                return (
                  <CollectionCard href={href} page={linked} spoilers={spoilers === 'true'} isPrivate={isPrivate === 'true'}>
                    {children}
                  </CollectionCard>
                );
              }
              return (
                <PhotoCard href={href} imageUrl={linked?.image} spoilers={spoilers === 'true'} isPrivate={isPrivate === 'true'}>
                  {children}
                </PhotoCard>
              );
            }
            return (
              <div style={{ display: 'flex', justifyContent: 'center', margin: '8px 0' }}>
                <Link href={href} style={{
                  display: 'inline-block',
                  background: 'var(--bg-card)',
                  border: '1px solid var(--border-card)',
                  borderRadius: '8px',
                  padding: '10px 24px',
                  minWidth: '180px',
                  textAlign: 'center',
                  textDecoration: 'none',
                  transition: 'border-color 0.15s, background 0.15s',
                }}
                  onMouseEnter={e => { e.currentTarget.style.borderColor = 'var(--accent-dim)'; e.currentTarget.style.background = 'var(--bg-hover)'; }}
                  onMouseLeave={e => { e.currentTarget.style.borderColor = 'var(--border-card)'; e.currentTarget.style.background = 'var(--bg-card)'; }}
                >
                  <span style={{ color: 'var(--text-2)', fontWeight: '600', fontSize: '14px', display: 'block' }}>{children}</span>
                  <div style={{ display: 'flex', justifyContent: 'center', gap: '6px', marginTop: '6px' }}>
                    {spoilers === 'true' && (
                      <span style={{ background: 'rgba(245,158,11,0.12)', color: '#f59e0b', border: '1px solid rgba(245,158,11,0.25)', borderRadius: '4px', fontSize: '10px', fontWeight: '600', padding: '1px 6px' }}>
                        Spoilers
                      </span>
                    )}
                    {isPrivate === 'true' && (
                      <span style={{ background: 'rgba(239,68,68,0.12)', color: '#f87171', border: '1px solid rgba(239,68,68,0.25)', borderRadius: '4px', fontSize: '10px', fontWeight: '600', padding: '1px 6px' }}>
                        Privado
                      </span>
                    )}
                  </div>
                </Link>
              </div>
            );
          },

          a: ({ href, children }) => {
            if (href?.startsWith('/')) {
              return (
                <Link href={href} style={{ color: 'var(--accent-2)', textDecoration: 'underline', textDecorationColor: 'rgba(77,143,214,0.4)' }}>
                  {children}
                </Link>
              );
            }
            return (
              <a href={href} target="_blank" rel="noopener noreferrer" style={{ color: 'var(--accent-2)', textDecoration: 'underline', textDecorationColor: 'rgba(96,165,250,0.4)' }}>
                {children}
              </a>
            );
          },
        }}
      >
        {processed}
      </ReactMarkdown>
    </div>
  );
}
