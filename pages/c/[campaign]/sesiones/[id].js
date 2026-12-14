// Una sesión: fecha (o votación), resumen (el diario), páginas que salieron y
// las notas privadas del DM.

import Link from 'next/link';
import { useRouter } from 'next/router';
import { useEffect, useState } from 'react';
import CampaignShell from '../../../../components/CampaignShell';
import WikiContent from '../../../../components/WikiContent';
import { Button, ErrorText, Input, Label, Loading } from '../../../../components/ui';
import {
  PollSlots, SessionModal, StatusBadge, downloadIcs, endOf, fmtDay, fmtTime, relative, sessionLabel, useSessions,
} from '../../../../components/sessions/SessionBits';
import { api } from '../../../../lib/client';
import { wikiHref } from '../../../../lib/wiki';

const card = { background: 'var(--bg-card)', border: '1px solid var(--border-card)', borderRadius: '12px', padding: '16px 18px' };
const h2 = { color: 'var(--text-1)', fontSize: '15px', fontWeight: 700, margin: 0 };
const textarea = {
  width: '100%', minHeight: '260px', background: 'var(--bg-input)', border: '1px solid var(--border-input)', borderRadius: '8px',
  padding: '12px 14px', color: 'var(--text-2)', fontSize: '14.5px', fontFamily: 'inherit', lineHeight: 1.6, resize: 'vertical',
  outline: 'none', boxSizing: 'border-box',
};

function PagePicker({ ctx, value, onChange }) {
  const [q, setQ] = useState('');
  const matches = q.trim()
    ? ctx.pages.filter(p => !value.includes(p.slug) && (p.title + ' ' + p.slug).toLowerCase().includes(q.trim().toLowerCase())).slice(0, 8)
    : [];
  const titleOf = slug => ctx.pages.find(p => p.slug === slug)?.title || slug;
  return (
    <div>
      <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', marginBottom: value.length ? '8px' : 0 }}>
        {value.map(slug => (
          <span key={slug} style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '4px 6px 4px 10px', borderRadius: '99px', background: 'var(--bg-hover)', border: '1px solid var(--border-input)', color: 'var(--text-2)', fontSize: '13px' }}>
            {titleOf(slug)}
            <button type="button" onClick={() => onChange(value.filter(s => s !== slug))} aria-label={`Quitar ${titleOf(slug)}`} style={{ background: 'none', border: 'none', color: 'var(--text-5)', cursor: 'pointer', fontSize: '13px' }}>✕</button>
          </span>
        ))}
      </div>
      <Input value={q} onChange={e => setQ(e.target.value)} placeholder="Busca PNJs, lugares… que salieron" />
      {matches.length > 0 && (
        <div style={{ marginTop: '6px', display: 'flex', flexDirection: 'column', gap: '2px', maxHeight: '180px', overflowY: 'auto' }}>
          {matches.map(p => (
            <button key={p.slug} type="button" onClick={() => { onChange([...value, p.slug]); setQ(''); }} style={{
              textAlign: 'left', background: 'var(--bg-hover)', border: '1px solid var(--border)', borderRadius: '6px',
              padding: '7px 10px', color: 'var(--text-2)', fontSize: '13.5px', cursor: 'pointer', fontFamily: 'inherit',
            }}>{p.title}</button>
          ))}
        </div>
      )}
    </div>
  );
}

