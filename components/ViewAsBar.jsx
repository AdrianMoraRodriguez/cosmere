// Vista de jugador (DM): elegir como quién mirar y la barra para salir.
// Se guarda por pestaña; al cambiar se recarga la página para que todo
// (wiki, mapas, sesiones…) se pida de nuevo como ese jugador.

import { useEffect, useState } from 'react';
import { Avatar, Modal } from './ui';
import { getViewAs, setViewAs } from '../lib/client';

export default function ViewAsBar({ ctx }) {
  const [picking, setPicking] = useState(false);
  const campaignId = ctx.campaign.id;
  const players = ctx.members.filter(m => m.role === 'player');
  const viewing = ctx.viewAs;

  useEffect(() => {
    const open = () => setPicking(true);
    window.addEventListener('arcanum:view-as', open);
    return () => window.removeEventListener('arcanum:view-as', open);
  }, []);

  // Si quedó guardada pero ya no aplica (p. ej. ya no eres DM), se olvida.
  useEffect(() => {
    if (!viewing && !ctx.isDM && getViewAs(campaignId)) setViewAs(campaignId, null);
  }, [viewing, ctx.isDM, campaignId]);

  const choose = username => {
    setViewAs(campaignId, username);
    window.location.reload();
  };

  if (!viewing && !ctx.isDM) return null;
  const option = (key, label, sub, avatar) => (
    <button key={key} type="button" onClick={() => choose(key)} style={{
      display: 'flex', alignItems: 'center', gap: '12px', width: '100%', padding: '10px 12px', borderRadius: '10px', textAlign: 'left',
      background: (viewing && (viewing.username || '*') === key) ? 'var(--bg-active)' : 'var(--bg-hover)',
      border: '1px solid var(--border)', cursor: 'pointer', fontFamily: 'inherit',
    }}>
      {avatar}
      <span style={{ flex: 1, minWidth: 0 }}>
        <span style={{ display: 'block', color: 'var(--text-1)', fontSize: '14px', fontWeight: 600 }}>{label}</span>
        {sub && <span style={{ display: 'block', color: 'var(--text-5)', fontSize: '12px', marginTop: '2px' }}>{sub}</span>}
      </span>
    </button>
  );

  return (
    <>
      {viewing && (
        <div role="status" className="view-as-bar" style={{
          position: 'fixed', left: '50%', bottom: 16, transform: 'translateX(-50%)', zIndex: 900,
          display: 'flex', alignItems: 'center', gap: '10px', padding: '8px 8px 8px 14px', borderRadius: '99px',
          background: 'linear-gradient(135deg, #7c3aed, #4f46e5)', color: '#fff', boxShadow: '0 10px 30px rgba(0,0,0,0.5)',
          fontSize: '13.5px', maxWidth: 'calc(100vw - 24px)',
        }}>
          <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
            👁️ {viewing.username ? <>Como <strong>{viewing.username}</strong></> : <>Vista de <strong>jugador</strong></>}
          </span>
          <button type="button" onClick={() => setPicking(true)} style={pill(false)}>Cambiar</button>
          <button type="button" onClick={() => choose(null)} style={pill(true)}>Salir</button>
        </div>
      )}

      <Modal open={picking} onClose={() => setPicking(false)} title="Ver la wiki como un jugador" width={460}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          <div style={{ color: 'var(--text-5)', fontSize: '13px', lineHeight: 1.55, marginBottom: '4px' }}>
            Verás exactamente lo que le llega a ese jugador: páginas, secciones de DM ocultas, mapas, sesiones… Es solo para mirar: mientras estés así no se puede cambiar nada. Solo afecta a esta pestaña.
          </div>
          {option('*', 'Cualquier jugador', 'Solo lo que es para todos', <span style={{ width: 32, height: 32, borderRadius: '50%', display: 'grid', placeItems: 'center', background: 'var(--bg-active)', fontSize: '16px' }}>👥</span>)}
          {players.map(p => option(p.username, p.username, null, <Avatar name={p.username} url={p.avatarUrl} size={32} />))}
          {!players.length && <div style={{ color: 'var(--text-6)', fontSize: '13px' }}>Aún no hay jugadores en la campaña.</div>}
          {viewing && (
            <button type="button" onClick={() => choose(null)} style={{
              marginTop: '6px', padding: '10px', borderRadius: '10px', cursor: 'pointer', fontFamily: 'inherit', fontWeight: 700,
              background: 'transparent', border: '1px solid var(--border-input)', color: 'var(--text-2)', fontSize: '14px',
            }}>Volver a la vista de DM</button>
          )}
        </div>
      </Modal>
    </>
  );
}

function pill(primary) {
  return {
    padding: '6px 12px', borderRadius: '99px', cursor: 'pointer', fontFamily: 'inherit', fontSize: '13px', fontWeight: 700, whiteSpace: 'nowrap',
    background: primary ? '#fff' : 'rgba(255,255,255,0.16)', color: primary ? '#4c1d95' : '#fff', border: 'none',
  };
}
