// Ajustes → Plantilla de fichas: el DM elige un preset y lo adapta
// (secciones, campos, tipos, quién puede cambiarlos…).

import { useState } from 'react';
import { Button, Card, ErrorText, Select } from '../ui';
import { api } from '../../lib/client';
import { COLUMN_TYPES, FIELD_TYPES, SHEET_PRESETS, allFields, makeFieldId } from '../../lib/sheetTemplates';

const box = { background: 'var(--bg-input)', border: '1px solid var(--border-input)', borderRadius: '7px', padding: '6px 9px', color: 'var(--text-1)', fontSize: '13px', outline: 'none', fontFamily: 'inherit', boxSizing: 'border-box' };
const iconBtn = { background: 'none', border: '1px solid var(--border)', borderRadius: '6px', color: 'var(--text-4)', cursor: 'pointer', fontSize: '12px', padding: '3px 7px', lineHeight: 1.2 };
const flag = { display: 'flex', alignItems: 'center', gap: '4px', color: 'var(--text-4)', fontSize: '11.5px', cursor: 'pointer', whiteSpace: 'nowrap' };

const move = (list, i, d) => {
  const j = i + d;
  if (j < 0 || j >= list.length) return list;
  const copy = [...list];
  [copy[i], copy[j]] = [copy[j], copy[i]];
  return copy;
};

function OptionsInput({ value, onChange }) {
  const [text, setText] = useState((value || []).join(', '));
  return (
    <input style={{ ...box, width: '100%' }} value={text} placeholder="Opciones separadas por comas"
      onChange={e => setText(e.target.value)}
      onBlur={() => onChange(text.split(',').map(s => s.trim()).filter(Boolean))} />
  );
}

