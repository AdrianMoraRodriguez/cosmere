// Búsqueda global en la campaña: páginas (título y contenido), fichas,
// cronología y tablas. Solo devuelve lo que quien busca puede ver; en las
// páginas, un jugador no encuentra texto que esté dentro de secciones DM.
//   GET ?q=texto  (mínimo 2 caracteres)

import { apiHandler, requireMember, db, check, escapeLike } from '../../../../lib/api';
import { canViewPage, contentForRole } from '../../../../lib/wiki';

const fold = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

// Trozo de texto alrededor de la coincidencia, sin markdown.
function snippet(text, q) {
  const plain = String(text || '')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/!\[\[[^\]]*\]\]|!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/\[\[([^\]|]+)\|([^\]]+)\]\]/g, '$2')
    .replace(/\[\[([^\]]+)\]\]/g, '$1')
    .replace(/<[^>]+>/g, ' ')
    .replace(/[#>*_`~=]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const i = fold(plain).indexOf(fold(q));
  if (i === -1) return plain.slice(0, 140);
  const start = Math.max(0, i - 60);
  return `${start > 0 ? '…' : ''}${plain.slice(start, i + q.length + 80)}${i + q.length + 80 < plain.length ? '…' : ''}`;
}

// Busca el texto en cualquier valor de la ficha (también dentro de tablas).
function sheetMatch(data, q) {
  const fq = fold(q);
  const walk = v => {
    if (v === null || v === undefined) return null;
    if (typeof v === 'object') {
      for (const x of Object.values(v)) { const r = walk(x); if (r) return r; }
      return null;
    }
    const s = String(v);
    return fold(s).includes(fq) ? s : null;
  };
  return walk(data);
}

export default apiHandler({
  GET: async (req, res) => {
    const member = await requireMember(req, req.query.campaign);
    const q = String(req.query.q || '').trim().slice(0, 80);
    res.setHeader('Cache-Control', 'private, no-store');
    if (q.length < 2) return res.status(200).json({ pages: [], sheets: [], events: [], tables: [] });
    // Entre comillas para que comas o paréntesis no rompan el filtro de PostgREST.
    const quoted = `"${`%${escapeLike(q)}%`.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
    const fq = fold(q);

    const [pageRows, sheetRows, eventRows, tableRows] = await Promise.all([
      db().from('pages').select('slug, title, visibility, allowed_users, content')
        .eq('campaign_id', member.campaignId).or(`title.ilike.${quoted},content.ilike.${quoted}`).limit(80),
      (member.role === 'dm'
        ? db().from('character_sheets').select('id, username, character_name, data').eq('campaign', member.campaignId)
        : db().from('character_sheets').select('id, username, character_name, data').eq('campaign', member.campaignId).eq('username', member.username)),
      db().from('timeline_events').select('id, title, date_label, description, visibility, allowed_users').eq('campaign_id', member.campaignId),
      (member.role === 'dm'
        ? db().from('random_tables').select('id, name, description, entries').eq('campaign_id', member.campaignId)
        : db().from('random_tables').select('id, name, description, entries').eq('campaign_id', member.campaignId).eq('visibility', 'all')),
    ]);

    const pages = check(pageRows)
      .filter(p => canViewPage(p, member))
      .map(p => {
        const content = contentForRole(p.content, member.role);
        const inTitle = fold(p.title).includes(fq);
        const inBody = fold(content).includes(fq);
        if (!inTitle && !inBody) return null;
        return { slug: p.slug, title: p.title, inTitle, snippet: inBody ? snippet(content, q) : '' };
      })
      .filter(Boolean)
      .sort((a, b) => Number(b.inTitle) - Number(a.inTitle) || a.title.localeCompare(b.title, 'es'))
      .slice(0, 25);

    const sheets = check(sheetRows)
      .map(s => {
        const inName = fold(s.character_name).includes(fq);
        const hit = inName ? null : sheetMatch(s.data, q);
        if (!inName && !hit) return null;
        return { id: s.id, name: s.character_name, username: s.username, snippet: hit ? snippet(hit, q) : '' };
      })
      .filter(Boolean)
      .slice(0, 10);

    const events = check(eventRows)
      .filter(e => canViewPage(e, member))
      .map(e => {
        const desc = contentForRole(e.description || '', member.role);
        const hay = `${e.title} ${e.date_label || ''} ${desc}`;
        if (!fold(hay).includes(fq)) return null;
        return { id: e.id, title: e.title, dateLabel: e.date_label || '', snippet: fold(desc).includes(fq) ? snippet(desc, q) : '' };
      })
      .filter(Boolean)
      .slice(0, 10);

    const tables = check(tableRows)
      .map(t => {
        const entry = (t.entries || []).find(x => fold(x.text).includes(fq));
        if (!fold(t.name).includes(fq) && !fold(t.description).includes(fq) && !entry) return null;
        return { id: t.id, name: t.name, snippet: entry ? entry.text : (t.description || '') };
      })
      .filter(Boolean)
      .slice(0, 10);

    res.status(200).json({ pages, sheets, events, tables });
  },
});
