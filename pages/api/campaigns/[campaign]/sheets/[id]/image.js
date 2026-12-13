import { apiHandler, HttpError, requireMember, db, check } from '../../../../../../lib/api';
import { requireSheet } from '../../../../../../lib/sheets';
import { removeImage, sendImage, uploadImage } from '../../../../../../lib/media';

export const config = { api: { bodyParser: false } };

export default apiHandler({
  // Foto de la ficha. La ven el dueño y el DM y, si es el personaje
  // principal de alguien, todos los miembros (sale en Participantes).
  GET: async (req, res) => {
    const member = await requireMember(req, req.query.campaign);
    const id = String(req.query.id || '');
    if (!/^[0-9a-f-]{36}$/i.test(id)) throw new HttpError(404, 'Ficha no encontrada');
    const sheet = check(
      await db().from('character_sheets').select('id, username, image_url').eq('id', id).eq('campaign', member.campaignId).maybeSingle()
    );
    if (!sheet) throw new HttpError(404, 'Ficha no encontrada');
    if (member.role !== 'dm' && sheet.username !== member.username) {
      const isMain = check(
        await db().from('campaign_members').select('username')
          .eq('campaign_id', member.campaignId).eq('main_sheet_id', sheet.id).limit(1)
      ).length > 0;
      if (!isMain) throw new HttpError(404, 'Ficha no encontrada');
    }
    await sendImage(res, sheet.image_url, { raw: req.query.raw === '1' });
  },

  // Cambiar la foto (dueño o DM). Cuerpo = archivo; nombre en X-Filename.
  POST: async (req, res) => {
    const member = await requireMember(req, req.query.campaign);
    const sheet = await requireSheet(member, req.query.id);
    const path = await uploadImage(req, `${member.campaignId}/_sheets/${sheet.id}`);
    check(await db().from('character_sheets').update({ image_url: path }).eq('id', sheet.id));
    await removeImage(sheet.image_url);
    res.status(200).json({ ok: true });
  },

  DELETE: async (req, res) => {
    const member = await requireMember(req, req.query.campaign);
    const sheet = await requireSheet(member, req.query.id);
    check(await db().from('character_sheets').update({ image_url: null }).eq('id', sheet.id));
    await removeImage(sheet.image_url);
    res.status(200).json({ ok: true });
  },
});
