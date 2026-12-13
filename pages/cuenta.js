import { useEffect, useState } from 'react';
import AppHeader from '../components/AppHeader';
import { Badge, Button, Card, ErrorText, Input, Label, Loading, copyToClipboard, font } from '../components/ui';
import { api } from '../lib/client';
import ImagePicker from '../components/ImagePicker';
import AppSettingsCard from '../components/AppSettingsCard';

function PasswordCard() {
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [next2, setNext2] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [done, setDone] = useState(false);

  const submit = async e => {
    e.preventDefault();
    setError(null);
    setDone(false);
    if (next !== next2) { setError('Las contraseñas nuevas no coinciden'); return; }
    setBusy(true);
    try {
      await api('/api/me/password', { method: 'POST', body: { currentPassword: current, newPassword: next } });
      setDone(true);
      setCurrent(''); setNext(''); setNext2('');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card>
      <h2 style={{ color: 'var(--text-1)', fontSize: '16px', margin: '0 0 16px' }}>Cambiar contraseña</h2>
      <form onSubmit={submit} style={{ display: 'flex', flexDirection: 'column', gap: '14px', maxWidth: '360px' }}>
        <div><Label>Contraseña actual</Label><Input type="password" value={current} onChange={e => setCurrent(e.target.value)} autoComplete="current-password" /></div>
        <div><Label hint="mínimo 8 caracteres">Nueva contraseña</Label><Input type="password" value={next} onChange={e => setNext(e.target.value)} autoComplete="new-password" /></div>
        <div><Label>Repite la nueva contraseña</Label><Input type="password" value={next2} onChange={e => setNext2(e.target.value)} autoComplete="new-password" /></div>
        <ErrorText>{error}</ErrorText>
        {done && <div style={{ color: '#86efac', fontSize: '13px' }}>✓ Contraseña cambiada</div>}
        <div><Button type="submit" variant="primary" disabled={busy || !current || !next}>{busy ? 'Guardando…' : 'Cambiar contraseña'}</Button></div>
      </form>
    </Card>
  );
}

function TelegramCard({ linked, onChange }) {
  const [link, setLink] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [copied, setCopied] = useState(false);

  const generate = async () => {
    setBusy(true); setError(null);
    try { setLink(await api('/api/me/telegram', { method: 'POST' })); }
    catch (err) { setError(err.message); }
    finally { setBusy(false); }
  };

  const unlink = async () => {
    if (!confirm('¿Dejar de recibir los mensajes en Telegram?')) return;
    setBusy(true); setError(null);
    try { await api('/api/me/telegram', { method: 'DELETE' }); onChange(); }
    catch (err) { setError(err.message); }
    finally { setBusy(false); }
  };

  const command = link ? `/vincular ${link.code}` : '';

  return (
    <Card>
      <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '12px' }}>
        <h2 style={{ color: 'var(--text-1)', fontSize: '16px', margin: 0 }}>Telegram</h2>
        {linked ? <Badge tone="ok">Vinculado</Badge> : <Badge>Sin vincular</Badge>}
      </div>
      <p style={{ color: 'var(--text-4)', fontSize: '13px', lineHeight: 1.55, margin: '0 0 16px' }}>
        Recibe en Telegram los mensajes de todas tus campañas y respóndelos desde allí.
      </p>

      {link ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          <div style={{ color: 'var(--text-3)', fontSize: '13px' }}>
            Envía esto al bot{link.botUsername ? <> <a href={`https://t.me/${link.botUsername}`} target="_blank" rel="noopener noreferrer" style={{ color: 'var(--accent-2)' }}>@{link.botUsername}</a></> : ''} (caduca en 15 minutos):
          </div>
          <div style={{ display: 'flex', gap: '8px' }}>
            <code style={{
              flex: 1, background: 'var(--bg-input)', border: '1px solid var(--border-input)', borderRadius: '8px',
              padding: '9px 12px', color: 'var(--text-1)', fontSize: '14px', fontFamily: 'ui-monospace, Menlo, monospace',
            }}>{command}</code>
            <Button onClick={() => copyToClipboard(command).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500); })}>
              {copied ? '✓ Copiado' : 'Copiar'}
            </Button>
          </div>
          <div><Button size="sm" variant="ghost" onClick={() => { setLink(null); onChange(); }}>Ya lo he enviado</Button></div>
        </div>
      ) : (
        <div style={{ display: 'flex', gap: '10px' }}>
          <Button variant="primary" onClick={generate} disabled={busy}>{linked ? 'Vincular otro chat' : 'Generar código'}</Button>
          {linked && <Button variant="danger" onClick={unlink} disabled={busy}>Desvincular</Button>}
        </div>
      )}
      <div style={{ marginTop: '12px' }}><ErrorText>{error}</ErrorText></div>
    </Card>
  );
}

export default function AccountPage() {
  const [me, setMe] = useState(null);
  const load = () => api('/api/me').then(setMe).catch(() => {});
  useEffect(() => { load(); }, []);

  if (!me) return <Loading />;
  return (
    <div style={{ minHeight: '100vh', fontFamily: font }}>
      <AppHeader username={me.username} avatarUrl={me.avatarUrl} title="Mi cuenta" />
      <main style={{ maxWidth: '720px', margin: '0 auto', padding: '36px 24px', display: 'flex', flexDirection: 'column', gap: '18px' }}>
        <h1 style={{ color: 'var(--text-1)', fontSize: '26px', fontWeight: 700, margin: 0 }}>Mi cuenta</h1>
        <p style={{ color: 'var(--text-5)', fontSize: '14px', margin: '-8px 0 0' }}>Usuario: <strong style={{ color: 'var(--text-2)' }}>{me.username}</strong></p>
        <Card>
          <h2 style={{ color: 'var(--text-1)', fontSize: '16px', margin: '0 0 6px' }}>Foto de perfil</h2>
          <p style={{ color: 'var(--text-5)', fontSize: '13px', margin: '0 0 14px' }}>Sale en los mensajes, en Participantes y en tu perfil de cada campaña.</p>
          <ImagePicker url={me.avatarUrl} name={me.username} uploadUrl="/api/me/avatar" onDone={load} size={80} />
        </Card>
        <AppSettingsCard />
        <PasswordCard />
        <TelegramCard linked={me.telegramLinked} onChange={() => { load(); }} />
      </main>
    </div>
  );
}
