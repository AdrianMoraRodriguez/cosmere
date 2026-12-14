// Sube la imagen que el DM va a enseñar. Devuelve { image } para POST /show.

import { apiHandler, requireMember } from '../../../../../lib/api';
import { uploadImage } from '../../../../../lib/media';

export const config = { api: { bodyParser: false } };

export default apiHandler({
  POST: async (req, res) => {
    const member = await requireMember(req, req.query.campaign, { dm: true });
    const image = await uploadImage(req, `${member.campaignId}/_ensenar/img`);
    res.status(200).json({ image });
  },
});
