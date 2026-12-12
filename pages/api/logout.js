import { apiHandler } from '../../lib/api';
import { clearSessionCookie } from '../../lib/session';

export default apiHandler({
  POST: async (req, res) => {
    res.setHeader('Set-Cookie', clearSessionCookie());
    res.status(200).json({ ok: true });
  },
});
