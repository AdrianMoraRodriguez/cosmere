import { apiHandler, HttpError, requireUser, requireString, db, check } from '../../../lib/api';

// "La Llamada de Cthulhu" → "la-llamada-de-cthulhu"
function slugify(name) {
  return name
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40) || 'campana';
}

export default apiHandler({
  // Crear campaña: cualquier usuario puede, y queda como DM.
  POST: async (req, res) => {
    const { username } = await requireUser(req);
    const name = requireString(req.body?.name, 'el nombre de la campaña', { max: 80 });

    const base = slugify(name).padEnd(2, '0');
    let id = base;
    for (let i = 2; ; i++) {
      const exists = check(await db().from('campaigns').select('id').eq('id', id).maybeSingle());
      if (!exists) break;
      id = `${base}-${i}`;
      if (i > 50) throw new HttpError(409, 'No se pudo generar un identificador para la campaña');
    }

    check(await db().from('campaigns').insert({ id, name, created_by: username }));
    const { error } = await db()
      .from('campaign_members')
      .insert({ campaign_id: id, username, role: 'dm' });
    if (error) {
      await db().from('campaigns').delete().eq('id', id);
      throw error;
    }

    res.status(201).json({ id, name });
  },
});
