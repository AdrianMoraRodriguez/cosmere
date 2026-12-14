// Ajustes → Temas de la campaña: el DM crea temas propios que luego cualquier
// miembro puede elegir en el selector de colores (junto a los generales).

import { useMemo, useRef, useState } from 'react';
import { Button, Card, ErrorText, Input, Label, Select } from './ui';
import { api } from '../lib/client';
import { FONTS, PRESETS, buildVars, swatch } from '../lib/themes';

const sectionTitle = { color: 'var(--text-1)', fontSize: '16px', fontWeight: 700, margin: '0 0 6px' };

const COLOR_LABELS = [
  ['bg', 'Fondo', 'Color de fondo principal'],
  ['bg2', 'Fondo (abajo)', 'Hacia dónde se oscurece el fondo'],
  ['glow', 'Luz principal', 'El brillo de arriba (o el centro del degradado)'],
  ['glow2', 'Luz secundaria', 'El resplandor de abajo'],
  ['accent', 'Acento', 'Botones, enlaces y detalles'],
];

// Solo los campos editables de un tema.
function core(spec) {
  const { bg, bg2, glow, glow2, accent, font, style, glass } = spec;
  return { bg, bg2, glow, glow2, accent, font, style, glass };
}

function Preview({ draft, imageUrl, campaignName }) {
  const vars = useMemo(() => buildVars(draft, { imageUrl, imageDim: draft.imageDim }), [draft, imageUrl]);
  return (
    <div style={{
      ...vars, background: 'var(--body-gradient)', borderRadius: '10px', overflow: 'hidden',
      border: '1px solid var(--border)', minHeight: '230px', display: 'flex', flexDirection: 'column',
    }}>
      <div style={{
        display: 'flex', alignItems: 'center', gap: '10px', padding: '10px 14px',
        background: 'var(--bg-panel)', borderBottom: '1px solid var(--border)',
      }}>
        <span style={{ color: 'var(--logo-color)', fontWeight: 700, fontSize: '12px', letterSpacing: '0.07em', textTransform: 'uppercase' }}>
          {campaignName}
        </span>
        <span style={{ flex: 1 }} />
        <span style={{ padding: '4px 10px', borderRadius: '7px', background: 'var(--bg-hover)', border: '1px solid var(--border-input)', color: 'var(--text-2)', fontSize: '11.5px' }}>📋 Fichas</span>
      </div>
      <div style={{ padding: '18px 20px', flex: 1 }}>
        <div style={{ fontFamily: 'var(--font-display)', color: 'var(--text-1)', fontSize: '22px', fontWeight: 700, marginBottom: '6px' }}>
          La Torre Olvidada
        </div>
        <div style={{ color: 'var(--text-3)', fontSize: '13px', lineHeight: 1.6, marginBottom: '14px' }}>
          Los aventureros cruzan el umbral. <strong style={{ color: 'var(--strong)' }}>Algo se mueve</strong> entre las sombras y{' '}
          <span style={{ color: 'var(--accent-2)', textDecoration: 'underline' }}>un viejo enlace</span> lleva a otra página.
        </div>
        <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap' }}>
          <div style={{
            flex: '1 1 160px', padding: '10px 12px', background: 'var(--bg-card)', border: '1px solid var(--border-card)',
            borderRadius: '8px', color: 'var(--text-2)', fontSize: '12.5px',
          }}>
            <div style={{ fontFamily: 'var(--font-display)', color: 'var(--accent-2)', fontWeight: 600, marginBottom: '2px' }}>Personaje</div>
            Una tarjeta de la wiki
          </div>
          <Button variant="primary" size="sm">Botón</Button>
        </div>
      </div>
    </div>
  );
}

