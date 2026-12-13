import { apiHandler, requireUser, db, check } from '../../../lib/api';
import { markRead } from '../../../lib/notify';

export default apiHandler({
  // Tus últimos avisos (de todas tus campañas) y cuántos hay sin leer.
  GET: async (req, res) => {
    const { username } = await requireUser(req);
    const [list, unread] = await Promise.all([
      db().from('notifications').select('id, campaign_id, kind, title, body, link, read, created_at')
        .eq('username', username).order('created_at', { ascending: false }).limit(40),
      db().from('notifications').select('id').eq('username', username).eq('read', false).limit(100),
    ]);
    res.setHeader('Cache-Control', 'private, no-store');
    res.status(200).json({ notifications: check(list), unread: check(unread).length });
  },

  // Marcar como leídos: { ids: [...] } o { all: true }.
  POST: async (req, res) => {
    const { username } = await requireUser(req);
    const ids = Array.isArray(req.body?.ids) ? req.body.ids.filter(id => /^[0-9a-f-]{36}$/i.test(String(id))).slice(0, 100) : null;
    await markRead(username, { ids, all: Boolean(req.body?.all) });
    res.status(200).json({ ok: true });
  },
});
