// Notificaciones por Telegram. Solo para el servidor.

import { db, check } from './api';

const TOKEN = process.env.TELEGRAM_BOT_TOKEN;

export function telegramEnabled() {
  return Boolean(TOKEN);
}

// Los mensajes se mandan con parse_mode HTML: todo texto que venga de un
// usuario se escapa, o un "<" rompería el mensaje (o inyectaría formato).
export function escapeHtml(text) {
  return String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export async function sendTelegramMessage(chatId, html) {
  if (!TOKEN || !chatId) return null;
  try {
    const response = await fetch(`https://api.telegram.org/bot${TOKEN}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: chatId, text: html, parse_mode: 'HTML' }),
    });
    return await response.json();
  } catch (err) {
    console.error('Error enviando mensaje de Telegram:', err);
    return null;
  }
}

export async function getTelegramId(username) {
  const row = check(
    await db().from('telegram_users').select('telegram_id').eq('username', username).maybeSingle()
  );
  return row?.telegram_id ?? null;
}

// Avisa al destinatario de un mensaje nuevo, si tiene Telegram vinculado.
// Nunca lanza: un fallo de Telegram no debe impedir enviar el mensaje.
export async function notifyNewMessage({ campaignName, sender, recipient, message, groupTitle = null }) {
  if (!TOKEN) return;
  try {
    const chatId = await getTelegramId(recipient);
    if (!chatId) return;
    const text = groupTitle
      ? `👥 <b>${escapeHtml(campaignName)}</b> · grupo <b>${escapeHtml(groupTitle)}</b>\n` +
        `<b>${escapeHtml(sender)}</b>: <i>${escapeHtml(message)}</i>\n\n` +
        'Responde escribiendo aquí (le llega a todo el grupo), o en privado con:\n' +
        `/reply_${escapeHtml(sender)}\nTu respuesta`
      : `📬 <b>${escapeHtml(campaignName)}</b> · mensaje de <b>${escapeHtml(sender)}</b>\n\n` +
        `<i>${escapeHtml(message)}</i>\n\n` +
        `Responde escribiendo aquí, o con:\n/reply_${escapeHtml(sender)}\nTu respuesta`;
    await sendTelegramMessage(chatId, text);
  } catch (err) {
    console.error('Error notificando por Telegram:', err);
  }
}