// Formulario de un tema (nuevo o existente).
function ThemeForm({ ctx, initial, onDone }) {
  const { campaign } = ctx;
  const apiBase = `/api/campaigns/${encodeURIComponent(campaign.id)}`;
  const isNew = !initial.id;
  const [draft, setDraft] = useState(() => ({ name: initial.name || '', imageDim: initial.imageDim ?? 0.6, ...core(initial) }));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const fileRef = useRef(null);
  const set = patch => setDraft(d => ({ ...d, ...patch }));

  // El tema guardado (para la imagen, que se sube aparte).
  const stored = (campaign.themes || []).find(t => t.id === initial.id);
  const imageUrl = stored?.imageUrl || null;

  const save = async () => {
    setBusy(true); setError(null);
    try {
      if (isNew) await api(`${apiBase}/themes`, { method: 'POST', body: draft });
      else await api(`${apiBase}/themes?id=${encodeURIComponent(initial.id)}`, { method: 'PUT', body: draft });
      await ctx.reload({ pages: false });
      onDone();
    } catch (err) { setError(err.message); setBusy(false); }
  };

  const uploadImage = async e => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setBusy(true); setError(null);
    try {
      await api(`${apiBase}/theme-bg?id=${encodeURIComponent(initial.id)}`, { method: 'POST', file });
      await ctx.reload({ pages: false });
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  };

  const removeImage = async () => {
    setBusy(true); setError(null);
    try {
      await api(`${apiBase}/theme-bg?id=${encodeURIComponent(initial.id)}`, { method: 'DELETE' });
      await ctx.reload({ pages: false });
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  };

  return (
    <div style={{ border: '1px solid var(--border)', borderRadius: '10px', padding: '16px', background: 'var(--bg-card)' }}>
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)', gap: '20px' }} className="theme-editor-grid">
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', minWidth: 0 }}>
          <div>
            <Label>Nombre</Label>
            <Input value={draft.name} onChange={e => set({ name: e.target.value })} placeholder="Ej.: La Corte de las Sombras" maxLength={40} autoFocus />
          </div>
          <div>
            <Label hint="rellena los colores de un tema general">Partir de</Label>
            <Select value="" onChange={e => { if (e.target.value) set(core(PRESETS[e.target.value])); }}>
              <option value="">Elige un tema…</option>
              {Object.entries(PRESETS).map(([k, p]) => <option key={k} value={k}>{p.name}</option>)}
            </Select>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))', gap: '8px' }}>
            {COLOR_LABELS.map(([field, label, hint]) => (
              <label key={field} title={hint} style={{
                display: 'flex', alignItems: 'center', gap: '8px', padding: '6px 8px', borderRadius: '8px',
                background: 'var(--bg-input)', border: '1px solid var(--border-input)', cursor: 'pointer',
              }}>
                <input type="color" value={draft[field]} onChange={e => set({ [field]: e.target.value })}
                  style={{ width: '28px', height: '28px', border: 'none', padding: 0, background: 'transparent', cursor: 'pointer' }} />
                <span style={{ color: 'var(--text-3)', fontSize: '12.5px' }}>{label}</span>
              </label>
            ))}
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))', gap: '8px' }}>
            <div>
              <Label>Letra de los títulos</Label>
              <Select value={draft.font} onChange={e => set({ font: e.target.value })}>
                {Object.entries(FONTS).map(([k, f]) => <option key={k} value={k}>{f.label}</option>)}
              </Select>
            </div>
            <div>
              <Label>Fondo</Label>
              <Select value={draft.style} onChange={e => set({ style: e.target.value })}>
                <option value="radial">Oscuro con luces</option>
                <option value="diagonal">Degradado diagonal</option>
              </Select>
            </div>
            <div>
              <Label>Paneles</Label>
              <Select value={draft.glass} onChange={e => set({ glass: e.target.value })}>
                <option value="tinted">Teñidos del acento</option>
                <option value="neutral">Cristal neutro</option>
              </Select>
            </div>
          </div>
          <div>
            <Label hint="opcional, hasta 4 MB">Imagen de fondo</Label>
            {isNew ? (
              <div style={{ color: 'var(--text-5)', fontSize: '12.5px' }}>Guarda el tema y luego podrás añadirle una imagen.</div>
            ) : (
              <>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                  <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp,image/gif" hidden onChange={uploadImage} />
                  <Button size="sm" onClick={() => fileRef.current?.click()} disabled={busy}>{imageUrl ? 'Cambiar imagen' : 'Subir imagen'}</Button>
                  {imageUrl && <Button size="sm" variant="ghost" onClick={removeImage} disabled={busy}>Quitar</Button>}
                </div>
                {imageUrl && (
                  <label style={{ display: 'flex', alignItems: 'center', gap: '10px', marginTop: '10px', color: 'var(--text-4)', fontSize: '12.5px' }}>
                    Oscurecer
                    <input type="range" min="0" max="0.92" step="0.02" value={draft.imageDim}
                      onChange={e => set({ imageDim: Number(e.target.value) })} style={{ flex: 1, accentColor: 'var(--accent)' }} />
                    <span style={{ width: '36px', textAlign: 'right' }}>{Math.round(draft.imageDim * 100)}%</span>
                  </label>
                )}
              </>
            )}
          </div>
        </div>

        <div style={{ minWidth: 0 }}>
          <Label>Vista previa</Label>
          <Preview draft={draft} imageUrl={imageUrl} campaignName={campaign.name} />
        </div>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginTop: '16px' }}>
        <Button variant="primary" onClick={save} disabled={busy || !draft.name.trim()}>{isNew ? 'Crear tema' : 'Guardar cambios'}</Button>
        <Button variant="ghost" onClick={onDone} disabled={busy}>Cancelar</Button>
      </div>
      <div style={{ marginTop: '10px' }}><ErrorText>{error}</ErrorText></div>
    </div>
  );
}

