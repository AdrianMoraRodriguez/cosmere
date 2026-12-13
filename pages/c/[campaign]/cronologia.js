import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import CampaignShell from '../../../components/CampaignShell';
import ImagePicker from '../../../components/ImagePicker';
import RevealModal from '../../../components/RevealModal';
import WikiContent from '../../../components/WikiContent';
import { Button, ErrorText, Input, Label, Loading, Modal } from '../../../components/ui';
import { api } from '../../../lib/client';
import { wikiHref } from '../../../lib/wiki';

const textarea = {
  width: '100%', minHeight: '120px', background: 'var(--bg-input)', border: '1px solid var(--border-input)', borderRadius: '8px',
  padding: '10px 12px', color: 'var(--text-2)', fontSize: '14px', fontFamily: 'inherit', lineHeight: 1.55, resize: 'vertical',
  outline: 'none', boxSizing: 'border-box',
};
const chip = (active) => ({
  padding: '5px 11px', borderRadius: '99px', fontSize: '12.5px', cursor: 'pointer', whiteSpace: 'nowrap',
  background: active ? 'var(--accent)' : 'var(--bg-hover)', color: active ? 'var(--accent-contrast, #fff)' : 'var(--text-3)',
  border: `1px solid ${active ? 'var(--accent)' : 'var(--border-input)'}`, fontWeight: active ? 700 : 500,
});

