// Páginas favoritas de cada usuario en la campaña (salen arriba en la barra lateral).
//   POST   { slug } → añadir
//   DELETE { slug } → quitar

import { apiHandler, HttpError, requireMember, db, check } from '../../../../lib/api';
import { normalizeSlug } from '../../../../lib/wiki';
import { requireVisiblePage } from '../../../../lib/pages';

export default apiHandler({
  POST: async (req, res) => {
    const member = await requireMember(req, req.query.campaign);
    const page = await requireVisiblePage(member, req.body?.slug);
    const count = check(
      await db().from('favorites').select('slug').eq('username', member.username).eq('campaign_id', member.campaignId)
    ).length;
    if (count >= 50) throw new HttpError(400, 'Máximo 50 favoritos por campaña');
    check(await db().from('favorites').upsert(
      { username: member.username, campaign_id: member.campaignId, slug: page.slug },
      { onConflict: 'username,campaign_id,slug' },
    ));
    res.status(200).json({ ok: true });
  },

  DELETE: async (req, res) => {
    const member = await requireMember(req, req.query.campaign);
    const slug = normalizeSlug(req.body?.slug);
    if (!slug) throw new HttpError(400, 'Falta la página');
    check(await db().from('favorites').delete()
      .eq('username', member.username).eq('campaign_id', member.campaignId).eq('slug', slug));
    res.status(200).json({ ok: true });
  },
});
