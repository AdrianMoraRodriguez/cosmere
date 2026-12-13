import { apiHandler, HttpError, requireMember, db, check } from '../../../../../../lib/api';
import { loadTemplate, requireCharacterName, requireSheet, sheetPayload } from '../../../../../../lib/sheets';
import { sanitizeDataPatch } from '../../../../../../lib/sheetTemplates';
import { removeImage } from '../../../../../../lib/media';

export const config = { api: { bodyParser: { sizeLimit: '1mb' } } };

export default apiHandler({
  GET: async (req, res) => {
    const member = await requireMember(req, req.query.campaign);
    const sheet = await requireSheet(member, req.query.id);
    res.status(200).json({ sheet: sheetPayload(sheet), canEdit: true });
  },

  // Cambios parciales: { character_name?, data?: { idDelCampo: valor } }.
  // Sirve para "Guardar" y para los campos que se guardan al momento.
  PATCH: async (req, res) => {
    const member = await requireMember(req, req.query.campaign);
    const sheet = await requireSheet(member, req.query.id);

    if (req.body?.character_name !== undefined) {
      const name = requireCharacterName(req.body.character_name);
      if (name !== sheet.character_name) {
        const { error } = await db().from('character_sheets')
          .update({ character_name: name, updated_at: new Date().toISOString() }).eq('id', sheet.id);
        if (error) {
          if (error.code === '23505') throw new HttpError(409, 'Ya tienes un personaje con ese nombre en esta campaña');
          throw error;
        }
      }
    }

    if (req.body?.data !== undefined) {
      const template = await loadTemplate(member.campaignId);
      const patch = sanitizeDataPatch(template, req.body.data, { isDM: member.role === 'dm' });
      if (Object.keys(patch).length) {
        check(await db().rpc('merge_sheet_data', { p_id: sheet.id, p_patch: patch }));
      }
    }

    const fresh = await requireSheet(member, sheet.id);
    res.status(200).json({ sheet: sheetPayload(fresh) });
  },

  DELETE: async (req, res) => {
    const member = await requireMember(req, req.query.campaign);
    const sheet = await requireSheet(member, req.query.id);
    check(await db().from('character_sheets').delete().eq('id', sheet.id));
    await removeImage(sheet.image_url);
    res.status(200).json({ ok: true });
  },
});
