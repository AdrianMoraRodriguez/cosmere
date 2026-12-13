import Link from 'next/link';
import { useRouter } from 'next/router';
import { useEffect, useState } from 'react';
import CampaignShell from '../../../../components/CampaignShell';
import ImagePicker from '../../../../components/ImagePicker';
import { Avatar, Button, Card, ErrorText, Input, Label, Loading, RoleBadge, Select } from '../../../../components/ui';
import { api } from '../../../../lib/client';
import { campaignBase } from '../../../../lib/wiki';

const textarea = {
  width: '100%', minHeight: '110px', background: 'var(--bg-input)', border: '1px solid var(--border-input)', borderRadius: '8px',
  padding: '10px 12px', color: 'var(--text-2)', fontSize: '14px', fontFamily: 'inherit', lineHeight: 1.55, resize: 'vertical',
  outline: 'none', boxSizing: 'border-box',
};

function CharacterCard({ character, href, children }) {
  return (
    <Card>
      {character ? (
        <div style={{ display: 'flex', gap: '16px', alignItems: 'flex-start' }}>
          <Avatar name={character.name} url={character.imageUrl} size={96} square />
          <div style={{ minWidth: 0, flex: 1 }}>
            <div style={{ color: 'var(--text-1)', fontFamily: 'var(--font-display)', fontSize: '22px', fontWeight: 700 }}>{character.name}</div>
            {character.bio && <p style={{ color: 'var(--text-3)', fontSize: '14px', lineHeight: 1.6, whiteSpace: 'pre-wrap', margin: '8px 0 0' }}>{character.bio}</p>}
            {href && <Link href={href} style={{ display: 'inline-block', marginTop: '10px', color: 'var(--accent-2)', fontSize: '13.5px' }}>Ver la ficha →</Link>}
          </div>
        </div>
      ) : children}
    </Card>
  );
}

