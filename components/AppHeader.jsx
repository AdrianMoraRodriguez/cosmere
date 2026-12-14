// Cabecera de las pantallas fuera de una campaña (Campañas, Mi cuenta).

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { Avatar, font } from './ui';
import NotificationBell from './NotificationBell';
import { BRAND, Emblem } from './brand/Brand';
import { logout } from '../lib/client';

// extraItems: [{ label, onClick }] (p. ej. «Ver como jugador», dentro de una campaña).
export function UserMenu({ username, subtitle, avatarUrl = null, extraItems = [] }) {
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
      <div className="wl-hide-mobile" style={{ textAlign: 'right' }}>
        <div style={{ color: 'var(--text-2)', fontSize: '13px', fontWeight: 500 }}>{username}</div>
        {subtitle && <div style={{ color: 'var(--text-6)', fontSize: '11px' }}>{subtitle}</div>}
      </div>
      <button
        onClick={() => setOpen(o => !o)}
        title="Menú de usuario"
        style={{ padding: 0, background: 'none', border: 'none', cursor: 'pointer', borderRadius: '50%' }}
      >
        <Avatar name={username} url={avatarUrl} size={33} ring />
      </button>
      {open && (
        <div style={{
          position: 'absolute', top: 'calc(100% + 8px)', right: 0, width: '190px', padding: '4px',
          background: 'var(--bg-panel)', backdropFilter: 'blur(20px)', border: '1px solid var(--border)',
          borderRadius: '10px', boxShadow: '0 16px 48px rgba(0,0,0,0.5)', zIndex: 300,
        }}>
          {extraItems.map(x => (
            <button key={x.label} type="button" style={item} onMouseEnter={hover} onMouseLeave={unhover} onClick={() => { setOpen(false); x.onClick(); }}>
              {x.label}
            </button>
          ))}
          {extraItems.length > 0 && <div style={{ height: 1, background: 'var(--border)', margin: '4px 6px' }} />}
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

export default function AppHeader({ username, avatarUrl = null, title = 'Tus campañas' }) {
  return (
    <header style={{
      display: 'flex', alignItems: 'center', gap: '12px', padding: '12px 24px',
      background: 'var(--bg-header)', borderBottom: '1px solid var(--border-card)', fontFamily: font,
    }}>
      <Link href="/campaigns" style={{ textDecoration: 'none', display: 'flex', alignItems: 'center', gap: '10px' }}>
        <Emblem size={30} number="" glow={false} />
        <span>
          <div style={{ color: 'var(--logo-color)', fontFamily: BRAND.display, fontWeight: 700, fontSize: '14px', letterSpacing: '0.16em', textTransform: 'uppercase' }}>
            {BRAND.name}
          </div>
          <div style={{ color: 'var(--text-7)', fontSize: '10.5px', marginTop: '1px' }}>{title}</div>
        </span>
      </Link>
      <div style={{ flex: 1 }} />
      {username && <NotificationBell />}
      {username && <UserMenu username={username} avatarUrl={avatarUrl} />}
    </header>
  );
}
