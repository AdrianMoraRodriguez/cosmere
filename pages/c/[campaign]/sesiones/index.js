// Sesiones: la próxima, las votaciones de fecha abiertas, el calendario y el
// diario de las ya jugadas.

import Link from 'next/link';
import { useMemo, useState } from 'react';
import CampaignShell from '../../../../components/CampaignShell';
import { Button, ErrorText, Loading } from '../../../../components/ui';
import {
  PollSlots, SessionModal, StatusBadge, downloadIcs, endOf, excerpt, fmtDay, fmtShort, fmtTime, nextSession, relative, sessionLabel,
  useSessions,
} from '../../../../components/sessions/SessionBits';
import { api } from '../../../../lib/client';

const card = {
  background: 'var(--bg-card)', border: '1px solid var(--border-card)', borderRadius: '12px', padding: '16px 18px',
};
const h2 = { color: 'var(--text-1)', fontSize: '15px', fontWeight: 700, margin: '0 0 10px', letterSpacing: '0.02em' };
const WEEKDAYS = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];

const dayKey = d => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;

function Calendar({ sessions, base }) {
  const [month, setMonth] = useState(() => { const d = new Date(); d.setDate(1); d.setHours(0, 0, 0, 0); return d; });
  const [picked, setPicked] = useState(null);

  // Lo que cae en cada día: sesiones con fecha y fechas en votación.
  const byDay = useMemo(() => {
    const m = new Map();
    const add = (iso, item) => {
      const k = dayKey(new Date(iso));
      if (!m.has(k)) m.set(k, []);
      m.get(k).push(item);
    };
    for (const s of sessions) {
      if (s.scheduledAt && s.status !== 'poll') add(s.scheduledAt, { s, at: s.scheduledAt, kind: s.status });
      if (s.status === 'poll') for (const sl of s.slots || []) add(sl.startsAt, { s, at: sl.startsAt, kind: 'slot' });
    }
    for (const list of m.values()) list.sort((a, b) => new Date(a.at) - new Date(b.at));
    return m;
  }, [sessions]);

  const first = new Date(month);
  const offset = (first.getDay() + 6) % 7; // lunes primero
  const days = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const cells = [];
  for (let i = 0; i < offset; i++) cells.push(null);
  for (let d = 1; d <= days; d++) cells.push(new Date(month.getFullYear(), month.getMonth(), d));
  while (cells.length % 7) cells.push(null);
  const today = dayKey(new Date());
  const move = n => { const d = new Date(month); d.setMonth(d.getMonth() + n); setMonth(d); setPicked(null); };
  const t0 = month.toLocaleDateString('es-ES', { month: 'long', year: 'numeric' });
  const title = t0[0].toUpperCase() + t0.slice(1);
  const color = { scheduled: 'var(--accent)', done: '#22c55e', cancelled: '#ef4444', slot: '#60a5fa' };
  const pickedItems = picked ? byDay.get(picked) || [] : [];

  return (
    <div style={card}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '12px' }}>
        <h2 style={{ ...h2, margin: 0, flex: 1 }}>{title}</h2>
        <Button size="sm" variant="ghost" onClick={() => move(-1)} aria-label="Mes anterior">‹</Button>
        <Button size="sm" variant="ghost" onClick={() => { const d = new Date(); d.setDate(1); d.setHours(0, 0, 0, 0); setMonth(d); setPicked(null); }}>Hoy</Button>
        <Button size="sm" variant="ghost" onClick={() => move(1)} aria-label="Mes siguiente">›</Button>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0, 1fr))', gap: '4px' }}>
        {WEEKDAYS.map(w => <div key={w} style={{ textAlign: 'center', color: 'var(--text-6)', fontSize: '11px', fontWeight: 700, padding: '2px 0' }}>{w}</div>)}
        {cells.map((d, i) => {
          if (!d) return <div key={i} />;
          const k = dayKey(d);
          const items = byDay.get(k) || [];
          return (
            <button key={i} type="button" onClick={() => setPicked(items.length ? (picked === k ? null : k) : null)} className="cal-cell" style={{
              minHeight: 64, padding: '4px', borderRadius: '8px', textAlign: 'left', fontFamily: 'inherit', cursor: items.length ? 'pointer' : 'default',
              background: picked === k ? 'var(--bg-active)' : k === today ? 'rgba(255,255,255,0.04)' : 'transparent',
              border: `1px solid ${k === today ? 'var(--accent-dim, var(--accent))' : 'var(--border)'}`,
              display: 'flex', flexDirection: 'column', gap: '3px', minWidth: 0, overflow: 'hidden',
            }}>
              <span style={{ color: k === today ? 'var(--accent-2)' : 'var(--text-4)', fontSize: '12px', fontWeight: k === today ? 800 : 500 }}>{d.getDate()}</span>
              {items.slice(0, 3).map((it, j) => (
                <span key={j} className="cal-item" title={`${sessionLabel(it.s)} · ${fmtTime(it.at)}`} style={{
                  fontSize: '10.5px', lineHeight: 1.25, padding: '1px 4px', borderRadius: '4px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
                  color: it.kind === 'slot' ? '#bfdbfe' : '#fff', fontWeight: 600,
                  background: it.kind === 'slot' ? 'transparent' : color[it.kind], border: it.kind === 'slot' ? '1px dashed #60a5fa' : 'none',
                  textDecoration: it.kind === 'cancelled' ? 'line-through' : 'none', opacity: it.kind === 'done' ? 0.8 : 1,
                }}>
                  <span className="cal-time">{fmtTime(it.at)} </span>{it.s.number != null ? `S${it.s.number}` : 'Sesión'}
                </span>
              ))}
              {items.length > 3 && <span style={{ fontSize: '10px', color: 'var(--text-5)' }}>+{items.length - 3}</span>}
            </button>
          );
        })}
      </div>
      <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap', marginTop: '10px', fontSize: '11.5px', color: 'var(--text-5)' }}>
        <span><span style={{ display: 'inline-block', width: 10, height: 10, borderRadius: 3, background: 'var(--accent)', marginRight: 5 }} />Fijada</span>
        <span><span style={{ display: 'inline-block', width: 10, height: 10, borderRadius: 3, border: '1px dashed #60a5fa', marginRight: 5 }} />En votación</span>
        <span><span style={{ display: 'inline-block', width: 10, height: 10, borderRadius: 3, background: '#22c55e', marginRight: 5 }} />Jugada</span>
      </div>
      {pickedItems.length > 0 && (
        <div style={{ marginTop: '12px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
          {pickedItems.map((it, j) => (
            <Link key={j} href={`${base}/sesiones/${it.s.id}`} style={{
              display: 'flex', alignItems: 'center', gap: '10px', padding: '9px 12px', borderRadius: '8px', textDecoration: 'none',
              background: 'var(--bg-hover)', border: '1px solid var(--border)',
            }}>
              <span style={{ color: 'var(--accent-2)', fontWeight: 700, fontSize: '13px' }}>{fmtTime(it.at)}</span>
              <span style={{ flex: 1, minWidth: 0, color: 'var(--text-1)', fontSize: '13.5px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{sessionLabel(it.s)}</span>
              <StatusBadge status={it.kind === 'slot' ? 'poll' : it.s.status} />
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

function NextCard({ ctx, session, base }) {
  const now = Date.now();
  const live = new Date(session.scheduledAt).getTime() <= now;
  return (
    <div style={{
      ...card, padding: '20px 22px', position: 'relative', overflow: 'hidden',
      background: 'linear-gradient(135deg, var(--bg-active), var(--bg-card) 70%)', border: '1px solid var(--accent-dim, var(--border-card))',
    }}>
      <div style={{ color: 'var(--accent-2)', fontSize: '11.5px', fontWeight: 800, letterSpacing: '0.1em', textTransform: 'uppercase' }}>
        {live ? '🎲 Jugando ahora' : 'Próxima sesión'}
      </div>
      <div style={{ color: 'var(--text-1)', fontFamily: 'var(--font-display, inherit)', fontSize: 'clamp(20px, 4vw, 26px)', fontWeight: 700, marginTop: '6px' }}>
        {sessionLabel(session)}
      </div>
      <div style={{ color: 'var(--text-2)', fontSize: '16px', marginTop: '6px' }}>
        {fmtDay(session.scheduledAt)} · <strong>{fmtTime(session.scheduledAt)}</strong>
        {!live && <span style={{ color: 'var(--text-5)', fontSize: '14px' }}> · {relative(session.scheduledAt)}</span>}
      </div>
      {session.location && <div style={{ color: 'var(--text-4)', fontSize: '14px', marginTop: '4px' }}>📍 {session.location}</div>}
      <div style={{ display: 'flex', gap: '8px', marginTop: '14px', flexWrap: 'wrap' }}>
        <Button size="sm" onClick={() => downloadIcs(session, ctx.campaign.name)}>📆 Añadir a mi calendario</Button>
        <Link href={`${base}/sesiones/${session.id}`} style={{ textDecoration: 'none' }}><Button size="sm" variant="ghost">Ver sesión →</Button></Link>
      </div>
    </div>
  );
}

function Sessions({ ctx }) {
  const base = `/c/${encodeURIComponent(ctx.campaign.id)}`;
  const { sessions, error, load, replace } = useSessions(ctx.campaign.id);
  const [creating, setCreating] = useState(false);

  if (!sessions) return error ? <div style={{ padding: '40px', color: 'var(--text-4)' }}>{error}</div> : <Loading />;

  const now = Date.now();
  const next = nextSession(sessions, now);
  const polls = sessions.filter(s => s.status === 'poll').sort((a, b) => (a.number ?? 0) - (b.number ?? 0));
  const byDate = (a, b) => new Date(b.scheduledAt || b.updatedAt) - new Date(a.scheduledAt || a.updatedAt);
  const done = sessions.filter(s => s.status === 'done').sort(byDate);
  // Ya pasaron pero el DM aún no las ha marcado como jugadas.
  const pending = sessions.filter(s => s.status === 'scheduled' && new Date(endOf(s)).getTime() <= now && s.id !== next?.id);
  const upcoming = sessions.filter(s => s.status === 'scheduled' && s.id !== next?.id && new Date(endOf(s)).getTime() > now)
    .sort((a, b) => new Date(a.scheduledAt) - new Date(b.scheduledAt));
  const cancelled = sessions.filter(s => s.status === 'cancelled').sort(byDate);
  const nextNumber = sessions.reduce((m, s) => Math.max(m, s.number || 0), 0) + 1;

  const markDone = async s => {
    await api(`/api/campaigns/${encodeURIComponent(ctx.campaign.id)}/sessions/${s.id}`, { method: 'PATCH', body: { status: 'done' } });
    await load();
  };

  return (
    <div style={{ padding: 'clamp(16px, 4vw, 32px) clamp(14px, 4vw, 36px)', maxWidth: '1100px', display: 'flex', flexDirection: 'column', gap: '18px' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <h1 style={{ color: 'var(--text-1)', fontSize: '24px', fontWeight: 700, margin: 0, fontFamily: 'var(--font-display, inherit)' }}>📅 Sesiones</h1>
          <p style={{ color: 'var(--text-6)', fontSize: '13px', margin: '4px 0 0' }}>
            {done.length === 1 ? '1 jugada' : `${done.length} jugadas`}{polls.length ? ` · ${polls.length} votando fecha` : ''}
          </p>
        </div>
        {ctx.isDM && <Button variant="primary" onClick={() => setCreating(true)}>＋ Nueva sesión</Button>}
      </div>

      {!sessions.length && (
        <div style={{ ...card, padding: '40px 24px', textAlign: 'center', display: 'flex', flexDirection: 'column', gap: '10px', alignItems: 'center' }}>
          <div style={{ fontSize: '40px' }}>📅</div>
          <div style={{ color: 'var(--text-1)', fontSize: '16px', fontWeight: 700 }}>Aún no hay sesiones</div>
          <div style={{ color: 'var(--text-5)', fontSize: '13.5px', maxWidth: '460px', lineHeight: 1.6 }}>
            {ctx.isDM
              ? 'Propón varias fechas para que cada uno diga si puede, fija la que mejor venga y, después de jugar, escribe el resumen: todos lo tendrán a mano antes de la siguiente.'
              : 'Cuando el DM proponga fechas, podrás votar aquí cuáles te vienen bien.'}
          </div>
          {ctx.isDM && <Button variant="primary" onClick={() => setCreating(true)}>＋ Proponer la primera</Button>}
        </div>
      )}

      {next && <NextCard ctx={ctx} session={next} base={base} />}

      {polls.map(s => (
        <div key={s.id} style={card}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '10px', flexWrap: 'wrap' }}>
            <h2 style={{ ...h2, margin: 0, flex: 1 }}>🗳️ ¿Cuándo podéis? · {sessionLabel(s)}</h2>
            <Link href={`${base}/sesiones/${s.id}`} style={{ color: 'var(--accent-2)', fontSize: '13px' }}>Abrir →</Link>
          </div>
          <PollSlots ctx={ctx} session={s} onChanged={replace} />
        </div>
      ))}

      {ctx.isDM && pending.length > 0 && (
        <div style={{ ...card, borderColor: 'rgba(245,158,11,0.35)' }}>
          <h2 style={h2}>✍️ ¿Se jugaron?</h2>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {pending.map(s => (
              <div key={s.id} style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                <span style={{ flex: '1 1 200px', color: 'var(--text-2)', fontSize: '14px' }}>{sessionLabel(s)} <span style={{ color: 'var(--text-6)' }}>· {fmtShort(s.scheduledAt)}</span></span>
                <Button size="sm" variant="primary" onClick={() => markDone(s)}>✓ Jugada</Button>
                <Link href={`${base}/sesiones/${s.id}?resumen=1`} style={{ textDecoration: 'none' }}><Button size="sm">Escribir resumen</Button></Link>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="sessions-grid" style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.15fr) minmax(0, 1fr)', gap: '18px', alignItems: 'start' }}>
        <Calendar sessions={sessions} base={base} />

        <div style={{ display: 'flex', flexDirection: 'column', gap: '18px', minWidth: 0 }}>
          {upcoming.length > 0 && (
            <div style={card}>
              <h2 style={h2}>Más adelante</h2>
              {upcoming.map(s => (
                <Link key={s.id} href={`${base}/sesiones/${s.id}`} style={{ display: 'flex', gap: '10px', padding: '8px 0', textDecoration: 'none', borderTop: '1px solid var(--border)' }}>
                  <span style={{ flex: 1, color: 'var(--text-2)', fontSize: '14px' }}>{sessionLabel(s)}</span>
                  <span style={{ color: 'var(--text-5)', fontSize: '13px' }}>{fmtShort(s.scheduledAt)}</span>
                </Link>
              ))}
            </div>
          )}

          <div style={card}>
            <h2 style={h2}>📖 Diario de la campaña</h2>
            {!done.length && <div style={{ color: 'var(--text-6)', fontSize: '13px' }}>Aquí irán los resúmenes de las sesiones jugadas.</div>}
            <div style={{ display: 'flex', flexDirection: 'column' }}>
              {done.map(s => (
                <Link key={s.id} href={`${base}/sesiones/${s.id}`} style={{ display: 'block', padding: '10px 0', textDecoration: 'none', borderTop: '1px solid var(--border)' }}>
                  <div style={{ display: 'flex', gap: '8px', alignItems: 'baseline', flexWrap: 'wrap' }}>
                    <span style={{ color: 'var(--text-1)', fontSize: '14.5px', fontWeight: 600, flex: 1, minWidth: 0 }}>{sessionLabel(s)}</span>
                    {s.scheduledAt && <span style={{ color: 'var(--text-6)', fontSize: '12px' }}>{new Date(s.scheduledAt).toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric' })}</span>}
                  </div>
                  <div style={{ color: s.summary ? 'var(--text-4)' : 'var(--text-6)', fontSize: '13px', lineHeight: 1.5, marginTop: '3px', fontStyle: s.summary ? 'normal' : 'italic' }}>
                    {s.summary ? excerpt(s.summary, 180) : 'Sin resumen todavía.'}
                  </div>
                </Link>
              ))}
            </div>
          </div>

          {cancelled.length > 0 && (
            <details style={{ ...card, padding: '12px 18px' }}>
              <summary style={{ color: 'var(--text-4)', fontSize: '13.5px', cursor: 'pointer' }}>Canceladas ({cancelled.length})</summary>
              {cancelled.map(s => (
                <Link key={s.id} href={`${base}/sesiones/${s.id}`} style={{ display: 'flex', gap: '10px', padding: '8px 0', textDecoration: 'none' }}>
                  <span style={{ flex: 1, color: 'var(--text-4)', fontSize: '13.5px', textDecoration: 'line-through' }}>{sessionLabel(s)}</span>
                  {s.scheduledAt && <span style={{ color: 'var(--text-6)', fontSize: '12.5px' }}>{fmtShort(s.scheduledAt)}</span>}
                </Link>
              ))}
            </details>
          )}
        </div>
      </div>

      <ErrorText>{error}</ErrorText>
      <style>{`
        @media (max-width: 900px) { .sessions-grid { grid-template-columns: minmax(0, 1fr) !important; } }
        @media (max-width: 560px) {
          .cal-cell { min-height: 48px !important; padding: 3px !important; }
          .cal-time { display: none; }
          .cal-item { font-size: 9.5px !important; padding: 1px 2px !important; }
        }
      `}</style>

      <SessionModal open={creating} onClose={() => setCreating(false)} ctx={ctx} nextNumber={nextNumber}
        onSaved={() => load()} />
    </div>
  );
}

export default function SessionsPage() {
  return <CampaignShell>{ctx => <Sessions ctx={ctx} />}</CampaignShell>;
}
