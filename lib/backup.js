// Copia de seguridad de una campaña, montada en el navegador.
// El zip se puede abrir como vault de Obsidian: las páginas van en Wiki/ con
// el mismo formato que usa sync_obsidian.py (frontmatter y <!-- DM … -->).

import { zip, strToU8 } from 'fflate';
import { api } from './client';
import { entriesToText } from './randomTables';

const MIME_EXT = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/gif': 'gif', 'image/webp': 'webp', 'image/svg+xml': 'svg', 'image/avif': 'avif' };

// Nombres de archivo seguros. Se conserva "?" (títulos como "¿Dalinar?"):
// es válido en macOS, Linux y Obsidian, y así la ruta de la página no cambia
// si vuelves a sincronizar la copia. (En Windows esos archivos se renombran al descomprimir.)
const safe = s => String(s || 'sin nombre').replace(/[<>:"\\|*\u0000-\u001f]/g, '_').replace(/[. ]+$/, '').slice(0, 120) || 'sin nombre';
const safePath = p => p.split('/').map(safe).join('/');

const yamlStr = v => JSON.stringify(String(v ?? ''));

// <dm-section>…</dm-section> → <!-- DM … --> (lo que entiende la sincronización).
function toObsidian(content) {
  return String(content || '').replace(/<dm-section>([\s\S]*?)<\/dm-section>/g, (_, inner) => `<!-- DM\n${inner.trim()}\n-->`);
}

function pageMarkdown(p) {
  const fm = [
    '---',
    `title: ${yamlStr(p.title)}`,
    `visibility: ${p.visibility === 'all' ? 'public' : 'private'}`,
    ...(p.visibility === 'players' && p.allowed_users?.length ? [`allowed_users: [${p.allowed_users.map(yamlStr).join(', ')}]`] : []),
    ...(p.spoilers ? ['spoilers: true'] : []),
    ...(p.is_index ? ['is_index: true'] : []),
    ...(p.is_subindex ? ['is_subindex: true'] : []),
    ...(p.kind === 'enemy' ? [
      'tipo: enemigo',
      `pv: ${p.enemy?.hpMin === p.enemy?.hpMax ? p.enemy?.hpMin ?? 1 : `${p.enemy?.hpMin}-${p.enemy?.hpMax}`}`,
      ...(p.enemy?.movement ? [`movimiento: ${p.enemy.movement}`] : []),
      ...(p.enemy?.notes ? [`combate: ${yamlStr(p.enemy.notes)}`] : []),
    ] : []),
    '---',
    '',
  ];
  return `${fm.join('\n')}${toObsidian(p.content)}\n`;
}

function timelineMarkdown(name, events) {
  const lines = [`# Cronología de ${name}`, ''];
  let era = null;
  for (const e of events) {
    if (e.era && e.era !== era) { era = e.era; lines.push(`## ${era}`, ''); }
    lines.push(`### ${e.dateLabel ? `${e.dateLabel} · ` : ''}${e.title}`);
    if (e.visibility !== 'all') lines.push(`*Visibilidad: ${e.visibility === 'dm' ? 'solo DM' : `jugadores (${(e.allowedUsers || []).join(', ')})`}*`);
    if (e.tags?.length) lines.push(e.tags.map(t => `#${t.replace(/\s+/g, '_')}`).join(' '));
    if (e.description) lines.push('', toObsidian(e.description));
    if (e.pageSlugs?.length) lines.push('', `Páginas: ${e.pageSlugs.map(s => `[[${s}]]`).join(', ')}`);
    lines.push('');
  }
  return lines.join('\n');
}

const README = name => `# Copia de seguridad de «${name}»

Generada desde Arcanum el ${new Date().toLocaleString('es-ES')}.

- **Wiki/** — todas las páginas, en el formato de Obsidian (las secciones DM van como \`<!-- DM … -->\`).
  Las imágenes de la wiki están en **Wiki/Multimedia/**. Puedes abrir esta carpeta como vault de Obsidian.
  Para volver a subirlas con \`sync_obsidian.py\`, copia el contenido de Wiki/ en la carpeta de la campaña de tu vault.
  (Si descomprimes en Windows, las páginas con «?» en el nombre se renombran: mejor hacerlo en macOS o Linux.)
- **Fichas/** — una ficha por archivo (JSON), más la plantilla de fichas de la campaña.
- **Diario de sesiones.md** — los resúmenes de las sesiones jugadas.
- **Cronología.md** — la línea temporal, legible. Los datos completos están en **datos/**.
- **Tablas/** — tus tablas aleatorias, en el mismo formato que el editor (\`3 | texto\` = peso 3).
- **Imágenes/** — fotos de fichas, de la cronología, de personajes del DM y fondos de temas.
- **datos/** — todo en JSON (campaña, miembros, temas, cronología, tablas, sesiones, mapas del mundo).
`;

// Las sesiones jugadas, con su resumen, en orden.
function diaryMarkdown(campaignName, sessions) {
  const done = sessions.filter(s => s.status === 'done')
    .sort((a, b) => new Date(a.scheduled_at || 0) - new Date(b.scheduled_at || 0));
  const parts = [`# Diario de sesiones · ${campaignName}\n`];
  for (const s of done) {
    const name = [s.number != null ? `Sesión ${s.number}` : 'Sesión', s.title].filter(Boolean).join(' · ');
    const when = s.scheduled_at ? new Date(s.scheduled_at).toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' }) : '';
    parts.push(`## ${name}\n${when ? `*${when}*\n` : ''}\n${s.summary || '_Sin resumen._'}\n`);
  }
  return parts.join('\n');
}

// onProgress({ done, total, label })
export async function downloadBackup(campaignId, onProgress = () => {}) {
  onProgress({ done: 0, total: 1, label: 'Reuniendo el contenido…' });
  const m = await api(`/api/campaigns/${encodeURIComponent(campaignId)}/backup`);
  const files = {};
  const add = (path, data) => {
    let p = safePath(path);
    // Evitar sobrescribir si dos cosas se llaman igual.
    if (files[p]) { const dot = p.lastIndexOf('.'); let n = 2; const base = dot > 0 ? p.slice(0, dot) : p; const ext = dot > 0 ? p.slice(dot) : ''; while (files[`${base} (${n})${ext}`]) n++; p = `${base} (${n})${ext}`; }
    files[p] = typeof data === 'string' ? strToU8(data) : data;
  };

  add('LEEME.md', README(m.campaign.name));
  for (const p of m.pages) add(`Wiki/${p.slug}.md`, pageMarkdown(p));
  add('Fichas/_plantilla.json', JSON.stringify(m.sheetTemplate, null, 2));
  for (const s of m.sheets) add(`Fichas/${s.character_name} (${s.username}).json`, JSON.stringify(s, null, 2));
  add('Cronología.md', timelineMarkdown(m.campaign.name, m.events));
  for (const t of m.tables) {
    add(`Tablas/${t.name}.md`, `# ${t.name}\n\n${t.description ? `${t.description}\n\n` : ''}Visibilidad: ${t.visibility === 'all' ? 'todos' : 'solo DM'}\n\n\`\`\`\n${entriesToText(t.entries)}\n\`\`\`\n`);
  }
  add('datos/campaña.json', JSON.stringify({ exportedAt: m.exportedAt, campaign: m.campaign, members: m.members, themes: m.themes, sheetTemplate: m.sheetTemplate }, null, 2));
  add('datos/cronología.json', JSON.stringify(m.events, null, 2));
  add('datos/tablas.json', JSON.stringify(m.tables, null, 2));
  if (m.encounters?.length) add('datos/combates.json', JSON.stringify(m.encounters, null, 2));
  if (m.sessions?.length) {
    add('datos/sesiones.json', JSON.stringify(m.sessions, null, 2));
    add('Diario de sesiones.md', diaryMarkdown(m.campaign.name, m.sessions));
  }
  if (m.worldMaps?.length) add('datos/mapas del mundo.json', JSON.stringify(m.worldMaps, null, 2));
  add('datos/páginas.json', JSON.stringify(m.pages, null, 2));

  // Imágenes, de 6 en 6.
  const total = m.images.length;
  let done = 0;
  const failed = [];
  const queue = [...m.images];
  const worker = async () => {
    while (queue.length) {
      const img = queue.shift();
      try {
        let res = await fetch(img.url, { credentials: 'same-origin' }).catch(() => null);
        // Si no se puede bajar directamente, se pide a través de la web.
        if (!res || !res.ok) res = await fetch(`${img.url}${img.url.includes('?') ? '&' : '?'}raw=1`, { credentials: 'same-origin' });
        if (!res.ok) throw new Error(String(res.status));
        const buf = new Uint8Array(await res.arrayBuffer());
        let path = img.zipPath;
        if (img.guessExt) path += `.${MIME_EXT[(res.headers.get('content-type') || '').split(';')[0]] || 'png'}`;
        add(path, buf);
      } catch {
        failed.push(img.zipPath);
      }
      done += 1;
      onProgress({ done, total, label: `Descargando imágenes (${done}/${total})…` });
    }
  };
  await Promise.all(Array.from({ length: Math.min(6, total || 1) }, worker));
  if (failed.length) add('datos/imágenes que no se pudieron descargar.txt', failed.join('\n'));

  onProgress({ done: total, total, label: 'Comprimiendo…' });
  const zipped = await new Promise((resolve, reject) => {
    // Las imágenes ya vienen comprimidas: se guardan sin volver a comprimir.
    const opts = Object.fromEntries(Object.entries(files).map(([p, d]) => [p, [d, { level: /\.(png|jpe?g|gif|webp|avif)$/i.test(p) ? 0 : 6 }]]));
    zip(opts, (err, data) => (err ? reject(err) : resolve(data)));
  });

  const date = new Date().toISOString().slice(0, 10);
  const blob = new Blob([zipped], { type: 'application/zip' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${safe(m.campaign.name)} - copia ${date}.zip`;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
  return { pages: m.pages.length, sheets: m.sheets.length, images: total - failed.length, failed: failed.length, bytes: zipped.length };
}
