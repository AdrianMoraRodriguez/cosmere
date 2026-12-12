import { apiHandler, requireUser, db, check } from '../../../lib/api';
import { resolveCampaignIcon } from '../../../lib/wiki';

// Usuario de la sesión, sus campañas (con su rol en cada una y los mensajes
// sin leer) y si tiene Telegram vinculado.
export default apiHandler({
  GET: async (req, res) => {
    const { username } = await requireUser(req);

    const [memberships, unread, telegram] = await Promise.all([
      db()
        .from('campaign_members')
        .select('role, campaigns ( id, name, icon_url, created_by )')
        .eq('username', username),
      db()
        .from('dm_messages')
        .select('campaign_id')
        .eq('recipient_username', username)
        .eq('read', false),
      db().from('telegram_users').select('username').eq('username', username).maybeSingle(),
    ]);

    const unreadByCampaign = {};
    for (const row of check(unread)) {
      unreadByCampaign[row.campaign_id] = (unreadByCampaign[row.campaign_id] || 0) + 1;
    }

    const campaigns = check(memberships)
      .filter(row => row.campaigns)
      .map(row => ({
        id: row.campaigns.id,
        name: row.campaigns.name,
        icon: resolveCampaignIcon(row.campaigns),
        createdBy: row.campaigns.created_by,
        role: row.role,
        unread: unreadByCampaign[row.campaigns.id] || 0,
      }))
      .sort((a, b) => a.name.localeCompare(b.name, 'es'));

    res.status(200).json({
      username,
      campaigns,
      telegramLinked: Boolean(check(telegram)),
    });
  },
});
