// Cabecera de las pantallas fuera de una campaña (Campañas, Mi cuenta).

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { font } from './ui';
import { getInitials, logout } from '../lib/client';

export function UserMenu({ username, subtitle }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    const onDown = e => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, []);

  const item = {
    display: 'block', width: '100%', textAlign: 'left', padding: '8px 12px', borderRadius: '7px',
    background: 'transparent', border: 'none', color: 'var(--text-2)', fontSize: '13px',
    textDecoration: 'none', cursor: 'pointer', fontFamily: font, boxSizing: 'border-box',
  };
  const hover = e => { e.currentTarget.style.background = 'var(--bg-hover)'; };
  const unhover = e => { e.currentTarget.style.background = 'transparent'; };

  return (
    <div ref={ref} style={{ position: 'relative', display: 'flex', alignItems: 'center', gap: '10px' }}>
      <div style={{ textAlign: 'right' }}>
        <div style={{ color: 'var(--text-2)', fontSize: '13px', fontWeight: 500 }}>{username}</div>
        {subtitle && <div style={{ color: 'var(--text-6)', fontSize: '11px' }}>{subtitle}</div>}
      </div>
      <button
        onClick={() => setOpen(o => !o)}
        title="Menú de usuario"
        style={{
          width: '33px', height: '33px', borderRadius: '50%', flexShrink: 0,
          background: 'linear-gradient(135deg, var(--accent-dim) 0%, #1a3a8a 100%)',
          border: '1.5px solid var(--accent)', color: '#e2e8f0', fontWeight: 700, fontSize: '12px',
          cursor: 'pointer', fontFamily: font,
        }}
      >
        {getInitials(username)}
      </button>
      {open && (
        <div style={{
          position: 'absolute', top: 'calc(100% + 8px)', right: 0, width: '190px', padding: '4px',
          background: 'var(--bg-panel)', backdropFilter: 'blur(20px)', border: '1px solid var(--border)',
          borderRadius: '10px', boxShadow: '0 16px 48px rgba(0,0,0,0.5)', zIndex: 300,
        }}>
          <Link href="/campaigns" style={item} onMouseEnter={hover} onMouseLeave={unhover}>🗺️ Mis campañas</Link>
          <Link href="/cuenta" style={item} onMouseEnter={hover} onMouseLeave={unhover}>⚙️ Mi cuenta</Link>
          <button style={{ ...item, color: '#fca5a5' }} onMouseEnter={hover} onMouseLeave={unhover} onClick={logout}>
            ↩ Cerrar sesión
          </button>
        </div>
      )}
    </div>
  );
}

export default function AppHeader({ username, title = 'Tus campañas' }) {
  return (
    <header style={{
      display: 'flex', alignItems: 'center', gap: '12px', padding: '12px 24px',
      background: 'var(--bg-header)', borderBottom: '1px solid var(--border-card)', fontFamily: font,
    }}>
      <Link href="/campaigns" style={{ textDecoration: 'none' }}>
        <div style={{ color: 'var(--logo-color)', fontWeight: 700, fontSize: '12.5px', letterSpacing: '0.07em', textTransform: 'uppercase' }}>
          Wiki de rol
        </div>
        <div style={{ color: 'var(--text-7)', fontSize: '10.5px', marginTop: '2px' }}>{title}</div>
      </Link>
      <div style={{ flex: 1 }} />
      {username && <UserMenu username={username} />}
    </header>
  );
}
