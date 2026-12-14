// Aviso a los jugadores cuando el DM empieza un combate (en tiempo real).

import Link from 'next/link';
import { useRouter } from 'next/router';
import { useEffect, useRef, useState } from 'react';
import { useLive } from '../lib/live';

export default function CombatToast({ campaignId, isDM }) {
  const router = useRouter();
  const { activeMapId } = useLive(campaignId);
  const prev = useRef(undefined);
  const [show, setShow] = useState(false);

  useEffect(() => {
    // La primera vez solo se apunta el estado (no es un combate «nuevo»).
    if (prev.current === undefined) { prev.current = activeMapId; return; }
    if (activeMapId && activeMapId !== prev.current && !isDM && router.pathname !== '/c/[campaign]/combate') {
      setShow(true);
      try { navigator.vibrate?.([120, 80, 120]); } catch { /* nada */ }
    }
    if (!activeMapId) setShow(false);
    prev.current = activeMapId;
  }, [activeMapId, isDM, router.pathname]);

  useEffect(() => { if (router.pathname === '/c/[campaign]/combate') setShow(false); }, [router.pathname]);

  if (!show) return null;
  return (
    <div role="alert" style={{
      position: 'fixed', left: '50%', top: 'calc(14px + env(safe-area-inset-top))', transform: 'translateX(-50%)', zIndex: 800,
      width: 'min(440px, calc(100% - 24px))', display: 'flex', alignItems: 'center', gap: '12px', padding: '12px 14px',
      borderRadius: '14px', background: 'linear-gradient(135deg, rgba(127,29,29,0.96), rgba(69,10,10,0.96))',
      border: '1px solid rgba(248,113,113,0.6)', boxShadow: '0 12px 40px rgba(0,0,0,0.55), 0 0 24px rgba(239,68,68,0.35)',
      animation: 'arcanum-show-in 0.35s ease-out',
    }}>
      <style>{'@keyframes arcanum-show-in { from { opacity: 0; transform: translate(-50%, -10px); } to { opacity: 1; transform: translate(-50%, 0); } }'}</style>
      <span style={{ fontSize: '28px' }}>⚔️</span>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ color: '#fff', fontWeight: 800, fontSize: '15px', fontFamily: 'var(--font-display, inherit)' }}>¡Combate!</div>
        <div style={{ color: '#fecaca', fontSize: '12.5px' }}>El DM ha empezado un combate.</div>
      </div>
      <Link href={`/c/${encodeURIComponent(campaignId)}/combate`} onClick={() => setShow(false)} style={{
        padding: '8px 14px', borderRadius: '10px', background: '#fff', color: '#7f1d1d', fontWeight: 800, fontSize: '13.5px', textDecoration: 'none', flexShrink: 0,
      }}>Ir al mapa</Link>
      <button type="button" onClick={() => setShow(false)} aria-label="Cerrar" style={{ background: 'none', border: 'none', color: '#fecaca', fontSize: '16px', cursor: 'pointer', padding: '4px' }}>✕</button>
    </div>
  );
}
