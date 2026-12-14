// Piezas de las sesiones: fechas legibles, votación, calendario (.ics) y el
// formulario de crear / editar.

import { useCallback, useEffect, useState } from 'react';
import { Avatar, Button, ErrorText, Input, Label, Modal } from '../ui';
import { api } from '../../lib/client';
import { onLive, useLive } from '../../lib/live';

// ── Fechas ───────────────────────────────────────────────────────────────────

const cap = s => (s ? s[0].toUpperCase() + s.slice(1) : s);

export function fmtDay(iso, { year = false } = {}) {
  const d = new Date(iso);
  return cap(d.toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long', ...(year ? { year: 'numeric' } : {}) }));
}
export function fmtTime(iso) {
  return new Date(iso).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
}
export const fmtWhen = (iso, opts) => `${fmtDay(iso, opts)} · ${fmtTime(iso)}`;
export function fmtShort(iso) {
  const d = new Date(iso);
  return `${cap(d.toLocaleDateString('es-ES', { weekday: 'short', day: 'numeric', month: 'short' }))} · ${fmtTime(iso)}`;
}

export function relative(iso, now = Date.now()) {
  const diff = new Date(iso).getTime() - now;
  const abs = Math.abs(diff);
  const min = Math.round(abs / 60000);
  const h = Math.round(abs / 3600000);
  const startOf = t => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); };
  const days = Math.round((startOf(iso) - startOf(now)) / 86400000);
  if (diff >= 0) {
    if (min < 60) return `dentro de ${Math.max(1, min)} min`;
    if (days === 0) return `hoy, dentro de ${h} h`;
    if (days === 1) return 'mañana';
    if (days < 14) return `dentro de ${days} días`;
    return `dentro de ${Math.round(days / 7)} semanas`;
  }
  if (min < 60) return `hace ${Math.max(1, min)} min`;
  if (days === 0) return `hoy, hace ${h} h`;
  if (days === -1) return 'ayer';
  if (days > -14) return `hace ${-days} días`;
  return `hace ${Math.round(-days / 7)} semanas`;
}

// ISO → valor de <input type="datetime-local"> (hora local) y al revés.
export function toLocalInput(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  const p = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}
export const fromLocalInput = v => (v ? new Date(v).toISOString() : null);
export const userTz = () => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone; } catch { return undefined; } };

export const sessionLabel = s => [s.number != null ? `Sesión ${s.number}` : 'Sesión', s.title].filter(Boolean).join(' · ');

export const STATUS = {
  poll: { label: 'Votando fecha', color: '#93c5fd', bg: 'rgba(59,130,246,0.14)', border: 'rgba(59,130,246,0.35)' },
  scheduled: { label: 'Fijada', color: '#fcd34d', bg: 'rgba(245,158,11,0.14)', border: 'rgba(245,158,11,0.35)' },
  done: { label: 'Jugada', color: '#86efac', bg: 'rgba(34,197,94,0.12)', border: 'rgba(34,197,94,0.3)' },
  cancelled: { label: 'Cancelada', color: '#fca5a5', bg: 'rgba(239,68,68,0.1)', border: 'rgba(239,68,68,0.3)' },
};

export function StatusBadge({ status }) {
  const s = STATUS[status] || STATUS.poll;
  return (
    <span style={{
      fontSize: '11px', fontWeight: 700, letterSpacing: '0.03em', padding: '2px 8px', borderRadius: '99px', whiteSpace: 'nowrap',
      color: s.color, background: s.bg, border: `1px solid ${s.border}`,
    }}>{s.label}</span>
  );
}

// Duración por defecto de una sesión si no se ha dicho (para el calendario).
const DEFAULT_MIN = 240;
export const endOf = s => new Date(new Date(s.scheduledAt).getTime() + (s.durationMin || DEFAULT_MIN) * 60000).toISOString();

// ── Añadir al calendario (.ics) ─────────────────────────────────────────────

const icsDate = iso => new Date(iso).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
const icsText = t => String(t || '').replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/[,;]/g, m => `\\${m}`);

