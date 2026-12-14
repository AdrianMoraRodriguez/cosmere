// Arriba de la wiki: la próxima sesión, si te falta votar fecha y «lo que pasó
// la última vez» (se puede cerrar hasta que haya un resumen nuevo).

import Link from 'next/link';
import { useEffect, useState } from 'react';
import WikiContent from '../WikiContent';
import { excerpt, fmtDay, fmtTime, nextSession, relative, sessionLabel, useSessions } from './SessionBits';

const KEY = 'arcanum:recap-hidden:';

export default function SessionsBanner({ ctx }) {
  const { sessions } = useSessions(ctx.campaign.id);
  const [hidden, setHidden] = useState(null);
  const [open, setOpen] = useState(false);
  const base = `/c/${encodeURIComponent(ctx.campaign.id)}`;
  useEffect(() => { try { setHidden(localStorage.getItem(KEY + ctx.campaign.id) || ''); } catch { setHidden(''); } }, [ctx.campaign.id]);
  if (!sessions?.length) return null;

  const me = ctx.me.username;
  const next = nextSession(sessions);
  const toVote = ctx.isDM ? [] : sessions.filter(s => s.status === 'poll' && s.slots?.length && !s.slots.some(sl => sl.votes?.[me]));
  const last = sessions
    .filter(s => s.status === 'done' && s.summary)
    .sort((a, b) => new Date(b.scheduledAt || b.updatedAt) - new Date(a.scheduledAt || a.updatedAt))[0];
  const recapKey = last ? `${last.id}:${last.updatedAt}` : null;
  const showRecap = last && hidden !== null && hidden !== recapKey;
  if (!next && !toVote.length && !showRecap) return null;

  const pill = {
    display: 'flex', alignItems: 'center', gap: '12px', padding: '12px 16px', borderRadius: '12px', textDecoration: 'none',
    background: 'var(--bg-card)', border: '1px solid var(--border-card)', flexWrap: 'wrap',
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginBottom: '24px' }}>
      {toVote.map(s => (
        <Link key={s.id} href={`${base}/sesiones/${s.id}`} style={{ ...pill, borderColor: 'rgba(59,130,246,0.45)', background: 'rgba(59,130,246,0.08)' }}>
          <span style={{ fontSize: '22px' }}>🗳️</span>
          <span style={{ flex: '1 1 200px', minWidth: 0 }}>
            <span style={{ display: 'block', color: 'var(--text-1)', fontWeight: 700, fontSize: '14.5px' }}>¿Cuándo puedes? · {sessionLabel(s)}</span>
            <span style={{ display: 'block', color: 'var(--text-4)', fontSize: '13px' }}>Te falta votar {s.slots.length === 1 ? 'la fecha propuesta' : `entre ${s.slots.length} fechas`}</span>
          </span>
          <span style={{ color: '#93c5fd', fontWeight: 700, fontSize: '13.5px' }}>Votar →</span>
        </Link>
      ))}

      {next && (
        <Link href={`${base}/sesiones/${next.id}`} style={{ ...pill, borderColor: 'var(--accent-dim, var(--border-card))' }}>
          <span style={{ fontSize: '22px' }}>📅</span>
          <span style={{ flex: '1 1 200px', minWidth: 0 }}>
            <span style={{ display: 'block', color: 'var(--accent-2)', fontSize: '11px', fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase' }}>
              {new Date(next.scheduledAt).getTime() <= Date.now() ? 'Jugando ahora' : `Próxima sesión · ${relative(next.scheduledAt)}`}
            </span>
            <span style={{ display: 'block', color: 'var(--text-1)', fontWeight: 700, fontSize: '15px', marginTop: '2px' }}>
              {fmtDay(next.scheduledAt)} · {fmtTime(next.scheduledAt)}
            </span>
            <span style={{ display: 'block', color: 'var(--text-4)', fontSize: '13px' }}>{sessionLabel(next)}{next.location ? ` · 📍 ${next.location}` : ''}</span>
          </span>
        </Link>
      )}

      {showRecap && (
        <div style={{ ...pill, display: 'block', padding: '14px 16px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <span style={{ fontSize: '20px' }}>📖</span>
            <span style={{ flex: 1, minWidth: 0 }}>
              <span style={{ display: 'block', color: 'var(--text-1)', fontWeight: 700, fontSize: '14.5px' }}>Lo que pasó la última vez</span>
              <span style={{ display: 'block', color: 'var(--text-5)', fontSize: '12.5px' }}>{sessionLabel(last)}</span>
            </span>
            <button type="button" aria-label="Ocultar resumen" title="Ocultar hasta el próximo resumen" onClick={() => {
              try { localStorage.setItem(KEY + ctx.campaign.id, recapKey); } catch { /* nada */ }
              setHidden(recapKey);
            }} style={{ background: 'none', border: 'none', color: 'var(--text-5)', fontSize: '16px', cursor: 'pointer', width: 32, height: 32 }}>✕</button>
          </div>
          {open ? (
            <div className="wiki-content" style={{ marginTop: '8px', maxHeight: '420px', overflowY: 'auto' }}>
              <WikiContent content={last.summary} pages={ctx.pages} campaignId={ctx.campaign.id} role={ctx.me.role} />
            </div>
          ) : (
            <div style={{ color: 'var(--text-3)', fontSize: '13.5px', lineHeight: 1.6, marginTop: '8px' }}>{excerpt(last.summary, 320)}</div>
          )}
          <div style={{ display: 'flex', gap: '14px', marginTop: '8px', flexWrap: 'wrap' }}>
            <button type="button" onClick={() => setOpen(o => !o)} style={{ background: 'none', border: 'none', padding: 0, color: 'var(--accent-2)', fontSize: '13px', cursor: 'pointer', fontFamily: 'inherit' }}>
              {open ? 'Ver menos' : 'Leer entero'}
            </button>
            <Link href={`${base}/sesiones/${last.id}`} style={{ color: 'var(--accent-2)', fontSize: '13px' }}>Abrir la sesión →</Link>
          </div>
        </div>
      )}
    </div>
  );
}
