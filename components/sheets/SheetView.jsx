// Pinta una ficha a partir de la plantilla de la campaña.
//
//   editable(field) → si ese campo se puede cambiar ahora mismo
//   onChange(id, v) → cambio en modo edición (se guarda al pulsar Guardar)
//   onQuick(id, v)  → cambio de un campo "rápido" fuera del modo edición (se guarda al momento)

import { useState } from 'react';

const S = {
  section: {
    background: 'var(--bg-card)', border: '1px solid var(--border-card)', borderRadius: '14px', padding: '18px 20px',
  },
  sectionTitle: {
    color: 'var(--accent-2)', fontFamily: 'var(--font-display)', fontSize: '17px', fontWeight: 700, margin: '0 0 14px',
    letterSpacing: '0.02em',
  },
  label: { color: 'var(--text-4)', fontSize: '11.5px', fontWeight: 600, letterSpacing: '0.03em', marginBottom: '6px', display: 'flex', alignItems: 'center', gap: '6px' },
  input: {
    width: '100%', background: 'var(--bg-input)', border: '1px solid var(--border-input)', borderRadius: '8px',
    padding: '8px 10px', color: 'var(--text-1)', fontSize: '14px', outline: 'none', boxSizing: 'border-box', fontFamily: 'inherit',
  },
  tile: {
    background: 'var(--bg-input)', border: '1px solid var(--border-card)', borderRadius: '10px', padding: '10px 12px',
  },
  smallBtn: {
    background: 'var(--bg-hover)', border: '1px solid var(--border-input)', color: 'var(--text-2)', borderRadius: '7px',
    width: '30px', height: '30px', cursor: 'pointer', fontSize: '15px', lineHeight: 1, flexShrink: 0,
  },
};

const isSmall = t => ['number', 'text', 'checkbox', 'select', 'dots'].includes(t);

function Lock({ field }) {
  return field.dmOnly ? <span title="Solo el DM puede cambiarlo" style={{ fontSize: '10px', opacity: 0.8 }}>🔒</span> : null;
}

function NumberField({ field, value, canEdit, onSet }) {
  return (
    <div style={S.tile}>
      <div style={S.label}>{field.label}<Lock field={field} /></div>
      {canEdit ? (
        <input type="number" style={{ ...S.input, fontSize: '18px', fontWeight: 700, padding: '6px 8px' }}
          value={value ?? ''} onChange={e => onSet(e.target.value === '' ? null : Number(e.target.value))} />
      ) : (
        <div style={{ color: 'var(--text-1)', fontSize: '24px', fontWeight: 700, lineHeight: 1.1 }}>{value ?? '—'}</div>
      )}
    </div>
  );
}

function TextField({ field, value, canEdit, onSet }) {
  return (
    <div style={S.tile}>
      <div style={S.label}>{field.label}<Lock field={field} /></div>
      {canEdit
        ? <input style={S.input} value={value ?? ''} onChange={e => onSet(e.target.value)} />
        : <div style={{ color: value ? 'var(--text-1)' : 'var(--text-6)', fontSize: '15px', fontWeight: 600 }}>{value || '—'}</div>}
    </div>
  );
}

function SelectField({ field, value, canEdit, onSet }) {
  return (
    <div style={S.tile}>
      <div style={S.label}>{field.label}<Lock field={field} /></div>
      {canEdit ? (
        <select style={S.input} value={value ?? ''} onChange={e => onSet(e.target.value)}>
          <option value="">—</option>
          {(field.options || []).map(o => <option key={o} value={o}>{o}</option>)}
        </select>
      ) : <div style={{ color: value ? 'var(--text-1)' : 'var(--text-6)', fontSize: '15px', fontWeight: 600 }}>{value || '—'}</div>}
    </div>
  );
}