export function downloadIcs(session, campaignName) {
  const url = typeof window !== 'undefined' ? window.location.href.split('?')[0] : '';
  const lines = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Arcanum//Sesiones//ES', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${session.id}@arcanum`,
    `DTSTAMP:${icsDate(new Date().toISOString())}`,
    `DTSTART:${icsDate(session.scheduledAt)}`,
    `DTEND:${icsDate(endOf(session))}`,
    `SUMMARY:${icsText(`${campaignName} · ${sessionLabel(session)}`)}`,
    ...(session.location ? [`LOCATION:${icsText(session.location)}`] : []),
    `DESCRIPTION:${icsText(url)}`,
    'BEGIN:VALARM', 'TRIGGER:-PT2H', 'ACTION:DISPLAY', `DESCRIPTION:${icsText(sessionLabel(session))}`, 'END:VALARM',
    'END:VEVENT', 'END:VCALENDAR',
  ];
  const blob = new Blob([lines.join('\r\n')], { type: 'text/calendar;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `${sessionLabel(session).replace(/[^\p{L}\p{N} ._-]/gu, '')}.ics`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

// ── Votación ────────────────────────────────────────────────────────────────

const ANSWERS = [
  ['yes', '✓', 'Puedo', '#22c55e'],
  ['maybe', '~', 'Quizá', '#f59e0b'],
  ['no', '✕', 'No puedo', '#ef4444'],
];

export function tally(slot) {
  const v = Object.values(slot.votes || {});
  return { yes: v.filter(a => a === 'yes').length, maybe: v.filter(a => a === 'maybe').length, no: v.filter(a => a === 'no').length };
}

// Fechas propuestas con los botones para votar y quién puede cada una.
export function PollSlots({ ctx, session, onChanged, compact = false }) {
  const [busy, setBusy] = useState(null);
  const [error, setError] = useState(null);
  const me = ctx.me.username;
  const players = ctx.members.filter(m => m.role === 'player');
  const memberOf = u => ctx.members.find(m => m.username === u);
  const base = `/api/campaigns/${encodeURIComponent(ctx.campaign.id)}/sessions/${session.id}`;
  const slots = session.slots || [];
  const best = Math.max(0, ...slots.map(s => tally(s).yes * 10 + tally(s).maybe));
  const voted = new Set(slots.flatMap(s => Object.keys(s.votes || {})));
  const missing = players.filter(p => !voted.has(p.username));

  const vote = async (slotId, answer) => {
    setBusy(slotId); setError(null);
    try {
      const current = slots.find(s => s.id === slotId)?.votes?.[me];
      const d = await api(`${base}/vote`, { method: 'PUT', body: { votes: { [slotId]: current === answer ? null : answer } } });
      onChanged?.(d.session);
    } catch (err) { setError(err.message); } finally { setBusy(null); }
  };
  const schedule = async slot => {
    if (!confirm(`¿Fijar la sesión el ${fmtWhen(slot.startsAt)}? Se avisará a los jugadores.`)) return;
    setBusy(slot.id); setError(null);
    try {
      const d = await api(base, { method: 'PATCH', body: { schedule: slot.id, tz: userTz() } });
      onChanged?.(d.session);
    } catch (err) { setError(err.message); } finally { setBusy(null); }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
      {slots.map(slot => {
        const t = tally(slot);
        const mine = slot.votes?.[me];
        const isBest = slots.length > 1 && best > 0 && t.yes * 10 + t.maybe === best;
        const past = new Date(slot.startsAt).getTime() < Date.now();
        return (
          <div key={slot.id} className="session-slot" style={{
            display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap', padding: compact ? '8px 10px' : '10px 12px',
            borderRadius: '10px', background: isBest ? 'rgba(34,197,94,0.07)' : 'var(--bg-hover)',
            border: `1px solid ${isBest ? 'rgba(34,197,94,0.35)' : 'var(--border)'}`, opacity: past ? 0.55 : 1,
          }}>
            <div style={{ flex: '1 1 180px', minWidth: 0 }}>
              <div style={{ color: 'var(--text-1)', fontSize: '14px', fontWeight: 600 }}>
                {fmtDay(slot.startsAt)} <span style={{ color: 'var(--accent-2)' }}>· {fmtTime(slot.startsAt)}</span>
                {isBest && <span style={{ marginLeft: 8, fontSize: '11px', color: '#86efac' }}>★ la mejor</span>}
              </div>
              <div style={{ display: 'flex', gap: '4px', alignItems: 'center', marginTop: '5px', flexWrap: 'wrap' }}>
                {['yes', 'maybe', 'no'].flatMap(a => Object.entries(slot.votes || {}).filter(([, v]) => v === a).map(([u]) => (
                  <span key={u} title={`${u}: ${ANSWERS.find(x => x[0] === a)[2]}`} style={{ position: 'relative', display: 'inline-flex' }}>
                    <Avatar name={u} url={memberOf(u)?.avatarUrl} size={22} style={{ opacity: a === 'no' ? 0.4 : 1 }} />
                    <span style={{
                      position: 'absolute', right: -3, bottom: -3, width: 12, height: 12, borderRadius: '50%', fontSize: '8px', fontWeight: 800,
                      display: 'grid', placeItems: 'center', color: '#fff', background: ANSWERS.find(x => x[0] === a)[3], border: '1px solid #000',
                    }}>{ANSWERS.find(x => x[0] === a)[1]}</span>
                  </span>
                )))}
                <span style={{ color: 'var(--text-5)', fontSize: '12px', marginLeft: 4 }}>
                  {t.yes} sí{t.maybe ? ` · ${t.maybe} quizá` : ''}{t.no ? ` · ${t.no} no` : ''}
                </span>
              </div>
            </div>
            <div style={{ display: 'flex', gap: '4px', flexShrink: 0 }}>
              {ANSWERS.map(([a, sym, label, color]) => (
                <button key={a} type="button" onClick={() => vote(slot.id, a)} disabled={busy === slot.id || past}
                  title={label} aria-label={`${label} el ${fmtShort(slot.startsAt)}`} aria-pressed={mine === a}
                  style={{
                    minWidth: 40, height: 36, padding: '0 10px', borderRadius: '8px', cursor: past ? 'default' : 'pointer', fontFamily: 'inherit',
                    fontSize: '15px', fontWeight: 800, color: mine === a ? '#fff' : color,
                    background: mine === a ? color : 'transparent', border: `1.5px solid ${mine === a ? color : 'var(--border-input)'}`,
                  }}>{sym}</button>
              ))}
              {ctx.isDM && (
                <Button size="sm" variant="primary" onClick={() => schedule(slot)} disabled={busy === slot.id} style={{ marginLeft: 4 }}>Fijar</Button>
              )}
            </div>
          </div>
        );
      })}
      {!slots.length && <div style={{ color: 'var(--text-6)', fontSize: '13px' }}>No hay fechas propuestas.</div>}
      {missing.length > 0 && slots.length > 0 && (
        <div style={{ color: 'var(--text-6)', fontSize: '12.5px' }}>
          Falta por votar: {missing.map(m => m.username).join(', ')}
        </div>
      )}
      <ErrorText>{error}</ErrorText>
    </div>
  );
}

// ── Crear / editar sesión (DM) ──────────────────────────────────────────────

const DURATIONS = [['', 'Sin decir'], [120, '2 h'], [180, '3 h'], [240, '4 h'], [300, '5 h'], [360, '6 h'], [480, '8 h']];

function nextWeekdayAt(base) {
  // Propuesta inicial: dentro de una semana a la misma hora (o a las 17:00).
  const d = base ? new Date(base) : new Date();
  if (!base) { d.setDate(d.getDate() + 7); d.setHours(17, 0, 0, 0); }
  return d;
}

export function SessionModal({ open, onClose, ctx, session, nextNumber, onSaved }) {
  const isNew = !session?.id;
  const [f, setF] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setF({
      title: session?.title || '',
      number: session?.number ?? nextNumber ?? '',
      mode: session ? (session.status === 'poll' ? 'poll' : 'fixed') : 'poll',
      fixed: toLocalInput(session?.scheduledAt || nextWeekdayAt().toISOString()),
      slots: isNew ? [toLocalInput(nextWeekdayAt().toISOString())] : [],
      removeSlots: [],
      location: session?.location || '',
      durationMin: session?.durationMin ?? '',
      notify: true,
    });
  }, [open, session, nextNumber, isNew]);

  if (!open || !f) return null;
  const set = patch => setF(x => ({ ...x, ...patch }));
  const existing = (session?.slots || []).filter(s => !f.removeSlots.includes(s.id));
  const addSlot = days => {
    const last = f.slots[f.slots.length - 1] || toLocalInput(existing[existing.length - 1]?.startsAt) || toLocalInput(nextWeekdayAt().toISOString());
    const d = new Date(last);
    d.setDate(d.getDate() + days);
    set({ slots: [...f.slots, toLocalInput(d.toISOString())] });
  };
  const showPoll = f.mode === 'poll' && (isNew || session.status === 'poll');

  const save = async () => {
    setBusy(true); setError(null);
    try {
      const base = `/api/campaigns/${encodeURIComponent(ctx.campaign.id)}/sessions`;
      const common = {
        title: f.title, number: f.number, location: f.location, durationMin: f.durationMin, notify: f.notify, tz: userTz(),
      };
      const newSlots = f.slots.filter(Boolean).map(fromLocalInput);
      let id = session?.id;
      if (isNew) {
        id = (await api(base, {
          method: 'POST',
          body: { ...common, ...(f.mode === 'fixed' ? { scheduledAt: fromLocalInput(f.fixed) } : { slots: newSlots }) },
        })).id;
      } else {
        const body = { ...common };
        if (session.status === 'poll') {
          if (f.mode === 'fixed') body.schedule = fromLocalInput(f.fixed);
          else { body.addSlots = newSlots; body.removeSlots = f.removeSlots; }
        } else if (session.status === 'scheduled' && fromLocalInput(f.fixed) !== new Date(session.scheduledAt).toISOString()) {
          body.schedule = fromLocalInput(f.fixed);
        } else if (session.status !== 'poll' && f.fixed) {
          // Jugada o cancelada: se corrige la fecha sin avisar a nadie.
          body.scheduledAt = fromLocalInput(f.fixed);
        }
        await api(`${base}/${id}`, { method: 'PATCH', body });
      }
      await onSaved(id, isNew);
      onClose();
    } catch (err) { setError(err.message); } finally { setBusy(false); }
  };

  const dateInput = (value, onChange, extra) => (
    <Input type="datetime-local" value={value} onChange={e => onChange(e.target.value)} style={{ minWidth: 0, flex: 1, ...extra }} />
  );

  return (
    <Modal open={open} onClose={onClose} title={isNew ? 'Nueva sesión' : `Editar ${sessionLabel(session)}`} width={560}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
        <div style={{ display: 'grid', gridTemplateColumns: '90px 1fr', gap: '10px' }}>
          <div><Label>Número</Label><Input type="number" min="0" value={f.number} onChange={e => set({ number: e.target.value })} className="arcanum-no-spin" /></div>
          <div><Label hint="opcional">Título</Label><Input value={f.title} maxLength={120} onChange={e => set({ title: e.target.value })} placeholder="Ej.: El asalto a la torre" /></div>
        </div>

        {(isNew || session.status === 'poll') && (
          <div style={{ display: 'flex', gap: '6px' }}>
            {[['poll', '🗳️ Votar la fecha'], ['fixed', '📅 Fecha fija']].map(([m, l]) => (
              <button key={m} type="button" onClick={() => set({ mode: m })} style={{
                flex: 1, padding: '9px 10px', borderRadius: '8px', cursor: 'pointer', fontFamily: 'inherit', fontSize: '13.5px',
                fontWeight: f.mode === m ? 700 : 500, color: f.mode === m ? 'var(--text-1)' : 'var(--text-4)',
                background: f.mode === m ? 'var(--bg-active)' : 'transparent', border: `1px solid ${f.mode === m ? 'var(--accent)' : 'var(--border-input)'}`,
              }}>{l}</button>
            ))}
          </div>
        )}

        {showPoll ? (
          <div>
            <Label hint="los jugadores dirán si pueden">Fechas para votar</Label>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
              {existing.map(s => (
                <div key={s.id} style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                  <div style={{ flex: 1, padding: '9px 12px', borderRadius: '8px', background: 'var(--bg-hover)', color: 'var(--text-2)', fontSize: '14px' }}>
                    {fmtShort(s.startsAt)} <span style={{ color: 'var(--text-6)', fontSize: '12px' }}>· {Object.keys(s.votes || {}).length} votos</span>
                  </div>
                  <Button size="sm" variant="ghost" aria-label="Quitar fecha" onClick={() => {
                    if (Object.keys(s.votes || {}).length && !confirm('Esta fecha ya tiene votos. ¿Quitarla?')) return;
                    set({ removeSlots: [...f.removeSlots, s.id] });
                  }}>✕</Button>
                </div>
              ))}
              {f.slots.map((v, i) => (
                <div key={i} style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                  {dateInput(v, val => set({ slots: f.slots.map((x, j) => (j === i ? val : x)) }))}
                  <Button size="sm" variant="ghost" aria-label="Quitar fecha" onClick={() => set({ slots: f.slots.filter((_, j) => j !== i) })}>✕</Button>
                </div>
              ))}
              <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                <Button size="sm" onClick={() => addSlot(1)}>＋ Día siguiente</Button>
                <Button size="sm" onClick={() => addSlot(7)}>＋ Semana siguiente</Button>
                <Button size="sm" variant="ghost" onClick={() => set({ slots: [...f.slots, ''] })}>＋ Otra fecha</Button>
              </div>
            </div>
          </div>
        ) : (
          <div>
            <Label>Fecha y hora</Label>
            <div style={{ display: 'flex' }}>{dateInput(f.fixed, v => set({ fixed: v }))}</div>
          </div>
        )}

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 120px', gap: '10px' }}>
          <div><Label hint="opcional">Lugar</Label><Input value={f.location} maxLength={200} onChange={e => set({ location: e.target.value })} placeholder="Casa de Dani, Discord…" /></div>
          <div>
            <Label>Duración</Label>
            <select value={f.durationMin} onChange={e => set({ durationMin: e.target.value === '' ? '' : Number(e.target.value) })} style={{
              width: '100%', background: 'var(--bg-input)', border: '1px solid var(--border-input)', borderRadius: '8px',
              padding: '9px 10px', color: 'var(--text-1)', fontSize: '14px', fontFamily: 'inherit',
            }}>
              {DURATIONS.map(([v, l]) => <option key={l} value={v}>{l}</option>)}
            </select>
          </div>
        </div>

        <label style={{ display: 'flex', alignItems: 'center', gap: '10px', color: 'var(--text-2)', fontSize: '14px', cursor: 'pointer' }}>
          <input type="checkbox" checked={f.notify} onChange={e => set({ notify: e.target.checked })} style={{ width: 18, height: 18, accentColor: 'var(--accent)' }} />
          🔔 Avisar a los jugadores
        </label>

        <ErrorText>{error}</ErrorText>
        <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end' }}>
          <Button onClick={onClose}>Cancelar</Button>
          <Button variant="primary" onClick={save} disabled={busy}>{busy ? 'Guardando…' : isNew ? 'Crear sesión' : 'Guardar'}</Button>
        </div>
      </div>
    </Modal>
  );
}

