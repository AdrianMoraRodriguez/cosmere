import { apiHandler, requireMember, db, check } from '../../../../lib/api';
import { canViewPage, contentForRole } from '../../../../lib/wiki';
import { PAGE_META_COLUMNS, pageMeta } from '../../../../lib/pages';

// Lista de páginas que el usuario puede ver (sin el contenido), con la
// primera imagen de cada una para las cuadrículas de fotos.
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

    const pages = rows
      .filter(page => canViewPage(page, member))
      .map(page => pageMeta(page, member, contentForRole(page.content, member.role)));

    res.setHeader('Cache-Control', 'private, no-store');
    res.status(200).json({ pages });
  },
});
