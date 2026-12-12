import { useState, useEffect, useRef } from 'react';
import { api } from '../lib/client';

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


// Mensajería de una campaña: cualquier miembro puede escribir a cualquier
// otro. Los DM aparecen marcados con 👑.
export default function Messenger({ campaignId, me, members, isOpen, onClose, onUnreadChange }) {
  const [recipient, setRecipient] = useState('');
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState(null);
  const [conversations, setConversations] = useState([]);
  const [selected, setSelected] = useState(null);
  const [messages, setMessages] = useState([]);
  const endRef = useRef(null);

  const base = `/api/campaigns/${encodeURIComponent(campaignId)}/messages`;
  const roleOf = Object.fromEntries((members || []).map(m => [m.username, m.role]));
  const others = (members || []).filter(m => m.username !== me.username);
  const label = u => (roleOf[u] === 'dm' ? `👑 ${u}` : u);

  const loadConversations = async () => {
    try {
      const data = await api(base);
      setConversations(data.conversations);
      onUnreadChange?.(data.unread);
    } catch (err) { setError(err.message); }
  };

  const loadThread = async other => {
    try {
      const data = await api(`${base}?with=${encodeURIComponent(other)}`);
      setMessages(data.messages);
      loadConversations();
    } catch (err) { setError(err.message); }
  };

  useEffect(() => { if (isOpen) { setError(null); loadConversations(); } }, [isOpen, campaignId]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (isOpen && selected) loadThread(selected); }, [selected, isOpen]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { endRef.current?.scrollIntoView({ behavior: 'smooth' }); }, [messages]);

  // Mientras la conversación está abierta, se refresca cada 15 s.
  useEffect(() => {
    if (!isOpen || !selected) return undefined;
    const t = setInterval(() => loadThread(selected), 15000);
    return () => clearInterval(t);
  }, [isOpen, selected]); // eslint-disable-line react-hooks/exhaustive-deps

  const send = async () => {
    const to = selected || recipient;
    if (!to || !message.trim()) return;
    setSending(true);
    setError(null);
    try {
      await api(base, { method: 'POST', body: { to, message: message.trim() } });
      setMessage('');
      if (selected) loadThread(selected);
      else { setSelected(to); setRecipient(''); }
      loadConversations();
    } catch (err) {
      setError(err.message);
    } finally {
      setSending(false);
    }
  };

  const back = () => { setSelected(null); setRecipient(''); setMessage(''); loadConversations(); };

  if (!isOpen) return null;
  const fmtTime = iso => new Date(iso).toLocaleString('es-ES', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  const isDM = me.role === 'dm';

  return (
    <>
      <div style={S.overlay} onClick={onClose} />
      <div style={S.panel}>
        <div style={S.sidebar}>
          <div style={S.sidebarHeader}>
            <span style={S.sidebarTitle}>Mensajes</span>
            <button style={{ ...S.backBtn, fontSize: '12px' }} onClick={back} title="Nuevo mensaje">✏️ Nuevo</button>
          </div>
          <div style={{ flex: 1, overflowY: 'auto' }}>
            {conversations.length === 0 ? (
              <div style={{ padding: '24px', textAlign: 'center', color: 'var(--text-6)', fontSize: '12px' }}>Sin conversaciones</div>
            ) : conversations.map(c => (
              <button key={c.user} onClick={() => setSelected(c.user)} style={S.convItem(selected === c.user)}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={S.convName}>{label(c.user)}</span>
                  {c.unread > 0 && <span style={S.unreadBadge}>{c.unread}</span>}
                </div>
                <div style={S.convPreview}>{c.lastMessage}</div>
                <div style={S.convTime}>{fmtTime(c.lastTime)}</div>
              </button>
            ))}
          </div>
        </div>

        <div style={S.main}>
          <div style={S.header}>
            {selected && <button style={S.backBtn} onClick={back}>←</button>}
            <span style={S.headerTitle}>{selected ? label(selected) : 'Nuevo mensaje'}</span>
            <button style={S.closeBtn} onClick={onClose}
              onMouseEnter={e => { e.target.style.color = '#f87171'; }}
              onMouseLeave={e => { e.target.style.color = 'var(--text-5)'; }}>✕</button>
          </div>

          {error && (
            <div style={{ margin: '12px 16px 0', padding: '8px 12px', borderRadius: '8px', background: 'rgba(239,68,68,0.12)', color: '#fca5a5', fontSize: '12.5px' }}>
              {error}
            </div>
          )}

          {selected ? (
            <>
              <div style={S.messages}>
                {messages.length === 0 && (
                  <div style={{ color: 'var(--text-6)', fontSize: '13px', textAlign: 'center', marginTop: '24px' }}>Todavía no hay mensajes</div>
                )}
                {messages.map(msg => {
                  const mine = msg.sender_username === me.username;
                  return (
                    <div key={msg.id} style={mine ? S.msgMine : S.msgOther}>
                      <div style={S.msgText}>{msg.message}</div>
                      <div style={S.msgTime}>{fmtTime(msg.created_at)}</div>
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
          ) : (
            <div style={S.emptyState}>
              <div style={{ fontSize: '40px' }}>{isDM ? '👑' : '📬'}</div>
              <div style={S.emptyTitle}>Enviar mensaje</div>
              <div style={{ width: '100%', maxWidth: '360px' }}>
                <select style={S.select} value={recipient} onChange={e => setRecipient(e.target.value)}>
                  <option value="">¿A quién?</option>
                  {others.map(m => <option key={m.username} value={m.username}>{label(m.username)}</option>)}
                </select>
                <textarea style={S.bigTextarea} value={message} onChange={e => setMessage(e.target.value)} placeholder="Escribe tu mensaje…" />
                <button style={S.bigSendBtn(sending || !recipient || !message.trim())} onClick={send} disabled={sending || !recipient || !message.trim()}>
                  {sending ? 'Enviando…' : 'Enviar mensaje'}
                </button>
                {others.length === 0 && (
                  <div style={{ color: 'var(--text-6)', fontSize: '12px', marginTop: '10px', textAlign: 'center' }}>
                    Todavía no hay más miembros en esta campaña.
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </>
  );
}
