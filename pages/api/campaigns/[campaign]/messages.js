import { apiHandler, HttpError, requireMember, requireString, db, check } from '../../../../lib/api';
import { notifyNewMessage } from '../../../../lib/telegram';

export default apiHandler({
  //   (sin parámetros)  → tus conversaciones en esta campaña
  //   ?with=Usuario     → mensajes con ese usuario (y los marca como leídos)
  GET: async (req, res) => {
    const member = await requireMember(req, req.query.campaign);
    const me = member.username;
    res.setHeader('Cache-Control', 'private, no-store');

    if (typeof req.query.with === 'string' && req.query.with) {
      const other = req.query.with;
      const messages = check(
        await db()
          .from('dm_messages')
          .select('id, sender_username, recipient_username, message, read, created_at')
          .eq('campaign_id', member.campaignId)
          .in('sender_username', [me, other])
          .in('recipient_username', [me, other])
          .order('created_at', { ascending: true })
      ).filter(m => m.sender_username !== m.recipient_username);

      const unreadIds = messages.filter(m => m.recipient_username === me && !m.read).map(m => m.id);
      if (unreadIds.length) {
        check(await db().from('dm_messages').update({ read: true }).in('id', unreadIds));
      }
      return res.status(200).json({ messages });
    }

    const rows = check(
      await db()
        .from('dm_messages')
        .select('sender_username, recipient_username, message, read, created_at')
        .eq('campaign_id', member.campaignId)
        .or(`sender_username.eq."${me.replace(/"/g, '\\"')}",recipient_username.eq."${me.replace(/"/g, '\\"')}"`)
        .order('created_at', { ascending: false })
    );

    const byUser = new Map();
    for (const msg of rows) {
      const other = msg.sender_username === me ? msg.recipient_username : msg.sender_username;
      if (!byUser.has(other)) {
        byUser.set(other, { user: other, lastMessage: msg.message, lastTime: msg.created_at, unread: 0 });
      }
      if (msg.recipient_username === me && !msg.read) byUser.get(other).unread += 1;
    }
    const conversations = [...byUser.values()];
    res.status(200).json({
      conversations,
      unread: conversations.reduce((sum, c) => sum + c.unread, 0),
    });
  },

  POST: async (req, res) => {
    const member = await requireMember(req, req.query.campaign);
    const to = requireString(req.body?.to, 'el destinatario', { max: 24 });
    const message = requireString(req.body?.message, 'el mensaje', { max: 4000 });
    if (to === member.username) throw new HttpError(400, 'No puedes enviarte mensajes a ti mismo');

    const recipient = check(
      await db().from('campaign_members').select('username')
        .eq('campaign_id', member.campaignId).eq('username', to).maybeSingle()
    );
    if (!recipient) throw new HttpError(404, `${to} no está en esta campaña`);

    const saved = check(
      await db()
        .from('dm_messages')
        .insert({ campaign_id: member.campaignId, sender_username: member.username, recipient_username: to, message })
        .select('id, sender_username, recipient_username, message, read, created_at')
        .single()
    );

    const campaign = check(await db().from('campaigns').select('name').eq('id', member.campaignId).single());
    await notifyNewMessage({ campaignName: campaign.name, sender: member.username, recipient: to, message });

    res.status(201).json({ message: saved });
  },
});
