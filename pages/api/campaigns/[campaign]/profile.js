// Perfil de cada persona en la campaña.
//   GET ?user=Nombre → su perfil (cualquier miembro); con tus propias fichas
//                      si es el tuyo, para elegir el PJ principal.
//   PUT              → cambia el tuyo: { bio, mainSheetId, personaName, personaBio }
//                      (el personaje solo si eres DM).

import { apiHandler, HttpError, requireMember, db, check } from '../../../../lib/api';
import { loadMember } from '../../../../lib/members';
import { sheetImageUrl } from '../../../../lib/media';

const clean = (v, max) => String(v ?? '').replace(/\r/g, '').trim().slice(0, max);

export default apiHandler({
  GET: async (req, res) => {
    const member = await requireMember(req, req.query.campaign);
    const username = typeof req.query.user === 'string' && req.query.user ? req.query.user : member.username;
    const profile = await loadMember(member.campaignId, username);
    if (!profile) throw new HttpError(404, 'Esa persona no está en la campaña');

    const out = { profile, isMe: username === member.username };
    if (out.isMe) {
      const sheets = check(
        await db().from('character_sheets').select('id, character_name, image_url')
          .eq('campaign', member.campaignId).eq('username', member.username).order('created_at', { ascending: true })
      );
      out.mySheets = sheets.map(s => ({ id: s.id, name: s.character_name, imageUrl: sheetImageUrl(member.campaignId, s.id, s.image_url) }));
    }
    res.setHeader('Cache-Control', 'private, no-store');
    res.status(200).json(out);
  },

  PUT: async (req, res) => {
    const member = await requireMember(req, req.query.campaign);
    const body = req.body || {};
    const update = {};
    if (body.bio !== undefined) update.bio = clean(body.bio, 2000) || null;
    if (body.mainSheetId !== undefined) {
      if (!body.mainSheetId) update.main_sheet_id = null;
      else {
        const sheet = check(
          await db().from('character_sheets').select('id')
            .eq('id', String(body.mainSheetId)).eq('campaign', member.campaignId).eq('username', member.username).maybeSingle()
        );
        if (!sheet) throw new HttpError(400, 'Esa ficha no es tuya o no es de esta campaña');
        update.main_sheet_id = sheet.id;
      }
    }
    if (member.role === 'dm') {
      if (body.personaName !== undefined) update.persona_name = clean(body.personaName, 60) || null;
      if (body.personaBio !== undefined) update.persona_bio = clean(body.personaBio, 2000) || null;
    }
    if (Object.keys(update).length) {
      check(await db().from('campaign_members').update(update)
        .eq('campaign_id', member.campaignId).eq('username', member.username));
    }
    res.status(200).json({ profile: await loadMember(member.campaignId, member.username) });
  },
});
