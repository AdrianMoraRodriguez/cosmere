// Tiempo real (navegador): una conexión por campaña a Supabase Realtime, que
// se mantiene al cambiar de página. Si no se puede conectar, todo sigue
// funcionando preguntando al servidor cada pocos segundos.
//
//   useLive(campaignId) → { status, activeMapId }   status: 'off' | 'connecting' | 'live'
//   onLive(fn)          → fn(event, payload); devuelve la función para dejar de escuchar
//   sendLive(event, payload) → true si se ha enviado por tiempo real

import { useEffect, useState } from 'react';
import { RealtimeClient } from '@supabase/supabase-js';
import { api } from './client';

const S = {
  campaignId: null,
  client: null,
  channel: null,
  status: 'off',
  activeMapId: null,
  listeners: new Set(),
  watchers: new Set(),
  poll: null,
};

const emitState = () => S.watchers.forEach(fn => fn({ status: S.status, activeMapId: S.activeMapId }));
const emit = (event, payload) => S.listeners.forEach(fn => { try { fn(event, payload); } catch (err) { console.error(err); } });

function setActive(id) {
  if (S.activeMapId === id) return;
  S.activeMapId = id;
  emitState();
}

function setStatus(status) {
  if (S.status === status) return;
  const wasLive = S.status === 'live';
  S.status = status;
  emitState();
  // Al (re)conectar se pide el estado completo por si se perdió algo.
  if (status === 'live' && !wasLive) emit('resync', {});
}

async function refreshCombat() {
  if (!S.campaignId) return null;
  try {
    const data = await api(`/api/campaigns/${encodeURIComponent(S.campaignId)}/combat`, { redirectOn401: false });
    setActive(data.activeMapId || null);
    return data;
  } catch { return null; }
}

function teardown() {
  clearInterval(S.poll);
  S.poll = null;
  try { S.channel?.unsubscribe(); } catch { /* nada */ }
  try { S.client?.disconnect(); } catch { /* nada */ }
  S.client = null;
  S.channel = null;
  S.status = 'off';
}

async function start(campaignId) {
  teardown();
  S.campaignId = campaignId;
  S.activeMapId = null;
  emitState();
  const data = await refreshCombat();
  if (S.campaignId !== campaignId) return;

  // Sin tiempo real (o mientras no conecta): se pregunta cada 15 s.
  S.poll = setInterval(() => { if (S.status !== 'live' && document.visibilityState === 'visible') refreshCombat(); }, 15000);

  const cfg = data?.live;
  if (!cfg?.enabled || !cfg.url || !cfg.topic) return;
  setStatus('connecting');
  try {
    const client = new RealtimeClient(`${cfg.url.replace(/\/$/, '')}/realtime/v1`, {
      params: { apikey: cfg.anonKey, eventsPerSecond: 30 },
      heartbeatIntervalMs: 20000,
    });
    const channel = client.channel(cfg.topic, { config: { broadcast: { self: false, ack: false } } });
    channel.on('broadcast', { event: '*' }, msg => {
      if (msg.event === 'combat') setActive(msg.payload?.mapId || null);
      emit(msg.event, msg.payload || {});
    });
    channel.subscribe(state => {
      if (S.channel !== channel) return;
      if (state === 'SUBSCRIBED') setStatus('live');
      else if (state === 'CHANNEL_ERROR' || state === 'TIMED_OUT' || state === 'CLOSED') setStatus('connecting');
    });
    S.client = client;
    S.channel = channel;
  } catch (err) {
    console.error('[realtime]', err);
    setStatus('off');
  }
}

export function ensureLive(campaignId) {
  if (typeof window === 'undefined' || !campaignId) return;
  if (S.campaignId === campaignId) return;
  start(campaignId);
}

export function onLive(fn) {
  S.listeners.add(fn);
  return () => S.listeners.delete(fn);
}

export function sendLive(event, payload) {
  if (S.status !== 'live' || !S.channel) return false;
  S.channel.send({ type: 'broadcast', event, payload }).catch(() => {});
  return true;
}

export function liveState() {
  return { status: S.status, activeMapId: S.activeMapId };
}

// Para quien cambia el combate desde esta pestaña (el DM): no espera al eco.
export function setActiveMapLocally(id) { setActive(id); }
export const refreshLiveCombat = refreshCombat;

export function useLive(campaignId) {
  const [state, setState] = useState(() => (S.campaignId === campaignId ? liveState() : { status: 'off', activeMapId: null }));
  useEffect(() => {
    if (!campaignId) return undefined;
    ensureLive(campaignId);
    setState(liveState());
    S.watchers.add(setState);
    return () => { S.watchers.delete(setState); };
  }, [campaignId]);
  return state;
}