function CheckboxField({ field, value, canEdit, onSet }) {
  return (
    <label style={{ ...S.tile, display: 'flex', alignItems: 'center', gap: '10px', cursor: canEdit ? 'pointer' : 'default' }}>
      <input type="checkbox" checked={Boolean(value)} disabled={!canEdit} onChange={e => onSet(e.target.checked)}
        style={{ width: '18px', height: '18px', accentColor: 'var(--accent)' }} />
      <span style={{ color: 'var(--text-2)', fontSize: '14px', fontWeight: 600 }}>{field.label}</span>
      <Lock field={field} />
    </label>
  );
}

function DotsField({ field, value, canEdit, onSet }) {
  const max = field.max || 5;
  const n = Number(value) || 0;
  return (
    <div style={S.tile}>
      <div style={S.label}>{field.label}<Lock field={field} /></div>
      <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
        {Array.from({ length: max }, (_, i) => (
          <button key={i} type="button" disabled={!canEdit}
            onClick={() => onSet(n === i + 1 ? i : i + 1)}
            title={`${i + 1}`}
            style={{
              width: '20px', height: '20px', borderRadius: '50%', padding: 0, cursor: canEdit ? 'pointer' : 'default',
              border: '2px solid var(--accent)', background: i < n ? 'var(--accent)' : 'transparent',
              boxShadow: i < n ? '0 0 8px color-mix(in srgb, var(--accent) 50%, transparent)' : 'none',
            }} />
        ))}
      </div>
    </div>
  );
}

function ResourceField({ field, value, canEditCurrent, canEditMax, onSet }) {
  const cur = Number(value?.current) || 0;
  const max = Number(value?.max) || 0;
  const pct = max > 0 ? Math.max(0, Math.min(100, (cur / max) * 100)) : 0;
  const color = pct > 50 ? 'var(--accent)' : pct > 25 ? '#f59e0b' : '#ef4444';
  const set = patch => onSet({ current: cur, max, ...patch });
  return (
    <div style={S.tile}>
      <div style={{ ...S.label, justifyContent: 'space-between' }}>
        <span style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>{field.label}<Lock field={field} /></span>
        <span style={{ color: 'var(--text-2)', fontSize: '13px', fontWeight: 700 }}>{cur} / {max}</span>
      </div>
      <div style={{ height: '10px', borderRadius: '99px', background: 'rgba(0,0,0,0.35)', overflow: 'hidden', marginBottom: '10px' }}>
        <div style={{ width: `${pct}%`, height: '100%', background: color, borderRadius: '99px', transition: 'width 0.25s' }} />
      </div>
      {(canEditCurrent || canEditMax) && (
        <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
          {canEditCurrent && (
            <>
              <button type="button" style={S.smallBtn} onClick={() => set({ current: cur - 1 })}>−</button>
              <input type="number" style={{ ...S.input, width: '70px', textAlign: 'center' }} value={cur}
                onChange={e => set({ current: Number(e.target.value) || 0 })} aria-label="Actual" />
              <button type="button" style={S.smallBtn} onClick={() => set({ current: cur + 1 })}>+</button>
            </>
          )}
          {canEditMax && (
            <label style={{ display: 'flex', alignItems: 'center', gap: '6px', color: 'var(--text-5)', fontSize: '12px', marginLeft: 'auto' }}>
              Máx.
              <input type="number" style={{ ...S.input, width: '70px', textAlign: 'center' }} value={max}
                onChange={e => set({ max: Number(e.target.value) || 0 })} />
            </label>
          )}
        </div>
      )}
    </div>
  );
}

function TextareaField({ field, value, canEdit, onSet }) {
  return (
    <div>
      <div style={S.label}>{field.label}<Lock field={field} /></div>
      {canEdit ? (
        <textarea style={{ ...S.input, minHeight: '110px', resize: 'vertical', lineHeight: 1.55 }} value={value ?? ''} onChange={e => onSet(e.target.value)} />
      ) : (
        <div style={{ ...S.tile, color: value ? 'var(--text-2)' : 'var(--text-6)', fontSize: '14px', lineHeight: 1.6, whiteSpace: 'pre-wrap', minHeight: '20px' }}>
          {value || 'Sin rellenar'}
        </div>
      )}
    </div>
  );
}

