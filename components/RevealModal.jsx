// Revelar una página o un evento oculto a todos o a jugadores concretos.

import { useEffect, useState } from 'react';
import { Avatar, Button, ErrorText, Modal } from './ui';
import { api } from '../lib/client';

export default function RevealModal({ open, onClose, ctx, kind, target, title, visibility, allowedUsers = [], onDone }) {
  const players = ctx.members.filter(m => m.role === 'player');
  const already = visibility === 'players' ? allowedUsers : [];
  const [picked, setPicked] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => { if (open) { setPicked([]); setError(null); } }, [open]);

  const reveal = async to => {
    setBusy(true); setError(null);
    try {
      const body = kind === 'page' ? { kind, slug: target, to } : { kind, id: target, to };
      const res = await api(`/api/campaigns/${encodeURIComponent(ctx.campaign.id)}/reveal`, { method: 'POST', body });
      await onDone?.(res);
      onClose();
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  };

  return (
    <Modal open={open} onClose={onClose} title={`Revelar «${title}»`} width={460}>
      <p style={{ color: 'var(--text-4)', fontSize: '13.5px', lineHeight: 1.55, margin: '0 0 16px' }}>
        Quien pueda verlo a partir de ahora recibirá un aviso{kind === 'page' ? '. Si la página viene de Obsidian, la sincronización ya no la volverá a ocultar' : ''}.
      </p>
      <Button variant="primary" onClick={() => reveal('all')} disabled={busy} style={{ width: '100%', marginBottom: '16px' }}>
        👁️ Revelar a todos
      </Button>
      {players.length > 0 && (
        <>
          <div style={{ color: 'var(--text-5)', fontSize: '12px', fontWeight: 700, letterSpacing: '0.05em', textTransform: 'uppercase', marginBottom: '8px' }}>
            O solo a algunos
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', maxHeight: '260px', overflowY: 'auto', marginBottom: '12px' }}>
            {players.map(m => {
              const has = already.includes(m.username);
              const on = has || picked.includes(m.username);
              return (
                <label key={m.username} style={{
                  display: 'flex', alignItems: 'center', gap: '10px', padding: '7px 10px', borderRadius: '8px', cursor: has ? 'default' : 'pointer',
                  background: on ? 'var(--bg-active)' : 'var(--bg-card)', border: `1px solid ${on ? 'var(--accent)' : 'var(--border-card)'}`, opacity: has ? 0.6 : 1,
                }}>
                  <input type="checkbox" checked={on} disabled={has}
                    onChange={() => setPicked(p => (p.includes(m.username) ? p.filter(x => x !== m.username) : [...p, m.username]))}
                    style={{ accentColor: 'var(--accent)' }} />
                  <Avatar name={m.username} url={m.avatarUrl} size={26} />
                  <span style={{ color: 'var(--text-2)', fontSize: '13.5px', flex: 1 }}>{m.username}</span>
                  {m.mainCharacter && <span style={{ color: 'var(--text-5)', fontSize: '12px' }}>{m.mainCharacter.name}</span>}
                  {has && <span style={{ color: 'var(--text-5)', fontSize: '11.5px' }}>ya lo ve</span>}
                </label>
              );
            })}
          </div>
          <Button onClick={() => reveal(picked)} disabled={busy || !picked.length} style={{ width: '100%' }}>
            Revelar a {picked.length || '…'} {picked.length === 1 ? 'jugador' : 'jugadores'}
          </Button>
        </>
      )}
      <div style={{ marginTop: '10px' }}><ErrorText>{error}</ErrorText></div>
    </Modal>
  );
}
