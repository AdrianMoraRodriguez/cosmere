import { apiHandler, requireMember, db, check } from '../../../../../lib/api';
import { pickSheetFields, requireSheet } from '../../../../../lib/sheets';

export const config = { api: { bodyParser: { sizeLimit: '4mb' } } };

export default apiHandler({
  GET: async (req, res) => {
    const member = await requireMember(req, req.query.campaign);
    const sheet = await requireSheet(member, req.query.id);
    res.status(200).json({ sheet, canEdit: true });
  },

  // Actualización parcial: sirve tanto para "Guardar" como para los campos
  // de salud, concentración e investidura actuales que se guardan al momento.
  PATCH: async (req, res) => {
    const member = await requireMember(req, req.query.campaign);
    const sheet = await requireSheet(member, req.query.id);
    const fields = pickSheetFields(req.body);
    if (Object.keys(fields).length === 0) return res.status(200).json({ sheet });

    const updated = check(
      await db()
        .from('character_sheets')
        .update({ ...fields, updated_at: new Date().toISOString() })
        .eq('id', sheet.id)
        .select('*')
        .single()
    );
    res.status(200).json({ sheet: updated });
  },

  DELETE: async (req, res) => {
    const member = await requireMember(req, req.query.campaign);
    const sheet = await requireSheet(member, req.query.id);
    check(await db().from('character_sheets').delete().eq('id', sheet.id));
    res.status(200).json({ ok: true });
  },
});
