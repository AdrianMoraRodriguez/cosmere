// Imagen del personaje del DM en la campaña. ?user=Nombre para verla.

import { apiHandler, HttpError, requireMember, db, check } from '../../../../lib/api';
import { removeImage, sendImage, uploadImage, userKey } from '../../../../lib/media';

export const config = { api: { bodyParser: false } };

async function currentImage(campaignId, username) {
  const row = check(
    await db().from('campaign_members').select('persona_image')
      .eq('campaign_id', campaignId).eq('username', username).maybeSingle()
  );
  return row?.persona_image || null;
}

export default apiHandler({
  GET: async (req, res) => {
    const member = await requireMember(req, req.query.campaign);
    await sendImage(res, await currentImage(member.campaignId, String(req.query.user || '')), { raw: req.query.raw === '1' });
  },

  // Solo el DM, para su propio personaje.
  POST: async (req, res) => {
    const member = await requireMember(req, req.query.campaign, { dm: true });
    const previous = await currentImage(member.campaignId, member.username);
    const path = await uploadImage(req, `${member.campaignId}/_personas/${userKey(member.username)}`);
    check(await db().from('campaign_members').update({ persona_image: path })
      .eq('campaign_id', member.campaignId).eq('username', member.username));
    await removeImage(previous);
    res.status(200).json({ ok: true });
  },

  DELETE: async (req, res) => {
    const member = await requireMember(req, req.query.campaign, { dm: true });
    const previous = await currentImage(member.campaignId, member.username);
    if (!previous) throw new HttpError(404, 'Sin imagen');
    check(await db().from('campaign_members').update({ persona_image: null })
      .eq('campaign_id', member.campaignId).eq('username', member.username));
    await removeImage(previous);
    res.status(200).json({ ok: true });
  },
});
