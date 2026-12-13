// Conversaciones de mensajes (privadas y de grupo). Solo servidor.

import { HttpError, db, check } from './api';
import { notifyNewMessage } from './telegram';
import { notify } from './notify';

export const pairKey = (a, b) => [a.toLowerCase(), b.toLowerCase()].sort().join('|');

export async function requireConversation(campaignId, conversationId, username) {
  if (typeof conversationId !== 'string' || !/^[0-9a-f-]{36}$/i.test(conversationId)) {
    throw new HttpError(404, 'Conversación no encontrada');
  }
  const conv = check(
    await db().from('conversations').select('id, campaign_id, is_group, title, created_by')
      .eq('id', conversationId).eq('campaign_id', campaignId).maybeSingle()
  );
  if (!conv) throw new HttpError(404, 'Conversación no encontrada');
  const members = check(
    await db().from('conversation_members').select('username, last_read_at').eq('conversation_id', conv.id)
  );
  if (!members.some(m => m.username === username)) throw new HttpError(404, 'Conversación no encontrada');
  return { ...conv, members };
}

// Conversación privada entre dos miembros (la crea si no existe).
export async function directConversation(campaignId, me, other) {
  const key = pairKey(me, other);
  const existing = check(
    await db().from('conversations').select('id').eq('campaign_id', campaignId).eq('pair_key', key).maybeSingle()
  );
  if (existing) return existing.id;
  const { data, error } = await db().from('conversations')
    .insert({ campaign_id: campaignId, is_group: false, pair_key: key, created_by: me })
    .select('id').single();
  if (error) {
    // Otra petición la creó a la vez.
    if (error.code === '23505') {
      return check(await db().from('conversations').select('id').eq('campaign_id', campaignId).eq('pair_key', key).single()).id;
    }
    throw error;
  }
  check(await db().from('conversation_members').insert([
    { conversation_id: data.id, username: me },
    { conversation_id: data.id, username: other },
  ]));
  return data.id;
}

export async function createGroup(campaignId, me, others, title) {
  const conv = check(
    await db().from('conversations')
      .insert({ campaign_id: campaignId, is_group: true, title, created_by: me })
      .select('id').single()
  );
  check(await db().from('conversation_members').insert(
    [me, ...others].map(username => ({ conversation_id: conv.id, username }))
  ));
  return conv.id;
}

export function conversationLabel(conv, viewer) {
  if (conv.is_group) return conv.title || conv.members.map(m => m.username).filter(u => u !== viewer).join(', ');
  return conv.members.map(m => m.username).find(u => u !== viewer) || viewer;
}

// Guarda un mensaje, marca la conversación como leída para quien lo manda y
// avisa por Telegram al resto.
export async function postMessage(conv, sender, body) {
  const saved = check(
    await db().from('messages')
      .insert({ conversation_id: conv.id, sender_username: sender, body })
      .select('id, sender_username, body, created_at').single()
  );
  check(await db().from('conversation_members').update({ last_read_at: saved.created_at })
    .eq('conversation_id', conv.id).eq('username', sender));

  const campaign = check(await db().from('campaigns').select('name').eq('id', conv.campaign_id).single());
  const recipients = conv.members.map(m => m.username).filter(u => u !== sender);
  await notify({
    usernames: recipients,
    campaignId: conv.campaign_id,
    kind: 'message',
    title: conv.is_group ? `${conversationLabel(conv, sender)} · ${sender}` : `Mensaje de ${sender}`,
    body,
    link: `/c/${encodeURIComponent(conv.campaign_id)}/wiki?mensajes=${conv.id}`,
    ref: `conv:${conv.id}`,
  });
  await Promise.all(recipients.map(recipient => notifyNewMessage({
    campaignName: campaign.name,
    sender,
    recipient,
    message: body,
    groupTitle: conv.is_group ? conversationLabel(conv, recipient) : null,
  })));
  return saved;
}

// Miembros de la campaña que existen de verdad (para crear conversaciones).
export async function campaignUsernames(campaignId, usernames) {
  const rows = check(
    await db().from('campaign_members').select('username').eq('campaign_id', campaignId).in('username', usernames)
  );
  return rows.map(r => r.username);
}