function EventModal({ open, onClose, ctx, event, eras, onSaved }) {
  const isNew = !event?.id;
  const players = ctx.members.filter(m => m.role === 'player');
  const [f, setF] = useState(null);
  const [pageQuery, setPageQuery] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const apiBase = `/api/campaigns/${encodeURIComponent(ctx.campaign.id)}/timeline`;

  useEffect(() => {
    if (!open) return;
    setError(null); setPageQuery('');
    setF({
      title: event?.title || '', dateLabel: event?.dateLabel || '', sortKey: event?.sortKey ?? '',
      era: event?.era || '', tags: (event?.tags || []).join(', '), description: event?.description || '',
      pageSlugs: event?.pageSlugs || [], visibility: event?.visibility || 'all', allowedUsers: event?.allowedUsers || [],
    });
  }, [open, event]);

  if (!open || !f) return null;
  const set = patch => setF(x => ({ ...x, ...patch }));
  const pageMatches = pageQuery.trim()
    ? ctx.pages.filter(p => !f.pageSlugs.includes(p.slug) && (p.title + ' ' + p.slug).toLowerCase().includes(pageQuery.trim().toLowerCase())).slice(0, 8)
    : [];
  const titleOf = slug => ctx.pages.find(p => p.slug === slug)?.title || slug;

  const save = async () => {
    setBusy(true); setError(null);
    try {
      const body = { ...f, tags: f.tags.split(',').map(t => t.trim()).filter(Boolean) };
      let id = event?.id;
      if (isNew) id = (await api(apiBase, { method: 'POST', body })).id;
      else await api(`${apiBase}/${id}`, { method: 'PUT', body });
      await onSaved(id, isNew);
      if (!isNew) onClose();
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  };

  const remove = async () => {
    if (!confirm(`¿Borrar «${event.title}» de la línea temporal?`)) return;
    setBusy(true);
    try { await api(`${apiBase}/${event.id}`, { method: 'DELETE' }); await onSaved(null); onClose(); }
    catch (err) { setError(err.message); setBusy(false); }
  };

  const vis = [['all', 'Todos'], ['dm', 'Solo DM'], ['players', 'Jugadores concretos']];

  return (
    <Modal open={open} onClose={onClose} title={isNew ? 'Nuevo acontecimiento' : 'Editar acontecimiento'} width={620}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
        <div><Label>Título</Label><Input value={f.title} onChange={e => set({ title: e.target.value })} maxLength={120} autoFocus placeholder="Ej.: La Traición" /></div>
        <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: '10px' }}>
          <div><Label hint="como quieras escribirla">Fecha</Label><Input value={f.dateLabel} onChange={e => set({ dateLabel: e.target.value })} placeholder="Ej.: 1167, final del verano" /></div>
          <div><Label hint="número, decide el orden">Orden</Label><Input type="number" value={f.sortKey} onChange={e => set({ sortKey: e.target.value })} placeholder="1167" /></div>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
          <div>
            <Label>Era / época</Label>
            <Input value={f.era} onChange={e => set({ era: e.target.value })} list="eras-list" placeholder="Ej.: Era de la Soledad" />
            <datalist id="eras-list">{eras.map(e => <option key={e} value={e} />)}</datalist>
          </div>
          <div><Label hint="separadas por comas">Etiquetas</Label><Input value={f.tags} onChange={e => set({ tags: e.target.value })} placeholder="Guerra, Alezkar" /></div>
        </div>
        <div>
          <Label hint="admite markdown y [[enlaces]]">Descripción</Label>
          <textarea style={textarea} value={f.description} onChange={e => set({ description: e.target.value })} />
        </div>
        <div>
          <Label>Páginas relacionadas</Label>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginBottom: f.pageSlugs.length ? '8px' : 0 }}>
            {f.pageSlugs.map(slug => (
              <span key={slug} style={{ ...chip(false), cursor: 'default', display: 'inline-flex', gap: '6px', alignItems: 'center' }}>
                {titleOf(slug)}
                <button type="button" onClick={() => set({ pageSlugs: f.pageSlugs.filter(s => s !== slug) })} style={{ background: 'none', border: 'none', color: '#f87171', cursor: 'pointer', padding: 0 }}>✕</button>
              </span>
            ))}
          </div>
          <Input value={pageQuery} onChange={e => setPageQuery(e.target.value)} placeholder="Buscar página para enlazar…" />
          {pageMatches.length > 0 && (
            <div style={{ marginTop: '4px', border: '1px solid var(--border)', borderRadius: '8px', overflow: 'hidden' }}>
              {pageMatches.map(p => (
                <button key={p.slug} type="button" onClick={() => { set({ pageSlugs: [...f.pageSlugs, p.slug] }); setPageQuery(''); }}
                  style={{ display: 'block', width: '100%', textAlign: 'left', padding: '7px 10px', background: 'var(--bg-card)', border: 'none', borderBottom: '1px solid var(--border-card)', color: 'var(--text-2)', fontSize: '13px', cursor: 'pointer' }}>
                  {p.title} <span style={{ color: 'var(--text-6)', fontSize: '11.5px' }}>{p.slug}</span>
                </button>
              ))}
            </div>
          )}
        </div>
        <div>
          <Label>Quién lo ve</Label>
          <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
            {vis.map(([k, l]) => <button key={k} type="button" style={chip(f.visibility === k)} onClick={() => set({ visibility: k })}>{l}</button>)}
          </div>
          {f.visibility === 'players' && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginTop: '8px' }}>
              {players.map(m => {
                const on = f.allowedUsers.includes(m.username);
                return (
                  <button key={m.username} type="button" style={chip(on)}
                    onClick={() => set({ allowedUsers: on ? f.allowedUsers.filter(u => u !== m.username) : [...f.allowedUsers, m.username] })}>
                    {m.username}
                  </button>
                );
              })}
            </div>
          )}
          {f.visibility !== 'all' && (
            <div style={{ color: 'var(--text-6)', fontSize: '12px', marginTop: '6px' }}>Luego puedes revelarlo con un clic desde la línea temporal.</div>
          )}
        </div>
        {!isNew && (
          <div>
            <Label hint="opcional">Imagen</Label>
            <ImagePicker url={event.imageUrl} name={f.title} square size={64}
              uploadUrl={`${apiBase}/${event.id}/image`} onDone={() => onSaved(event.id, false, true)} label="Cambiar imagen" />
          </div>
        )}
        {isNew && <div style={{ color: 'var(--text-6)', fontSize: '12px' }}>Después de crearlo podrás añadirle una imagen.</div>}
        <ErrorText>{error}</ErrorText>
        <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
          <Button variant="primary" onClick={save} disabled={busy || !f.title.trim()}>{busy ? 'Guardando…' : isNew ? 'Crear' : 'Guardar'}</Button>
          <Button variant="ghost" onClick={onClose} disabled={busy}>Cancelar</Button>
          <span style={{ flex: 1 }} />
          {!isNew && <Button variant="danger" onClick={remove} disabled={busy}>Borrar</Button>}
        </div>
      </div>
    </Modal>
  );
}

