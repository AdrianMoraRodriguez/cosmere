import { apiHandler, HttpError, requireMember, requireString, db, check } from '../../../../lib/api';
import { randomCode } from '../../../../lib/invites';

export default apiHandler({
  GET: async (req, res) => {
    const member = await requireMember(req, req.query.campaign, { dm: true });
    const invites = check(
      await db()
        .from('campaign_invites')
        .select('code, role, max_uses, uses, expires_at, created_by, created_at')
        .eq('campaign_id', member.campaignId)
        .order('created_at', { ascending: false })
    );
    res.status(200).json({ invites });
  },

  // Crear invitación. maxUses vacío = ilimitada; expiresInDays vacío = no caduca.
  POST: async (req, res) => {
    const member = await requireMember(req, req.query.campaign, { dm: true });
    const role = req.body?.role === 'dm' ? 'dm' : 'player';

    const maxUses = req.body?.maxUses == null || req.body.maxUses === '' ? null : Number(req.body.maxUses);
    if (maxUses !== null && (!Number.isInteger(maxUses) || maxUses < 1 || maxUses > 1000)) {
      throw new HttpError(400, 'El número de usos debe ser un entero entre 1 y 1000');
    }
    const days = req.body?.expiresInDays == null || req.body.expiresInDays === '' ? null : Number(req.body.expiresInDays);
    if (days !== null && (!Number.isFinite(days) || days <= 0 || days > 365)) {
      throw new HttpError(400, 'La caducidad debe estar entre 1 y 365 días');
    }

    const invite = {
      code: randomCode(10),
      campaign_id: member.campaignId,
      created_by: member.username,
      role,
      max_uses: maxUses,
      expires_at: days ? new Date(Date.now() + days * 86400000).toISOString() : null,
    };
    check(await db().from('campaign_invites').insert(invite));
    res.status(201).json({ invite });
  },

  DELETE: async (req, res) => {
    const member = await requireMember(req, req.query.campaign, { dm: true });
    const code = requireString(req.query.code, 'el código', { max: 64 });
    check(
      await db().from('campaign_invites').delete()
        .eq('campaign_id', member.campaignId).eq('code', code)
    );
    res.status(200).json({ ok: true });
  },
});
