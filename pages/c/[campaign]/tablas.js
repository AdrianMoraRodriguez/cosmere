import { useRouter } from 'next/router';
import { useEffect, useMemo, useRef, useState } from 'react';
import CampaignShell from '../../../components/CampaignShell';
import { Badge, Button, Card, ErrorText, Input, Label, Loading, Modal, copyToClipboard } from '../../../components/ui';
import { api } from '../../../lib/client';
import { entriesToText, parseEntries, rollTable } from '../../../lib/randomTables';
import { BUILTIN_NPC, NPC_FIELDS, npcPage } from '../../../lib/npcData';
import { campaignBase } from '../../../lib/wiki';

const textarea = {
  width: '100%', minHeight: '220px', background: 'var(--bg-input)', border: '1px solid var(--border-input)', borderRadius: '8px',
  padding: '10px 12px', color: 'var(--text-2)', fontSize: '13.5px', fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
  lineHeight: 1.6, resize: 'vertical', outline: 'none', boxSizing: 'border-box',
};
const tab = active => ({
  padding: '8px 14px', borderRadius: '8px', cursor: 'pointer', fontSize: '13.5px', fontWeight: active ? 700 : 500,
  background: active ? 'var(--bg-active)' : 'transparent', color: active ? 'var(--text-1)' : 'var(--text-4)',
  border: `1px solid ${active ? 'var(--accent)' : 'transparent'}`,
});

