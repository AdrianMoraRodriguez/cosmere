import { db, check, findUserByName } from '../../../lib/api';
import { escapeHtml, notifyNewMessage, sendTelegramMessage } from '../../../lib/telegram';

// Bot de Telegram.
//   /vincular CODIGO   → enlaza tu cuenta (el código se saca en la web: Campañas → Telegram)
//   /reply_Usuario     → (en la línea siguiente, el texto) responde a ese usuario
//   texto normal       → responde a la última persona que te escribió
//
// Seguridad: si TELEGRAM_WEBHOOK_SECRET está configurado, solo se aceptan
// peticiones que traigan ese secreto (Telegram lo manda en una cabecera si
// se configuró el webhook con secret_token).

const HELP = [
  '👑 <b>Bot de la Wiki</b>',
  '',
  '<b>Vincular tu cuenta</b>',
  'En la web: Campañas → Telegram → Generar código. Luego aquí:',
  '/vincular TU_CODIGO',
  '',
  '<b>Responder mensajes</b>',
  '• Escribe aquí y se manda a la última persona que te escribió.',
  '• O elige a quién: /reply_Usuario y en la línea siguiente tu mensaje.',
  '',
  '/desvincular — deja de recibir mensajes aquí',
].join('\n');

async function linkedUsername(telegramId) {
  const row = check(
    await db().from('telegram_users').select('username').eq('telegram_id', telegramId).maybeSingle()
  );
  return row?.username || null;
}

// Guarda el mensaje y avisa al destinatario. Comprueba que ambos siguen en la campaña.
async function deliver({ campaignId, sender, recipient, text }) {
  const members = check(
    await db().from('campaign_members').select('username')
      .eq('campaign_id', campaignId).in('username', [sender, recipient])
  );
  if (members.length < 2) return 'Ya no compartís esa campaña.';

  check(
    await db().from('dm_messages').insert({
      campaign_id: campaignId, sender_username: sender, recipient_username: recipient, message: text,
    })
  );
  const campaign = check(await db().from('campaigns').select('name').eq('id', campaignId).single());
  await notifyNewMessage({ campaignName: campaign.name, sender, recipient, message: text });
  return null;
}

async function handleText(chatId, telegramId, text) {
  const trimmed = text.trim();

  if (trimmed === '/start' || trimmed === '/help') {
    return sendTelegramMessage(chatId, HELP);
  }

  const linkMatch = trimmed.match(/^\/(?:vincular|register)(?:@\w+)?\s+(\S+)/i);
  if (linkMatch) {
    const code = check(
      await db().from('telegram_link_codes').select('username, expires_at').eq('code', linkMatch[1]).maybeSingle()
    );
    if (!code || new Date(code.expires_at) < new Date()) {
      return sendTelegramMessage(chatId, '❌ Código no válido o caducado. Genera uno nuevo en la web.');
    }
    // Un chat solo puede estar vinculado a una cuenta, y una cuenta a un chat.
    check(await db().from('telegram_users').delete().eq('telegram_id', telegramId));
    check(await db().from('telegram_users').upsert({ username: code.username, telegram_id: telegramId }, { onConflict: 'username' }));
    check(await db().from('telegram_link_codes').delete().eq('code', linkMatch[1]));
    return sendTelegramMessage(chatId, `✅ Vinculado como <b>${escapeHtml(code.username)}</b>. Te avisaré aquí de los mensajes nuevos.`);
  }

  const me = await linkedUsername(telegramId);
  if (!me) {
    return sendTelegramMessage(chatId, '⚠️ Este chat no está vinculado a ninguna cuenta.\n\n' + HELP);
  }

  if (/^\/desvincular\b/i.test(trimmed)) {
    check(await db().from('telegram_users').delete().eq('telegram_id', telegramId));
    return sendTelegramMessage(chatId, '👋 Desvinculado. Ya no recibirás mensajes aquí.');
  }

  // /reply_Usuario\nmensaje
  const replyMatch = trimmed.match(/^\/reply_([^\s@]+)(?:@\w+)?\s*([\s\S]*)$/i);
  if (replyMatch) {
    const found = await findUserByName(replyMatch[1]);
    const target = found?.username || replyMatch[1];
    const body = replyMatch[2].trim();
    if (!body) {
      return sendTelegramMessage(chatId, '⚠️ Formato:\n/reply_Usuario\nTu mensaje');
    }
    if (target === me) {
      return sendTelegramMessage(chatId, '⚠️ No puedes responderte a ti mismo.');
    }
    const last = check(
      await db()
        .from('dm_messages')
        .select('campaign_id')
        .in('sender_username', [me, target])
        .in('recipient_username', [me, target])
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle()
    );
    if (!last) {
      return sendTelegramMessage(chatId, `⚠️ No tienes ninguna conversación con ${escapeHtml(target)}. Escríbele primero desde la web.`);
    }
    const error = await deliver({ campaignId: last.campaign_id, sender: me, recipient: target, text: body });
    return sendTelegramMessage(chatId, error ? `❌ ${escapeHtml(error)}` : `✅ Enviado a ${escapeHtml(target)}`);
  }

  if (trimmed.startsWith('/')) {
    return sendTelegramMessage(chatId, '🤔 No conozco ese comando.\n\n' + HELP);
  }

  // Texto normal → a quien te escribió por última vez.
  const lastReceived = check(
    await db()
      .from('dm_messages')
      .select('campaign_id, sender_username')
      .eq('recipient_username', me)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle()
  );
  if (!lastReceived) {
    return sendTelegramMessage(chatId, '⚠️ Nadie te ha escrito todavía. Usa /reply_Usuario o escribe desde la web.');
  }
  const error = await deliver({
    campaignId: lastReceived.campaign_id, sender: me, recipient: lastReceived.sender_username, text: trimmed,
  });
  return sendTelegramMessage(
    chatId,
    error ? `❌ ${escapeHtml(error)}` : `✅ Enviado a ${escapeHtml(lastReceived.sender_username)}`
  );
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ message: 'Método no permitido' });
  }

  const secret = process.env.TELEGRAM_WEBHOOK_SECRET;
  if (secret && req.headers['x-telegram-bot-api-secret-token'] !== secret) {
    return res.status(401).json({ ok: false });
  }

  try {
    const msg = req.body?.message;
    if (msg?.text && msg.chat?.id && msg.from?.id) {
      await handleText(msg.chat.id, msg.from.id, msg.text);
    }
  } catch (err) {
    console.error('Error en el webhook de Telegram:', err);
  }
  // Siempre 200: si no, Telegram reintenta el mismo mensaje una y otra vez.
  res.status(200).json({ ok: true });
}
