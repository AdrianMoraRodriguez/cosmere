// Foto con botones para cambiarla o quitarla (perfil, personaje del DM, ficha).

import { useRef, useState } from 'react';
import { Avatar, Button, ErrorText } from './ui';
import { api } from '../lib/client';

export default function ImagePicker({ url, name, uploadUrl, onDone, size = 72, square = false, label = 'Cambiar foto' }) {
  const fileRef = useRef(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  const run = async fn => {
    setBusy(true); setError(null);
    try { await fn(); await onDone?.(); } catch (err) { setError(err.message); } finally { setBusy(false); }
  };

  const upload = e => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (file) run(() => api(uploadUrl, { method: 'POST', file }));
  };

  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: '14px', flexWrap: 'wrap' }}>
      <Avatar name={name} url={url} size={size} square={square} ring />
      <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp,image/gif" hidden onChange={upload} />
          <Button size="sm" onClick={() => fileRef.current?.click()} disabled={busy}>{busy ? 'Subiendo…' : label}</Button>
          {url && <Button size="sm" variant="ghost" onClick={() => run(() => api(uploadUrl, { method: 'DELETE' }))} disabled={busy}>Quitar</Button>}
        </div>
        <span style={{ color: 'var(--text-6)', fontSize: '11.5px' }}>PNG, JPG, WEBP o GIF · hasta 4 MB</span>
        <ErrorText>{error}</ErrorText>
      </div>
    </div>
  );
}
