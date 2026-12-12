import { apiHandler, HttpError, requireMember, db, check } from '../../../../lib/api';

// Notas personales de cada usuario en cada campaña.
const NOTES_SLUG = 'general_notes';

export default apiHandler({
  GET: async (req, res) => {
    const member = await requireMember(req, req.query.campaign);
    const row = check(
      await db()
        .from('campaign_notes')
        .select('content, updated_at')
        .eq('campaign_id', member.campaignId)
        .eq('page_slug', NOTES_SLUG)
        .eq('username', member.username)
        .maybeSingle()
    );
    res.setHeader('Cache-Control', 'private, no-store');
    res.status(200).json({ content: row?.content || '', updatedAt: row?.updated_at || null });
  },

  PUT: async (req, res) => {
    const member = await requireMember(req, req.query.campaign);
    const content = typeof req.body?.content === 'string' ? req.body.content : null;
    if (content === null) throw new HttpError(400, 'Falta el contenido');
    if (content.length > 200000) throw new HttpError(400, 'Las notas son demasiado largas');

    const updatedAt = new Date().toISOString();
    check(
      await db()
        .from('campaign_notes')
        .upsert(
          { campaign_id: member.campaignId, page_slug: NOTES_SLUG, username: member.username, content, updated_at: updatedAt },
          { onConflict: 'campaign_id,page_slug,username' }
        )
    );
    res.status(200).json({ updatedAt });
  },
});