function TableSettings({ field, onChange }) {
  const cols = field.columns || [];
  const setCols = c => onChange({ ...field, columns: c });
  const firstCol = cols[0]?.id;
  const [rowsText, setRowsText] = useState((field.defaultRows || []).map(r => r[firstCol] ?? '').join('\n'));

  const applyRows = () => {
    const names = rowsText.split('\n').map(s => s.trim()).filter(Boolean);
    const old = field.defaultRows || [];
    const rows = names.map(n => old.find(r => String(r[firstCol]) === n) || { [firstCol]: n });
    onChange({ ...field, defaultRows: rows.length ? rows : undefined });
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
      <div style={{ color: 'var(--text-5)', fontSize: '11.5px', fontWeight: 700 }}>Columnas</div>
      {cols.map((c, ci) => (
        <div key={ci} style={{ display: 'flex', gap: '6px', alignItems: 'center', flexWrap: 'wrap' }}>
          <input style={{ ...box, flex: '1 1 140px' }} value={c.label} onChange={e => setCols(cols.map((x, i) => (i === ci ? { ...x, label: e.target.value } : x)))} />
          <select style={{ ...box }} value={c.type} onChange={e => setCols(cols.map((x, i) => (i === ci ? { ...x, type: e.target.value } : x)))}>
            {Object.entries(COLUMN_TYPES).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
          {field.layout === 'cards' && ci > 0 && (
            <label style={{ ...flag, fontSize: '12px' }} title="Se ve sin abrir la tarjeta">
              <input type="checkbox" checked={Boolean(c.head)} onChange={e => setCols(cols.map((x, i) => (i === ci ? { ...x, head: e.target.checked || undefined } : x)))} />
              En la cabecera
            </label>
          )}
          {c.type === 'select' && (
            <div style={{ flex: '1 1 160px' }}>
              <OptionsInput value={c.options} onChange={o => setCols(cols.map((x, i) => (i === ci ? { ...x, options: o } : x)))} />
            </div>
          )}
          <button type="button" style={iconBtn} onClick={() => setCols(move(cols, ci, -1))} title="Subir">↑</button>
          <button type="button" style={iconBtn} onClick={() => setCols(move(cols, ci, 1))} title="Bajar">↓</button>
          <button type="button" style={{ ...iconBtn, color: '#f87171' }} disabled={cols.length <= 1} onClick={() => setCols(cols.filter((_, i) => i !== ci))} title="Quitar columna">✕</button>
        </div>
      ))}
      <div>
        <button type="button" style={iconBtn} onClick={() => {
          const taken = new Set(cols.map(c => c.id));
          setCols([...cols, { id: makeFieldId('columna', taken), label: 'Columna', type: 'text' }]);
        }} disabled={cols.length >= 16}>＋ Columna</button>
      </div>
      <label style={flag}>
        <input type="checkbox" checked={field.layout === 'cards'} onChange={e => onChange({ ...field, layout: e.target.checked ? 'cards' : undefined })} />
        Cada fila como una tarjeta desplegable (conjuros, rasgos…): la primera columna es el título
      </label>
      <label style={flag}>
        <input type="checkbox" checked={Boolean(field.fixedRows)} onChange={e => onChange({ ...field, fixedRows: e.target.checked || undefined })} />
        Filas fijas (no se pueden añadir ni quitar, solo rellenar)
      </label>
      <div>
        <div style={{ color: 'var(--text-5)', fontSize: '11.5px', fontWeight: 700, marginBottom: '4px' }}>
          Filas iniciales <span style={{ fontWeight: 400 }}>· una por línea; rellena la columna «{cols[0]?.label}» de cada ficha nueva</span>
        </div>
        <textarea style={{ ...box, width: '100%', minHeight: '80px', resize: 'vertical' }} value={rowsText}
          onChange={e => setRowsText(e.target.value)} onBlur={applyRows} placeholder="Ej.: Atletismo&#10;Sigilo&#10;Percepción" />
      </div>
    </div>
  );
}

function FieldRow({ field, index, count, onChange, onMove, onRemove }) {
  const [open, setOpen] = useState(false);
  const hasSettings = ['select', 'dots', 'table'].includes(field.type);
  return (
    <div style={{ border: '1px solid var(--border-card)', borderRadius: '9px', padding: '8px 10px', background: 'var(--bg-card)' }}>
      <div style={{ display: 'flex', gap: '6px', alignItems: 'center', flexWrap: 'wrap' }}>
        <input style={{ ...box, flex: '1 1 180px' }} value={field.label} onChange={e => onChange({ ...field, label: e.target.value })} />
        <select style={box} value={field.type} onChange={e => {
          const type = e.target.value;
          const next = { ...field, type };
          if (type === 'table' && !next.columns) next.columns = [{ id: 'nombre', label: 'Nombre', type: 'text' }];
          if (type === 'dots' && !next.max) next.max = 5;
          onChange(next);
          if (['select', 'table'].includes(type)) setOpen(true);
        }}>
          {Object.entries(FIELD_TYPES).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
        </select>
        <label style={flag} title="Solo el DM puede cambiar este campo">
          <input type="checkbox" checked={Boolean(field.dmOnly)} onChange={e => onChange({ ...field, dmOnly: e.target.checked || undefined })} />🔒 Solo DM
        </label>
        <label style={flag} title="Se cambia al momento, sin pulsar Editar (vida actual, cordura…)">
          <input type="checkbox" checked={Boolean(field.quick)} onChange={e => onChange({ ...field, quick: e.target.checked || undefined })} />⚡ Rápido
        </label>
        <label style={flag} title="Se ve en la tarjeta de la lista de fichas">
          <input type="checkbox" checked={Boolean(field.summary)} onChange={e => onChange({ ...field, summary: e.target.checked || undefined })} />🏷️ Resumen
        </label>
        {hasSettings && <button type="button" style={iconBtn} onClick={() => setOpen(o => !o)}>{open ? 'Ocultar' : 'Opciones'}</button>}
        <button type="button" style={iconBtn} disabled={index === 0} onClick={() => onMove(-1)} title="Subir">↑</button>
        <button type="button" style={iconBtn} disabled={index === count - 1} onClick={() => onMove(1)} title="Bajar">↓</button>
        <button type="button" style={{ ...iconBtn, color: '#f87171' }} onClick={onRemove} title="Quitar campo">✕</button>
      </div>
      <div style={{ color: 'var(--text-7)', fontSize: '10.5px', marginTop: '4px' }}>id: {field.id}</div>
      {open && hasSettings && (
        <div style={{ marginTop: '8px', paddingTop: '8px', borderTop: '1px solid var(--border-card)' }}>
          {field.type === 'select' && <OptionsInput value={field.options} onChange={o => onChange({ ...field, options: o })} />}
          {field.type === 'dots' && (
            <label style={{ ...flag, fontSize: '12.5px' }}>
              Número de círculos
              <input type="number" min="1" max="10" style={{ ...box, width: '70px' }} value={field.max || 5}
                onChange={e => onChange({ ...field, max: Number(e.target.value) || 5 })} />
            </label>
          )}
          {field.type === 'table' && <TableSettings field={field} onChange={onChange} />}
        </div>
      )}
    </div>
  );
}

export default function TemplateEditor({ ctx }) {
  const current = ctx.campaign.sheetTemplate;
  const [draft, setDraft] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [newField, setNewField] = useState({});   // sección → { label, type }
  const apiUrl = `/api/campaigns/${encodeURIComponent(ctx.campaign.id)}/sheet-template`;

  const presetName = SHEET_PRESETS[current?.preset]?.name || 'Personalizada';

  const usePreset = async key => {
    if (!confirm(`¿Usar la plantilla «${SHEET_PRESETS[key].name}»? Sustituye la actual.\n\nLos datos de las fichas no se borran: si un campo vuelve a existir (mismo id), reaparece con su valor.`)) return;
    setBusy(true); setError(null);
    try { await api(apiUrl, { method: 'PUT', body: { preset: key } }); await ctx.reload({ pages: false }); setDraft(null); }
    catch (err) { setError(err.message); }
    finally { setBusy(false); }
  };

  const save = async () => {
    setBusy(true); setError(null);
    try { await api(apiUrl, { method: 'PUT', body: { template: draft } }); await ctx.reload({ pages: false }); setDraft(null); }
    catch (err) { setError(err.message); }
    finally { setBusy(false); }
  };

  const setSections = sections => setDraft(d => ({ ...d, sections }));
  const setSection = (si, patch) => setSections(draft.sections.map((s, i) => (i === si ? { ...s, ...patch } : s)));
  const setFields = (si, fields) => setSection(si, { fields });

  const addField = si => {
    const nf = newField[si] || {};
    const label = (nf.label || '').trim();
    if (!label) return;
    const taken = new Set(allFields(draft).map(f => f.id));
    const type = nf.type || 'number';
    const field = { id: makeFieldId(label, taken), label, type };
    if (type === 'table') field.columns = [{ id: 'nombre', label: 'Nombre', type: 'text' }];
    if (type === 'dots') field.max = 5;
    if (type === 'resource') field.quick = true;
    setFields(si, [...draft.sections[si].fields, field]);
    setNewField(n => ({ ...n, [si]: { label: '', type } }));
  };

  const addSection = () => {
    const taken = new Set(draft.sections.map(s => s.id));
    setSections([...draft.sections, { id: makeFieldId('seccion', taken), title: 'Nueva sección', fields: [] }]);
  };

  return (
    <Card id="plantilla">
      <h2 style={{ color: 'var(--text-1)', fontSize: '16px', fontWeight: 700, margin: '0 0 6px' }}>Plantilla de fichas</h2>
      <p style={{ color: 'var(--text-5)', fontSize: '13px', margin: '0 0 14px', lineHeight: 1.5 }}>
        Define qué tiene la ficha de personaje en esta campaña. Ahora mismo: <strong style={{ color: 'var(--text-2)' }}>{presetName}</strong>
        {' '}({allFields(current).length} campos en {current?.sections?.length || 0} secciones).
      </p>

      {!draft && (
        <>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: '10px', marginBottom: '14px' }}>
            {Object.entries(SHEET_PRESETS).map(([key, p]) => {
              const active = current?.preset === key;
              return (
                <button key={key} type="button" onClick={() => !active && usePreset(key)} disabled={busy} style={{
                  textAlign: 'left', padding: '10px 12px', borderRadius: '10px', cursor: active ? 'default' : 'pointer',
                  background: active ? 'var(--bg-active)' : 'var(--bg-card)', border: `1.5px solid ${active ? 'var(--accent)' : 'var(--border-card)'}`,
                }}>
                  <div style={{ color: 'var(--text-1)', fontSize: '13.5px', fontWeight: 700 }}>{p.name}{active && ' ✓'}</div>
                  <div style={{ color: 'var(--text-5)', fontSize: '11.5px', marginTop: '3px', lineHeight: 1.4 }}>{p.description}</div>
                </button>
              );
            })}
          </div>
          <Button onClick={() => setDraft(JSON.parse(JSON.stringify(current)))}>✏️ Personalizar la plantilla actual</Button>
        </>
      )}

      {draft && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          <div style={{ color: 'var(--text-5)', fontSize: '12.5px', lineHeight: 1.5 }}>
            Cambiar el nombre de un campo no pierde los datos. Si quitas un campo, sus valores se quedan guardados en las fichas
            por si lo vuelves a poner.
          </div>
          {draft.sections.map((s, si) => (
            <div key={s.id} style={{ border: '1px solid var(--border)', borderRadius: '12px', padding: '12px', background: 'rgba(0,0,0,0.12)' }}>
              <div style={{ display: 'flex', gap: '6px', alignItems: 'center', marginBottom: '10px' }}>
                <input style={{ ...box, flex: 1, fontSize: '15px', fontWeight: 700 }} value={s.title} onChange={e => setSection(si, { title: e.target.value })} />
                <button type="button" style={iconBtn} disabled={si === 0} onClick={() => setSections(move(draft.sections, si, -1))} title="Subir sección">↑</button>
                <button type="button" style={iconBtn} disabled={si === draft.sections.length - 1} onClick={() => setSections(move(draft.sections, si, 1))} title="Bajar sección">↓</button>
                <button type="button" style={{ ...iconBtn, color: '#f87171' }} onClick={() => {
                  if (s.fields.length && !confirm(`¿Quitar la sección «${s.title}» y sus ${s.fields.length} campos?`)) return;
                  setSections(draft.sections.filter((_, i) => i !== si));
                }} title="Quitar sección">✕</button>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                {s.fields.map((f, fi) => (
                  <FieldRow key={f.id} field={f} index={fi} count={s.fields.length}
                    onChange={nf => setFields(si, s.fields.map((x, i) => (i === fi ? nf : x)))}
                    onMove={d => setFields(si, move(s.fields, fi, d))}
                    onRemove={() => setFields(si, s.fields.filter((_, i) => i !== fi))} />
                ))}
              </div>
              <div style={{ display: 'flex', gap: '6px', marginTop: '8px', flexWrap: 'wrap' }}>
                <input style={{ ...box, flex: '1 1 180px' }} placeholder="Nuevo campo…" value={newField[si]?.label || ''}
                  onChange={e => setNewField(n => ({ ...n, [si]: { ...n[si], label: e.target.value } }))}
                  onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addField(si); } }} />
                <Select value={newField[si]?.type || 'number'} onChange={e => setNewField(n => ({ ...n, [si]: { ...n[si], type: e.target.value } }))} style={{ width: 'auto', padding: '6px 9px', fontSize: '13px' }}>
                  {Object.entries(FIELD_TYPES).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
                </Select>
                <Button size="sm" onClick={() => addField(si)} disabled={!(newField[si]?.label || '').trim()}>＋ Añadir campo</Button>
              </div>
            </div>
          ))}
          <div><Button onClick={addSection}>＋ Nueva sección</Button></div>
          <div style={{ display: 'flex', gap: '10px', position: 'sticky', bottom: '12px', padding: '10px 12px', borderRadius: '14px', background: 'linear-gradient(var(--bg-panel), var(--bg-panel)), var(--body-gradient), #08070c', border: '1px solid var(--border)', boxShadow: '0 8px 30px rgba(0,0,0,0.45)', zIndex: 20, flexWrap: 'wrap' }}>
            <Button variant="primary" onClick={save} disabled={busy}>{busy ? 'Guardando…' : 'Guardar plantilla'}</Button>
            <Button variant="ghost" onClick={() => setDraft(null)} disabled={busy} style={{ background: 'var(--bg-panel)' }}>Cancelar</Button>
          </div>
        </div>
      )}
      <div style={{ marginTop: '10px' }}><ErrorText>{error}</ErrorText></div>
    </Card>
  );
}