function Cell({ column, value, canEdit, onSet }) {
  if (column.type === 'checkbox') {
    return <input type="checkbox" checked={Boolean(value)} disabled={!canEdit} onChange={e => onSet(e.target.checked)} style={{ width: '17px', height: '17px', accentColor: 'var(--accent)' }} />;
  }
  if (!canEdit) {
    return <span style={{ color: 'var(--text-2)', whiteSpace: column.type === 'longtext' ? 'pre-wrap' : 'normal' }}>{value === '' || value === null || value === undefined ? '—' : String(value)}</span>;
  }
  if (column.type === 'number') {
    return <input type="number" style={{ ...S.input, padding: '5px 8px', width: '80px' }} value={value ?? 0} onChange={e => onSet(Number(e.target.value) || 0)} />;
  }
  if (column.type === 'select') {
    return (
      <select style={{ ...S.input, padding: '5px 8px' }} value={value ?? ''} onChange={e => onSet(e.target.value)}>
        <option value="">—</option>
        {(column.options || []).map(o => <option key={o} value={o}>{o}</option>)}
      </select>
    );
  }
  if (column.type === 'longtext') {
    return <textarea style={{ ...S.input, padding: '5px 8px', minHeight: '54px', resize: 'vertical' }} value={value ?? ''} onChange={e => onSet(e.target.value)} />;
  }
  return <input style={{ ...S.input, padding: '5px 8px' }} value={value ?? ''} onChange={e => onSet(e.target.value)} />;
}

