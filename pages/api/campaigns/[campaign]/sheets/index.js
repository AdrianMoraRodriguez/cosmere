import { apiHandler, HttpError, requireMember, db, check } from '../../../../../lib/api';
import { SHEET_SELECT, loadTemplate, requireCharacterName, sheetPayload } from '../../../../../lib/sheets';
import { defaultData, sanitizeDataPatch } from '../../../../../lib/sheetTemplates';

export default apiHandler({
  // El DM ve todas las fichas de la campaña; un jugador, las suyas.
  GET: async (req, res) => {
    const member = await requireMember(req, req.query.campaign);
    let query = db().from('character_sheets').select(SHEET_SELECT).eq('campaign', member.campaignId);
    if (member.role !== 'dm') query = query.eq('username', member.username);
    const sheets = check(await query.order('created_at', { ascending: false }));
    res.status(200).json({ sheets: sheets.map(sheetPayload) });
  },

  // Crear ficha: nombre y, opcionalmente, valores iniciales. La foto se sube
  // después (sheets/[id]/image).
  POST: async (req, res) => {
    const member = await requireMember(req, req.query.campaign);
    const name = requireCharacterName(req.body?.character_name);
    const template = await loadTemplate(member.campaignId);
    const data = {
      ...defaultData(template),
      ...sanitizeDataPatch(template, req.body?.data, { isDM: member.role === 'dm' }),
    };

    const { data: row, error } = await db()
      .from('character_sheets')
      .insert({ character_name: name, data, username: member.username, campaign: member.campaignId })
      .select('id')
      .single();
    if (error) {
      if (error.code === '23505') throw new HttpError(409, 'Ya tienes un personaje con ese nombre en esta campaña');
      throw error;
    }
    res.status(201).json({ id: row.id });
  },
});
