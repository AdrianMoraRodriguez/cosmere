import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/router';
import { api } from '../lib/client';

// Desplegable de la cabecera para saltar entre tus campañas.
export default function CampaignSelector({ current }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [campaigns, setCampaigns] = useState(null);
  const ref = useRef(null);

  useEffect(() => {
    const onDown = e => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, []);

  // La lista se pide la primera vez que se abre.
  useEffect(() => {
    if (open && campaigns === null) {
      api('/api/me').then(me => setCampaigns(me.campaigns)).catch(() => setCampaigns([]));
    }
  }, [open, campaigns]);

  const go = path => { setOpen(false); router.push(path); };

  const icon = (src, size) => (
    <span style={{
      width: size, height: size, borderRadius: '5px', overflow: 'hidden', flexShrink: 0,
      background: 'var(--bg-card)', display: 'flex', alignItems: 'center', justifyContent: 'center',
      fontSize: Math.round(size * 0.6),
    }}>
      {src ? <img src={src} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : '🎲'}
    </span>
  );

  const row = active => ({
    width: '100%', padding: '7px 9px', display: 'flex', alignItems: 'center', gap: '10px',
    background: active ? 'var(--bg-active)' : 'transparent', border: 'none', borderRadius: '7px',
    cursor: 'pointer', textAlign: 'left', color: active ? 'var(--text-1)' : 'var(--text-2)',
    fontSize: '13px', fontWeight: active ? 600 : 400,
  });

  return (
    <div ref={ref} style={{ position: 'relative', flexShrink: 0 }}>
      <button
        onClick={() => setOpen(o => !o)}
        title="Cambiar de campaña"
        style={{
          height: '33px', padding: '0 10px 0 6px', borderRadius: '8px',
          background: open ? 'var(--bg-active)' : 'var(--bg-hover)', border: '1px solid var(--border-input)',
          color: 'var(--text-2)', fontSize: '12px', fontWeight: 500, cursor: 'pointer',
          display: 'flex', alignItems: 'center', gap: '7px',
        }}
      >
        {icon(current.icon, 20)}
        <span style={{ maxWidth: '170px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{current.name}</span>
        <svg width="10" height="7" viewBox="0 0 10 7" fill="none" style={{ opacity: 0.6, transform: open ? 'rotate(180deg)' : 'none', transition: 'transform 0.15s' }}>
          <path d="M1 1.5L5 5.5L9 1.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>

      {open && (
        <div style={{
          position: 'absolute', top: 'calc(100% + 6px)', left: 0, width: '250px', padding: '4px',
          background: 'var(--bg-panel)', backdropFilter: 'blur(20px)', border: '1px solid var(--border)',
          borderRadius: '10px', boxShadow: '0 16px 48px rgba(0,0,0,0.6)', zIndex: 300,
        }}>
          {campaigns === null && <div style={{ padding: '10px', color: 'var(--text-5)', fontSize: '12px' }}>Cargando…</div>}
          {campaigns?.map(c => (
            <button
              key={c.id}
              style={row(c.id === current.id)}
              onMouseDown={e => { e.preventDefault(); go(`/c/${encodeURIComponent(c.id)}/wiki`); }}
              onMouseEnter={e => { if (c.id !== current.id) e.currentTarget.style.background = 'var(--bg-hover)'; }}
              onMouseLeave={e => { if (c.id !== current.id) e.currentTarget.style.background = 'transparent'; }}
            >
              {icon(c.icon, 26)}
              <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{c.name}</span>
              {c.role === 'dm' && <span title="Eres DM" style={{ fontSize: '11px' }}>👑</span>}
              {c.unread > 0 && (
                <span style={{ background: '#f59e0b', color: '#431407', fontSize: '10px', fontWeight: 800, borderRadius: '99px', padding: '1px 6px' }}>
                  {c.unread}
                </span>
              )}
            </button>
          ))}
          <div style={{ height: '1px', background: 'var(--border)', margin: '4px 6px' }} />
          <button
            style={row(false)}
            onMouseDown={e => { e.preventDefault(); go('/campaigns'); }}
            onMouseEnter={e => { e.currentTarget.style.background = 'var(--bg-hover)'; }}
            onMouseLeave={e => { e.currentTarget.style.background = 'transparent'; }}
          >
            <span style={{ width: 26, textAlign: 'center' }}>🗺️</span> Todas mis campañas
          </button>
        </div>
      )}
    </div>
  );
}
