// Grafo de la wiki: las páginas que puedes ver y los [[enlaces]] entre ellas
// (sacados del contenido que te corresponde: un jugador no ve los enlaces que
// están dentro de secciones DM).

import { apiHandler, requireMember, db, check } from '../../../../lib/api';
import { canViewPage, contentForRole, resolveWikiLink, wikiLinkTargets } from '../../../../lib/wiki';

export default apiHandler({
  GET: async (req, res) => {
    const member = await requireMember(req, req.query.campaign);
    const rows = check(
      await db().from('pages').select('slug, title, visibility, allowed_users, is_index, is_subindex, content')
        .eq('campaign_id', member.campaignId)
    ).filter(p => canViewPage(p, member));

    const nodes = rows.map(p => ({
      id: p.slug, title: p.title, folder: p.slug.includes('/') ? p.slug.split('/')[0] : '',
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
