import { apiHandler, requireMember, db, check } from '../../../../lib/api';
import { canViewPage, contentForRole, resolveWikiLink, wikiLinkTargets } from '../../../../lib/wiki';
import { PAGE_META_COLUMNS, pageMeta } from '../../../../lib/pages';

// Lista de páginas que el usuario puede ver (sin el contenido), con la
// primera imagen de cada una para las cuadrículas de fotos y, en índices y
// subíndices, lo que contienen (para dibujarlos como colección).
export default apiHandler({
  GET: async (req, res) => {
    const member = await requireMember(req, req.query.campaign);

    const rows = check(
      await db()
        .from('pages')
        .select(`${PAGE_META_COLUMNS}, content`)
        .eq('campaign_id', member.campaignId)
        .order('slug', { ascending: true })
    );

    const visible = rows.filter(page => canViewPage(page, member));
    const filtered = new Map(visible.map(page => [page.slug, contentForRole(page.content, member.role)]));
    const pages = visible.map(page => pageMeta(page, member, filtered.get(page.slug)));

    // Índices y subíndices: cuántas páginas enlazan (que puedas ver) y las
    // portadas de las primeras, para dibujarlos como una colección.
    const bySlug = new Map(pages.map(p => [p.slug, p]));
    for (const page of pages) {
      if (!page.is_index && !page.is_subindex) continue;
      const seen = new Set();
      for (const target of wikiLinkTargets(filtered.get(page.slug))) {
        const to = resolveWikiLink(visible, target);
        if (to && to.slug !== page.slug) seen.add(to.slug);
      }
      const children = [...seen].map(slug => bySlug.get(slug)).filter(Boolean);
      page.collection = { count: children.length, covers: children.filter(c => c.image).slice(0, 4).map(c => c.image) };
    }

    res.setHeader('Cache-Control', 'private, no-store');
    res.status(200).json({ pages });
  },
});