function TableField({ field, value, canEdit, canEditRows, onSet }) {
  const rows = Array.isArray(value) ? value : [];
  const cols = field.columns || [];
  const setCell = (ri, cid, v) => onSet(rows.map((r, i) => (i === ri ? { ...r, [cid]: v } : r)));
  const addRow = () => onSet([...rows, Object.fromEntries(cols.map(c => [c.id, c.type === 'number' ? 0 : c.type === 'checkbox' ? false : '']))]);
  const removeRow = ri => onSet(rows.filter((_, i) => i !== ri));
  const shrink = c => c.type === 'checkbox' || c.type === 'number';

  return (
    <div>
      <div style={S.label}>{field.label}<Lock field={field} /></div>
      <div style={{ overflowX: 'auto', border: '1px solid var(--border-card)', borderRadius: '10px' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13.5px' }}>
          <thead>
            <tr style={{ background: 'var(--bg-hover)' }}>
              {cols.map(c => (
                <th key={c.id} style={{ textAlign: shrink(c) ? 'center' : 'left', padding: '8px 10px', color: 'var(--text-4)', fontSize: '11.5px', fontWeight: 700, letterSpacing: '0.03em', width: shrink(c) ? '1%' : undefined, whiteSpace: 'nowrap' }}>
                  {c.label}
                </th>
              ))}
              {canEditRows && <th style={{ width: '1%' }} />}
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 && (
              <tr><td colSpan={cols.length + 1} style={{ padding: '12px', color: 'var(--text-6)', textAlign: 'center', fontStyle: 'italic' }}>Vacío</td></tr>
            )}
            {rows.map((r, ri) => (
              <tr key={ri} style={{ borderTop: '1px solid var(--border-card)' }}>
                {cols.map(c => (
                  <td key={c.id} style={{ padding: '6px 10px', textAlign: shrink(c) ? 'center' : 'left', verticalAlign: 'middle' }}>
                    <Cell column={c} value={r[c.id]} canEdit={canEdit} onSet={v => setCell(ri, c.id, v)} />
                  </td>
                ))}
                {canEditRows && (
                  <td style={{ padding: '6px 8px' }}>
                    <button type="button" onClick={() => removeRow(ri)} title="Quitar fila"
                      style={{ background: 'none', border: 'none', color: '#f87171', cursor: 'pointer', fontSize: '15px' }}>✕</button>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {canEditRows && (
        <button type="button" onClick={addRow} style={{ marginTop: '8px', background: 'var(--bg-hover)', border: '1px dashed var(--border-input)', color: 'var(--text-3)', borderRadius: '8px', padding: '6px 12px', cursor: 'pointer', fontSize: '12.5px' }}>
          ＋ Añadir fila
        </button>
      )}
    </div>
  );
}

function FieldView({ field, data, editMode, canEditSheet, isDM, onChange, onQuick }) {
  const value = data?.[field.id];
  const allowed = canEditSheet && (!field.dmOnly || isDM);
  const live = allowed && !editMode && field.quick;      // cambio al momento
  const canEdit = allowed && (editMode || field.quick);
  const onSet = v => (live ? onQuick(field.id, v) : onChange(field.id, v));

  switch (field.type) {
    case 'number': return <NumberField field={field} value={value} canEdit={canEdit} onSet={onSet} />;
    case 'select': return <SelectField field={field} value={value} canEdit={canEdit} onSet={onSet} />;
    case 'checkbox': return <CheckboxField field={field} value={value} canEdit={canEdit} onSet={onSet} />;
    case 'dots': return <DotsField field={field} value={value} canEdit={canEdit} onSet={onSet} />;
    case 'textarea': return <TextareaField field={field} value={value} canEdit={canEdit} onSet={onSet} />;
    case 'resource':
      return <ResourceField field={field} value={value} canEditCurrent={canEdit} canEditMax={allowed && editMode} onSet={onSet} />;
    case 'table':
      return <TableField field={field} value={value} canEdit={canEdit} canEditRows={allowed && editMode && !field.fixedRows} onSet={onSet} />;
    default: return <TextField field={field} value={value} canEdit={canEdit} onSet={onSet} />;
  }
}

// Agrupa campos seguidos del mismo "tamaño" para repartirlos en rejilla.
function groupFields(fields) {
  const groups = [];
  for (const field of fields) {
    const kind = isSmall(field.type) ? 'small' : field.type === 'resource' ? 'resource' : 'wide';
    const last = groups[groups.length - 1];
    if (last && last.kind === kind && kind !== 'wide') last.fields.push(field);
    else groups.push({ kind, fields: [field] });
  }
  return groups;
}

export default function SheetView({ template, data, editMode, canEditSheet, isDM, onChange, onQuick }) {
  const [collapsed, setCollapsed] = useState({});
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      {(template?.sections || []).map(section => (
        <section key={section.id} style={S.section}>
          <button type="button" onClick={() => setCollapsed(c => ({ ...c, [section.id]: !c[section.id] }))}
            style={{ all: 'unset', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '8px', width: '100%' }}>
            <h2 style={{ ...S.sectionTitle, margin: collapsed[section.id] ? 0 : S.sectionTitle.margin, flex: 1 }}>{section.title}</h2>
            <span style={{ color: 'var(--text-6)', fontSize: '12px', marginBottom: collapsed[section.id] ? 0 : '14px' }}>{collapsed[section.id] ? '▸' : '▾'}</span>
          </button>
          {!collapsed[section.id] && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              {groupFields(section.fields || []).map((g, gi) => (
                <div key={gi} style={g.kind === 'wide' ? {} : {
                  display: 'grid', gap: '10px',
                  gridTemplateColumns: `repeat(auto-fill, minmax(${g.kind === 'resource' ? 240 : 150}px, 1fr))`,
                }}>
                  {g.fields.map(field => (
                    <FieldView key={field.id} field={field} data={data} editMode={editMode} canEditSheet={canEditSheet}
                      isDM={isDM} onChange={onChange} onQuick={onQuick} />
                  ))}
                </div>
              ))}
              {(section.fields || []).length === 0 && <div style={{ color: 'var(--text-6)', fontSize: '13px' }}>Sección vacía</div>}
            </div>
          )}
        </section>
      ))}
    </div>
  );
}
