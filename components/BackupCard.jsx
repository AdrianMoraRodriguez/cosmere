// Ajustes → Copia de seguridad (solo DM).

import { useState } from 'react';
import { Button, Card, ErrorText } from './ui';
import { downloadBackup } from '../lib/backup';

export default function BackupCard({ ctx }) {
  const [progress, setProgress] = useState(null);
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);

  const run = async () => {
    setError(null); setResult(null);
    try { setResult(await downloadBackup(ctx.campaign.id, setProgress)); }
    catch (err) { setError(err.message || 'No se pudo hacer la copia'); }
    finally { setProgress(null); }
  };
  const pct = progress ? Math.round((progress.done / Math.max(1, progress.total)) * 100) : 0;

  return (
    <Card>
      <h2 style={{ color: 'var(--text-1)', fontSize: '16px', fontWeight: 700, margin: '0 0 6px' }}>Copia de seguridad</h2>
      <p style={{ color: 'var(--text-5)', fontSize: '13px', margin: '0 0 14px', lineHeight: 1.55 }}>
        Descarga toda la campaña en un zip: páginas (listas para abrir en Obsidian, con sus imágenes), fichas, cronología,
        tablas, temas y miembros. Guárdala de vez en cuando por si acaso.
      </p>
      {progress ? (
        <div>
          <div style={{ height: '8px', borderRadius: '99px', background: 'var(--bg-input)', overflow: 'hidden', marginBottom: '6px' }}>
            <div style={{ width: `${pct}%`, height: '100%', background: 'var(--accent)', transition: 'width 0.2s' }} />
          </div>
          <div style={{ color: 'var(--text-4)', fontSize: '12.5px' }}>{progress.label}</div>
        </div>
      ) : (
        <Button variant="primary" onClick={run}>💾 Descargar copia de seguridad</Button>
      )}
      {result && (
        <div style={{ color: '#86efac', fontSize: '13px', marginTop: '10px' }}>
          ✓ Copia descargada: {result.pages} páginas, {result.sheets} fichas y {result.images} imágenes ({(result.bytes / 1024 / 1024).toFixed(1)} MB).
          {result.failed > 0 && <span style={{ color: '#fbbf24' }}> {result.failed} imágenes no se pudieron descargar (están listadas dentro del zip).</span>}
        </div>
      )}
      <div style={{ marginTop: '8px' }}><ErrorText>{error}</ErrorText></div>
    </Card>
  );
}
