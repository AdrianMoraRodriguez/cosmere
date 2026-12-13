import { useState, useEffect } from 'react';
import Head from 'next/head';
import { useRouter } from 'next/router';
import { BRAND, BrandScreen, Divider, Emblem, OrnateCard, Wordmark } from '../components/brand/Brand';

export default function Register() {
  const router = useRouter();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [password2, setPassword2] = useState('');
  const [code, setCode] = useState('');
  const [website, setWebsite] = useState('');   // campo trampa para bots
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [focusedField, setFocusedField] = useState(null);
  const [open, setOpen] = useState(true);

  useEffect(() => {
    fetch('/api/me', { credentials: 'same-origin' }).then(res => { if (res.ok) router.replace('/campaigns'); }).catch(() => {});
    fetch('/api/register').then(r => r.json()).then(d => setOpen(Boolean(d.open))).catch(() => {});
    if (typeof router.query.codigo === 'string') setCode(router.query.codigo);
  }, [router.query.codigo]); // eslint-disable-line react-hooks/exhaustive-deps

  const submit = async e => {
    e.preventDefault();
    setError('');
    if (password !== password2) { setError('Las contraseñas no coinciden'); return; }
    setLoading(true);
    try {
      // Acepta el código suelto o el enlace de invitación completo.
      const clean = code.trim().replace(/^.*\/unirse\//, '').replace(/[/?#].*$/, '');
      const res = await fetch('/api/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: username.trim(), password, code: clean || undefined, website }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) { setError(data?.message || 'No se pudo crear la cuenta'); return; }
      router.push(data.campaignId ? `/c/${encodeURIComponent(data.campaignId)}/wiki` : '/campaigns?bienvenida=1');
    } catch {
      setError('Error al conectar con el servidor');
    } finally {
      setLoading(false);
    }
  };

  const label = {
    color: BRAND.gold, fontFamily: BRAND.display, fontSize: '11px', fontWeight: 600,
    letterSpacing: '0.18em', textTransform: 'uppercase',
  };
  const input = field => ({
    width: '100%', padding: '11px 14px', background: 'rgba(5,4,9,0.65)', borderRadius: '4px', color: '#f1ead8',
    border: `1px solid ${focusedField === field ? BRAND.gold : 'rgba(217,180,90,0.22)'}`, fontSize: '15px', outline: 'none',
    boxShadow: focusedField === field ? '0 0 0 3px rgba(217,180,90,0.12), 0 0 18px rgba(123,75,196,0.25)' : 'none',
    fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif", boxSizing: 'border-box',
  });
  const field = (id, text, props, hint) => (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '7px' }}>
      <label htmlFor={id} style={label}>{text}{hint && <span style={{ color: 'rgba(241,234,216,0.4)', letterSpacing: '0.04em', textTransform: 'none', fontFamily: 'inherit', fontWeight: 400, marginLeft: '6px' }}>{hint}</span>}</label>
      <input id={id} {...props} onFocus={() => setFocusedField(id)} onBlur={() => setFocusedField(null)} disabled={loading} style={input(id)} />
    </div>
  );
  const needsCode = !open;
  const disabled = loading || !username.trim() || !password || !password2 || (needsCode && !code.trim());

  return (
    <BrandScreen>
      <Head><title>{`Crear cuenta · ${BRAND.name}`}</title></Head>
      <OrnateCard width={420}>
        <div style={{ textAlign: 'center', marginBottom: '22px' }}>
          <Emblem size={64} style={{ display: 'block', margin: '0 auto 14px' }} />
          <div><Wordmark size={28} /></div>
          <p style={{ margin: '10px 0 0', color: 'rgba(241,234,216,0.62)', fontFamily: BRAND.serif, fontStyle: 'italic', fontSize: '17px' }}>
            Únete a la mesa
          </p>
        </div>
        <Divider style={{ marginBottom: '22px' }} />

        <form onSubmit={submit} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          {field('username', 'Usuario', { type: 'text', value: username, onChange: e => setUsername(e.target.value), autoComplete: 'username', autoFocus: true, placeholder: 'Tu nombre de aventurero', maxLength: 24 }, '2–24 letras, números, . _ -')}
          {field('password', 'Contraseña', { type: 'password', value: password, onChange: e => setPassword(e.target.value), autoComplete: 'new-password', placeholder: 'Mínimo 8 caracteres' })}
          {field('password2', 'Repite la contraseña', { type: 'password', value: password2, onChange: e => setPassword2(e.target.value), autoComplete: 'new-password' })}
          {field('code', 'Código de invitación', { type: 'text', value: code, onChange: e => setCode(e.target.value), placeholder: 'Pega el código o el enlace' }, needsCode ? 'obligatorio' : 'opcional')}
          {/* Campo trampa: oculto para personas, los bots lo rellenan */}
          <input type="text" name="website" value={website} onChange={e => setWebsite(e.target.value)} tabIndex={-1} autoComplete="off" aria-hidden="true"
            style={{ position: 'absolute', left: '-10000px', width: '1px', height: '1px', opacity: 0 }} />

          {!needsCode && (
            <div style={{ color: 'rgba(241,234,216,0.45)', fontSize: '12.5px', lineHeight: 1.5 }}>
              Sin código también puedes entrar: crearás tu propia campaña o te unirás a una más tarde.
            </div>
          )}

          {error && (
            <div role="alert" style={{ background: 'rgba(150,20,30,0.18)', border: '1px solid rgba(239,68,68,0.35)', borderRadius: '4px', padding: '10px 14px', color: '#fca5a5', fontSize: '13px', textAlign: 'center' }}>
              {error}
            </div>
          )}

          <button type="submit" disabled={disabled} style={{
            marginTop: '4px', padding: '12px', borderRadius: '4px', cursor: disabled ? 'not-allowed' : 'pointer',
            background: disabled ? 'rgba(217,180,90,0.08)' : `linear-gradient(180deg, ${BRAND.goldLight} 0%, ${BRAND.gold} 45%, ${BRAND.goldDark} 100%)`,
            border: `1px solid ${disabled ? 'rgba(217,180,90,0.2)' : BRAND.goldLight}`, color: disabled ? 'rgba(217,180,90,0.45)' : '#1a1206',
            fontFamily: BRAND.display, fontSize: '14px', fontWeight: 700, letterSpacing: '0.2em', textTransform: 'uppercase',
          }}>
            {loading ? 'Creando…' : 'Crear cuenta'}
          </button>
        </form>

        <p style={{ margin: '22px 0 0', textAlign: 'center', color: 'rgba(241,234,216,0.45)', fontFamily: BRAND.serif, fontStyle: 'italic', fontSize: '14.5px' }}>
          ¿Ya tienes cuenta? <a href="/login" style={{ color: BRAND.goldLight, fontStyle: 'normal', fontWeight: 600 }}>Entrar</a>
        </p>
      </OrnateCard>
    </BrandScreen>
  );
}
