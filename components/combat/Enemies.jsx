// Piezas del control de combate: añadir enemigos, editar uno y su tarjeta con
// PV, daño, curación y estados.

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Button, Input, Label, Modal } from '../ui';
import { COMBAT_COLORS, colorByKey, hpRangeLabel } from '../../lib/enemies';
import { wikiHref } from '../../lib/wiki';

export const CONDITIONS = ['Aturdido', 'Derribado', 'Envenenado', 'Asustado', 'Inmovilizado', 'Ciego', 'Concentrado', 'Ardiendo', 'Sangrando', 'Ralentizado', 'Escondido'];

export const uid = () => Math.random().toString(36).slice(2, 10);
const randomIn = (lo, hi) => lo + Math.floor(Math.random() * (hi - lo + 1));

function hpTone(hp, max) {
  if (hp <= 0) return '#6b7280';
  const r = max > 0 ? hp / max : 1;
  if (r > 0.6) return '#22c55e';
  if (r > 0.3) return '#eab308';
  return '#ef4444';
}

export const chip = (active, color) => ({
  padding: '6px 11px', borderRadius: '99px', fontSize: '13px', cursor: 'pointer', whiteSpace: 'nowrap',
  border: `1px solid ${active ? (color || 'var(--accent)') : 'var(--border-input)'}`,
  background: active ? 'var(--bg-active)' : 'var(--bg-input)', color: active ? 'var(--text-1)' : 'var(--text-3)',
  fontWeight: active ? 700 : 500,
});

export function ColorDot({ color, size = 12 }) {
  const c = colorByKey(color);
  if (!c) return null;
  return <span title={c.name} style={{ width: size, height: size, borderRadius: '50%', background: c.hex, display: 'inline-block', flexShrink: 0, boxShadow: '0 0 0 2px rgba(0,0,0,0.35)' }} />;
}

// ── Añadir enemigos ──────────────────────────────────────────────────────────

