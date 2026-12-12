import { apiHandler, requireUser, db, check } from '../../../lib/api';
import { randomCode } from '../../../lib/invites';

const CODE_MINUTES = 15;

export default apiHandler({
  // Genera un código de un solo uso. Se manda al bot con /vincular CODIGO.
  POST: async (req, res) => {
    const { username } = await requireUser(req);

    check(await db().from('telegram_link_codes').delete().eq('username', username));
    check(await db().from('telegram_link_codes').delete().lt('expires_at', new Date().toISOString()));

    const code = randomCode(8);
    const expiresAt = new Date(Date.now() + CODE_MINUTES * 60 * 1000).toISOString();
    check(await db().from('telegram_link_codes').insert({ code, username, expires_at: expiresAt }));

    res.status(201).json({
      code,
      expiresAt,
      botUsername: process.env.TELEGRAM_BOT_USERNAME || null,
    });
  },

  // Desvincula Telegram.
  DELETE: async (req, res) => {
    const { username } = await requireUser(req);
    check(await db().from('telegram_users').delete().eq('username', username));
    res.status(200).json({ ok: true });
  },
});
