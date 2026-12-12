import { apiHandler, HttpError, requireMember, db, check } from '../../../../../lib/api';
import { pickSheetFields } from '../../../../../lib/sheets';

// Las imágenes de las fichas van incrustadas (data URL): se sube el límite.
export const config = { api: { bodyParser: { sizeLimit: '4mb' } } };

export default apiHandler({
  // El DM ve todas las fichas de la campaña; un jugador, las suyas.
  GET: async (req, res) => {
    const member = await requireMember(req, req.query.campaign);
    let query = db().from('character_sheets').select('*').eq('campaign', member.campaignId);
    if (member.role !== 'dm') query = query.eq('username', member.username);
    const sheets = check(await query.order('created_at', { ascending: false }));
    res.status(200).json({ sheets });
  },

  POST: async (req, res) => {
    const member = await requireMember(req, req.query.campaign);
    const fields = pickSheetFields(req.body);
    if (!fields.character_name?.trim()) throw new HttpError(400, 'El nombre del personaje es obligatorio');

    const { data, error } = await db()
      .from('character_sheets')
      .insert({ nivel: 1, ...fields, username: member.username, campaign: member.campaignId })
      .select('id')
      .single();
    if (error) {
      if (error.code === '23505') {
        return res.status(409).json({ message: 'Ya tienes un personaje con ese nombre en esta campaña' });
      }
      throw error;
    }
    res.status(201).json({ id: data.id });
  },
});
