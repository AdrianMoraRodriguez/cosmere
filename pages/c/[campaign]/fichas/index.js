import Link from 'next/link';
import { useRouter } from 'next/router';
import { useEffect, useRef, useState } from 'react';
import CampaignShell from '../../../../components/CampaignShell';
import { Avatar, Button, ErrorText, Input, Label, Loading, Modal } from '../../../../components/ui';
import { api } from '../../../../lib/client';
import { campaignBase } from '../../../../lib/wiki';
import { sheetSummaryItems } from '../../../../lib/sheetTemplates';

function NewSheetModal({ open, onClose, ctx }) {
  const router = useRouter();
  const [name, setName] = useState('');
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const fileRef = useRef(null);

  useEffect(() => { if (open) { setName(''); setFile(null); setPreview(null); setError(null); } }, [open]);
  useEffect(() => {
    if (!file) return undefined;
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const base = `/api/campaigns/${encodeURIComponent(ctx.campaign.id)}/sheets`;
  const create = async e => {
    e.preventDefault();
    setBusy(true); setError(null);
    try {
      const { id } = await api(base, { method: 'POST', body: { character_name: name.trim() } });
      if (file) {
        try { await api(`${base}/${id}/image`, { method: 'POST', file }); } catch { /* la foto se puede subir luego */ }
      }
      router.push(`${campaignBase(ctx.campaign.id)}/fichas/${id}?editar=1`);
    } catch (err) { setError(err.message); setBusy(false); }
  };

  return (
    <Modal open={open} onClose={onClose} title="Nueva ficha" width={460}>
      <form onSubmit={create} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
        <div style={{ display: 'flex', gap: '14px', alignItems: 'center' }}>
          <button type="button" onClick={() => fileRef.current?.click()} title="Elegir foto" style={{ padding: 0, border: 'none', background: 'none', cursor: 'pointer' }}>
            <Avatar name={name || '?'} url={preview} size={72} square ring />
          </button>
          <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp,image/gif" hidden onChange={e => setFile(e.target.files?.[0] || null)} />
          <div style={{ flex: 1 }}>
            <Label>Nombre del personaje</Label>
            <Input value={name} onChange={e => setName(e.target.value)} maxLength={80} autoFocus placeholder="Ej.: Bokao Nel" />
            <div style={{ color: 'var(--text-6)', fontSize: '11.5px', marginTop: '6px' }}>Pulsa el recuadro para ponerle foto (opcional).</div>
          </div>
        </div>
        <div style={{ color: 'var(--text-5)', fontSize: '12.5px' }}>
          Plantilla: <strong style={{ color: 'var(--text-3)' }}>{templateName(ctx.campaign.sheetTemplate)}</strong>. Después de crearla rellenas el resto.
        </div>
        <ErrorText>{error}</ErrorText>
        <div style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end' }}>
          <Button type="button" variant="ghost" onClick={onClose}>Cancelar</Button>
          <Button type="submit" variant="primary" disabled={busy || !name.trim()}>{busy ? 'Creando…' : 'Crear ficha'}</Button>
        </div>
      </form>
    </Modal>
  );
}

const PRESET_NAMES = { basica: 'Básica', cosmere: 'Cosmere RPG', dnd5e: 'D&D 5e', daggerheart: 'Daggerheart', coc7: 'La Llamada de Cthulhu 7ª', custom: 'Personalizada' };
function templateName(t) { return PRESET_NAMES[t?.preset] || 'Personalizada'; }

function SheetList({ ctx }) {
  const [sheets, setSheets] = useState(null);
  const [error, setError] = useState(null);
  const [creating, setCreating] = useState(false);
  const base = campaignBase(ctx.campaign.id);
  const template = ctx.campaign.sheetTemplate;
  const mainIds = new Set(ctx.members.map(m => m.mainCharacter?.id).filter(Boolean));

  useEffect(() => {
    api(`/api/campaigns/${encodeURIComponent(ctx.campaign.id)}/sheets`)
      .then(d => setSheets(d.sheets)).catch(err => setError(err.message));
  }, [ctx.campaign.id]);

  if (error) return <div style={{ padding: '48px', color: 'var(--text-4)' }}>{error}</div>;
  if (!sheets) return <Loading />;

  // Primero las tuyas; luego las de cada jugador (el DM ve las de todos).
  const sorted = [...sheets].sort((x, y) => {
    if ((x.username === ctx.me.username) !== (y.username === ctx.me.username)) return x.username === ctx.me.username ? -1 : 1;
    return x.username.localeCompare(y.username, 'es') || x.character_name.localeCompare(y.character_name, 'es');
  });

  return (
    <div style={{ padding: '32px 36px', maxWidth: '1200px' }}>
      <div style={{ display: 'flex', alignItems: 'flex-end', gap: '16px', marginBottom: '24px', flexWrap: 'wrap' }}>
        <div style={{ flex: 1 }}>
          <h1 style={{ color: 'var(--text-1)', fontSize: '26px', fontWeight: 700, margin: 0 }}>Fichas de personaje</h1>
          <p style={{ color: 'var(--text-5)', fontSize: '14px', margin: '6px 0 0' }}>
            {ctx.isDM ? 'Ves las fichas de todos los jugadores.' : 'Tus personajes en esta campaña.'} Plantilla: {templateName(template)}
            {ctx.isDM && <> · <Link href={`${base}/ajustes#plantilla`} style={{ color: 'var(--accent-2)' }}>cambiar</Link></>}
          </p>
        </div>
        <Button variant="primary" onClick={() => setCreating(true)}>＋ Nueva ficha</Button>
      </div>

      {sheets.length === 0 && (
        <div style={{ padding: '60px 20px', textAlign: 'center', color: 'var(--text-5)', border: '1px dashed var(--border)', borderRadius: '14px' }}>
          <div style={{ fontSize: '40px', marginBottom: '10px' }}>📜</div>
          Todavía no hay fichas. Crea la primera con <strong>＋ Nueva ficha</strong>.
        </div>
      )}

      {sorted.length > 0 && (
        <div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(240px, calc(50% - 6px)), 1fr))', gap: 'clamp(10px, 3vw, 18px)', alignItems: 'stretch' }}>
            {sorted.map(s => {
              const items = sheetSummaryItems(template, s.data);
              const short = items.filter(i => i.short);
              const long = items.filter(i => !i.short);
              return (
                <Link key={s.id} href={`${base}/fichas/${s.id}`} style={{
                  textDecoration: 'none', display: 'flex', flexDirection: 'column', minWidth: 0,
                  background: 'var(--bg-card)', border: '1px solid var(--border-card)', borderRadius: '14px', overflow: 'hidden',
                  transition: 'transform 0.2s, border-color 0.2s',
                }}
                  onMouseEnter={e => { e.currentTarget.style.borderColor = 'var(--accent-dim)'; e.currentTarget.style.transform = 'translateY(-3px)'; }}
                  onMouseLeave={e => { e.currentTarget.style.borderColor = 'var(--border-card)'; e.currentTarget.style.transform = 'none'; }}
                >
                  {s.imageUrl ? (
                    <img src={s.imageUrl} alt="" style={{ width: '100%', aspectRatio: '16 / 9', objectFit: 'cover', display: 'block', flexShrink: 0 }} />
                  ) : (
                    <div style={{ aspectRatio: '16 / 9', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '46px', background: 'linear-gradient(135deg, var(--bg-hover), var(--bg-card))', flexShrink: 0 }}>👤</div>
                  )}
                  <div style={{ padding: '16px 18px', flex: 1, display: 'flex', flexDirection: 'column', gap: '10px', minWidth: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'flex-start', gap: '6px' }}>
                      <h3 style={{ color: 'var(--text-1)', fontFamily: 'var(--font-display)', fontSize: '18px', fontWeight: 700, margin: 0, flex: 1, lineHeight: 1.25, overflowWrap: 'anywhere' }}>{s.character_name}</h3>
                      {mainIds.has(s.id) && <span title="Personaje principal" style={{ fontSize: '14px', lineHeight: 1.6 }}>⭐</span>}
                    </div>
                    {short.length > 0 && (
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                        {short.map(i => (
                          <span key={i.label} style={{ padding: '3px 9px', borderRadius: '99px', background: 'var(--bg-hover)', border: '1px solid var(--border-card)', color: 'var(--text-3)', fontSize: '12px', whiteSpace: 'nowrap' }}>
                            {i.label} <strong style={{ color: 'var(--text-1)' }}>{i.value}</strong>
                          </span>
                        ))}
                      </div>
                    )}
                    {long.map(i => (
                      <div key={i.label} style={{ color: 'var(--text-3)', fontSize: '13px', lineHeight: 1.45, overflowWrap: 'anywhere' }}>
                        <strong style={{ color: 'var(--text-2)' }}>{i.label}:</strong> {i.value}
                      </div>
                    ))}
                    {ctx.isDM && s.username !== ctx.me.username && (
                      <div style={{ marginTop: 'auto', paddingTop: '10px', borderTop: '1px solid var(--border-card)', display: 'flex', alignItems: 'center', gap: '7px', color: 'var(--text-5)', fontSize: '12.5px' }}>
                        <Avatar name={s.username} url={ctx.members.find(m => m.username === s.username)?.avatarUrl} size={20} />
                        {s.username}
                      </div>
                    )}
                  </div>
                </Link>
              );
            })}
          </div>
        </div>
      )}

      <NewSheetModal open={creating} onClose={() => setCreating(false)} ctx={ctx} />
    </div>
  );
}

export default function SheetsPage() {
  return <CampaignShell>{ctx => <SheetList ctx={ctx} />}</CampaignShell>;
}
