// Tiempo real (servidor): avisa a todos los conectados a una campaña a través
// de Supabase Realtime (canal «broadcast»). Si Realtime no está disponible no
// pasa nada: los navegadores vuelven a preguntar cada pocos segundos.

import crypto from 'crypto';
import { db, check } from './api';

const keys = new Map(); // campaignId → realtime_key (caché por instancia)

export async function liveTopic(campaignId) {
  let key = keys.get(campaignId);
  if (!key) {
    const row = check(await db().from('campaigns').select('realtime_key').eq('id', campaignId).single());
    key = row.realtime_key;
    if (!key) {
      key = crypto.randomBytes(16).toString('hex');
      check(await db().from('campaigns').update({ realtime_key: key }).eq('id', campaignId).is('realtime_key', null));
      const again = check(await db().from('campaigns').select('realtime_key').eq('id', campaignId).single());
      key = again.realtime_key || key;
    }
    keys.set(campaignId, key);
  }
  return `arcanum:${campaignId}:${key}`;
}

// Datos que necesita el navegador para conectarse (solo para miembros).
export async function liveConfig(campaignId) {
  const anonKey = process.env.SUPABASE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '';
  return {
    topic: await liveTopic(campaignId),
    url: process.env.NEXT_PUBLIC_SUPABASE_URL || '',
    anonKey,
    enabled: Boolean(anonKey),
  };
}

export async function broadcast(campaignId, event, payload) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return false;
  try {
    const topic = await liveTopic(campaignId);
    const res = await fetch(`${url.replace(/\/$/, '')}/realtime/v1/api/broadcast`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: key, Authorization: `Bearer ${key}` },
      body: JSON.stringify({ messages: [{ topic, event, payload }] }),
    });
    if (!res.ok) console.error('[realtime] broadcast', event, res.status, await res.text().catch(() => ''));
    return res.ok;
  } catch (err) {
    console.error('[realtime] broadcast', event, err.message);
    return false;
  }
}
