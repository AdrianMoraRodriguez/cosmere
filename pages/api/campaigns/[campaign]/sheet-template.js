// Plantilla de fichas de la campaña. La lee cualquier miembro (llega también
// en GET /api/campaigns/[campaign]); solo el DM la cambia.

import { apiHandler, HttpError, requireMember, db, check } from '../../../../lib/api';
import { SHEET_PRESETS, normalizeTemplate } from '../../../../lib/sheetTemplates';
import { loadTemplate } from '../../../../lib/sheets';

export const config = { api: { bodyParser: { sizeLimit: '1mb' } } };

export default apiHandler({
  GET: async (req, res) => {
    const member = await requireMember(req, req.query.campaign);
    res.status(200).json({ template: await loadTemplate(member.campaignId) });
  },

  // { template } guarda una plantilla editada; { preset } vuelve a un preset tal cual.
  PUT: async (req, res) => {
    const member = await requireMember(req, req.query.campaign, { dm: true });
    if (typeof req.body?.preset === 'string') {
      if (!SHEET_PRESETS[req.body.preset]) throw new HttpError(400, 'Ese preset no existe');
      check(await db().from('campaigns').update({ sheet_preset: req.body.preset, sheet_template: null }).eq('id', member.campaignId));
      return res.status(200).json({ ok: true });
    }
    let template;
    try { template = normalizeTemplate(req.body?.template); } catch (err) { throw new HttpError(400, err.message); }
    check(await db().from('campaigns').update({ sheet_template: template }).eq('id', member.campaignId));
    res.status(200).json({ ok: true });
  },
});
