// Mensajes de la campaña: conversaciones privadas y de grupo.
//
//   GET                        → tus conversaciones (con no leídos) y el total sin leer
//   GET ?conversation=id       → mensajes de esa conversación (y la marca como leída)
//   POST { conversation, message }        → escribir en una conversación
//   POST { to: 'Usuario', message }       → escribir en privado (crea la conversación)
//   POST { members: [...], title, message } → crear un grupo con un primer mensaje
//   PATCH ?conversation=id { title?, add?: [...], leave?: true } → gestionar un grupo

import { apiHandler, HttpError, requireMember, requireString, db, check } from '../../../../lib/api';
import {
  campaignUsernames, conversationLabel, createGroup, directConversation, postMessage, requireConversation,
} from '../../../../lib/conversations';
import { markRead } from '../../../../lib/notify';

const MAX_GROUP = 30;

export default apiHandler({
  GET: async (req, res) => {
    const member = await requireMember(req, req.query.campaign);
    const me = member.username;
    res.setHeader('Cache-Control', 'private, no-store');

    if (typeof req.query.conversation === 'string' && req.query.conversation) {
      const conv = await requireConversation(member.campaignId, req.query.conversation, me);
      const messages = check(
        await db().from('messages').select('id, sender_username, body, created_at')
          .eq('conversation_id', conv.id).order('created_at', { ascending: true })
      );
      check(await db().from('conversation_members').update({ last_read_at: new Date().toISOString() })
        .eq('conversation_id', conv.id).eq('username', me));
      await markRead(me, { ref: `conv:${conv.id}` });
      return res.status(200).json({
        conversation: {
          id: conv.id, isGroup: conv.is_group, title: conv.title,
          label: conversationLabel(conv, me), members: conv.members.map(m => m.username),
        },
        messages,
      });
    }

    const rows = check(await db().rpc('conversation_summaries', { p_campaign: member.campaignId, p_username: me })) || [];
    const conversations = rows.map(r => ({
      id: r.id,
      isGroup: r.is_group,
      title: r.title,
      members: r.members || [],
      label: r.is_group
        ? (r.title || (r.members || []).filter(u => u !== me).join(', '))
        : ((r.members || []).find(u => u !== me) || me),
      lastMessage: r.last_body,
      lastSender: r.last_sender,
      lastTime: r.last_time,
      unread: Number(r.unread) || 0,
    }));
    res.status(200).json({ conversations, unread: conversations.reduce((s, c) => s + c.unread, 0) });
  },

  POST: async (req, res) => {
    const member = await requireMember(req, req.query.campaign);
    const me = member.username;
    const message = requireString(req.body?.message, 'el mensaje', { max: 4000 });
    let conversationId;

    if (req.body?.conversation) {
      conversationId = req.body.conversation;
    } else if (Array.isArray(req.body?.members)) {
      const wanted = [...new Set(req.body.members.map(String))].filter(u => u !== me);
      if (wanted.length === 0) throw new HttpError(400, 'Elige al menos a una persona');
      if (wanted.length > MAX_GROUP) throw new HttpError(400, `Máximo ${MAX_GROUP} personas por grupo`);
      const valid = await campaignUsernames(member.campaignId, wanted);
      const missing = wanted.filter(u => !valid.includes(u));
      if (missing.length) throw new HttpError(404, `${missing.join(', ')} no está en esta campaña`);
      if (valid.length === 1) {
        conversationId = await directConversation(member.campaignId, me, valid[0]);
      } else {
        const title = String(req.body.title || '').trim().slice(0, 60) || null;
        conversationId = await createGroup(member.campaignId, me, valid, title);
      }
    } else {
      const to = requireString(req.body?.to, 'el destinatario', { max: 24 });
      if (to === me) throw new HttpError(400, 'No puedes enviarte mensajes a ti mismo');
      const valid = await campaignUsernames(member.campaignId, [to]);
      if (!valid.length) throw new HttpError(404, `${to} no está en esta campaña`);
      conversationId = await directConversation(member.campaignId, me, to);
    }

    const conv = await requireConversation(member.campaignId, conversationId, me);
    const saved = await postMessage(conv, me, message);
    res.status(201).json({ conversation: conv.id, message: saved });
  },

  PATCH: async (req, res) => {
    const member = await requireMember(req, req.query.campaign);
    const me = member.username;
    const conv = await requireConversation(member.campaignId, req.query.conversation, me);
    if (!conv.is_group) throw new HttpError(400, 'Solo se pueden cambiar los grupos');

    if (req.body?.leave) {
      check(await db().from('conversation_members').delete().eq('conversation_id', conv.id).eq('username', me));
      if (conv.members.length <= 1) check(await db().from('conversations').delete().eq('id', conv.id));
      return res.status(200).json({ ok: true, left: true });
    }
    if (req.body?.title !== undefined) {
      const title = String(req.body.title || '').trim().slice(0, 60) || null;
      check(await db().from('conversations').update({ title }).eq('id', conv.id));
    }
    if (Array.isArray(req.body?.add) && req.body.add.length) {
      const current = conv.members.map(m => m.username);
      const wanted = [...new Set(req.body.add.map(String))].filter(u => !current.includes(u));
      if (current.length + wanted.length > MAX_GROUP) throw new HttpError(400, `Máximo ${MAX_GROUP} personas por grupo`);
      const valid = await campaignUsernames(member.campaignId, wanted);
      if (valid.length) {
        check(await db().from('conversation_members').insert(valid.map(username => ({ conversation_id: conv.id, username }))));
      }
    }
    res.status(200).json({ ok: true });
  },
});
