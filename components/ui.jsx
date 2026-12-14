// Piezas de interfaz comunes, con las mismas variables de tema que el resto
// de la web (fondo translúcido sobre el degradado del tema elegido).

import { useEffect, useState } from 'react';

export const font = "-apple-system, BlinkMacSystemFont, 'Segoe UI', 'Helvetica Neue', sans-serif";

const VARIANTS = {
  primary: { background: 'var(--accent)', color: 'var(--accent-contrast, #fff)', border: '1px solid var(--accent)' },
  secondary: { background: 'var(--bg-hover)', color: 'var(--text-2)', border: '1px solid var(--border-input)' },
  danger: { background: 'rgba(239,68,68,0.12)', color: '#fca5a5', border: '1px solid rgba(239,68,68,0.35)' },
  ghost: { background: 'transparent', color: 'var(--text-3)', border: '1px solid transparent' },
};

export function Button({ variant = 'secondary', size = 'md', style, disabled, children, ...props }) {
  const pad = size === 'sm' ? '5px 10px' : '8px 16px';
  return (
    <button
      disabled={disabled}
      style={{
        ...VARIANTS[variant],
        padding: pad,
        borderRadius: '8px',
        fontSize: size === 'sm' ? '12px' : '13px',
        fontWeight: 600,
        fontFamily: font,
        cursor: disabled ? 'not-allowed' : 'pointer',
        opacity: disabled ? 0.55 : 1,
        transition: 'filter 0.15s, background 0.15s',
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        gap: '6px',
        whiteSpace: 'nowrap',
        ...style,
      }}
      onMouseEnter={e => { if (!disabled) e.currentTarget.style.filter = 'brightness(1.15)'; }}
      onMouseLeave={e => { e.currentTarget.style.filter = 'none'; }}
      {...props}
    >
      {children}
    </button>
  );
}

export const inputStyle = {
  width: '100%',
  boxSizing: 'border-box',
  background: 'var(--bg-input)',
  border: '1px solid var(--border-input)',
  borderRadius: '8px',
  padding: '9px 12px',
  color: 'var(--text-2)',
  fontSize: '14px',
  fontFamily: font,
  outline: 'none',
};

export function Input({ style, onFocus, onBlur, ...props }) {
  return (
    <input
      style={{ ...inputStyle, ...style }}
      onFocus={e => { e.target.style.borderColor = 'var(--accent)'; onFocus?.(e); }}
      onBlur={e => { e.target.style.borderColor = 'var(--border-input)'; onBlur?.(e); }}
      {...props}
    />
  );
}

export function Select({ style, children, ...props }) {
  return (
    <select style={{ ...inputStyle, cursor: 'pointer', ...style }} {...props}>
      {children}
    </select>
  );
}

export function Label({ children, hint }) {
  return (
    <div style={{ marginBottom: '6px' }}>
      <span style={{ color: 'var(--text-3)', fontSize: '12.5px', fontWeight: 600 }}>{children}</span>
      {hint && <span style={{ color: 'var(--text-6)', fontSize: '11.5px', marginLeft: '6px' }}>{hint}</span>}
    </div>
  );
}

export function Card({ style, children, ...props }) {
  return (
    <div
      style={{
        background: 'var(--bg-card)',
        border: '1px solid var(--border-card)',
        borderRadius: '12px',
        padding: '20px',
        ...style,
      }}
      {...props}
    >
      {children}
    </div>
  );
}

const BADGES = {
  dm: { bg: 'rgba(168,85,247,0.15)', fg: '#d8b4fe', bd: 'rgba(168,85,247,0.35)' },
  player: { bg: 'rgba(59,130,246,0.12)', fg: 'var(--accent-2)', bd: 'rgba(59,130,246,0.3)' },
  warn: { bg: 'rgba(245,158,11,0.12)', fg: '#f59e0b', bd: 'rgba(245,158,11,0.3)' },
  danger: { bg: 'rgba(239,68,68,0.12)', fg: '#f87171', bd: 'rgba(239,68,68,0.3)' },
  ok: { bg: 'rgba(34,197,94,0.12)', fg: '#86efac', bd: 'rgba(34,197,94,0.3)' },
  neutral: { bg: 'var(--bg-hover)', fg: 'var(--text-4)', bd: 'var(--border)' },
};

