import { useState, useEffect, useRef } from 'react';
import { api } from '../lib/client';
import { Avatar } from './ui';

// En pantallas estrechas se ve una sola columna: la lista o la conversación.
const NARROW = '(max-width: 760px)';

function useNarrow() {
  const [narrow, setNarrow] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia(NARROW);
    const update = () => setNarrow(mq.matches);
    update();
    mq.addEventListener?.('change', update);
    return () => mq.removeEventListener?.('change', update);
  }, []);
  return narrow;
}

// --bg-panel es semitransparente: debajo va el fondo del tema para que no se
// transparente la página.
const SOLID_PANEL = 'linear-gradient(var(--bg-panel), var(--bg-panel)), var(--body-gradient), #08070c';

const S = {
  overlay: { position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.7)', backdropFilter: 'blur(4px)', zIndex: 60 },
  panel: narrow => ({
    position: 'fixed', right: 0, top: 0, zIndex: narrow ? 400 : 70,
    height: narrow ? '100dvh' : '100%', width: narrow ? '100%' : 'min(900px, 100%)',
    background: SOLID_PANEL, borderLeft: narrow ? 'none' : '1px solid var(--border)',
    boxShadow: '-8px 0 40px rgba(0,0,0,0.6)',
    display: 'flex', overflow: 'hidden',
    fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
  }),
  sidebar: narrow => ({
    width: narrow ? '100%' : 280, flexShrink: 0, display: 'flex', flexDirection: 'column', minWidth: 0,
    borderRight: narrow ? 'none' : '1px solid var(--border)',
  }),
  bar: { minHeight: 56, borderBottom: '1px solid var(--border)', display: 'flex', alignItems: 'center', padding: '0 8px 0 16px', gap: '8px', flexShrink: 0, paddingTop: 'env(safe-area-inset-top)' },
  barTitle: { color: 'var(--text-1)', fontWeight: 700, fontSize: '17px', fontFamily: 'var(--font-display, inherit)', flex: 1, letterSpacing: '0.02em' },
  iconBtn: { background: 'none', border: 'none', color: 'var(--text-4)', fontSize: '20px', cursor: 'pointer', width: 40, height: 40, borderRadius: '10px', lineHeight: 1, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  pillBtn: { background: 'var(--bg-active)', border: '1px solid var(--border)', color: 'var(--text-2)', fontSize: '13px', fontWeight: 600, cursor: 'pointer', padding: '7px 12px', borderRadius: '99px', whiteSpace: 'nowrap', flexShrink: 0 },
  convItem: active => ({
    width: '100%', padding: '12px 16px', textAlign: 'left', border: 'none', borderBottom: '1px solid var(--border)',
    background: active ? 'var(--bg-active)' : 'transparent',
    boxShadow: active ? 'inset 3px 0 0 var(--accent)' : 'none',
    cursor: 'pointer', display: 'flex', gap: '12px', alignItems: 'center',
  }),
  unreadBadge: { background: 'var(--accent)', color: 'var(--accent-contrast)', fontSize: '11px', fontWeight: 800, minWidth: 20, height: 20, padding: '0 6px', borderRadius: '99px', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  main: { flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden', minWidth: 0 },
  messages: { flex: 1, overflowY: 'auto', padding: '16px 12px', display: 'flex', flexDirection: 'column', gap: '4px', overscrollBehavior: 'contain' },
  bubble: (mine, first, last) => ({
    padding: '8px 12px 6px', maxWidth: '100%', overflowWrap: 'anywhere',
    background: mine ? 'var(--accent)' : 'var(--bg-hover)',
    color: mine ? 'var(--accent-contrast)' : 'var(--text-1)',
    border: mine ? 'none' : '1px solid var(--border)',
    borderRadius: mine
      ? `18px ${first ? 18 : 6}px ${last ? 4 : 6}px 18px`
      : `${first ? 18 : 6}px 18px 18px ${last ? 4 : 6}px`,
  }),
  msgText: { fontSize: '15px', whiteSpace: 'pre-wrap', lineHeight: 1.4 },
  msgTime: mine => ({ fontSize: '10.5px', marginTop: '2px', textAlign: 'right', opacity: mine ? 0.7 : 0.55 }),
  inputArea: { borderTop: '1px solid var(--border)', padding: '8px 10px', paddingBottom: 'calc(8px + env(safe-area-inset-bottom))', display: 'flex', gap: '8px', alignItems: 'flex-end', flexShrink: 0 },
  textarea: { flex: 1, minWidth: 0, background: 'var(--bg-input)', border: '1px solid var(--border-input)', borderRadius: '20px', padding: '9px 14px', color: 'var(--text-1)', fontSize: '16px', resize: 'none', outline: 'none', fontFamily: 'inherit', lineHeight: 1.35, maxHeight: '140px' },
  sendBtn: disabled => ({ width: 42, height: 42, borderRadius: '50%', border: 'none', flexShrink: 0, background: disabled ? 'var(--btn-disabled-bg)' : 'var(--accent)', color: disabled ? 'var(--btn-disabled-text)' : 'var(--accent-contrast)', cursor: disabled ? 'not-allowed' : 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }),
  emptyState: { flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '32px', gap: '16px' },
  field: { width: '100%', background: 'var(--bg-input)', border: '1px solid var(--border-input)', borderRadius: '10px', padding: '10px 12px', color: 'var(--text-1)', fontSize: '16px', outline: 'none', fontFamily: 'inherit' },
  bigBtn: disabled => ({ width: '100%', background: disabled ? 'var(--btn-disabled-bg)' : 'var(--accent)', border: 'none', borderRadius: '10px', padding: '12px', color: disabled ? 'var(--btn-disabled-text)' : 'var(--accent-contrast)', cursor: disabled ? 'not-allowed' : 'pointer', fontSize: '15px', fontWeight: 700 }),
};

const SendIcon = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M5 12h13M13 6l6 6-6 6" />
  </svg>
);

function sameDay(a, b) {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

// Hora corta: hoy → 17:05 · otro día → 13 dic
function shortTime(iso) {
  const d = new Date(iso);
  return sameDay(d, new Date())
    ? d.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' })
    : d.toLocaleDateString('es-ES', { day: 'numeric', month: 'short' });
}

const clock = iso => new Date(iso).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });

function dayLabel(iso) {
  const d = new Date(iso);
  const today = new Date();
  const yesterday = new Date(); yesterday.setDate(today.getDate() - 1);
  if (sameDay(d, today)) return 'Hoy';
  if (sameDay(d, yesterday)) return 'Ayer';
  return d.toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long', ...(d.getFullYear() !== today.getFullYear() ? { year: 'numeric' } : {}) });
}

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
  const inputRef = useRef(null);
  const narrow = useNarrow();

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
  useEffect(() => { endRef.current?.scrollIntoView({ block: 'end' }); }, [thread?.messages?.length, selected]);

  // Mientras una conversación está abierta, se refresca cada 15 s.
  useEffect(() => {
    if (!isOpen || !selected) return undefined;
    const t = setInterval(() => loadThread(selected), 15000);
    return () => clearInterval(t);
  }, [isOpen, selected]); // eslint-disable-line react-hooks/exhaustive-deps

  // Con el panel abierto la página de detrás no se desplaza; Escape cierra.
  useEffect(() => {
    if (!isOpen) return undefined;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = e => { if (e.key === 'Escape') onClose?.(); };
    window.addEventListener('keydown', onKey);
    return () => { document.body.style.overflow = prev; window.removeEventListener('keydown', onKey); };
  }, [isOpen, onClose]);

  // El cuadro de texto crece con el mensaje (hasta un máximo).
  useEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 140)}px`;
  }, [message, selected]);

  const openConversation = id => { setComposing(false); setManaging(false); setThread(null); setSelected(id); setMessage(''); };
  const startNew = () => { setSelected(null); setThread(null); setComposing(true); setPicked([]); setGroupTitle(''); setMessage(''); setManaging(false); };
  const backToList = () => { setSelected(null); setThread(null); setComposing(false); setManaging(false); };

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
  const conv = thread?.conversation;
  const inside = Boolean(selected || composing);
  const showList = !narrow || !inside;
  const showMain = !narrow || inside;

  const convAvatar = (c, size = 44) => (c.isGroup
    ? <span style={{ width: size, height: size, borderRadius: '50%', flexShrink: 0, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', background: 'var(--bg-active)', border: '1px solid var(--border)', fontSize: size * 0.45 }}>👥</span>
    : <Avatar name={c.label} url={byName[c.label]?.avatarUrl} size={size} />);

  const closeBtn = (
    <button style={S.iconBtn} onClick={onClose} aria-label="Cerrar mensajes" title="Cerrar">✕</button>
  );

  const messages = thread?.messages || [];

  return (
    <>
      {!narrow && <div style={S.overlay} onClick={onClose} />}
      <div style={S.panel(narrow)} role="dialog" aria-label="Mensajes">
        {showList && (
          <div style={S.sidebar(narrow)}>
            <div style={S.bar}>
              <span style={S.barTitle}>Mensajes</span>
              <button style={S.pillBtn} onClick={startNew} title="Nueva conversación o grupo">＋ Nuevo</button>
              {narrow && closeBtn}
            </div>
            <div style={{ flex: 1, overflowY: 'auto', overscrollBehavior: 'contain' }}>
              {conversations.length === 0 ? (
                <div style={{ ...S.emptyState, height: '100%' }}>
                  <div style={{ fontSize: '40px' }}>{me.role === 'dm' ? '👑' : '📬'}</div>
                  <div style={{ color: 'var(--text-3)', fontSize: '14px', textAlign: 'center' }}>Todavía no tienes conversaciones</div>
                  <button style={{ ...S.bigBtn(false), width: 'auto', padding: '10px 18px' }} onClick={startNew}>Escribir a alguien</button>
                </div>
              ) : conversations.map(c => (
                <button key={c.id} onClick={() => openConversation(c.id)} style={S.convItem(!narrow && selected === c.id)}>
                  {convAvatar(c)}
                  <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: '3px' }}>
                    <span style={{ display: 'flex', alignItems: 'baseline', gap: '8px' }}>
                      <span style={{ flex: 1, minWidth: 0, color: 'var(--text-1)', fontWeight: c.unread > 0 ? 700 : 600, fontSize: '15px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {c.isGroup ? c.label : label(c.label)}
                      </span>
                      <span style={{ color: c.unread > 0 ? 'var(--accent-2)' : 'var(--text-6)', fontSize: '12px', flexShrink: 0 }}>{shortTime(c.lastTime)}</span>
                    </span>
                    <span style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <span style={{ flex: 1, minWidth: 0, color: c.unread > 0 ? 'var(--text-2)' : 'var(--text-5)', fontSize: '13.5px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {c.lastMessage ? `${c.lastSender === me.username ? 'Tú: ' : c.isGroup && c.lastSender ? `${c.lastSender}: ` : ''}${c.lastMessage}` : 'Sin mensajes'}
                      </span>
                      {c.unread > 0 && <span style={S.unreadBadge}>{c.unread}</span>}
                    </span>
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}

        {showMain && (
          <div style={S.main}>
            <div style={{ ...S.bar, paddingLeft: inside && narrow ? '4px' : '16px' }}>
              {inside && narrow && <button style={S.iconBtn} onClick={backToList} aria-label="Volver">←</button>}
              {conv && convAvatar(conv, 36)}
              <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
                <span style={{ color: 'var(--text-1)', fontWeight: 650, fontSize: '15.5px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {conv ? (conv.isGroup ? conv.label : label(conv.label)) : composing ? 'Nueva conversación' : ''}
                </span>
                {conv?.isGroup && (
                  <span style={{ color: 'var(--text-5)', fontSize: '12px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {conv.members.map(u => (u === me.username ? 'Tú' : u)).join(', ')}
                  </span>
                )}
              </span>
              {conv?.isGroup && (
                <button style={{ ...S.iconBtn, fontSize: '18px', background: managing ? 'var(--bg-active)' : 'none' }} onClick={() => setManaging(m => !m)} aria-label="Ajustes del grupo" title="Ajustes del grupo">⚙️</button>
              )}
              {closeBtn}
            </div>

            {error && (
              <div style={{ margin: '10px 12px 0', padding: '8px 12px', borderRadius: '10px', background: 'rgba(239,68,68,0.12)', color: '#fca5a5', fontSize: '13px' }}>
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
                  {thread && messages.length === 0 && (
                    <div style={{ color: 'var(--text-6)', fontSize: '13px', textAlign: 'center', marginTop: '24px' }}>Todavía no hay mensajes</div>
                  )}
                  {messages.map((msg, i) => {
                    const prev = messages[i - 1];
                    const next = messages[i + 1];
                    const mine = msg.sender_username === me.username;
                    const newDay = !prev || !sameDay(new Date(prev.created_at), new Date(msg.created_at));
                    const first = newDay || prev.sender_username !== msg.sender_username;
                    const last = !next || next.sender_username !== msg.sender_username || !sameDay(new Date(next.created_at), new Date(msg.created_at));
                    const showName = !mine && conv?.isGroup && first;
                    return (
                      <div key={msg.id} style={{ display: 'contents' }}>
                        {newDay && (
                          <div style={{ alignSelf: 'center', margin: '10px 0 6px', padding: '3px 10px', borderRadius: '99px', background: 'var(--bg-active)', color: 'var(--text-4)', fontSize: '11.5px', fontWeight: 600, textTransform: 'capitalize' }}>
                            {dayLabel(msg.created_at)}
                          </div>
                        )}
                        <div style={{ display: 'flex', gap: '8px', alignItems: 'flex-end', alignSelf: mine ? 'flex-end' : 'flex-start', maxWidth: narrow ? '86%' : '72%', marginTop: first && !newDay ? '8px' : 0 }}>
                          {!mine && conv?.isGroup && (last
                            ? <Avatar name={msg.sender_username} url={byName[msg.sender_username]?.avatarUrl} size={28} />
                            : <span style={{ width: 28, flexShrink: 0 }} />)}
                          <div style={S.bubble(mine, first, last)}>
                            {showName && <div style={{ color: 'var(--accent-2)', fontSize: '12px', fontWeight: 700, marginBottom: '2px' }}>{label(msg.sender_username)}</div>}
                            <div style={S.msgText}>{msg.body}</div>
                            <div style={S.msgTime(mine)}>{clock(msg.created_at)}</div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                  <div ref={endRef} />
                </div>
                <div style={S.inputArea}>
                  <textarea
                    ref={inputRef}
                    style={S.textarea} rows={1} value={message}
                    onChange={e => setMessage(e.target.value)}
                    onKeyDown={e => { if (!narrow && e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } }}
                    placeholder={narrow ? 'Mensaje' : 'Escribe un mensaje… (Enter para enviar)'}
                    enterKeyHint={narrow ? 'enter' : 'send'}
                  />
                  <button style={S.sendBtn(sending || !message.trim())} onClick={send} disabled={sending || !message.trim()} aria-label="Enviar" title="Enviar">
                    {sending ? '…' : <SendIcon />}
                  </button>
                </div>
              </>
            ) : composing ? (
              <div style={{ flex: 1, overflowY: 'auto', padding: '16px', paddingBottom: 'calc(16px + env(safe-area-inset-bottom))' }}>
                <div style={{ width: '100%', maxWidth: '460px', margin: '0 auto', display: 'flex', flexDirection: 'column', gap: '12px' }}>
                  <div style={{ color: 'var(--text-3)', fontSize: '14px', lineHeight: 1.45 }}>
                    Elige a una persona para hablar en privado, o a varias para crear un grupo.
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                    {others.map(m => {
                      const on = picked.includes(m.username);
                      return (
                        <label key={m.username} style={{
                          display: 'flex', alignItems: 'center', gap: '12px', padding: '8px 12px', borderRadius: '12px', cursor: 'pointer', minWidth: 0,
                          background: on ? 'var(--bg-active)' : 'var(--bg-card)', border: `1px solid ${on ? 'var(--accent)' : 'var(--border-card)'}`,
                        }}>
                          <input type="checkbox" checked={on} onChange={() => setPicked(p => (on ? p.filter(x => x !== m.username) : [...p, m.username]))} style={{ accentColor: 'var(--accent)', width: 18, height: 18, flexShrink: 0 }} />
                          <Avatar name={m.username} url={m.avatarUrl} size={36} />
                          <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
                            <span style={{ color: 'var(--text-1)', fontSize: '15px', fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{label(m.username)}</span>
                            {m.mainCharacter && <span style={{ color: 'var(--text-5)', fontSize: '12.5px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{m.mainCharacter.name}</span>}
                          </span>
                        </label>
                      );
                    })}
                    {others.length === 0 && (
                      <div style={{ color: 'var(--text-6)', fontSize: '13px', textAlign: 'center' }}>Todavía no hay más miembros en esta campaña.</div>
                    )}
                  </div>
                  {picked.length > 1 && (
                    <input style={S.field} value={groupTitle} onChange={e => setGroupTitle(e.target.value)} placeholder="Nombre del grupo (opcional)" maxLength={60} />
                  )}
                  <textarea style={{ ...S.field, height: '110px', resize: 'none', lineHeight: 1.45 }} value={message} onChange={e => setMessage(e.target.value)} placeholder="Escribe tu mensaje…" />
                  <button style={S.bigBtn(sending || !picked.length || !message.trim())} onClick={send} disabled={sending || !picked.length || !message.trim()}>
                    {sending ? 'Enviando…' : picked.length > 1 ? `Crear grupo con ${picked.length} personas` : 'Enviar mensaje'}
                  </button>
                </div>
              </div>
            ) : (
              <div style={S.emptyState}>
                <div style={{ fontSize: '40px' }}>{me.role === 'dm' ? '👑' : '📬'}</div>
                <div style={{ color: 'var(--text-2)', fontWeight: 600, fontSize: '16px', textAlign: 'center' }}>Elige una conversación</div>
                <button style={{ ...S.bigBtn(false), width: 'auto', padding: '10px 18px' }} onClick={startNew}>＋ Nueva conversación o grupo</button>
              </div>
            )}
          </div>
        )}
      </div>
    </>
  );
}

function GroupSettings({ conv, others, label, onRename, onAdd, onLeave }) {
  const [title, setTitle] = useState(conv.title || '');
  const [adding, setAdding] = useState('');
  const candidates = others.filter(m => !conv.members.includes(m.username));
  const smallBtn = disabled => ({ ...S.bigBtn(disabled), width: 'auto', padding: '0 14px', fontSize: '14px', flexShrink: 0 });
  return (
    <div style={{ margin: '10px 12px 0', padding: '12px', borderRadius: '12px', background: 'var(--bg-card)', border: '1px solid var(--border-card)', display: 'flex', flexDirection: 'column', gap: '10px' }}>
      <div style={{ display: 'flex', gap: '8px' }}>
        <input style={{ ...S.field, minWidth: 0 }} value={title} onChange={e => setTitle(e.target.value)} placeholder="Nombre del grupo" maxLength={60} />
        <button style={smallBtn(false)} onClick={() => onRename(title)}>Renombrar</button>
      </div>
      {candidates.length > 0 && (
        <div style={{ display: 'flex', gap: '8px' }}>
          <select style={{ ...S.field, minWidth: 0 }} value={adding} onChange={e => setAdding(e.target.value)}>
            <option value="">Añadir a alguien…</option>
            {candidates.map(m => <option key={m.username} value={m.username}>{label(m.username)}</option>)}
          </select>
          <button style={smallBtn(!adding)} disabled={!adding} onClick={() => { onAdd([adding]); setAdding(''); }}>Añadir</button>
        </div>
      )}
      <button onClick={onLeave} style={{ alignSelf: 'flex-start', background: 'rgba(239,68,68,0.12)', color: '#fca5a5', border: '1px solid rgba(239,68,68,0.35)', borderRadius: '10px', padding: '7px 12px', fontSize: '13px', cursor: 'pointer' }}>
        Salir del grupo
      </button>
    </div>
  );
}