function SessionView({ ctx }) {
  const router = useRouter();
  const id = typeof router.query.id === 'string' ? router.query.id : '';
  const base = `/c/${encodeURIComponent(ctx.campaign.id)}`;
  const apiUrl = `/api/campaigns/${encodeURIComponent(ctx.campaign.id)}/sessions/${id}`;
  const { sessions, load, replace } = useSessions(ctx.campaign.id);
  const [editing, setEditing] = useState(false);
  const [writing, setWriting] = useState(false);
  const [draft, setDraft] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [saved, setSaved] = useState(false);

  const session = sessions?.find(s => s.id === id) || null;

  // ?resumen=1 abre directamente el editor del resumen.
  useEffect(() => {
    if (session && ctx.isDM && router.query.resumen === '1' && !writing) startWriting();
  }, [session?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!sessions) return <Loading />;
  if (!session) {
    return (
      <div style={{ padding: '48px', color: 'var(--text-4)', display: 'flex', flexDirection: 'column', gap: '12px' }}>
        Esta sesión no existe (o se ha borrado).
        <Link href={`${base}/sesiones`} style={{ color: 'var(--accent-2)' }}>← Volver a Sesiones</Link>
      </div>
    );
  }

  function startWriting() {
    setDraft({ summary: session.summary || '', dmNotes: session.dmNotes || '', pageSlugs: session.pageSlugs || [] });
    setWriting(true); setSaved(false);
  }

  const patch = async (body, { confirmText } = {}) => {
    if (confirmText && !confirm(confirmText)) return null;
    setBusy(true); setError(null);
    try {
      const d = await api(apiUrl, { method: 'PATCH', body });
      replace(d.session);
      return d.session;
    } catch (err) { setError(err.message); return null; } finally { setBusy(false); }
  };

  const saveWriting = async () => {
    const body = { summary: draft.summary, dmNotes: draft.dmNotes, pageSlugs: draft.pageSlugs };
    // Escribir el resumen de una sesión que ya pasó la da por jugada.
    if (session.status === 'scheduled' && new Date(session.scheduledAt).getTime() < Date.now()) body.status = 'done';
    const s = await patch(body);
    if (s) { setWriting(false); setSaved(true); }
  };

  const ordered = sessions.filter(s => s.status === 'done' && s.scheduledAt).sort((a, b) => new Date(a.scheduledAt) - new Date(b.scheduledAt));
  const idx = ordered.findIndex(s => s.id === session.id);
  const prev = idx > 0 ? ordered[idx - 1] : null;
  const next = idx >= 0 && idx < ordered.length - 1 ? ordered[idx + 1] : null;
  const past = session.scheduledAt && new Date(endOf(session)).getTime() < Date.now();
  const titleOf = slug => ctx.pages.find(p => p.slug === slug)?.title;
  const visiblePages = (session.pageSlugs || []).filter(titleOf);

  return (
    <div style={{ padding: 'clamp(16px, 4vw, 32px) clamp(14px, 4vw, 36px)', maxWidth: '860px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
      <Link href={`${base}/sesiones`} style={{ color: 'var(--text-5)', fontSize: '13px', textDecoration: 'none' }}>← Sesiones</Link>

      <div>
        <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap' }}>
          <h1 style={{ color: 'var(--text-1)', fontSize: 'clamp(22px, 4vw, 28px)', fontWeight: 700, margin: 0, fontFamily: 'var(--font-display, inherit)', flex: '1 1 260px' }}>
            {sessionLabel(session)}
          </h1>
          <StatusBadge status={session.status} />
        </div>
        {session.scheduledAt && session.status !== 'poll' && (
          <div style={{ color: 'var(--text-3)', fontSize: '15px', marginTop: '8px' }}>
            {fmtDay(session.scheduledAt, { year: past })} · {fmtTime(session.scheduledAt)}
            {session.status === 'scheduled' && <span style={{ color: 'var(--text-5)' }}> · {relative(session.scheduledAt)}</span>}
            {session.durationMin ? <span style={{ color: 'var(--text-5)' }}> · {Math.round(session.durationMin / 6) / 10} h</span> : null}
          </div>
        )}
        {session.location && <div style={{ color: 'var(--text-4)', fontSize: '14px', marginTop: '4px' }}>📍 {session.location}</div>}
      </div>

      <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
        {session.status === 'scheduled' && !past && <Button size="sm" onClick={() => downloadIcs(session, ctx.campaign.name)}>📆 Añadir a mi calendario</Button>}
        {ctx.isDM && (
          <>
            <Button size="sm" onClick={() => setEditing(true)}>✏️ Fecha y datos</Button>
            {!writing && <Button size="sm" onClick={startWriting}>📖 {session.summary ? 'Editar resumen' : 'Escribir resumen'}</Button>}
            {session.status === 'scheduled' && past && <Button size="sm" variant="primary" disabled={busy} onClick={() => patch({ status: 'done' })}>✓ Marcar como jugada</Button>}
            {['poll', 'scheduled'].includes(session.status) && (
              <Button size="sm" variant="ghost" disabled={busy} onClick={() => patch({ status: 'cancelled' }, { confirmText: '¿Cancelar la sesión? Se avisará a los jugadores.' })}>❌ Cancelar</Button>
            )}
            {session.status === 'cancelled' && (
              <Button size="sm" variant="ghost" disabled={busy} onClick={() => patch({ status: session.scheduledAt ? 'scheduled' : 'poll', notify: false })}>↩️ Recuperar</Button>
            )}
            <Button size="sm" variant="ghost" disabled={busy} onClick={async () => {
              if (!confirm(`¿Borrar ${sessionLabel(session)} con su resumen? No se puede deshacer.`)) return;
              await api(apiUrl, { method: 'DELETE' });
              router.push(`${base}/sesiones`);
            }}>🗑️ Borrar</Button>
          </>
        )}
      </div>
      <ErrorText>{error}</ErrorText>

      {session.status === 'poll' && (
        <div style={card}>
          <h2 style={{ ...h2, marginBottom: '10px' }}>🗳️ ¿Cuándo podéis?</h2>
          <PollSlots ctx={ctx} session={session} onChanged={replace} />
        </div>
      )}

      {writing ? (
        <div style={{ ...card, display: 'flex', flexDirection: 'column', gap: '14px' }}>
          <div>
            <Label hint="lo leen todos · admite [[enlaces]] de la wiki y <!-- notas DM -->">📖 Resumen de la sesión</Label>
            <textarea style={textarea} value={draft.summary} maxLength={50000} autoFocus onChange={e => setDraft({ ...draft, summary: e.target.value })}
              placeholder={'Qué pasó: a quién conocieron, qué descubrieron, cómo acabó…\n\nPuedes enlazar páginas con [[Nombre de la página]].'} />
          </div>
          <div>
            <Label hint="aparecen enlazadas en el diario">Páginas que salieron</Label>
            <PagePicker ctx={ctx} value={draft.pageSlugs} onChange={v => setDraft({ ...draft, pageSlugs: v })} />
          </div>
          <div>
            <Label hint="solo las ves tú">🔒 Notas del DM</Label>
            <textarea style={{ ...textarea, minHeight: '120px' }} value={draft.dmNotes} maxLength={50000} onChange={e => setDraft({ ...draft, dmNotes: e.target.value })}
              placeholder="Cabos sueltos, qué preparar para la siguiente, ideas…" />
          </div>
          <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end', flexWrap: 'wrap' }}>
            <Button onClick={() => setWriting(false)}>Cancelar</Button>
            <Button variant="primary" onClick={saveWriting} disabled={busy}>{busy ? 'Guardando…' : 'Guardar'}</Button>
          </div>
          {session.status !== 'done' && past && <div style={{ color: 'var(--text-6)', fontSize: '12px', textAlign: 'right' }}>Al guardar, la sesión se marca como jugada y se avisa a los jugadores.</div>}
        </div>
      ) : (
        <>
          {saved && <div style={{ color: '#86efac', fontSize: '13px' }}>✓ Guardado</div>}
          {session.summary ? (
            <div style={card}>
              <h2 style={{ ...h2, marginBottom: '6px' }}>📖 Lo que pasó</h2>
              <div className="wiki-content">
                <WikiContent content={session.summary} pages={ctx.pages} campaignId={ctx.campaign.id} role={ctx.me.role} />
              </div>
            </div>
          ) : session.status === 'done' && (
            <div style={{ ...card, color: 'var(--text-5)', fontSize: '14px', fontStyle: 'italic' }}>
              {ctx.isDM ? 'Aún no has escrito el resumen de esta sesión.' : 'El DM aún no ha escrito el resumen de esta sesión.'}
            </div>
          )}

          {visiblePages.length > 0 && (
            <div style={card}>
              <h2 style={{ ...h2, marginBottom: '10px' }}>Salieron en esta sesión</h2>
              <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                {visiblePages.map(slug => (
                  <Link key={slug} href={wikiHref(ctx.campaign.id, slug)} style={{
                    padding: '6px 12px', borderRadius: '99px', background: 'var(--bg-hover)', border: '1px solid var(--border-input)',
                    color: 'var(--text-2)', fontSize: '13px', textDecoration: 'none',
                  }}>📄 {titleOf(slug)}</Link>
                ))}
              </div>
            </div>
          )}

          {ctx.isDM && session.dmNotes && (
            <div style={{ ...card, borderColor: 'rgba(168,85,247,0.3)', background: 'rgba(168,85,247,0.06)' }}>
              <h2 style={{ ...h2, marginBottom: '8px' }}>🔒 Notas del DM</h2>
              <div style={{ color: 'var(--text-3)', fontSize: '14px', lineHeight: 1.6, whiteSpace: 'pre-wrap' }}>{session.dmNotes}</div>
            </div>
          )}
        </>
      )}

      {(prev || next) && (
        <div style={{ display: 'flex', gap: '10px', justifyContent: 'space-between', flexWrap: 'wrap', borderTop: '1px solid var(--border)', paddingTop: '14px' }}>
          {prev ? <Link href={`${base}/sesiones/${prev.id}`} style={{ color: 'var(--accent-2)', fontSize: '13.5px' }}>← {sessionLabel(prev)}</Link> : <span />}
          {next ? <Link href={`${base}/sesiones/${next.id}`} style={{ color: 'var(--accent-2)', fontSize: '13.5px' }}>{sessionLabel(next)} →</Link> : <span />}
        </div>
      )}

      <SessionModal open={editing} onClose={() => setEditing(false)} ctx={ctx} session={session} onSaved={() => load()} />
    </div>
  );
}

export default function SessionPage() {
  return <CampaignShell>{ctx => <SessionView ctx={ctx} />}</CampaignShell>;
}