function EventCard({ event, ctx, highlighted, onEdit, onReveal }) {
  const isDM = ctx.isDM;
  const hidden = event.visibility !== 'all';
  const linked = event.pageSlugs.map(s => ctx.pages.find(p => p.slug === s)).filter(Boolean);
  return (
    <div id={`evento-${event.id}`} style={{ position: 'relative', paddingLeft: '34px', paddingBottom: '26px', scrollMarginTop: '80px' }}>
      <span style={{
        position: 'absolute', left: '3px', top: '20px', width: '15px', height: '15px', borderRadius: '50%',
        background: hidden ? 'var(--bg-panel)' : 'var(--accent)', border: '3px solid var(--accent)',
        boxShadow: '0 0 0 4px color-mix(in srgb, var(--accent) 18%, transparent)',
      }} />
      <div style={{
        background: 'var(--bg-card)', border: `1px solid ${highlighted ? 'var(--accent)' : 'var(--border-card)'}`, borderRadius: '14px',
        overflow: 'hidden', display: 'flex', flexWrap: 'wrap', opacity: hidden && isDM ? 0.85 : 1,
        boxShadow: highlighted ? '0 0 0 3px color-mix(in srgb, var(--accent) 25%, transparent)' : 'none',
      }}>
        {event.imageUrl && (
          <img src={event.imageUrl} alt="" style={{ width: '220px', maxWidth: '100%', minHeight: '150px', objectFit: 'cover', flex: '0 0 auto' }} />
        )}
        <div style={{ padding: '16px 18px', flex: '1 1 300px', minWidth: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginBottom: '4px' }}>
            {event.dateLabel && <span style={{ color: 'var(--accent-2)', fontSize: '13px', fontWeight: 700, letterSpacing: '0.02em' }}>{event.dateLabel}</span>}
            {event.era && <span style={{ ...chip(false), cursor: 'default', padding: '2px 9px', fontSize: '11.5px' }}>{event.era}</span>}
            {isDM && hidden && (
              <span style={{ padding: '2px 9px', borderRadius: '99px', fontSize: '11.5px', background: 'rgba(168,85,247,0.12)', color: '#d8b4fe', border: '1px solid rgba(168,85,247,0.3)' }}>
                🔒 {event.visibility === 'dm' ? 'Solo DM' : `Privado · ${(event.allowedUsers || []).join(', ') || 'nadie'}`}
              </span>
            )}
            <span style={{ flex: 1 }} />
            {isDM && hidden && <Button size="sm" variant="primary" onClick={onReveal}>👁️ Revelar</Button>}
            {isDM && <Button size="sm" onClick={onEdit}>✏️</Button>}
          </div>
          <h2 style={{ color: 'var(--text-1)', fontFamily: 'var(--font-display)', fontSize: '21px', fontWeight: 700, margin: '0 0 8px', lineHeight: 1.25, overflowWrap: 'anywhere' }}>
            {event.title}
          </h2>
          {event.description && (
            <div style={{ fontSize: '14px' }}>
              <WikiContent content={event.description} pages={ctx.pages} campaignId={ctx.campaign.id} role={ctx.me.role} />
            </div>
          )}
          {(linked.length > 0 || event.tags.length > 0) && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginTop: '10px' }}>
              {linked.map(p => (
                <Link key={p.slug} href={wikiHref(ctx.campaign.id, p.slug)} style={{ ...chip(false), textDecoration: 'none', color: 'var(--accent-2)' }}>📄 {p.title}</Link>
              ))}
              {event.tags.map(t => <span key={t} style={{ color: 'var(--text-5)', fontSize: '12px', padding: '5px 2px' }}>#{t}</span>)}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function Timeline({ ctx }) {
  const [events, setEvents] = useState(null);
  const [error, setError] = useState(null);
  const [era, setEra] = useState('');
  const [tag, setTag] = useState('');
  const [editing, setEditing] = useState(null);     // null | {} (nuevo) | evento
  const [revealing, setRevealing] = useState(null);
  const [hash, setHash] = useState('');
  const apiBase = `/api/campaigns/${encodeURIComponent(ctx.campaign.id)}/timeline`;

  const load = () => api(apiBase).then(d => { setEvents(d.events); return d.events; }).catch(err => setError(err.message));
  useEffect(() => { load(); }, [ctx.campaign.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // Al llegar desde un aviso (#evento-…), se baja hasta él y se resalta.
  useEffect(() => {
    if (!events) return;
    const h = window.location.hash.replace('#', '');
    if (h) { setHash(h); setTimeout(() => document.getElementById(h)?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 200); }
  }, [events]);

  const eras = useMemo(() => [...new Set((events || []).map(e => e.era).filter(Boolean))], [events]);
  const tags = useMemo(() => [...new Set((events || []).flatMap(e => e.tags))].sort((a, b) => a.localeCompare(b, 'es')), [events]);

  if (error) return <div style={{ padding: '48px', color: 'var(--text-4)' }}>{error}</div>;
  if (!events) return <Loading />;

  const shown = events.filter(e => (!era || e.era === era) && (!tag || e.tags.includes(tag)));
  // Separadores de era cuando cambia.
  let lastEra = null;

  return (
    <div style={{ padding: '32px 36px 60px', maxWidth: '960px' }}>
      <div style={{ display: 'flex', alignItems: 'flex-end', gap: '16px', flexWrap: 'wrap', marginBottom: '18px' }}>
        <div style={{ flex: 1 }}>
          <h1 style={{ color: 'var(--text-1)', fontSize: '26px', fontWeight: 700, margin: 0 }}>Cronología</h1>
          <p style={{ color: 'var(--text-5)', fontSize: '14px', margin: '6px 0 0' }}>Los acontecimientos de {ctx.campaign.name}, en orden.</p>
        </div>
        {ctx.isDM && <Button variant="primary" onClick={() => setEditing({})}>＋ Nuevo acontecimiento</Button>}
      </div>

      {(eras.length > 1 || tags.length > 0) && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginBottom: '22px' }}>
          {eras.length > 1 && (
            <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
              <button type="button" style={chip(!era)} onClick={() => setEra('')}>Todas las eras</button>
              {eras.map(e => <button key={e} type="button" style={chip(era === e)} onClick={() => setEra(era === e ? '' : e)}>{e}</button>)}
            </div>
          )}
          {tags.length > 0 && (
            <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
              {tags.map(t => <button key={t} type="button" style={{ ...chip(tag === t), padding: '3px 10px', fontSize: '12px' }} onClick={() => setTag(tag === t ? '' : t)}>#{t}</button>)}
            </div>
          )}
        </div>
      )}

      {events.length === 0 && (
        <div style={{ padding: '60px 20px', textAlign: 'center', color: 'var(--text-5)', border: '1px dashed var(--border)', borderRadius: '14px' }}>
          <div style={{ fontSize: '40px', marginBottom: '10px' }}>⏳</div>
          {ctx.isDM ? <>Aún no hay acontecimientos. Crea el primero con <strong>＋ Nuevo acontecimiento</strong>.</> : 'El DM todavía no ha añadido acontecimientos.'}
        </div>
      )}
      {events.length > 0 && shown.length === 0 && <div style={{ color: 'var(--text-5)', fontSize: '14px' }}>Nada con ese filtro.</div>}

      <div style={{ position: 'relative' }}>
        {shown.length > 0 && <span style={{ position: 'absolute', left: '9px', top: '24px', bottom: '24px', width: '2px', background: 'linear-gradient(var(--accent), color-mix(in srgb, var(--accent) 10%, transparent))' }} />}
        {shown.map(e => {
          const eraHeader = !era && e.era && e.era !== lastEra;
          lastEra = e.era || lastEra;
          return (
            <div key={e.id}>
              {eraHeader && (
                <div style={{ paddingLeft: '34px', margin: '6px 0 14px', color: 'var(--text-4)', fontFamily: 'var(--font-display)', fontSize: '13px', fontWeight: 700, letterSpacing: '0.12em', textTransform: 'uppercase' }}>
                  {e.era}
                </div>
              )}
              <EventCard event={e} ctx={ctx} highlighted={hash === `evento-${e.id}`} onEdit={() => setEditing(e)} onReveal={() => setRevealing(e)} />
            </div>
          );
        })}
      </div>

      <EventModal
        open={editing !== null} onClose={() => setEditing(null)} ctx={ctx} event={editing} eras={eras}
        onSaved={async (id, isNew, keepOpen) => {
          const list = await load();
          // Al crear, se queda abierto en modo edición para poder añadir imagen.
          if (isNew || keepOpen) setEditing(list?.find(x => x.id === id) || null);
        }}
      />
      {revealing && (
        <RevealModal open onClose={() => setRevealing(null)} ctx={ctx} kind="event" target={revealing.id} title={revealing.title}
          visibility={revealing.visibility} allowedUsers={revealing.allowedUsers || []} onDone={() => load()} />
      )}
    </div>
  );
}

export default function TimelinePage() {
  return <CampaignShell>{ctx => <Timeline ctx={ctx} />}</CampaignShell>;
}