export function Badge({ tone = 'neutral', children, style }) {
  const c = BADGES[tone];
  return (
    <span style={{
      background: c.bg, color: c.fg, border: `1px solid ${c.bd}`,
      borderRadius: '5px', fontSize: '10.5px', fontWeight: 600,
      padding: '2px 7px', whiteSpace: 'nowrap', ...style,
    }}>
      {children}
    </span>
  );
}

export function RoleBadge({ role }) {
  return role === 'dm' ? <Badge tone="dm">👑 DM</Badge> : <Badge tone="player">Jugador</Badge>;
}

export function ErrorText({ children }) {
  if (!children) return null;
  return (
    <div style={{
      background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.3)', color: '#fca5a5',
      borderRadius: '8px', padding: '9px 12px', fontSize: '13px', lineHeight: 1.45,
    }}>
      {children}
    </div>
  );
}

export function Modal({ open, onClose, title, width = 440, children }) {
  useEffect(() => {
    if (!open) return undefined;
    const onKey = e => { if (e.key === 'Escape') onClose?.(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;
  return (
    <>
      <div onClick={onClose} style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(4px)', zIndex: 400 }} />
      <div role="dialog" aria-modal="true" style={{
        position: 'fixed', top: '50%', left: '50%', transform: 'translate(-50%, -50%)',
        width: `min(${width}px, calc(100vw - 24px))`,
        // dvh: el alto que de verdad se ve en el móvil (sin la barra del navegador).
        maxHeight: 'calc(100vh - 32px)', overflowY: 'auto', overscrollBehavior: 'contain',
        background: 'var(--bg-panel)', backdropFilter: 'blur(20px)', border: '1px solid var(--border)',
        borderRadius: '14px', padding: 'clamp(16px, 4vw, 24px)', zIndex: 401, boxShadow: '0 24px 64px rgba(0,0,0,0.5)',
        fontFamily: font,
      }} className="arcanum-modal">
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: '10px', marginBottom: title ? '16px' : 0 }}>
          {title && <h2 style={{ flex: 1, minWidth: 0, color: 'var(--text-1)', fontSize: '18px', fontWeight: 700, margin: 0 }}>{title}</h2>}
          {onClose && (
            <button type="button" onClick={onClose} aria-label="Cerrar" style={{
              marginLeft: 'auto', flexShrink: 0, width: 32, height: 32, marginTop: '-4px', marginRight: '-6px', borderRadius: '8px',
              background: 'transparent', border: 'none', color: 'var(--text-5)', fontSize: '16px', cursor: 'pointer',
            }}>✕</button>
          )}
        </div>
        {children}
      </div>
    </>
  );
}

// Pantalla completa centrada (cargando, error, sin acceso…).
export function Screen({ children }) {
  return (
    <div style={{
      minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center',
      flexDirection: 'column', gap: '14px', padding: '24px', fontFamily: font, textAlign: 'center',
    }}>
      {children}
    </div>
  );
}

export function Loading({ text = 'Cargando…' }) {
  return (
    <Screen>
      <div style={{ color: 'var(--accent-2)', fontSize: '15px' }}>{text}</div>
    </Screen>
  );
}

export function copyToClipboard(text) {
  if (navigator.clipboard?.writeText) return navigator.clipboard.writeText(text);
  const ta = document.createElement('textarea');
  ta.value = text;
  document.body.appendChild(ta);
  ta.select();
  document.execCommand('copy');
  ta.remove();
  return Promise.resolve();
}

// Foto de perfil (o iniciales si no hay foto).
export function Avatar({ name = '', url = null, size = 32, ring = false, style, square = false }) {
  const [broken, setBroken] = useState(false);
  const initials = String(name).trim().split(/\s+/).map(w => w[0]).join('').slice(0, 2).toUpperCase() || '?';
  const base = {
    width: size, height: size, borderRadius: square ? Math.round(size / 5) : '50%', flexShrink: 0, overflow: 'hidden',
    display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
    border: ring ? '1.5px solid var(--accent)' : '1px solid var(--border)',
    background: 'linear-gradient(135deg, var(--accent-dim) 0%, var(--avatar-end, #1a3a8a) 100%)',
    color: '#f1f5f9', fontWeight: 700, fontSize: Math.max(9, Math.round(size * 0.36)), fontFamily: font,
    boxSizing: 'border-box', ...style,
  };
  if (url && !broken) {
    return (
      <span style={base}>
        <img src={url} alt="" onError={() => setBroken(true)} style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
      </span>
    );
  }
  return <span style={base} aria-hidden="true">{initials}</span>;
}
