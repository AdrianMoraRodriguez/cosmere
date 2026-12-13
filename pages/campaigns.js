import Link from 'next/link';
import { useRouter } from 'next/router';
import { useEffect, useState } from 'react';
import AppHeader from '../components/AppHeader';
import { Badge, Button, ErrorText, Input, Label, Loading, Modal, RoleBadge, Screen, font } from '../components/ui';
import { api } from '../lib/client';

function CampaignCard({ campaign }) {
  return (
    <Link href={`/c/${encodeURIComponent(campaign.id)}/wiki`} style={{ textDecoration: 'none' }}>
      <div
        style={{
          background: 'var(--bg-card)', border: '1px solid var(--border-card)', borderRadius: '14px',
          padding: '20px', height: '100%', boxSizing: 'border-box', display: 'flex', flexDirection: 'column',
          gap: '14px', transition: 'border-color 0.2s, transform 0.2s', cursor: 'pointer',
        }}
        onMouseEnter={e => { e.currentTarget.style.borderColor = 'var(--accent)'; e.currentTarget.style.transform = 'translateY(-2px)'; }}
        onMouseLeave={e => { e.currentTarget.style.borderColor = 'var(--border-card)'; e.currentTarget.style.transform = 'none'; }}
      >
        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '10px' }}>
          <div style={{
            width: '56px', height: '56px', borderRadius: '12px', background: 'var(--bg-hover)',
            border: '1px solid var(--border)', display: 'flex', alignItems: 'center', justifyContent: 'center',
            overflow: 'hidden', flexShrink: 0, fontSize: '26px',
          }}>
            {campaign.icon
              ? <img src={campaign.icon} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
              : '🎲'}
          </div>
          {campaign.unread > 0 && <Badge tone="warn">{campaign.unread} sin leer</Badge>}
        </div>
        <div>
          <div style={{ color: 'var(--text-1)', fontSize: '16px', fontWeight: 700, marginBottom: '8px' }}>{campaign.name}</div>
          <RoleBadge role={campaign.role} />
        </div>
      </div>
    </Link>
  );
}

function NewCampaignCard({ onClick }) {
  return (
    <button
      onClick={onClick}
      style={{
        background: 'transparent', border: '1.5px dashed var(--border-input)', borderRadius: '14px',
        padding: '20px', minHeight: '170px', display: 'flex', flexDirection: 'column', alignItems: 'center',
        justifyContent: 'center', gap: '8px', cursor: 'pointer', color: 'var(--text-4)', fontFamily: font,
        transition: 'border-color 0.2s, color 0.2s',
      }}
      onMouseEnter={e => { e.currentTarget.style.borderColor = 'var(--accent)'; e.currentTarget.style.color = 'var(--text-2)'; }}
      onMouseLeave={e => { e.currentTarget.style.borderColor = 'var(--border-input)'; e.currentTarget.style.color = 'var(--text-4)'; }}
    >
      <span style={{ fontSize: '30px', lineHeight: 1 }}>＋</span>
      <span style={{ fontSize: '14px', fontWeight: 600 }}>Crear campaña</span>
      <span style={{ fontSize: '12px', color: 'var(--text-6)' }}>Serás su DM</span>
    </button>
  );
}

