// Revelar: abrir la visibilidad de algo oculto (nunca la cierra). Solo servidor.

import { HttpError, db, check } from './api';

export async function campaignPlayers(campaignId) {
  return check(
    await db().from('campaign_members').select('username').eq('campaign_id', campaignId).eq('role', 'player')
  ).map(r => r.username);
}

// Visibilidad nueva tras revelar a `to` ('all' o lista de jugadores).
export function openedVisibility(item, to, playerList) {
  if (to === 'all') return { visibility: 'all', allowed_users: [] };
  if (!Array.isArray(to) || !to.length) throw new HttpError(400, 'Elige a quién');
  const wanted = to.map(String);
  const bad = wanted.filter(u => !playerList.includes(u));
  if (bad.length) throw new HttpError(400, `${bad.join(', ')} no es jugador de esta campaña`);
  if (item.visibility === 'all') return { visibility: 'all', allowed_users: [] };
  const current = item.visibility === 'players' ? item.allowed_users || [] : [];
  return { visibility: 'players', allowed_users: [...new Set([...current, ...wanted])] };
}
