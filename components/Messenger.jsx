import { useState, useEffect, useRef } from 'react';
import { api } from '../lib/client';
import { Avatar } from './ui';

const S = {
  overlay: { position:'fixed', inset:0, background:'rgba(0,0,0,0.7)', backdropFilter:'blur(4px)', zIndex:60 },
  panel: {
    position:'fixed', right:0, top:0, height:'100%', width:'min(900px,100%)',
    background:'var(--bg-panel)', borderLeft:'1px solid var(--border)',
    boxShadow:'-8px 0 40px rgba(0,0,0,0.6)', zIndex:70,
    display:'flex', overflow:'hidden',
    fontFamily:"-apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
    backdropFilter:'blur(16px)',
  },
  sidebar: { width:240, flexShrink:0, background:'var(--bg-panel)', borderRight:'1px solid var(--border)', display:'flex', flexDirection:'column' },
  sidebarHeader: { padding:'16px', borderBottom:'1px solid var(--border)', display:'flex', alignItems:'center', justifyContent:'space-between' },
  sidebarTitle: { color:'var(--text-2)', fontWeight:'700', fontSize:'13px', letterSpacing:'0.06em', textTransform:'uppercase' },
  convItem: (active) => ({
    width:'100%', padding:'12px 14px', borderBottom:'1px solid var(--border)', textAlign:'left',
    background: active ? 'var(--bg-active)' : 'transparent',
    borderLeft: active ? '2px solid #7c3aed' : '2px solid transparent',
    cursor:'pointer', transition:'background 0.12s',
  }),
  convName: { color:'var(--text-2)', fontWeight:'600', fontSize:'13px' },
  convPreview: { color:'var(--text-5)', fontSize:'11.5px', marginTop:'3px', overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap', maxWidth:'160px' },
  convTime: { color:'var(--text-7)', fontSize:'10.5px', marginTop:'2px' },
  unreadBadge: { background:'#f59e0b', color:'#431407', fontSize:'9px', fontWeight:'800', padding:'1px 6px', borderRadius:'99px', letterSpacing:'0.05em' },
  main: { flex:1, display:'flex', flexDirection:'column', overflow:'hidden', background:'var(--bg-panel)' },
  header: { height:56, background:'var(--bg-panel)', borderBottom:'1px solid var(--border)', display:'flex', alignItems:'center', padding:'0 16px', gap:'10px', flexShrink:0 },
  headerTitle: { color:'var(--text-2)', fontWeight:'600', fontSize:'14px', flex:1 },
  closeBtn: { background:'none', border:'none', color:'var(--text-5)', fontSize:'18px', cursor:'pointer', padding:'6px', borderRadius:'6px', lineHeight:1, transition:'color 0.15s' },
  backBtn: { background:'none', border:'none', color:'var(--text-5)', fontSize:'16px', cursor:'pointer', padding:'4px 8px', borderRadius:'6px', lineHeight:1 },
  messages: { flex:1, overflowY:'auto', padding:'16px', display:'flex', flexDirection:'column', gap:'10px' },
  msgMine: { alignSelf:'flex-end', maxWidth:'70%', background:'linear-gradient(135deg,#4c1d95,#6d28d9)', borderRadius:'12px 12px 2px 12px', padding:'10px 14px' },
  msgOther: { alignSelf:'flex-start', maxWidth:'70%', background:'var(--bg-hover)', border:'1px solid #0f2a45', borderRadius:'12px 12px 12px 2px', padding:'10px 14px' },
  msgText: { color:'#e2e8f0', fontSize:'13.5px', whiteSpace:'pre-wrap', lineHeight:1.5 },
  msgTime: { color:'rgba(255,255,255,0.35)', fontSize:'10.5px', marginTop:'4px', textAlign:'right' },
  inputArea: { borderTop:'1px solid var(--border)', padding:'12px 16px', display:'flex', gap:'8px', alignItems:'flex-end', background:'var(--bg-panel)' },
  textarea: { flex:1, background:'var(--bg-input)', border:'1px solid var(--border-input)', borderRadius:'8px', padding:'8px 12px', color:'var(--text-2)', fontSize:'13.5px', resize:'none', outline:'none', fontFamily:'inherit', lineHeight:1.5 },
  sendBtn: (disabled) => ({ background: disabled ? 'var(--btn-disabled-bg)' : '#6d28d9', border:'none', borderRadius:'8px', padding:'8px 16px', color: disabled ? 'var(--btn-disabled-text)' : 'white', cursor: disabled ? 'not-allowed' : 'pointer', fontSize:'13px', fontWeight:'600', transition:'background 0.15s', whiteSpace:'nowrap' }),
  emptyState: { flex:1, display:'flex', flexDirection:'column', alignItems:'center', justifyContent:'center', padding:'32px', gap:'16px' },
  emptyTitle: { color:'var(--text-2)', fontWeight:'600', fontSize:'16px', textAlign:'center' },
  select: { width:'100%', background:'var(--bg-input)', border:'1px solid var(--border-input)', borderRadius:'8px', padding:'9px 12px', color:'var(--text-2)', fontSize:'13.5px', outline:'none', marginBottom:'10px' },
  bigTextarea: { width:'100%', height:'120px', background:'var(--bg-input)', border:'1px solid var(--border-input)', borderRadius:'8px', padding:'10px 12px', color:'var(--text-2)', fontSize:'13.5px', resize:'none', outline:'none', fontFamily:'inherit', lineHeight:1.5, marginBottom:'10px' },
  bigSendBtn: (disabled) => ({ width:'100%', background: disabled ? 'var(--btn-disabled-bg)' : '#6d28d9', border:'none', borderRadius:'8px', padding:'11px', color: disabled ? 'var(--btn-disabled-text)' : 'white', cursor: disabled ? 'not-allowed' : 'pointer', fontSize:'14px', fontWeight:'600', transition:'background 0.15s' }),
};


// Mensajería de una campaña: conversaciones privadas y grupos. Los DM
// aparecen marcados con 👑.
export default function Messenger({ campaignId, me, members, isOpen, onClose, onUnreadChange, initialConversation = null }) {
  const [conversations, setConversations] = useState([]);
  const [selected, setSelected] = useState(null);      // id de conversación
  const [thread, setThread] = useState(null);          // { conversation, messages }
  const [composing, setComposing] = useState(false);
  const [picked, setPicked] = useState([]);            // destinatarios al crear
  const [groupTitle, setGroupTitle] = useState('');
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState(null);
  const [managing, setManaging] = useState(false);
  const endRef = useRef(null);

  const base = `/api/campaigns/${encodeURIComponent(campaignId)}/messages`;
  const byName = Object.fromEntries((members || []).map(m => [m.username, m]));
  const others = (members || []).filter(m => m.username !== me.username);
  const label = u => (byName[u]?.role === 'dm' ? `👑 ${u}` : u);

  const loadConversations = async () => {
    try {
      const data = await api(base);
      setConversations(data.conversations);
      onUnreadChange?.(data.unread);
    } catch (err) { setError(err.message); }
  };

  const loadThread = async id => {
    try {
      const data = await api(`${base}?conversation=${encodeURIComponent(id)}`);
      setThread(data);
      loadConversations();
    } catch (err) { setError(err.message); setSelected(null); }
  };

  useEffect(() => { if (isOpen) { setError(null); loadConversations(); } }, [isOpen, campaignId]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (initialConversation) { setComposing(false); setThread(null); setSelected(initialConversation); } }, [initialConversation]);
  useEffect(() => { if (isOpen && selected) loadThread(selected); }, [selected, isOpen]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { endRef.current?.scrollIntoView({ behavior: 'smooth' }); }, [thread?.messages?.length]);

  // Mientras una conversación está abierta, se refresca cada 15 s.
  useEffect(() => {
    if (!isOpen || !selected) return undefined;
    const t = setInterval(() => loadThread(selected), 15000);
    return () => clearInterval(t);
  }, [isOpen, selected]); // eslint-disable-line react-hooks/exhaustive-deps

  const openConversation = id => { setComposing(false); setManaging(false); setThread(null); setSelected(id); setMessage(''); };
  const startNew = () => { setSelected(null); setThread(null); setComposing(true); setPicked([]); setGroupTitle(''); setMessage(''); setManaging(false); };

  const send = async () => {
    if (!message.trim()) return;
    setSending(true); setError(null);
    try {
      if (selected) {
        await api(base, { method: 'POST', body: { conversation: selected, message: message.trim() } });
        setMessage('');
        loadThread(selected);
      } else {
        const data = await api(base, { method: 'POST', body: { members: picked, title: groupTitle.trim(), message: message.trim() } });
        setMessage(''); setComposing(false);
        setSelected(data.conversation);
      }
    } catch (err) { setError(err.message); }
    finally { setSending(false); }
  };

  const patchGroup = async body => {
    setError(null);
    try {
      const data = await api(`${base}?conversation=${encodeURIComponent(selected)}`, { method: 'PATCH', body });
      if (data.left) { setSelected(null); setThread(null); setManaging(false); loadConversations(); }
      else loadThread(selected);
    } catch (err) { setError(err.message); }
  };

  if (!isOpen) return null;
  const fmtTime = iso => new Date(iso).toLocaleString('es-ES', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  const conv = thread?.conversation;

  const convAvatar = c => (c.isGroup
    ? <span style={{ width: 34, height: 34, borderRadius: '50%', flexShrink: 0, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', background: 'var(--bg-active)', border: '1px solid var(--border)', fontSize: '16px' }}>👥</span>
    : <Avatar name={c.label} url={byName[c.label]?.avatarUrl} size={34} />);

  return (
    <>
      <div style={S.overlay} onClick={onClose} />
      <div style={S.panel}>
        <div style={S.sidebar}>
          <div style={S.sidebarHeader}>
            <span style={S.sidebarTitle}>Mensajes</span>
            <button style={{ ...S.backBtn, fontSize: '12px' }} onClick={startNew} title="Nueva conversación o grupo">✏️ Nuevo</button>
          </div>
          <div style={{ flex: 1, overflowY: 'auto' }}>
            {conversations.length === 0 ? (
              <div style={{ padding: '24px', textAlign: 'center', color: 'var(--text-6)', fontSize: '12px' }}>Sin conversaciones</div>
            ) : conversations.map(c => (
              <button key={c.id} onClick={() => openConversation(c.id)} style={{ ...S.convItem(selected === c.id), display: 'flex', gap: '10px', alignItems: 'center' }}>
                {convAvatar(c)}
                <span style={{ flex: 1, minWidth: 0 }}>
                  <span style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '6px' }}>
                    <span style={{ ...S.convName, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{c.isGroup ? c.label : label(c.label)}</span>
                    {c.unread > 0 && <span style={S.unreadBadge}>{c.unread}</span>}
                  </span>
                  <span style={{ ...S.convPreview, display: 'block' }}>
                    {c.lastMessage ? `${c.isGroup && c.lastSender ? `${c.lastSender === me.username ? 'Tú' : c.lastSender}: ` : ''}${c.lastMessage}` : 'Sin mensajes'}
                  </span>
                  <span style={{ ...S.convTime, display: 'block' }}>{fmtTime(c.lastTime)}</span>
                </span>
              </button>
            ))}
          </div>
        </div>

        <div style={S.main}>
          <div style={S.header}>
            {(selected || composing) && <button style={S.backBtn} onClick={() => { setSelected(null); setThread(null); setComposing(false); setManaging(false); }}>←</button>}
            {conv && (conv.isGroup
              ? <span style={{ fontSize: '18px' }}>👥</span>
              : <Avatar name={conv.label} url={byName[conv.label]?.avatarUrl} size={30} />)}
            <span style={{ ...S.headerTitle, display: 'flex', flexDirection: 'column', minWidth: 0 }}>
              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {conv ? (conv.isGroup ? conv.label : label(conv.label)) : composing ? 'Nueva conversación' : 'Mensajes'}
              </span>
              {conv?.isGroup && (
                <span style={{ color: 'var(--text-5)', fontSize: '11.5px', fontWeight: 400, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {conv.members.map(u => (u === me.username ? 'Tú' : u)).join(', ')}
                </span>
              )}
            </span>
            {conv?.isGroup && (
              <button style={{ ...S.backBtn, fontSize: '12px' }} onClick={() => setManaging(m => !m)}>⚙️ Grupo</button>
            )}
            <button style={S.closeBtn} onClick={onClose}
              onMouseEnter={e => { e.target.style.color = '#f87171'; }}
              onMouseLeave={e => { e.target.style.color = 'var(--text-5)'; }}>✕</button>
          </div>

          {error && (
            <div style={{ margin: '12px 16px 0', padding: '8px 12px', borderRadius: '8px', background: 'rgba(239,68,68,0.12)', color: '#fca5a5', fontSize: '12.5px' }}>
              {error}
            </div>
          )}

          {managing && conv?.isGroup && (
            <GroupSettings
              conv={conv} others={others} label={label}
              onRename={title => patchGroup({ title })}
              onAdd={add => patchGroup({ add })}
              onLeave={() => { if (confirm('¿Salir de este grupo?')) patchGroup({ leave: true }); }}
            />
          )}

          {selected ? (
            <>
              <div style={S.messages}>
                {thread && thread.messages.length === 0 && (
                  <div style={{ color: 'var(--text-6)', fontSize: '13px', textAlign: 'center', marginTop: '24px' }}>Todavía no hay mensajes</div>
                )}
                {(thread?.messages || []).map((msg, i, all) => {
                  const mine = msg.sender_username === me.username;
                  const showName = !mine && conv?.isGroup && all[i - 1]?.sender_username !== msg.sender_username;
                  const showAvatar = !mine && all[i + 1]?.sender_username !== msg.sender_username;
                  return (
                    <div key={msg.id} style={{ display: 'flex', gap: '8px', alignItems: 'flex-end', alignSelf: mine ? 'flex-end' : 'flex-start', maxWidth: '78%' }}>
                      {!mine && (showAvatar
                        ? <Avatar name={msg.sender_username} url={byName[msg.sender_username]?.avatarUrl} size={28} />
                        : <span style={{ width: 28, flexShrink: 0 }} />)}
                      <div style={{ ...(mine ? S.msgMine : S.msgOther), maxWidth: '100%' }}>
                        {showName && <div style={{ color: 'var(--accent-2)', fontSize: '11.5px', fontWeight: 700, marginBottom: '3px' }}>{label(msg.sender_username)}</div>}
                        <div style={S.msgText}>{msg.body}</div>
                        <div style={S.msgTime}>{fmtTime(msg.created_at)}</div>
                      </div>
                    </div>
                  );
                })}
                <div ref={endRef} />
              </div>
              <div style={S.inputArea}>
                <textarea
                  style={S.textarea} rows={2} value={message}
                  onChange={e => setMessage(e.target.value)}
                  onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } }}
                  placeholder="Escribe un mensaje… (Enter para enviar)"
                />
                <button style={S.sendBtn(sending || !message.trim())} onClick={send} disabled={sending || !message.trim()}>
                  {sending ? '…' : 'Enviar'}
                </button>
              </div>
            </>
          ) : composing ? (
            <div style={{ ...S.emptyState, justifyContent: 'flex-start', overflowY: 'auto' }}>
              <div style={{ width: '100%', maxWidth: '420px' }}>
                <div style={{ color: 'var(--text-3)', fontSize: '13px', marginBottom: '8px' }}>
                  Elige a una persona para hablar en privado, o a varias para crear un grupo.
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', marginBottom: '12px', maxHeight: '260px', overflowY: 'auto' }}>
                  {others.map(m => {
                    const on = picked.includes(m.username);
                    return (
                      <label key={m.username} style={{
                        display: 'flex', alignItems: 'center', gap: '10px', padding: '7px 10px', borderRadius: '8px', cursor: 'pointer',
                        background: on ? 'var(--bg-active)' : 'var(--bg-card)', border: `1px solid ${on ? 'var(--accent)' : 'var(--border-card)'}`,
                      }}>
                        <input type="checkbox" checked={on} onChange={() => setPicked(p => (on ? p.filter(x => x !== m.username) : [...p, m.username]))} style={{ accentColor: 'var(--accent)' }} />
                        <Avatar name={m.username} url={m.avatarUrl} size={28} />
                        <span style={{ color: 'var(--text-2)', fontSize: '13.5px' }}>{label(m.username)}</span>
                        {m.mainCharacter && <span style={{ color: 'var(--text-5)', fontSize: '12px' }}>· {m.mainCharacter.name}</span>}
                      </label>
                    );
                  })}
                  {others.length === 0 && (
                    <div style={{ color: 'var(--text-6)', fontSize: '12px', textAlign: 'center' }}>Todavía no hay más miembros en esta campaña.</div>
                  )}
                </div>
                {picked.length > 1 && (
                  <input style={S.select} value={groupTitle} onChange={e => setGroupTitle(e.target.value)} placeholder="Nombre del grupo (opcional)" maxLength={60} />
                )}
                <textarea style={S.bigTextarea} value={message} onChange={e => setMessage(e.target.value)} placeholder="Escribe tu mensaje…" />
                <button style={S.bigSendBtn(sending || !picked.length || !message.trim())} onClick={send} disabled={sending || !picked.length || !message.trim()}>
                  {sending ? 'Enviando…' : picked.length > 1 ? `Crear grupo con ${picked.length} personas` : 'Enviar mensaje'}
                </button>
              </div>
            </div>
          ) : (
            <div style={S.emptyState}>
              <div style={{ fontSize: '40px' }}>{me.role === 'dm' ? '👑' : '📬'}</div>
              <div style={S.emptyTitle}>Elige una conversación</div>
              <button style={{ ...S.bigSendBtn(false), width: 'auto', padding: '10px 18px' }} onClick={startNew}>✏️ Nueva conversación o grupo</button>
            </div>
          )}
        </div>
      </div>
    </>
  );
}

function GroupSettings({ conv, others, label, onRename, onAdd, onLeave }) {
  const [title, setTitle] = useState(conv.title || '');
  const [adding, setAdding] = useState('');
  const candidates = others.filter(m => !conv.members.includes(m.username));
  return (
    <div style={{ margin: '12px 16px 0', padding: '12px', borderRadius: '10px', background: 'var(--bg-card)', border: '1px solid var(--border-card)', display: 'flex', flexDirection: 'column', gap: '10px' }}>
      <div style={{ display: 'flex', gap: '8px' }}>
        <input style={{ ...S.select, marginBottom: 0 }} value={title} onChange={e => setTitle(e.target.value)} placeholder="Nombre del grupo" maxLength={60} />
        <button style={{ ...S.sendBtn(false), flexShrink: 0 }} onClick={() => onRename(title)}>Renombrar</button>
      </div>
      {candidates.length > 0 && (
        <div style={{ display: 'flex', gap: '8px' }}>
          <select style={{ ...S.select, marginBottom: 0 }} value={adding} onChange={e => setAdding(e.target.value)}>
            <option value="">Añadir a alguien…</option>
            {candidates.map(m => <option key={m.username} value={m.username}>{label(m.username)}</option>)}
          </select>
          <button style={{ ...S.sendBtn(!adding), flexShrink: 0 }} disabled={!adding} onClick={() => { onAdd([adding]); setAdding(''); }}>Añadir</button>
        </div>
      )}
      <button onClick={onLeave} style={{ alignSelf: 'flex-start', background: 'rgba(239,68,68,0.12)', color: '#fca5a5', border: '1px solid rgba(239,68,68,0.35)', borderRadius: '8px', padding: '6px 12px', fontSize: '12.5px', cursor: 'pointer' }}>
        Salir del grupo
      </button>
    </div>
  );
}