function TableModal({ open, onClose, ctx, table, onSaved }) {
  const isNew = !table?.id;
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [visibility, setVisibility] = useState('dm');
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const apiBase = `/api/campaigns/${encodeURIComponent(ctx.campaign.id)}/tables`;

  useEffect(() => {
    if (!open) return;
    setName(table?.name || ''); setDescription(table?.description || '');
    setVisibility(table?.visibility || 'dm'); setText(entriesToText(table?.entries || [])); setError(null);
  }, [open, table]);

  const entries = useMemo(() => parseEntries(text), [text]);
  const total = entries.reduce((s, e) => s + e.weight, 0);

  const save = async () => {
    setBusy(true); setError(null);
    try {
      const body = { name, description, visibility, entries };
      if (isNew) await api(apiBase, { method: 'POST', body });
      else await api(`${apiBase}/${table.id}`, { method: 'PUT', body });
      await onSaved(); onClose();
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  };
  const remove = async () => {
    if (!confirm(`¿Borrar la tabla «${table.name}»?`)) return;
    setBusy(true);
    try { await api(`${apiBase}/${table.id}`, { method: 'DELETE' }); await onSaved(); onClose(); }
    catch (err) { setError(err.message); setBusy(false); }
  };

  return (
    <Modal open={open} onClose={onClose} title={isNew ? 'Nueva tabla' : 'Editar tabla'} width={620}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', alignItems: 'flex-end' }}>
          <div style={{ flex: '1 1 220px', minWidth: 0 }}><Label hint="otras tablas la usan con {Nombre}">Nombre</Label><Input value={name} onChange={e => setName(e.target.value)} maxLength={60} autoFocus placeholder="Ej.: Encuentros en el camino" /></div>
          <div style={{ display: 'flex', gap: '4px' }}>
            <button type="button" style={tab(visibility === 'dm')} onClick={() => setVisibility('dm')}>🔒 Solo DM</button>
            <button type="button" style={tab(visibility === 'all')} onClick={() => setVisibility('all')}>👥 Todos</button>
          </div>
        </div>
        <div><Label hint="opcional">Descripción</Label><Input value={description} onChange={e => setDescription(e.target.value)} maxLength={500} /></div>
        <div>
          <Label hint={`${entries.length} entradas`}>Entradas, una por línea</Label>
          <textarea style={textarea} value={text} onChange={e => setText(e.target.value)}
            placeholder={'Un mercader perdido\n3 | Nada, el camino está tranquilo\n1-4 | {1d4} lobos hambrientos\nUn viajero llamado {Nombres}'} />
          <div style={{ color: 'var(--text-6)', fontSize: '12px', lineHeight: 1.6, marginTop: '6px' }}>
            <code>3 | texto</code> sale 3 veces más a menudo · <code>1-4 | texto</code> rango de dado (como en los libros) ·
            {' '}<code>{'{1d6+2}'}</code> tira dados · <code>{'{Otra tabla}'}</code> tira en otra tabla de la campaña
          </div>
        </div>
        {entries.length > 0 && entries.length <= 30 && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px' }}>
            {entries.map((e, i) => (
              <span key={i} title={e.text} style={{ fontSize: '11px', color: 'var(--text-5)', padding: '2px 7px', borderRadius: '99px', background: 'var(--bg-hover)', maxWidth: '180px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {Math.round((e.weight / total) * 100)}% · {e.text}
              </span>
            ))}
          </div>
        )}
        <ErrorText>{error}</ErrorText>
        <div style={{ display: 'flex', gap: '10px' }}>
          <Button variant="primary" onClick={save} disabled={busy || !name.trim() || !entries.length}>{busy ? 'Guardando…' : 'Guardar'}</Button>
          <Button variant="ghost" onClick={onClose} disabled={busy}>Cancelar</Button>
          <span style={{ flex: 1 }} />
          {!isNew && <Button variant="danger" onClick={remove} disabled={busy}>Borrar</Button>}
        </div>
      </div>
    </Modal>
  );
}

function TablesTab({ ctx, tables, reload }) {
  const [history, setHistory] = useState([]);
  const [editing, setEditing] = useState(null);
  const [filter, setFilter] = useState('');

  const roll = t => {
    const result = rollTable(t, tables);
    setHistory(h => [{ id: Date.now() + Math.random(), table: t.name, result }, ...h].slice(0, 30));
  };
  const shown = tables.filter(t => !filter.trim() || t.name.toLowerCase().includes(filter.trim().toLowerCase()));

  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.2fr) minmax(0, 1fr)', gap: '20px' }} className="tables-grid">
      <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', minWidth: 0 }}>
        <div style={{ display: 'flex', gap: '10px' }}>
          <Input value={filter} onChange={e => setFilter(e.target.value)} placeholder="Buscar tabla…" style={{ padding: '7px 10px', fontSize: '13px' }} />
          {ctx.isDM && <Button variant="primary" onClick={() => setEditing({})} style={{ flexShrink: 0 }}>＋ Nueva tabla</Button>}
        </div>
        {tables.length === 0 && (
          <div style={{ padding: '40px 20px', textAlign: 'center', color: 'var(--text-5)', border: '1px dashed var(--border)', borderRadius: '12px' }}>
            <div style={{ fontSize: '36px', marginBottom: '8px' }}>🎲</div>
            {ctx.isDM ? <>Crea tu primera tabla: encuentros, nombres, botín, rumores, clima…</> : 'El DM no ha compartido ninguna tabla todavía.'}
          </div>
        )}
        {shown.map(t => (
          <div key={t.id} style={{ display: 'flex', alignItems: 'center', gap: '12px', padding: '12px 14px', borderRadius: '12px', background: 'var(--bg-card)', border: '1px solid var(--border-card)' }}>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                <span style={{ color: 'var(--text-1)', fontSize: '15px', fontWeight: 700 }}>{t.name}</span>
                {ctx.isDM && <Badge tone={t.visibility === 'all' ? 'player' : 'dm'}>{t.visibility === 'all' ? '👥 Todos' : '🔒 Solo DM'}</Badge>}
              </div>
              <div style={{ color: 'var(--text-5)', fontSize: '12.5px', marginTop: '2px' }}>
                {t.description || `${t.entries.length} entradas`}
              </div>
            </div>
            {ctx.isDM && <Button size="sm" onClick={() => setEditing(t)}>✏️</Button>}
            <Button size="sm" variant="primary" onClick={() => roll(t)}>🎲 Tirar</Button>
          </div>
        ))}
      </div>

      <Card style={{ alignSelf: 'start', position: 'sticky', top: '16px' }}>
        <div style={{ display: 'flex', alignItems: 'center', marginBottom: '10px' }}>
          <h2 style={{ color: 'var(--text-1)', fontSize: '15px', fontWeight: 700, margin: 0, flex: 1 }}>Resultados</h2>
          {history.length > 0 && <button type="button" onClick={() => setHistory([])} style={{ background: 'none', border: 'none', color: 'var(--text-5)', fontSize: '12px', cursor: 'pointer' }}>Limpiar</button>}
        </div>
        {history.length === 0 && <div style={{ color: 'var(--text-6)', fontSize: '13px' }}>Pulsa 🎲 Tirar en una tabla.</div>}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', maxHeight: '60vh', overflowY: 'auto' }}>
          {history.map((h, i) => (
            <div key={h.id} style={{ padding: '10px 12px', borderRadius: '10px', background: i === 0 ? 'var(--bg-active)' : 'var(--bg-input)', border: `1px solid ${i === 0 ? 'var(--accent)' : 'var(--border-card)'}` }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <span style={{ color: 'var(--text-5)', fontSize: '11.5px', flex: 1 }}>{h.table}</span>
                <button type="button" title="Copiar" onClick={() => copyToClipboard(h.result)} style={{ background: 'none', border: 'none', color: 'var(--text-5)', cursor: 'pointer', fontSize: '12px' }}>📋</button>
              </div>
              <div style={{ color: 'var(--text-1)', fontSize: i === 0 ? '16px' : '14px', fontWeight: i === 0 ? 700 : 500, marginTop: '2px', lineHeight: 1.4 }}>{h.result}</div>
            </div>
          ))}
        </div>
      </Card>

      <TableModal open={editing !== null} onClose={() => setEditing(null)} ctx={ctx} table={editing} onSaved={reload} />
    </div>
  );
}

// Campo de texto que crece con su contenido (los rasgos largos se ven enteros).
function AutoText({ value, onChange }) {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight}px`;
  }, [value]);
  return (
    <textarea ref={ref} rows={1} value={value} onChange={e => onChange(e.target.value.replace(/\n/g, ' '))}
      style={{ flex: 1, minWidth: 0, background: 'transparent', border: 'none', outline: 'none', color: 'var(--text-1)', fontSize: '14px', fontFamily: 'inherit', resize: 'none', lineHeight: 1.4, padding: '6px 0', overflow: 'hidden' }} />
  );
}

function NpcTab({ ctx, tables, onCreateTable }) {
  const router = useRouter();
  const [sources, setSources] = useState(() => {
    try { return JSON.parse(localStorage.getItem(`arcanum-npc-sources:${ctx.campaign.id}`) || '{}'); } catch { return {}; }
  });
  const [locked, setLocked] = useState({});
  const [npc, setNpc] = useState({});
  const [copied, setCopied] = useState(false);
  // En el móvil, las fuentes empiezan plegadas (el PNJ es lo importante).
  const [sourcesOpen] = useState(() => typeof window === 'undefined' || !window.matchMedia('(max-width: 860px)').matches);

  // ctx: el PNJ tal como va (el nombre decide el género de los demás rasgos).
  const rollField = (id, ctx) => {
    const src = sources[id];
    const table = src && tables.find(t => t.id === src);
    return table ? rollTable(table, tables) : BUILTIN_NPC[id](ctx);
  };
  // El nombre primero, y los demás rasgos concuerdan con él.
  const generate = () => setNpc(n => {
    const out = {};
    for (const f of NPC_FIELDS) out[f.id] = locked[f.id] && n[f.id] ? n[f.id] : rollField(f.id, out);
    return out;
  });
  useEffect(() => { generate(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const setSource = (id, value) => {
    const next = { ...sources, [id]: value || undefined };
    setSources(next);
    try { localStorage.setItem(`arcanum-npc-sources:${ctx.campaign.id}`, JSON.stringify(next)); } catch {}
  };

  const asText = () => NPC_FIELDS.map(f => `${f.label}: ${npc[f.id] || ''}`).join('\n');
  const createPage = () => {
    try {
      sessionStorage.setItem('arcanum-draft', JSON.stringify({ title: npc.nombre || 'Nuevo PNJ', content: npcPage(npc) }));
    } catch {}
    router.push(`${campaignBase(ctx.campaign.id)}/nueva?borrador=1`);
  };

  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 300px)', gap: '20px' }} className="tables-grid">
      <Card>
        <div className="npc-head" style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '16px', flexWrap: 'wrap' }}>
          <h2 style={{ color: 'var(--text-1)', fontFamily: 'var(--font-display)', fontSize: '24px', fontWeight: 700, margin: 0, flex: 1, minWidth: '200px', overflowWrap: 'anywhere' }}>{npc.nombre || '…'}</h2>
          <Button variant="primary" onClick={generate}>🎲 Generar otro</Button>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          {NPC_FIELDS.map(f => (
            <div key={f.id} className="npc-row" style={{ display: 'flex', alignItems: 'center', gap: '6px 10px', padding: '8px 10px', borderRadius: '9px', background: locked[f.id] ? 'var(--bg-active)' : 'var(--bg-input)', border: `1px solid ${locked[f.id] ? 'var(--accent)' : 'var(--border-card)'}` }}>
              <span className="npc-label" style={{ width: '120px', flexShrink: 0, color: 'var(--text-5)', fontSize: '12.5px', fontWeight: 600 }}>{f.label}</span>
              <AutoText value={npc[f.id] || ''} onChange={v => setNpc(n => ({ ...n, [f.id]: v }))} />
              <button type="button" title="Volver a tirar solo esto" onClick={() => setNpc(n => ({ ...n, [f.id]: rollField(f.id, n) }))} style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: '16px', width: 36, height: 36, flexShrink: 0, borderRadius: '8px' }}>🎲</button>
              <button type="button" title={locked[f.id] ? 'Desbloquear' : 'Fijar (no cambia al generar otro)'} onClick={() => setLocked(l => ({ ...l, [f.id]: !l[f.id] }))} style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: '16px', width: 36, height: 36, flexShrink: 0, borderRadius: '8px', opacity: locked[f.id] ? 1 : 0.45 }}>{locked[f.id] ? '🔒' : '🔓'}</button>
            </div>
          ))}
        </div>
        <div style={{ display: 'flex', gap: '10px', marginTop: '16px', flexWrap: 'wrap' }}>
          <Button onClick={createPage}>📄 Crear página con este PNJ</Button>
          <Button variant="ghost" onClick={() => { copyToClipboard(asText()); setCopied(true); setTimeout(() => setCopied(false), 1500); }}>{copied ? '✓ Copiado' : '📋 Copiar'}</Button>
        </div>
      </Card>
      <Card style={{ alignSelf: 'start' }}>
        <details open={sourcesOpen}>
        <summary style={{ color: 'var(--text-1)', fontSize: '14px', fontWeight: 700, margin: '0 0 6px', cursor: 'pointer' }}>Usar mis tablas</summary>
        {tables.length === 0 ? (
          <div style={{ color: 'var(--text-5)', fontSize: '13px', lineHeight: 1.55 }}>
            <p style={{ margin: '0 0 10px' }}>
              Ahora los PNJ salen de listas genéricas de fantasía. Si creas tus propias tablas (por ejemplo «Nombres alezi» o
              «Oficios de Kharbranth»), aquí podrás elegir que cada rasgo salga de ellas.
            </p>
            {onCreateTable && <Button size="sm" onClick={onCreateTable}>🎲 Crear una tabla</Button>}
          </div>
        ) : (
          <>
            <p style={{ color: 'var(--text-5)', fontSize: '12.5px', margin: '0 0 12px', lineHeight: 1.5 }}>
              Cada rasgo sale de una lista genérica de fantasía. Elige una de tus tablas para que salga de tu mundo
              (por ejemplo, tus nombres en «Nombre»). Se recuerda para la próxima vez.
            </p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {NPC_FIELDS.map(f => (
                <label key={f.id} style={{ display: 'flex', flexDirection: 'column', gap: '3px', color: 'var(--text-4)', fontSize: '12px' }}>
                  {f.label}
                  <select value={sources[f.id] || ''} onChange={e => setSource(f.id, e.target.value)}
                    style={{ background: 'var(--bg-input)', border: `1px solid ${sources[f.id] ? 'var(--accent)' : 'var(--border-input)'}`, borderRadius: '7px', padding: '7px 8px', color: 'var(--text-2)', fontSize: '14px' }}>
                    <option value="">Lista genérica</option>
                    {tables.map(t => <option key={t.id} value={t.id}>🎲 {t.name}</option>)}
                  </select>
                </label>
              ))}
            </div>
          </>
        )}
        </details>
      </Card>
    </div>
  );
}

function Tables({ ctx }) {
  const [tables, setTables] = useState(null);
  const [error, setError] = useState(null);
  const [view, setView] = useState('tablas');
  const load = () => api(`/api/campaigns/${encodeURIComponent(ctx.campaign.id)}/tables`).then(d => setTables(d.tables)).catch(err => setError(err.message));
  useEffect(() => { load(); }, [ctx.campaign.id]); // eslint-disable-line react-hooks/exhaustive-deps

  if (error) return <div style={{ padding: '48px', color: 'var(--text-4)' }}>{error}</div>;
  if (!tables) return <Loading />;
  return (
    <div style={{ padding: 'clamp(18px, 4vw, 32px) clamp(14px, 4vw, 36px) 60px', maxWidth: '1150px' }}>
      <style>{`
        @media (max-width: 860px) {
          .tables-grid { grid-template-columns: minmax(0, 1fr) !important; }
          .npc-row { flex-wrap: wrap; row-gap: 2px !important; }
          .npc-row .npc-label { width: 100% !important; }
          .npc-row textarea { font-size: 16px !important; }
          .npc-head h2 { min-width: 0 !important; flex-basis: 100% !important; }
          .npc-head button { flex: 1 1 100%; padding: 12px !important; }
        }
      `}</style>
      <h1 style={{ color: 'var(--text-1)', fontSize: '26px', fontWeight: 700, margin: '0 0 6px' }}>{ctx.isDM ? 'Herramientas del DM' : 'Tablas aleatorias'}</h1>
      <p style={{ color: 'var(--text-5)', fontSize: '14px', margin: '0 0 18px' }}>
        {ctx.isDM ? 'Tablas para tirar en mitad de la partida y un generador de PNJ al vuelo.' : 'Las tablas que el DM ha compartido con la mesa.'}
      </p>
      {ctx.isDM && (
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px', marginBottom: '18px', maxWidth: '460px' }}>
          <button type="button" style={tab(view === 'tablas')} onClick={() => setView('tablas')}>🎲 Tablas aleatorias</button>
          <button type="button" style={tab(view === 'pnj')} onClick={() => setView('pnj')}>🧑 Generador de PNJ</button>
        </div>
      )}
      {view === 'pnj' && ctx.isDM
        ? <NpcTab ctx={ctx} tables={tables} onCreateTable={() => setView('tablas')} />
        : <TablesTab ctx={ctx} tables={tables} reload={load} />}
    </div>
  );
}

export default function TablesPage() {
  return <CampaignShell>{ctx => <Tables ctx={ctx} />}</CampaignShell>;
}