function Profile({ ctx }) {
  const router = useRouter();
  const username = typeof router.query.username === 'string' ? router.query.username : '';
  const base = campaignBase(ctx.campaign.id);
  const api_ = `/api/campaigns/${encodeURIComponent(ctx.campaign.id)}`;
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [form, setForm] = useState(null);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);

  const load = async () => {
    try {
      const d = await api(`${api_}/profile?user=${encodeURIComponent(username)}`);
      setData(d);
      setForm({
        bio: d.profile.bio || '',
        mainSheetId: d.profile.mainCharacter?.id || '',
        personaName: d.profile.persona?.name || '',
        personaBio: d.profile.persona?.bio || '',
      });
    } catch (err) { setError(err.message); }
  };
  useEffect(() => { if (username) load(); }, [username, ctx.campaign.id]); // eslint-disable-line react-hooks/exhaustive-deps

  if (error) return <div style={{ padding: '48px', color: 'var(--text-4)' }}>{error}</div>;
  if (!data || !form) return <Loading />;
  const { profile, isMe } = data;
  const canSeeSheet = profile.mainCharacter && (isMe || ctx.isDM);

  const save = async () => {
    setBusy(true); setError(null); setSaved(false);
    try {
      await api(`${api_}/profile`, { method: 'PUT', body: form });
      await Promise.all([load(), ctx.reload({ pages: false })]);
      setSaved(true);
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  };

  const refresh = async () => { await Promise.all([load(), ctx.reload({ pages: false })]); };

  return (
    <div style={{ padding: '32px 36px', maxWidth: '860px', display: 'flex', flexDirection: 'column', gap: '18px' }}>
      <Link href={`${base}/participantes`} style={{ color: 'var(--text-5)', fontSize: '13px', textDecoration: 'none' }}>← Participantes</Link>

      <div style={{ display: 'flex', alignItems: 'center', gap: '18px' }}>
        <Avatar name={profile.username} url={profile.avatarUrl} size={84} ring />
        <div>
          <h1 style={{ color: 'var(--text-1)', fontSize: '28px', fontWeight: 700, margin: 0 }}>{profile.username}</h1>
          <div style={{ marginTop: '6px', display: 'flex', gap: '10px', alignItems: 'center' }}>
            <RoleBadge role={profile.role} />
            {isMe && <Link href="/cuenta" style={{ color: 'var(--accent-2)', fontSize: '12.5px' }}>Cambiar foto de perfil</Link>}
          </div>
        </div>
      </div>

      {!isMe && profile.bio && (
        <Card><p style={{ color: 'var(--text-2)', fontSize: '14.5px', lineHeight: 1.65, whiteSpace: 'pre-wrap', margin: 0 }}>{profile.bio}</p></Card>
      )}

      {profile.role === 'dm' ? (
        !isMe && <CharacterCard character={profile.persona}>
          <div style={{ color: 'var(--text-6)', fontSize: '13px', fontStyle: 'italic' }}>Este DM aún no tiene personaje.</div>
        </CharacterCard>
      ) : (
        <CharacterCard
          character={profile.mainCharacter}
          href={canSeeSheet ? `${base}/fichas/${profile.mainCharacter.id}` : null}
        >
          <div style={{ color: 'var(--text-6)', fontSize: '13px', fontStyle: 'italic' }}>Sin personaje principal.</div>
        </CharacterCard>
      )}

      {isMe && (
        <Card>
          <h2 style={{ color: 'var(--text-1)', fontSize: '16px', margin: '0 0 14px' }}>Mi perfil en {ctx.campaign.name}</h2>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            <div>
              <Label hint="lo ven todos los de la campaña">Sobre mí</Label>
              <textarea style={textarea} value={form.bio} maxLength={2000} onChange={e => setForm({ ...form, bio: e.target.value })}
                placeholder="Cuéntale algo al resto de la mesa…" />
            </div>

            <div>
              <Label>Personaje principal</Label>
              {data.mySheets.length ? (
                <Select value={form.mainSheetId} onChange={e => setForm({ ...form, mainSheetId: e.target.value })}>
                  <option value="">— Ninguno —</option>
                  {data.mySheets.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
                </Select>
              ) : (
                <div style={{ color: 'var(--text-5)', fontSize: '13px' }}>
                  Aún no tienes fichas en esta campaña. <Link href={`${base}/fichas`} style={{ color: 'var(--accent-2)' }}>Crea una</Link> y luego elígela aquí.
                </div>
              )}
              <div style={{ color: 'var(--text-6)', fontSize: '12px', marginTop: '6px' }}>
                En Participantes todos verán su nombre y su foto; el resto de la ficha sigue siendo privada.
              </div>
            </div>

            {profile.role === 'dm' && (
              <div style={{ borderTop: '1px solid var(--border)', paddingTop: '14px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
                <div>
                  <div style={{ color: 'var(--text-1)', fontSize: '15px', fontWeight: 700 }}>👑 Personaje del DM</div>
                  <div style={{ color: 'var(--text-5)', fontSize: '12.5px', marginTop: '2px' }}>
                    Tu personificación en la campaña (Padre Tormenta, Hoid…). Sale en Participantes en lugar de un PJ.
                  </div>
                </div>
                <div><Label>Nombre</Label><Input value={form.personaName} maxLength={60} onChange={e => setForm({ ...form, personaName: e.target.value })} placeholder="Ej.: Padre Tormenta" /></div>
                <div><Label>Descripción</Label><textarea style={textarea} value={form.personaBio} maxLength={2000} onChange={e => setForm({ ...form, personaBio: e.target.value })} /></div>
                <div>
                  <Label>Imagen</Label>
                  {profile.persona ? (
                    <ImagePicker url={profile.persona.imageUrl} name={profile.persona.name} square size={72}
                      uploadUrl={`${api_}/persona-image`} onDone={refresh} label="Cambiar imagen" />
                  ) : (
                    <div style={{ color: 'var(--text-6)', fontSize: '12.5px' }}>Ponle nombre y guarda; luego podrás subirle una imagen.</div>
                  )}
                </div>
              </div>
            )}

            <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
              <Button variant="primary" onClick={save} disabled={busy}>{busy ? 'Guardando…' : 'Guardar perfil'}</Button>
              {saved && <span style={{ color: '#86efac', fontSize: '13px' }}>✓ Guardado</span>}
            </div>
            <ErrorText>{error}</ErrorText>
          </div>
        </Card>
      )}

      {isMe && profile.role === 'dm' && profile.persona && (
        <CharacterCard character={profile.persona} />
      )}
    </div>
  );
}

export default function ProfilePage() {
  return <CampaignShell>{ctx => <Profile ctx={ctx} />}</CampaignShell>;
}
