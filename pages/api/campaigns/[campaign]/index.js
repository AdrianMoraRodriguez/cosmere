import { ANY_PLAYER, apiHandler, HttpError, requireMember, requireString, db, check } from '../../../../lib/api';
import { resolveCampaignIcon } from '../../../../lib/wiki';
import { removePrefix } from '../../../../lib/storage';
import { publicThemes } from '../../../../lib/themes';
import { campaignTemplate } from '../../../../lib/sheetTemplates';
import { loadMembers } from '../../../../lib/members';

export default apiHandler({
  // Datos de la campaña, tu rol y la lista de miembros.
  GET: async (req, res) => {
    const member = await requireMember(req, req.query.campaign);

    const campaign = check(
      await db().from('campaigns').select('id, name, icon_url, created_by, themes, sheet_preset, sheet_template').eq('id', member.campaignId).single()
    );
    const [members, favorites] = await Promise.all([
      loadMembers(member.campaignId),
      db().from('favorites').select('slug').eq('username', member.username).eq('campaign_id', member.campaignId)
        .order('created_at', { ascending: true }),
    ]);

    res.status(200).json({
      campaign: {
        id: campaign.id,
        name: campaign.name,
        icon: resolveCampaignIcon(campaign),
        createdBy: campaign.created_by,
        themes: publicThemes(campaign.themes, campaign.id),
        sheetTemplate: campaignTemplate(campaign),
      },
      me: {
        // «Cualquier jugador» se muestra con un nombre legible (con espacio:
        // no puede coincidir con ningún usuario real).
        username: member.username === ANY_PLAYER ? 'Cualquier jugador' : member.username,
        role: member.role,
        favorites: check(favorites).map(f => f.slug),
        // En la vista de jugador: a quién se está mirando (null = cualquier jugador).
        ...(member.viewAs ? { viewAs: { username: member.username === ANY_PLAYER ? null : member.username }, realUsername: member.realUsername } : {}),
      },
      members,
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
