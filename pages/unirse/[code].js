import Link from 'next/link';
import { useRouter } from 'next/router';
import { useEffect, useState } from 'react';
import { Button, ErrorText, Input, Label, RoleBadge, font } from '../../components/ui';
import { BRAND, BrandScreen, Emblem, OrnateCard, Wordmark, goldButton } from '../../components/brand/Brand';
import { api } from '../../lib/client';

// Página del enlace de invitación: /unirse/CODIGO
// · Con sesión: botón para unirse.
// · Sin sesión: iniciar sesión o crear cuenta (solo se puede crear cuenta con
//   una invitación válida).
export default function JoinPage() {
  const router = useRouter();
  const code = typeof router.query.code === 'string' ? router.query.code : '';

  const [invite, setInvite] = useState(null);
  const [loadError, setLoadError] = useState(null);
  const [mode, setMode] = useState('register');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [password2, setPassword2] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!code) return;
    api(`/api/invites/${encodeURIComponent(code)}`, { redirectOn401: false })
      .then(setInvite)
      .catch(err => setLoadError(err.message));
  }, [code]);

  const goToCampaign = id => router.push(`/c/${encodeURIComponent(id)}/wiki`);

  const joinNow = async () => {
    setBusy(true);
    setError(null);
    try {
      const { campaignId } = await api(`/api/invites/${encodeURIComponent(code)}`, { method: 'POST' });
      goToCampaign(campaignId);
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };

  const submit = async e => {
    e.preventDefault();
    setError(null);
    if (mode === 'register' && password !== password2) { setError('Las contraseñas no coinciden'); return; }
    setBusy(true);
    try {
      if (mode === 'register') {
        const { campaignId } = await api('/api/register', {
          method: 'POST', body: { username, password, code }, redirectOn401: false,
        });
        goToCampaign(campaignId);
      } else {
        await api('/api/login', { method: 'POST', body: { username, password }, redirectOn401: false });
        await joinNow();
      }
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };

  if (loadError) {
    return (
      <BrandScreen>
        <Emblem size={64} number="?" />
        <div style={{ color: 'var(--text-1)', fontSize: '18px', fontWeight: 700 }}>{loadError}</div>
        <Link href="/campaigns" style={{ color: BRAND.goldLight, fontSize: '14px' }}>Ir a mis campañas</Link>
      </BrandScreen>
    );
  }
  if (!invite) {
    return (
      <BrandScreen>
        <Emblem size={64} number="" />
        <div style={{ color: BRAND.gold, fontFamily: BRAND.serif, fontStyle: 'italic', fontSize: '17px' }}>Descifrando la invitación…</div>
      </BrandScreen>
    );
  }

  const tab = active => ({
    flex: 1, padding: '9px', borderRadius: '8px', border: 'none', cursor: 'pointer', fontFamily: font,
    fontSize: '13px', fontWeight: 600,
    background: active ? 'var(--bg-active)' : 'transparent',
    color: active ? 'var(--text-1)' : 'var(--text-4)',
  });

  return (
    <BrandScreen>
      <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
        <Emblem size={44} number="" />
        <Wordmark size={26} />
      </div>
      <OrnateCard width={420} style={{ textAlign: 'left' }}>
        <div style={{ color: BRAND.gold, fontFamily: BRAND.display, fontSize: '11px', textTransform: 'uppercase', letterSpacing: '0.2em', fontWeight: 600 }}>
          Has sido invitado a
        </div>
        <h1 style={{ color: '#f1ead8', fontFamily: BRAND.display, fontSize: '24px', fontWeight: 700, margin: '8px 0 10px' }}>{invite.campaignName}</h1>
        <div style={{ marginBottom: '20px', display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--text-4)', fontSize: '13px' }}>
          Entrarás como <RoleBadge role={invite.role} />
        </div>

        {invite.alreadyMember ? (
          <Button variant="primary" style={{ width: '100%', ...goldButton }} onClick={() => goToCampaign(invite.campaignId)}>
            Ya estás en esta campaña · Entrar
          </Button>
        ) : invite.error ? (
          <ErrorText>{invite.error}. Pide al DM una invitación nueva.</ErrorText>
        ) : invite.loggedIn ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <ErrorText>{error}</ErrorText>
            <Button variant="primary" style={{ width: '100%', ...goldButton }} onClick={joinNow} disabled={busy}>
              {busy ? 'Uniéndote…' : `Unirme a ${invite.campaignName}`}
            </Button>
          </div>
        ) : (
          <>
            <div style={{ display: 'flex', gap: '4px', background: 'var(--bg-input)', padding: '4px', borderRadius: '10px', marginBottom: '18px' }}>
              <button type="button" style={tab(mode === 'register')} onClick={() => { setMode('register'); setError(null); }}>Crear cuenta</button>
              <button type="button" style={tab(mode === 'login')} onClick={() => { setMode('login'); setError(null); }}>Ya tengo cuenta</button>
            </div>
            <form onSubmit={submit} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div>
                <Label hint={mode === 'register' ? '2-24 caracteres' : undefined}>Usuario</Label>
                <Input value={username} onChange={e => setUsername(e.target.value)} autoComplete="username" autoFocus />
              </div>
              <div>
                <Label hint={mode === 'register' ? 'mínimo 8 caracteres' : undefined}>Contraseña</Label>
                <Input type="password" value={password} onChange={e => setPassword(e.target.value)}
                  autoComplete={mode === 'register' ? 'new-password' : 'current-password'} />
              </div>
              {mode === 'register' && (
                <div>
                  <Label>Repite la contraseña</Label>
                  <Input type="password" value={password2} onChange={e => setPassword2(e.target.value)} autoComplete="new-password" />
                </div>
              )}
              <ErrorText>{error}</ErrorText>
              <Button type="submit" variant="primary" disabled={busy || !username || !password} style={goldButton}>
                {busy ? 'Un momento…' : mode === 'register' ? 'Crear cuenta y unirme' : 'Entrar y unirme'}
              </Button>
            </form>
          </>
        )}
      </OrnateCard>
    </BrandScreen>
  );
}
