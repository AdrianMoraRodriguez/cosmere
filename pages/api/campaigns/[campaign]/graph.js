// Grafo de la wiki: las páginas que puedes ver y los [[enlaces]] entre ellas
// (sacados del contenido que te corresponde: un jugador no ve los enlaces que
// están dentro de secciones DM). Cada página lleva su sección (`group`): la
// página índice a la que pertenece.

import { apiHandler, requireMember, db, check } from '../../../../lib/api';
import { canViewPage, contentForRole, resolveWikiLink, wikiLinkTargets } from '../../../../lib/wiki';

export default apiHandler({
  GET: async (req, res) => {
    const member = await requireMember(req, req.query.campaign);
    const rows = check(
      await db().from('pages').select('slug, title, visibility, allowed_users, is_index, is_subindex, content')
        .eq('campaign_id', member.campaignId)
    ).filter(p => canViewPage(p, member));

    // Sección (página índice) de cada página: la del índice cuya carpeta la
    // contiene (la más concreta); si no hay, un índice que la enlace.
    const indexes = rows.filter(p => p.is_index).sort((a, b) => a.slug.localeCompare(b.slug));
    const folderOf = slug => slug.split('/').slice(0, -1).join('/');
    const byFolder = indexes.filter(i => folderOf(i.slug)).sort((a, b) => folderOf(b.slug).length - folderOf(a.slug).length);
    const linkedFrom = new Map();
    for (const idx of indexes) {
      for (const target of wikiLinkTargets(contentForRole(idx.content, member.role))) {
        const to = resolveWikiLink(rows, target);
        if (to && !linkedFrom.has(to.slug)) linkedFrom.set(to.slug, idx.slug);
      }
    }
    const groupOf = p => {
      if (p.is_index) return p.slug;
      const inFolder = byFolder.find(i => p.slug.startsWith(`${folderOf(i.slug)}/`));
      return inFolder ? inFolder.slug : linkedFrom.get(p.slug) || null;
    };

    const nodes = rows.map(p => ({
      id: p.slug, title: p.title, folder: p.slug.includes('/') ? p.slug.split('/')[0] : '', group: groupOf(p),
      index: Boolean(p.is_index || p.is_subindex),
      ...(member.role === 'dm' && p.visibility !== 'all' ? { hidden: true } : {}),
    }));
    const edges = new Map();
    for (const p of rows) {
      for (const target of wikiLinkTargets(contentForRole(p.content, member.role))) {
        const to = resolveWikiLink(rows, target);
        if (!to || to.slug === p.slug) continue;
        const key = [p.slug, to.slug].sort().join('\u0000');
        if (!edges.has(key)) edges.set(key, { source: p.slug, target: to.slug });
      }
    }
    res.setHeader('Cache-Control', 'private, no-store');
    res.status(200).json({ nodes, edges: [...edges.values()] });
  },
});