// Texto plano corto del resumen (para las tarjetas).
export function excerpt(md, max = 220) {
  const t = String(md || '')
    .replace(/<dm-section[\s\S]*?<\/dm-section>/gi, '')
    .replace(/!\[\[[^\]]*\]\]|!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[\[([^\]|]+)\|([^\]]+)\]\]/g, '$2')
    .replace(/\[\[([^\]]+)\]\]/g, (_, s) => s.split('/').pop())
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/[*_`~]+/g, '')
    .replace(/^[#>\s-]+/gm, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return t.length > max ? `${t.slice(0, max).replace(/\s+\S*$/, '')}…` : t;
}

// ── Datos ────────────────────────────────────────────────────────────────────

export function useSessions(campaignId) {
  const [sessions, setSessions] = useState(null);
  const [error, setError] = useState(null);
  useLive(campaignId);
  const load = useCallback(async () => {
    try { setSessions((await api(`/api/campaigns/${encodeURIComponent(campaignId)}/sessions`, { redirectOn401: false })).sessions); }
    catch (err) { setError(err.message); }
  }, [campaignId]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => onLive(event => { if (event === 'sessions' || event === 'resync') load(); }), [load]);
  useEffect(() => {
    const t = setInterval(() => { if (document.visibilityState === 'visible') load(); }, 60000);
    return () => clearInterval(t);
  }, [load]);
  const replace = s => setSessions(list => (list || []).map(x => (x.id === s.id ? s : x)));
  return { sessions, error, load, replace };
}

// Próxima sesión fijada (o la que se está jugando ahora mismo).
export function nextSession(sessions, now = Date.now()) {
  return (sessions || [])
    .filter(s => s.status === 'scheduled' && s.scheduledAt && new Date(endOf(s)).getTime() > now)
    .sort((a, b) => new Date(a.scheduledAt) - new Date(b.scheduledAt))[0] || null;
}