export default function ThemeEditor({ ctx }) {
  const { campaign } = ctx;
  const themes = campaign.themes || [];
  const [editing, setEditing] = useState(null); // null | 'new' | id
  const [error, setError] = useState(null);

  const remove = async theme => {
    if (!window.confirm(`¿Borrar el tema "${theme.name}"? Quien lo tenga elegido volverá a Arcanum.`)) return;
    setError(null);
    try {
      await api(`/api/campaigns/${encodeURIComponent(campaign.id)}/themes?id=${encodeURIComponent(theme.id)}`, { method: 'DELETE' });
      await ctx.reload({ pages: false });
      if (editing === theme.id) setEditing(null);
    } catch (err) { setError(err.message); }
  };

  return (
    <Card>
      <h2 style={sectionTitle}>Temas de la campaña</h2>
      <p style={{ color: 'var(--text-5)', fontSize: '13px', margin: '0 0 16px', lineHeight: 1.5 }}>
        Crea temas propios para esta campaña. Aparecerán en el selector de colores de todos los miembros, junto a los
        generales, y cada uno elige el que prefiera.
      </p>

      {themes.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginBottom: '14px' }}>
          {themes.map(t => (
            editing === t.id ? (
              <ThemeForm key={t.id} ctx={ctx} initial={t} onDone={() => setEditing(null)} />
            ) : (
              <div key={t.id} style={{
                display: 'flex', alignItems: 'center', gap: '8px', padding: '8px 10px', borderRadius: '9px',
                border: '1px solid var(--border-card)', background: 'var(--bg-card)',
              }}>
                <span style={{ width: '44px', height: '28px', borderRadius: '6px', background: swatch(t), flexShrink: 0, border: '1px solid var(--border)' }} />
                <span style={{ flex: 1, minWidth: 0, color: 'var(--text-1)', fontSize: '14px', fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {t.name}
                  {t.imageUrl && <span style={{ color: 'var(--text-5)', fontWeight: 400, fontSize: '12px' }}>  · con imagen</span>}
                </span>
                <Button size="sm" onClick={() => setEditing(t.id)} disabled={editing !== null}>Editar</Button>
                <Button size="sm" variant="danger" onClick={() => remove(t)} disabled={editing !== null}>Borrar</Button>
              </div>
            )
          ))}
        </div>
      )}

      {editing === 'new' ? (
        <ThemeForm ctx={ctx} initial={{ ...PRESETS.arcanum, name: '' }} onDone={() => setEditing(null)} />
      ) : (
        <Button onClick={() => setEditing('new')} disabled={editing !== null}>＋ Nuevo tema</Button>
      )}

      <style>{`@media (max-width: 760px) { .theme-editor-grid { grid-template-columns: minmax(0, 1fr) !important; } }`}</style>
      <div style={{ marginTop: '10px' }}><ErrorText>{error}</ErrorText></div>
    </Card>
  );
}
