// Mi cuenta → Notificaciones y app: activar las notificaciones en este
// dispositivo e instalar la web como app.

import { useEffect, useState } from 'react';
import { Button, Card, ErrorText } from './ui';
import { currentSubscription, disablePush, enablePush, needsInstallForPush, pushSupported } from '../lib/push';

export default function AppSettingsCard() {
  const [state, setState] = useState('loading'); // loading | unsupported | off | on
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [installEvent, setInstallEvent] = useState(null);
  const [installed, setInstalled] = useState(false);
  const [iosHint, setIosHint] = useState(false);

  useEffect(() => {
    setIosHint(needsInstallForPush());
    setInstalled(window.matchMedia?.('(display-mode: standalone)').matches || navigator.standalone === true);
    if (!pushSupported()) { setState('unsupported'); return; }
    currentSubscription().then(sub => setState(sub && Notification.permission === 'granted' ? 'on' : 'off')).catch(() => setState('off'));
    const onPrompt = e => { e.preventDefault(); setInstallEvent(e); };
    window.addEventListener('beforeinstallprompt', onPrompt);
    return () => window.removeEventListener('beforeinstallprompt', onPrompt);
  }, []);

  const toggle = async () => {
    setBusy(true); setError(null);
    try {
      if (state === 'on') { await disablePush(); setState('off'); }
      else { await enablePush(); setState('on'); }
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  };

  const install = async () => {
    installEvent.prompt();
    const choice = await installEvent.userChoice.catch(() => null);
    if (choice?.outcome === 'accepted') setInstalled(true);
    setInstallEvent(null);
  };

  const p = { color: 'var(--text-5)', fontSize: '13px', margin: '0 0 12px', lineHeight: 1.55 };
  return (
    <Card>
      <h2 style={{ color: 'var(--text-1)', fontSize: '16px', margin: '0 0 6px' }}>Notificaciones y app</h2>
      <p style={p}>
        Recibe un aviso en este dispositivo cuando te escriban o cuando el DM te revele algo, aunque no tengas la web abierta.
        Se activa en cada dispositivo por separado.
      </p>

      {state === 'unsupported' && !iosHint && (
        <div style={{ color: 'var(--text-4)', fontSize: '13px' }}>Este navegador no admite notificaciones.</div>
      )}
      {iosHint && (
        <div style={{ ...p, color: 'var(--text-3)', background: 'var(--bg-input)', border: '1px solid var(--border-card)', borderRadius: '10px', padding: '10px 12px' }}>
          📱 En iPhone o iPad, primero instala la web: pulsa <strong>Compartir</strong> (el cuadrado con la flecha) →
          <strong> Añadir a pantalla de inicio</strong>. Ábrela desde el icono nuevo y activa aquí las notificaciones.
        </div>
      )}
      {(state === 'on' || state === 'off') && (
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap', marginBottom: '14px' }}>
          <Button variant={state === 'on' ? 'secondary' : 'primary'} onClick={toggle} disabled={busy}>
            {busy ? '…' : state === 'on' ? 'Desactivar en este dispositivo' : '🔔 Activar notificaciones'}
          </Button>
          {state === 'on' && <span style={{ color: '#86efac', fontSize: '13px' }}>✓ Activadas en este dispositivo</span>}
        </div>
      )}
      <ErrorText>{error}</ErrorText>

      <div style={{ borderTop: '1px solid var(--border)', paddingTop: '12px', marginTop: '4px' }}>
        <div style={{ color: 'var(--text-2)', fontSize: '14px', fontWeight: 600, marginBottom: '4px' }}>Instalar como app</div>
        {installed ? (
          <div style={{ color: 'var(--text-5)', fontSize: '13px' }}>✓ Estás usando Arcanum como app.</div>
        ) : installEvent ? (
          <Button onClick={install}>📲 Instalar Arcanum</Button>
        ) : (
          <div style={{ color: 'var(--text-5)', fontSize: '13px', lineHeight: 1.55 }}>
            En Android o en el ordenador (Chrome, Edge): menú del navegador → <strong>Instalar Arcanum</strong> o <strong>Añadir a pantalla de inicio</strong>.
            En iPhone: <strong>Compartir → Añadir a pantalla de inicio</strong>.
          </div>
        )}
      </div>
    </Card>
  );
}