export default function CampaignsPage() {
  const router = useRouter();
  const [me, setMe] = useState(null);
  const [loadError, setLoadError] = useState(null);

  const [createOpen, setCreateOpen] = useState(false);
  const [name, setName] = useState('');
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState(null);

  const [joinOpen, setJoinOpen] = useState(false);
  const [code, setCode] = useState('');
  const [joinError, setJoinError] = useState(null);

  useEffect(() => {
    api('/api/me').then(setMe).catch(err => { if (err.status !== 401) setLoadError(err.message); });
  }, []);

  const create = async e => {
    e.preventDefault();
    setCreating(true);
    setCreateError(null);
    try {
      const { id } = await api('/api/campaigns', { method: 'POST', body: { name } });
      router.push(`/c/${encodeURIComponent(id)}/ajustes?nueva=1`);
    } catch (err) {
      setCreateError(err.message);
      setCreating(false);
    }
  };

  const join = e => {
    e.preventDefault();
    // Acepta tanto el código como el enlace completo de invitación.
    const clean = code.trim().split('/').filter(Boolean).pop() || '';
    if (!clean) { setJoinError('Escribe el código'); return; }
    router.push(`/unirse/${encodeURIComponent(clean)}`);
  };

  if (loadError) return <Screen><div style={{ color: '#f87171' }}>{loadError}</div></Screen>;
  if (!me) return <Loading />;

  return (
    <div style={{ minHeight: '100vh', fontFamily: font }}>
      <AppHeader username={me.username} avatarUrl={me.avatarUrl} />

      <main style={{ maxWidth: '1100px', margin: '0 auto', padding: '36px 24px' }}>
        <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: '16px', flexWrap: 'wrap', marginBottom: '28px' }}>
          <div>
            <h1 style={{ color: 'var(--text-1)', fontSize: '26px', fontWeight: 700, margin: 0 }}>Campañas</h1>
            <p style={{ color: 'var(--text-5)', fontSize: '14px', margin: '6px 0 0' }}>
              {me.campaigns.length === 0
                ? 'Todavía no estás en ninguna campaña.'
                : `Estás en ${me.campaigns.length} ${me.campaigns.length === 1 ? 'campaña' : 'campañas'}.`}
            </p>
          </div>
          <Button onClick={() => { setJoinOpen(true); setJoinError(null); }}>🔑 Unirme con un código</Button>
        </div>

        {me.campaigns.length === 0 && (
          <div style={{
            marginBottom: '22px', padding: '22px 24px', borderRadius: '14px', background: 'var(--bg-card)',
            border: '1px solid var(--accent-dim)', display: 'flex', gap: '18px', alignItems: 'center', flexWrap: 'wrap',
          }}>
            <div style={{ fontSize: '38px' }}>🎲</div>
            <div style={{ flex: 1, minWidth: '240px' }}>
              <div style={{ color: 'var(--text-1)', fontFamily: 'var(--font-display)', fontSize: '20px', fontWeight: 700 }}>¡Bienvenido/a, {me.username}!</div>
              <div style={{ color: 'var(--text-4)', fontSize: '14px', marginTop: '4px', lineHeight: 1.5 }}>
                Si eres el DM, crea tu campaña. Si vas a jugar, pide a tu DM su código de invitación y únete.
              </div>
            </div>
            <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
              <Button variant="primary" onClick={() => { setCreateOpen(true); setCreateError(null); }}>＋ Crear campaña</Button>
              <Button onClick={() => { setJoinOpen(true); setJoinError(null); }}>🔑 Tengo un código</Button>
            </div>
          </div>
        )}

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(230px, 1fr))', gap: '16px' }}>
          {me.campaigns.map(c => <CampaignCard key={c.id} campaign={c} />)}
          <NewCampaignCard onClick={() => { setCreateOpen(true); setCreateError(null); }} />
        </div>

        {!me.telegramLinked && (
          <p style={{ color: 'var(--text-6)', fontSize: '12.5px', marginTop: '28px' }}>
            💬 ¿Quieres recibir los mensajes en Telegram? Vincúlalo desde <Link href="/cuenta" style={{ color: 'var(--accent-2)' }}>Mi cuenta</Link>.
          </p>
        )}
      </main>

      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Nueva campaña">
        <form onSubmit={create} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <div>
            <Label>Nombre</Label>
            <Input autoFocus value={name} onChange={e => setName(e.target.value)} placeholder="Ej: La Llamada de Cthulhu" maxLength={80} />
          </div>
          <p style={{ color: 'var(--text-5)', fontSize: '12.5px', margin: 0, lineHeight: 1.5 }}>
            Serás el DM. Después podrás subir un icono e invitar a tus jugadores.
          </p>
          <ErrorText>{createError}</ErrorText>
          <div style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end' }}>
            <Button type="button" onClick={() => setCreateOpen(false)}>Cancelar</Button>
            <Button type="submit" variant="primary" disabled={creating || !name.trim()}>
              {creating ? 'Creando…' : 'Crear campaña'}
            </Button>
          </div>
        </form>
      </Modal>

      <Modal open={joinOpen} onClose={() => setJoinOpen(false)} title="Unirme a una campaña">
        <form onSubmit={join} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <div>
            <Label hint="o pega el enlace de invitación">Código</Label>
            <Input autoFocus value={code} onChange={e => setCode(e.target.value)} placeholder="Ej: hK3mPq8vXz" />
          </div>
          <ErrorText>{joinError}</ErrorText>
          <div style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end' }}>
            <Button type="button" onClick={() => setJoinOpen(false)}>Cancelar</Button>
            <Button type="submit" variant="primary">Continuar</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