export function AddEnemiesModal({ open, onClose, enemies, preselect, onAdd, campaignId }) {
  const [tab, setTab] = useState('wiki');
  const [query, setQuery] = useState('');
  const [picked, setPicked] = useState(null);
  const [count, setCount] = useState(1);
  const [mode, setMode] = useState('random');
  const [name, setName] = useState('');
  const [hp, setHp] = useState('');
  const [color, setColor] = useState('');

  useEffect(() => {
    if (!open) return;
    const pre = preselect ? enemies.find(e => e.slug === preselect) : null;
    setTab(enemies.length || pre ? 'wiki' : 'scratch');
    setPicked(pre || null); setQuery(''); setCount(1); setMode('random'); setName(''); setHp(''); setColor('');
  }, [open, preselect]); // eslint-disable-line react-hooks/exhaustive-deps

  const list = enemies.filter(e => !query.trim() || e.title.toLowerCase().includes(query.trim().toLowerCase()));

  const addFromWiki = () => {
    if (!picked) return;
    const { hpMin, hpMax, notes, movement = null } = picked.enemy;
    const items = Array.from({ length: count }, () => {
      const max = mode === 'max' ? hpMax : mode === 'avg' ? Math.round((hpMin + hpMax) / 2) : randomIn(hpMin, hpMax);
      return { id: uid(), name: picked.title, slug: picked.slug, hp: max, hpMax: max, notes, movement, conditions: [], color: null };
    });
    onAdd(items);
  };

  const addScratch = () => {
    const max = Math.max(1, Math.round(Number(hp) || 0));
    if (!name.trim() || !Number(hp)) return;
    const items = Array.from({ length: count }, (_, i) => ({
      id: uid(), name: name.trim(), slug: null, hp: max, hpMax: max, notes: '', conditions: [],
      color: count === 1 && color ? color : null,
    }));
    onAdd(items);
  };

  const stepper = (
    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
      <Button type="button" onClick={() => setCount(c => Math.max(1, c - 1))} style={{ width: 40, padding: '8px 0' }}>−</Button>
      <span style={{ minWidth: 28, textAlign: 'center', color: 'var(--text-1)', fontWeight: 800, fontSize: '18px' }}>{count}</span>
      <Button type="button" onClick={() => setCount(c => Math.min(10, c + 1))} style={{ width: 40, padding: '8px 0' }}>＋</Button>
    </div>
  );

  return (
    <Modal open={open} onClose={onClose} title="Añadir enemigos" width={520}>
      <div style={{ display: 'flex', gap: '8px', marginBottom: '14px' }}>
        <button type="button" style={chip(tab === 'wiki')} onClick={() => setTab('wiki')}>👹 De la wiki</button>
        <button type="button" style={chip(tab === 'scratch')} onClick={() => setTab('scratch')}>✏️ Desde 0</button>
      </div>

      {tab === 'wiki' ? (
        enemies.length === 0 ? (
          <div style={{ color: 'var(--text-4)', fontSize: '13.5px', lineHeight: 1.5 }}>
            Todavía no hay enemigos en la wiki. Crea una página y elige el tipo <strong>👹 Enemigo</strong> para ponerle sus PV.
            <div style={{ marginTop: '10px' }}>
              <Link href={`/c/${encodeURIComponent(campaignId)}/nueva?tipo=enemigo`} style={{ color: 'var(--accent-2)', fontWeight: 600 }}>＋ Crear un enemigo</Link>
            </div>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <Input value={query} onChange={e => setQuery(e.target.value)} placeholder="Buscar enemigo…" />
            <div style={{ maxHeight: '260px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '6px' }}>
              {list.map(e => {
                const on = picked?.slug === e.slug;
                return (
                  <button key={e.slug} type="button" onClick={() => setPicked(e)} style={{
                    display: 'flex', alignItems: 'center', gap: '10px', padding: '8px 10px', borderRadius: '10px', cursor: 'pointer', textAlign: 'left',
                    background: on ? 'var(--bg-active)' : 'var(--bg-card)', border: `1px solid ${on ? 'var(--accent)' : 'var(--border-card)'}`,
                  }}>
                    {e.image
                      ? <img src={e.image} alt="" style={{ width: 38, height: 38, borderRadius: '8px', objectFit: 'cover', flexShrink: 0 }} />
                      : <span style={{ width: 38, height: 38, borderRadius: '8px', background: 'var(--bg-hover)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>👹</span>}
                    <span style={{ flex: 1, minWidth: 0 }}>
                      <span style={{ display: 'block', color: 'var(--text-1)', fontWeight: 600, fontSize: '14px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{e.title}</span>
                      {e.enemy.notes && <span style={{ display: 'block', color: 'var(--text-5)', fontSize: '12px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{e.enemy.notes}</span>}
                    </span>
                    <span style={{ color: '#fca5a5', fontWeight: 700, fontSize: '13px', flexShrink: 0 }}>PV {hpRangeLabel(e.enemy)}</span>
                  </button>
                );
              })}
              {list.length === 0 && <div style={{ color: 'var(--text-6)', fontSize: '13px' }}>Ningún enemigo con ese nombre.</div>}
            </div>
            {picked && (
              <div style={{ display: 'flex', gap: '16px', flexWrap: 'wrap', alignItems: 'flex-end' }}>
                <div><Label>Cuántos</Label>{stepper}</div>
                {picked.enemy.hpMin !== picked.enemy.hpMax && (
                  <div>
                    <Label>PV de cada uno</Label>
                    <div style={{ display: 'flex', gap: '6px' }}>
                      {[['random', 'Al azar'], ['avg', 'Media'], ['max', 'Máximo']].map(([k, l]) => (
                        <button key={k} type="button" style={chip(mode === k)} onClick={() => setMode(k)}>{l}</button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
            <Button variant="primary" onClick={addFromWiki} disabled={!picked} style={{ padding: '11px' }}>
              {picked ? `Añadir ${count} × ${picked.title}` : 'Elige un enemigo'}
            </Button>
          </div>
        )
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <div style={{ display: 'flex', gap: '10px' }}>
            <div style={{ flex: 1 }}><Label>Nombre</Label><Input value={name} onChange={e => setName(e.target.value)} placeholder="Bandido" maxLength={80} autoFocus /></div>
            <div style={{ width: '96px' }}><Label>PV</Label><Input type="number" inputMode="numeric" min="1" value={hp} onChange={e => setHp(e.target.value)} placeholder="12" /></div>
          </div>
          <div style={{ display: 'flex', gap: '16px', flexWrap: 'wrap', alignItems: 'flex-end' }}>
            <div><Label>Cuántos</Label>{stepper}</div>
            {count === 1 && (
              <div style={{ flex: 1 }}>
                <Label hint="opcional">Color</Label>
                <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                  {COMBAT_COLORS.map(c => (
                    <button key={c.key} type="button" title={c.name} onClick={() => setColor(color === c.key ? '' : c.key)} style={{
                      width: 28, height: 28, borderRadius: '50%', background: c.hex, cursor: 'pointer',
                      border: color === c.key ? '3px solid var(--text-1)' : '2px solid rgba(0,0,0,0.4)',
                    }} />
                  ))}
                </div>
              </div>
            )}
          </div>
          {count > 1 && <div style={{ color: 'var(--text-6)', fontSize: '12px' }}>A cada uno se le pone un color distinto para diferenciarlos en la mesa.</div>}
          <Button variant="primary" onClick={addScratch} disabled={!name.trim() || !Number(hp)} style={{ padding: '11px' }}>
            Añadir {count > 1 ? `${count} × ` : ''}{name.trim() || 'enemigo'}
          </Button>
        </div>
      )}
    </Modal>
  );
}

// ── Editar un combatiente ────────────────────────────────────────────────────

export function EditCombatantModal({ combatant, onClose, onSave, onRemove, onDuplicate }) {
  const [form, setForm] = useState(null);
  useEffect(() => { if (combatant) setForm({ ...combatant, hp: String(combatant.hp), hpMax: String(combatant.hpMax), movement: combatant.movement ? String(combatant.movement) : '' }); }, [combatant]);
  if (!combatant || !form) return null;
  const set = k => e => setForm(f => ({ ...f, [k]: e.target.value }));
  return (
    <Modal open onClose={onClose} title="Editar" width={440}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
        <div><Label>Nombre</Label><Input value={form.name} onChange={set('name')} maxLength={80} /></div>
        <div style={{ display: 'flex', gap: '10px' }}>
          <div style={{ flex: 1 }}><Label>PV actuales</Label><Input type="number" inputMode="numeric" value={form.hp} onChange={set('hp')} /></div>
          <div style={{ flex: 1 }}><Label>PV máximos</Label><Input type="number" inputMode="numeric" min="1" value={form.hpMax} onChange={set('hpMax')} /></div>
          <div style={{ flex: 1 }}><Label hint="por acción">Movimiento</Label><Input type="number" inputMode="decimal" min="0" step="any" value={form.movement} onChange={set('movement')} /></div>
        </div>
        <div>
          <Label>Color</Label>
          <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
            <button type="button" onClick={() => setForm(f => ({ ...f, color: null }))} style={{ ...chip(!form.color), padding: '4px 10px' }}>Sin color</button>
            {COMBAT_COLORS.map(c => (
              <button key={c.key} type="button" title={c.name} onClick={() => setForm(f => ({ ...f, color: c.key }))} style={{
                width: 28, height: 28, borderRadius: '50%', background: c.hex, cursor: 'pointer',
                border: form.color === c.key ? '3px solid var(--text-1)' : '2px solid rgba(0,0,0,0.4)',
              }} />
            ))}
          </div>
        </div>
        <div>
          <Label>Notas</Label>
          <textarea value={form.notes} onChange={set('notes')} rows={3} style={{
            width: '100%', boxSizing: 'border-box', background: 'var(--bg-input)', border: '1px solid var(--border-input)', borderRadius: '8px',
            padding: '8px 10px', color: 'var(--text-2)', fontSize: '14px', fontFamily: 'inherit', resize: 'vertical', outline: 'none',
          }} />
        </div>
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', gap: '8px' }}>
            <Button variant="danger" onClick={onRemove}>Quitar</Button>
            <Button onClick={onDuplicate}>Duplicar</Button>
          </div>
          <Button variant="primary" onClick={() => onSave({
            ...form,
            name: form.name.trim() || combatant.name,
            hp: Math.round(Number(form.hp) || 0),
            hpMax: Math.max(1, Math.round(Number(form.hpMax) || combatant.hpMax)),
            movement: Number(form.movement) > 0 ? Number(form.movement) : null,
          })}>Guardar</Button>
        </div>
      </div>
    </Modal>
  );
}

// ── Tarjeta de un enemigo ────────────────────────────────────────────────────

export function CombatantCard({ c, image, campaignId, onChange, onEdit, highlighted = false, onPick }) {
  const [amount, setAmount] = useState('');
  const [adding, setAdding] = useState(false);
  const [cond, setCond] = useState('');
  const [showNotes, setShowNotes] = useState(false);
  const color = colorByKey(c.color);
  const down = c.hp <= 0;
  const pct = c.hpMax > 0 ? Math.max(0, Math.min(100, (c.hp / c.hpMax) * 100)) : 0;

  const apply = sign => {
    const n = Math.abs(Math.round(Number(amount)));
    if (!n) return;
    onChange({ ...c, hp: Math.max(0, Math.min(c.hpMax, c.hp + sign * n)) });
    setAmount('');
  };
  const addCondition = value => {
    const v = value.trim();
    if (v && !c.conditions.includes(v)) onChange({ ...c, conditions: [...c.conditions, v] });
    setCond(''); setAdding(false);
  };

  return (
    <div style={{
      position: 'relative', borderRadius: '14px', overflow: 'hidden', background: 'var(--bg-card)', flexShrink: 0,
      border: `1px solid ${highlighted ? 'var(--accent)' : color ? `${color.hex}88` : 'var(--border-card)'}`, opacity: down ? 0.55 : 1,
      boxShadow: highlighted ? '0 0 0 2px var(--accent), 0 0 18px rgba(232,176,74,0.25)' : 'none',
      display: 'flex', flexDirection: 'column',
    }}>
      {color && <div style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: '5px', background: color.hex }} />}
      <div style={{ padding: '12px 12px 10px 16px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
        {/* Cabecera */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', cursor: onPick ? 'pointer' : 'default' }} onClick={onPick} title={onPick ? 'Ver en el mapa' : undefined}>
          {image
            ? <img src={image} alt="" style={{ width: 44, height: 44, borderRadius: '10px', objectFit: 'cover', flexShrink: 0, filter: down ? 'grayscale(1)' : 'none' }} />
            : <span style={{ width: 44, height: 44, borderRadius: '10px', background: 'var(--bg-hover)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontSize: '20px', flexShrink: 0 }}>{down ? '💀' : '👹'}</span>}
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '7px' }}>
              <ColorDot color={c.color} />
              <span style={{ color: 'var(--text-1)', fontWeight: 700, fontSize: '15px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', textDecoration: down ? 'line-through' : 'none' }}>{c.name}</span>
            </div>
            <div style={{ color: 'var(--text-5)', fontSize: '12px', display: 'flex', gap: '8px' }}>
              {color && <span>{color.name}</span>}
              {down && <span style={{ color: '#fca5a5', fontWeight: 700 }}>Derrotado</span>}
              {c.slug && <Link href={wikiHref(campaignId, c.slug)} style={{ color: 'var(--text-5)' }}>ficha ↗</Link>}
            </div>
          </div>
          <button type="button" onClick={e => { e.stopPropagation(); onEdit(); }} aria-label="Editar" title="Editar" style={{ background: 'none', border: 'none', color: 'var(--text-5)', fontSize: '18px', cursor: 'pointer', width: 34, height: 34, borderRadius: '8px' }}>⋯</button>
        </div>

        {/* PV */}
        <div>
          <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', marginBottom: '5px' }}>
            <span style={{ fontSize: '26px', fontWeight: 800, color: hpTone(c.hp, c.hpMax), fontVariantNumeric: 'tabular-nums', lineHeight: 1 }}>
              {c.hp}<span style={{ fontSize: '15px', color: 'var(--text-5)', fontWeight: 600 }}> / {c.hpMax}</span>
            </span>
            <span style={{ color: 'var(--text-6)', fontSize: '11px', fontWeight: 700, letterSpacing: '0.08em' }}>PV</span>
          </div>
          <div style={{ height: '8px', borderRadius: '99px', background: 'var(--bg-hover)', overflow: 'hidden' }}>
            <div style={{ height: '100%', width: `${pct}%`, background: hpTone(c.hp, c.hpMax), transition: 'width 0.25s' }} />
          </div>
        </div>

        {/* Daño / curación */}
        <div style={{ display: 'flex', gap: '6px' }}>
          <input
            type="number" inputMode="numeric" min="0" value={amount} placeholder="0" className="arcanum-no-spin"
            onChange={e => setAmount(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter') apply(-1); }}
            aria-label={`Cantidad para ${c.name}`}
            style={{ width: '70px', minWidth: 0, flex: '0 0 auto', background: 'var(--bg-input)', border: '1px solid var(--border-input)', borderRadius: '10px', padding: '8px 10px', color: 'var(--text-1)', fontSize: '16px', outline: 'none', textAlign: 'center' }}
          />
          <button type="button" onClick={() => apply(-1)} style={{ flex: 1, borderRadius: '10px', border: '1px solid rgba(239,68,68,0.5)', background: 'rgba(239,68,68,0.15)', color: '#fca5a5', fontWeight: 700, fontSize: '14px', cursor: 'pointer', padding: '8px 4px' }}>− Daño</button>
          <button type="button" onClick={() => apply(1)} style={{ flex: 1, borderRadius: '10px', border: '1px solid rgba(34,197,94,0.5)', background: 'rgba(34,197,94,0.12)', color: '#86efac', fontWeight: 700, fontSize: '14px', cursor: 'pointer', padding: '8px 4px' }}>＋ Curar</button>
        </div>

        {/* Estados */}
        <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', alignItems: 'center' }}>
          {c.conditions.map(x => (
            <button key={x} type="button" title="Quitar" onClick={() => onChange({ ...c, conditions: c.conditions.filter(y => y !== x) })} style={{
              padding: '3px 9px', borderRadius: '99px', fontSize: '12px', cursor: 'pointer',
              background: 'rgba(168,85,247,0.15)', border: '1px solid rgba(168,85,247,0.4)', color: '#e9d5ff',
            }}>{x} ✕</button>
          ))}
          {adding ? (
            <>
              <input
                autoFocus list="arcanum-conditions" value={cond} onChange={e => setCond(e.target.value)} placeholder="Estado…"
                onKeyDown={e => { if (e.key === 'Enter') addCondition(cond); if (e.key === 'Escape') setAdding(false); }}
                onBlur={() => (cond.trim() ? addCondition(cond) : setAdding(false))}
                style={{ width: '120px', background: 'var(--bg-input)', border: '1px solid var(--border-input)', borderRadius: '99px', padding: '4px 10px', color: 'var(--text-1)', fontSize: '16px', outline: 'none' }}
              />
            </>
          ) : (
            <button type="button" onClick={() => setAdding(true)} style={{ padding: '3px 9px', borderRadius: '99px', fontSize: '12px', cursor: 'pointer', background: 'transparent', border: '1px dashed var(--border-input)', color: 'var(--text-5)' }}>＋ estado</button>
          )}
          {c.notes && (
            <button type="button" onClick={() => setShowNotes(v => !v)} style={{ marginLeft: 'auto', padding: '3px 9px', borderRadius: '99px', fontSize: '12px', cursor: 'pointer', background: 'transparent', border: 'none', color: 'var(--accent-2)' }}>
              {showNotes ? 'Ocultar notas' : 'Notas'}
            </button>
          )}
        </div>
        {showNotes && c.notes && (
          <div style={{ color: 'var(--text-3)', fontSize: '13px', lineHeight: 1.45, whiteSpace: 'pre-wrap', background: 'var(--bg-hover)', borderRadius: '8px', padding: '8px 10px' }}>{c.notes}</div>
        )}
      </div>
    </div>
  );
}

