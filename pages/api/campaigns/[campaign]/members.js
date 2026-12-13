import {
  apiHandler, HttpError, requireMember, requireString, db, check, findUserByName,
} from '../../../../lib/api';

function validateRole(role) {
  if (role !== 'dm' && role !== 'player') throw new HttpError(400, 'El rol debe ser "dm" o "player"');
  return role;
}

async function countDms(campaignId) {
  const rows = check(
    await db().from('campaign_members').select('username').eq('campaign_id', campaignId).eq('role', 'dm')
  );
  return rows.length;
}

export default apiHandler({
  // Añadir a un usuario existente por su nombre (DM).
  POST: async (req, res) => {
    const member = await requireMember(req, req.query.campaign, { dm: true });
    const name = requireString(req.body?.username, 'el nombre de usuario', { max: 24 });
    const role = validateRole(req.body?.role ?? 'player');

    const user = await findUserByName(name);
    if (!user || !user.is_active) throw new HttpError(404, `No existe ningún usuario llamado "${name}"`);

    const { error } = await db()
      .from('campaign_members')
      .insert({ campaign_id: member.campaignId, username: user.username, role });
    if (error) {
      if (error.code === '23505') throw new HttpError(409, `${user.username} ya está en la campaña`);
      throw error;
    }
    res.status(201).json({ username: user.username, role });
  },

  // Cambiar el rol de un miembro (DM). No se puede dejar la campaña sin DM.
  PATCH: async (req, res) => {
    const member = await requireMember(req, req.query.campaign, { dm: true });
    const username = requireString(req.body?.username, 'el usuario', { max: 24 });
    const role = validateRole(req.body?.role);

    const target = check(
      await db().from('campaign_members').select('role')
        .eq('campaign_id', member.campaignId).eq('username', username).maybeSingle()
    );
    if (!target) throw new HttpError(404, 'Ese usuario no está en la campaña');
    if (target.role === 'dm' && role === 'player' && await countDms(member.campaignId) <= 1) {
      throw new HttpError(400, 'La campaña tiene que tener al menos un DM');
    }

    check(
      await db().from('campaign_members').update({ role })
        .eq('campaign_id', member.campaignId).eq('username', username)
    );
    res.status(200).json({ username, role });
  },

  // Quitar a un miembro (DM) o salir de la campaña (cualquiera, a sí mismo).
  DELETE: async (req, res) => {
    const member = await requireMember(req, req.query.campaign);
    const username = typeof req.query.username === 'string' && req.query.username
      ? req.query.username
      : member.username;

    const leaving = username === member.username;
    if (!leaving && member.role !== 'dm') {
      throw new HttpError(403, 'Solo el DM puede quitar a otros miembros');
    }

    const target = check(
      await db().from('campaign_members').select('role')
        .eq('campaign_id', member.campaignId).eq('username', username).maybeSingle()
    );
    if (!target) throw new HttpError(404, 'Ese usuario no está en la campaña');
    if (target.role === 'dm' && await countDms(member.campaignId) <= 1) {
      throw new HttpError(
        400,
        leaving
          ? 'Eres el único DM: nombra otro DM o elimina la campaña antes de salir'
          : 'La campaña tiene que tener al menos un DM'
      );
    }

    check(
      await db().from('campaign_members').delete()
        .eq('campaign_id', member.campaignId).eq('username', username)
    );
    // Sale también de los grupos de mensajes de la campaña (para que no le
    // sigan llegando avisos). Las conversaciones privadas se quedan como estaban.
    const groups = check(
      await db().from('conversations').select('id').eq('campaign_id', member.campaignId).eq('is_group', true)
    );
    if (groups.length) {
      check(await db().from('conversation_members').delete()
        .eq('username', username).in('conversation_id', groups.map(g => g.id)));
    }
    res.status(200).json({ ok: true });
  },
});
