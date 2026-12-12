import { apiHandler, HttpError, requireMember, requireString, db, check } from '../../../../lib/api';
import { resolveCampaignIcon } from '../../../../lib/wiki';
import { removePrefix } from '../../../../lib/storage';

export default apiHandler({
  // Datos de la campaña, tu rol y la lista de miembros.
  GET: async (req, res) => {
    const member = await requireMember(req, req.query.campaign);

    const campaign = check(
      await db().from('campaigns').select('id, name, icon_url, created_by').eq('id', member.campaignId).single()
    );
    const members = check(
      await db()
        .from('campaign_members')
        .select('username, role, joined_at')
        .eq('campaign_id', member.campaignId)
        .order('joined_at', { ascending: true })
    );

    res.status(200).json({
      campaign: {
        id: campaign.id,
        name: campaign.name,
        icon: resolveCampaignIcon(campaign),
        createdBy: campaign.created_by,
      },
      me: { username: member.username, role: member.role },
      members: members.map(m => ({ username: m.username, role: m.role })),
    });
  },

  // Renombrar (DM).
  PATCH: async (req, res) => {
    const member = await requireMember(req, req.query.campaign, { dm: true });
    const name = requireString(req.body?.name, 'el nombre de la campaña', { max: 80 });
    check(await db().from('campaigns').update({ name }).eq('id', member.campaignId));
    res.status(200).json({ ok: true });
  },

  // Eliminar la campaña entera (DM). Pide escribir el nombre para confirmar.
  DELETE: async (req, res) => {
    const member = await requireMember(req, req.query.campaign, { dm: true });
    const campaign = check(
      await db().from('campaigns').select('name').eq('id', member.campaignId).single()
    );
    if (req.body?.confirmName !== campaign.name) {
      throw new HttpError(400, 'Escribe el nombre exacto de la campaña para confirmar');
    }

    // Las fichas, mensajes, notas, páginas, miembros e invitaciones se borran
    // en cascada. Las imágenes de Storage hay que borrarlas a mano.
    await removePrefix(member.campaignId);
    check(await db().from('campaigns').delete().eq('id', member.campaignId));
    res.status(200).json({ ok: true });
  },
});
