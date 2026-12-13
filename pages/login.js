import { useState, useEffect } from 'react';
import Head from 'next/head';
import { useRouter } from 'next/router';
import { BRAND, BrandScreen, Divider, Emblem, OrnateCard, Wordmark } from '../components/brand/Brand';

export default function Login() {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [focusedField, setFocusedField] = useState(null);
  const [registerOpen, setRegisterOpen] = useState(false);
  const router = useRouter();

  useEffect(() => {
    fetch('/api/register').then(r => r.json()).then(d => setRegisterOpen(Boolean(d.open))).catch(() => {});
  }, []);

  // A dónde volver tras iniciar sesión (solo rutas internas).
  const next = typeof router.query.next === 'string' && router.query.next.startsWith('/') && !router.query.next.startsWith('//')
    ? router.query.next
    : '/campaigns';

  // Si ya hay sesión, no tiene sentido mostrar el login.
  useEffect(() => {
    if (!router.isReady) return;
    fetch('/api/me', { credentials: 'same-origin' })
      .then(res => { if (res.ok) router.replace(next); })
      .catch(() => {});
  }, [router.isReady]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await fetch('/api/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password }),
      });
      if (res.ok) {
        router.push(next);
      } else {
        const data = await res.json().catch(() => null);
        setError(data?.message || 'Credenciales inválidas');
      }
    } catch {
      setError('Error al conectar con el servidor');
    } finally {
      setLoading(false);
    }
  };

  const disabled = loading || !username || !password;

  const label = {
    color: BRAND.gold, fontFamily: BRAND.display, fontSize: '11px', fontWeight: 600,
    letterSpacing: '0.18em', textTransform: 'uppercase',
  };
  const inputStyle = (field) => ({
    width: '100%',
    padding: '11px 14px',
    background: 'rgba(5,4,9,0.65)',
    border: `1px solid ${focusedField === field ? BRAND.gold : 'rgba(217,180,90,0.22)'}`,
    borderRadius: '4px',
    color: '#f1ead8',
    fontSize: '15px',
    outline: 'none',
    transition: 'border-color 0.2s, box-shadow 0.2s',
    boxShadow: focusedField === field ? '0 0 0 3px rgba(217,180,90,0.12), 0 0 18px rgba(123,75,196,0.25)' : 'none',
    fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
  });

  return (
    <BrandScreen>
      <Head><title>{`Entrar · ${BRAND.name}`}</title></Head>

      <OrnateCard width={410}>
        {/* Emblema y nombre */}
        <div style={{ textAlign: 'center', marginBottom: '26px' }}>
          <Emblem size={78} style={{ display: 'block', margin: '0 auto 16px' }} />
          <div><Wordmark size={34} /></div>
          <p style={{
            margin: '10px 0 0', color: 'rgba(241,234,216,0.62)', fontFamily: BRAND.serif,
            fontStyle: 'italic', fontSize: '17px',
          }}>
            {BRAND.tagline}
          </p>
        </div>

        <Divider style={{ marginBottom: '24px' }} />

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '7px' }}>
            <label htmlFor="username" style={label}>Usuario</label>
            <input
              id="username"
              type="text"
              placeholder="Tu nombre de aventurero"
              value={username}
              onChange={e => setUsername(e.target.value)}
              onFocus={() => setFocusedField('username')}
              onBlur={() => setFocusedField(null)}
              disabled={loading}
              style={inputStyle('username')}
              autoComplete="username"
              autoFocus
            />
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '7px' }}>
            <label htmlFor="password" style={label}>Contraseña</label>
            <input
              id="password"
              type="password"
              placeholder="••••••••"
              value={password}
              onChange={e => setPassword(e.target.value)}
              onFocus={() => setFocusedField('password')}
              onBlur={() => setFocusedField(null)}
              disabled={loading}
              style={inputStyle('password')}
              autoComplete="current-password"
            />
          </div>

          {error && (
            <div role="alert" style={{
              background: 'rgba(150,20,30,0.18)', border: '1px solid rgba(239,68,68,0.35)', borderRadius: '4px',
              padding: '10px 14px', color: '#fca5a5', fontSize: '13px', textAlign: 'center',
            }}>
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={disabled}
            style={{
              marginTop: '6px',
              padding: '12px',
              background: disabled
                ? 'rgba(217,180,90,0.08)'
                : `linear-gradient(180deg, ${BRAND.goldLight} 0%, ${BRAND.gold} 45%, ${BRAND.goldDark} 100%)`,
              border: `1px solid ${disabled ? 'rgba(217,180,90,0.2)' : BRAND.goldLight}`,
              borderRadius: '4px',
              color: disabled ? 'rgba(217,180,90,0.45)' : '#1a1206',
              fontFamily: BRAND.display,
              fontSize: '14px',
              fontWeight: 700,
              letterSpacing: '0.22em',
              textTransform: 'uppercase',
              cursor: disabled ? 'not-allowed' : 'pointer',
              transition: 'transform 0.15s, box-shadow 0.2s',
              boxShadow: disabled ? 'none' : '0 6px 24px rgba(217,180,90,0.25), inset 0 1px 0 rgba(255,255,255,0.5)',
            }}
            onMouseEnter={e => {
              if (!disabled) {
                e.currentTarget.style.transform = 'translateY(-1px)';
                e.currentTarget.style.boxShadow = '0 8px 32px rgba(217,180,90,0.4), 0 0 24px rgba(123,75,196,0.35), inset 0 1px 0 rgba(255,255,255,0.5)';
              }
            }}
            onMouseLeave={e => {
              e.currentTarget.style.transform = 'translateY(0)';
              if (!disabled) e.currentTarget.style.boxShadow = '0 6px 24px rgba(217,180,90,0.25), inset 0 1px 0 rgba(255,255,255,0.5)';
            }}
          >
            {loading ? 'Abriendo el grimorio…' : 'Entrar'}
          </button>
        </form>

        <p style={{
          margin: '26px 0 0', textAlign: 'center', color: 'rgba(241,234,216,0.38)',
          fontFamily: BRAND.serif, fontStyle: 'italic', fontSize: '14.5px',
        }}>
          {registerOpen ? (
            <>¿Aún no tienes cuenta? <a href="/registro" style={{ color: BRAND.goldLight, fontStyle: 'normal', fontWeight: 600 }}>Créala aquí</a></>
          ) : '¿Aún no tienes cuenta? Pídele al DM una invitación.'}
        </p>
      </OrnateCard>

      <div style={{
        color: 'rgba(217,180,90,0.6)', fontFamily: BRAND.display, fontSize: '11px', letterSpacing: '0.3em', textTransform: 'uppercase',
      }}>
        Que los dados te sean propicios
      </div>
    </BrandScreen>
  );
}
