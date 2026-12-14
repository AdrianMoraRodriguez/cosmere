// Campanita de avisos (mensajes nuevos y contenido revelado).

import { useRouter } from 'next/router';
import { useEffect, useRef, useState } from 'react';
import { api } from '../lib/client';

const ICONS = { message: '✉️', reveal: '👁️', show: '📣', combat: '⚔️', world: '🗺️', session: '📅' };

function timeAgo(iso) {
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return 'ahora';
  if (s < 3600) return `hace ${Math.floor(s / 60)} min`;
  if (s < 86400) return `hace ${Math.floor(s / 3600)} h`;
  if (s < 86400 * 7) return `hace ${Math.floor(s / 86400)} d`;
  return new Date(iso).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' });
}

export default function NotificationBell() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [data, setData] = useState({ notifications: [], unread: 0 });
  const ref = useRef(null);

  const load = () => api('/api/notifications', { redirectOn401: false }).then(setData).catch(() => {});

  useEffect(() => {
    load();
    const t = setInterval(load, 45000);
    const onFocus = () => load();
    window.addEventListener('focus', onFocus);
    return () => { clearInterval(t); window.removeEventListener('focus', onFocus); };
  }, []);

  useEffect(() => {
    const onDown = e => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, []);

  const openItem = async n => {
    setOpen(false);
    if (!n.read) {
      setData(d => ({ notifications: d.notifications.map(x => (x.id === n.id ? { ...x, read: true } : x)), unread: Math.max(0, d.unread - 1) }));
      api('/api/notifications', { method: 'POST', body: { ids: [n.id] } }).catch(() => {});
    }
    if (n.link) router.push(n.link);
  };

  const readAll = async () => {
    setData(d => ({ notifications: d.notifications.map(x => ({ ...x, read: true })), unread: 0 }));
    await api('/api/notifications', { method: 'POST', body: { all: true } }).catch(() => {});
  };

  return (
    <div ref={ref} style={{ position: 'relative', flexShrink: 0 }}>
      <button type="button" onClick={() => { setOpen(o => !o); if (!open) load(); }} aria-label="Avisos" title="Avisos"
        style={{
          position: 'relative', width: '36px', height: '34px', borderRadius: '8px', cursor: 'pointer',
          background: open ? 'var(--bg-active)' : 'var(--bg-hover)', border: '1px solid var(--border-input)',
          color: 'var(--text-2)', fontSize: '16px', display: 'flex', alignItems: 'center', justifyContent: 'center',
        }}>
        🔔
        {data.unread > 0 && (
          <span style={{
            position: 'absolute', top: '-6px', right: '-6px', minWidth: '18px', height: '18px', padding: '0 5px', borderRadius: '99px',
            background: '#ef4444', color: '#fff', fontSize: '10.5px', fontWeight: 800, display: 'flex', alignItems: 'center', justifyContent: 'center',
            boxSizing: 'border-box', border: '2px solid var(--bg-panel)',
          }}>{data.unread > 99 ? '99+' : data.unread}</span>
        )}
      </button>
      {open && (
        <div className="bell-panel" style={{
          position: 'absolute', top: 'calc(100% + 8px)', right: 0, width: 'min(360px, calc(100vw - 24px))', maxHeight: '70vh',
          display: 'flex', flexDirection: 'column', background: 'var(--bg-panel)', backdropFilter: 'blur(20px)',
          border: '1px solid var(--border)', borderRadius: '12px', boxShadow: '0 16px 48px rgba(0,0,0,0.55)', zIndex: 320, overflow: 'hidden',
        }}>
          <div style={{ display: 'flex', alignItems: 'center', padding: '12px 14px', borderBottom: '1px solid var(--border)' }}>
            <span style={{ flex: 1, color: 'var(--text-1)', fontSize: '14px', fontWeight: 700 }}>Avisos</span>
            {data.unread > 0 && (
              <button type="button" onClick={readAll} style={{ background: 'none', border: 'none', color: 'var(--accent-2)', fontSize: '12px', cursor: 'pointer' }}>
                Marcar todo como leído
              </button>
            )}
          </div>
          <div style={{ overflowY: 'auto' }}>
            {data.notifications.length === 0 && (
              <div style={{ padding: '28px 16px', textAlign: 'center', color: 'var(--text-6)', fontSize: '13px' }}>No tienes avisos</div>
            )}
            {data.notifications.map(n => (
              <button key={n.id} type="button" onClick={() => openItem(n)} style={{
                display: 'flex', gap: '10px', width: '100%', textAlign: 'left', padding: '11px 14px', cursor: 'pointer',
                background: n.read ? 'transparent' : 'var(--bg-active)', border: 'none', borderBottom: '1px solid var(--border-card)',
              }}>
                <span style={{ fontSize: '16px', lineHeight: 1.3 }}>{ICONS[n.kind] || '🔔'}</span>
                <span style={{ flex: 1, minWidth: 0 }}>
                  <span style={{ display: 'block', color: 'var(--text-1)', fontSize: '13px', fontWeight: n.read ? 500 : 700, lineHeight: 1.35 }}>{n.title}</span>
                  {n.body && <span style={{ display: 'block', color: 'var(--text-4)', fontSize: '12.5px', marginTop: '2px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{n.body}</span>}
                  <span style={{ display: 'block', color: 'var(--text-6)', fontSize: '11px', marginTop: '3px' }}>{timeAgo(n.created_at)}</span>
                </span>
                {!n.read && <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: 'var(--accent)', marginTop: '6px', flexShrink: 0 }} />}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
