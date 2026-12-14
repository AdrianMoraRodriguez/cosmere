// Subir notas .md (DM): archivos sueltos, una carpeta entera o un .zip, con
// sus imágenes. Primero se ve qué va a pasar y luego se crean las páginas.

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { unzipSync } from 'fflate';
import CampaignShell from '../../../components/CampaignShell';
import { Button, ErrorText, Input, Label } from '../../../components/ui';
import { api } from '../../../lib/client';
import { IMAGE_EXTENSIONS, wikiHref } from '../../../lib/wiki';

const IMAGE_RE = new RegExp(`\\.(${IMAGE_EXTENSIONS.join('|')})$`, 'i');
const MAX_IMAGE = 4 * 1024 * 1024;
const BATCH_BYTES = 2.5 * 1024 * 1024;
const BATCH_FILES = 150;

const card = { background: 'var(--bg-card)', border: '1px solid var(--border-card)', borderRadius: '12px', padding: '16px 18px' };
const chip = active => ({
  padding: '7px 12px', borderRadius: '99px', fontSize: '13px', cursor: 'pointer', whiteSpace: 'nowrap', fontFamily: 'inherit',
  background: active ? 'var(--accent)' : 'var(--bg-hover)', color: active ? 'var(--accent-contrast, #fff)' : 'var(--text-3)',
  border: `1px solid ${active ? 'var(--accent)' : 'var(--border-input)'}`, fontWeight: active ? 700 : 500,
});
const VIS = { all: ['Todos', '#86efac'], dm: ['Solo DM', '#c4b5fd'], players: ['Algunos', '#fcd34d'] };
const STATUS = {
  new: ['Nueva', '#86efac', 'rgba(34,197,94,0.12)'],
  exists: ['Ya existe', '#fcd34d', 'rgba(245,158,11,0.12)'],
  same: ['Sin cambios', 'var(--text-5)', 'var(--bg-hover)'],
  error: ['Error', '#fca5a5', 'rgba(239,68,68,0.12)'],
};

const skip = path => path.split('/').some(seg => seg.startsWith('.') || seg === '__MACOSX');
const baseName = p => p.split('/').pop();

async function sha256(buf) {
  try {
    const d = await crypto.subtle.digest('SHA-256', buf);
    return Array.from(new Uint8Array(d)).map(b => b.toString(16).padStart(2, '0')).join('');
  } catch { return null; }
}

// Recorre una carpeta arrastrada (DataTransferItem → entradas).
async function readEntry(entry, prefix = '') {
  if (entry.isFile) {
    const file = await new Promise((res, rej) => entry.file(res, rej));
    return [{ path: prefix + file.name, file }];
  }
  if (!entry.isDirectory) return [];
  const reader = entry.createReader();
  const all = [];
  for (;;) {
    const batch = await new Promise((res, rej) => reader.readEntries(res, rej));
    if (!batch.length) break;
    all.push(...batch);
  }
  const out = [];
  for (const e of all) out.push(...await readEntry(e, `${prefix}${entry.name}/`));
  return out;
}

// Un .zip → entradas como si fueran archivos.
async function fromZip(file) {
  const data = unzipSync(new Uint8Array(await file.arrayBuffer()));
  return Object.entries(data)
    .filter(([p, bytes]) => !p.endsWith('/') && bytes.length)
    .map(([p, bytes]) => ({ path: p, file: new File([bytes], baseName(p)) }));
}

function Importer({ ctx }) {
  const campaignId = ctx.campaign.id;
  const base = `/api/campaigns/${encodeURIComponent(campaignId)}/import`;
  const [entries, setEntries] = useState([]);       // [{ path, file }]
  const [notes, setNotes] = useState([]);           // [{ path, text, hash }]
  const [dest, setDest] = useState('');
  const [stripTop, setStripTop] = useState(false);
  const [defaultVis, setDefaultVis] = useState('dm');
  const [onExisting, setOnExisting] = useState('skip');
  const [replaceImages, setReplaceImages] = useState(false);
  const [preview, setPreview] = useState(null);
  const [busy, setBusy] = useState(null);          // texto de progreso
  const [error, setError] = useState(null);
  const [done, setDone] = useState(null);
  const [dragging, setDragging] = useState(false);
  const filesRef = useRef(null);
  const folderRef = useRef(null);
  const zipRef = useRef(null);

  const folders = useMemo(() => {
    const set = new Set();
    for (const p of ctx.pages) {
      const parts = p.slug.split('/');
      for (let i = 1; i < parts.length; i++) set.add(parts.slice(0, i).join('/'));
    }
    return [...set].sort((a, b) => a.localeCompare(b, 'es'));
  }, [ctx.pages]);

  // Añadir archivos (de cualquier origen).
  const add = useCallback(async list => {
    setError(null); setDone(null);
    const expanded = [];
    for (const e of list) {
      if (/\.zip$/i.test(e.path)) {
        try { expanded.push(...await fromZip(e.file)); } catch { setError(`No se pudo abrir ${e.path}`); }
      } else expanded.push(e);
    }
    const useful = expanded
      .map(e => ({ ...e, path: e.path.replace(/\\/g, '/').replace(/^\/+/, '') }))
      .filter(e => !skip(e.path) && (/\.md$/i.test(e.path) || IMAGE_RE.test(e.path)));
    setEntries(prev => {
      const map = new Map(prev.map(x => [x.path, x]));
      for (const e of useful) map.set(e.path, e);
      return [...map.values()];
    });
    if (!useful.length && list.length) setError('No hay notas .md ni imágenes en lo que has elegido.');
  }, []);

  // Leer el texto y el hash de las notas.
  useEffect(() => {
    let alive = true;
    (async () => {
      const md = entries.filter(e => /\.md$/i.test(e.path));
      const out = [];
      for (const e of md) {
        const buf = await e.file.arrayBuffer();
        out.push({ path: e.path, text: new TextDecoder('utf-8').decode(buf), hash: await sha256(buf), size: buf.byteLength });
      }
      if (alive) setNotes(out);
    })();
    return () => { alive = false; };
  }, [entries]);

  const top = useMemo(() => {
    const firsts = new Set(notes.map(n => (n.path.includes('/') ? n.path.split('/')[0] : '')));
    return firsts.size === 1 && !firsts.has('') ? [...firsts][0] : null;
  }, [notes]);
  useEffect(() => { if (!top) setStripTop(false); }, [top]);

  const finalPath = useCallback(p => {
    let rel = p;
    if (stripTop && top && rel.startsWith(`${top}/`)) rel = rel.slice(top.length + 1);
    const d = dest.trim().replace(/^\/+|\/+$/g, '');
    return d ? `${d}/${rel}` : rel;
  }, [dest, stripTop, top]);

  const images = useMemo(() => {
    const map = new Map();
    for (const e of entries) if (IMAGE_RE.test(e.path)) map.set(baseName(e.path).toLowerCase(), e);
    return map;
  }, [entries]);

  const batches = useCallback(() => {
    const out = [];
    let cur = [];
    let size = 0;
    for (const n of notes) {
      if (cur.length && (size + n.size > BATCH_BYTES || cur.length >= BATCH_FILES)) { out.push(cur); cur = []; size = 0; }
      cur.push({ path: finalPath(n.path), text: n.text, hash: n.hash });
      size += n.size;
    }
    if (cur.length) out.push(cur);
    return out;
  }, [notes, finalPath]);

  // Vista previa (se rehace al cambiar opciones).
  useEffect(() => {
    if (!notes.length) { setPreview(null); return undefined; }
    let alive = true;
    const t = setTimeout(async () => {
      try {
        const results = [];
        const imgs = {};
        for (const files of batches()) {
          const d = await api(base, { method: 'POST', body: { mode: 'preview', files, defaultVisibility: defaultVis, onExisting } });
          results.push(...d.results);
          Object.assign(imgs, d.images);
        }
        if (alive) { setPreview({ results, images: imgs }); setError(null); }
      } catch (err) { if (alive) setError(err.message); }
    }, 350);
    return () => { alive = false; clearTimeout(t); };
  }, [notes, batches, defaultVis, onExisting, base]);

  const referenced = useMemo(() => Object.keys(preview?.images || {}), [preview]);
  const imgStats = useMemo(() => {
    const included = referenced.filter(n => images.has(n.toLowerCase()));
    const inWiki = referenced.filter(n => !images.has(n.toLowerCase()) && preview.images[n]);
    const missing = referenced.filter(n => !images.has(n.toLowerCase()) && !preview.images[n]);
    const tooBig = included.filter(n => images.get(n.toLowerCase()).file.size > MAX_IMAGE);
    return { included, inWiki, missing, tooBig };
  }, [referenced, images, preview]);

  const counts = useMemo(() => {
    const c = { new: 0, exists: 0, same: 0, error: 0 };
    for (const r of preview?.results || []) c[r.status] += 1;
    return c;
  }, [preview]);
  const willWrite = counts.new + (onExisting === 'replace' ? counts.exists : 0);

  const apply = async () => {
    setBusy('Creando páginas…'); setError(null);
    try {
      const results = [];
      const all = batches();
      for (let i = 0; i < all.length; i++) {
        setBusy(`Creando páginas… (${i + 1}/${all.length})`);
        const d = await api(base, { method: 'POST', body: { mode: 'apply', files: all[i], defaultVisibility: defaultVis, onExisting } });
        results.push(...d.results);
      }
      // Imágenes: las que usan las notas y venían en lo subido.
      const upload = imgStats.included.filter(n => !imgStats.tooBig.includes(n) && (replaceImages || !preview.images[n]));
      const imgResults = [];
      for (let i = 0; i < upload.length; i++) {
        setBusy(`Subiendo imágenes… (${i + 1}/${upload.length})`);
        const e = images.get(upload[i].toLowerCase());
        const r = await fetch(`${base}/image${replaceImages ? '?replace=1' : ''}`, {
          method: 'POST', credentials: 'same-origin',
          headers: { 'X-Filename': encodeURIComponent(upload[i]), 'Content-Type': e.file.type || 'application/octet-stream' },
          body: e.file,
        });
        const body = await r.json().catch(() => ({}));
        imgResults.push({ name: upload[i], ok: r.ok, error: body.error || body.message });
      }
      await ctx.reload({ pages: true });
      setDone({ results, images: imgResults });
      setEntries([]); setPreview(null);
    } catch (err) { setError(err.message); } finally { setBusy(null); }
  };

  const onDrop = async e => {
    e.preventDefault(); setDragging(false);
    const items = Array.from(e.dataTransfer.items || []);
    const list = [];
    for (const it of items) {
      const entry = it.webkitGetAsEntry?.();
      if (entry) list.push(...await readEntry(entry));
      else if (it.getAsFile()) list.push({ path: it.getAsFile().name, file: it.getAsFile() });
    }
    if (!items.length) for (const f of Array.from(e.dataTransfer.files || [])) list.push({ path: f.name, file: f });
    add(list);
  };
  const fromInput = e => {
    add(Array.from(e.target.files || []).map(f => ({ path: f.webkitRelativePath || f.name, file: f })));
    e.target.value = '';
  };

  const sorted = [...(preview?.results || [])].sort((a, b) => (a.status === 'error' ? -1 : 0) - (b.status === 'error' ? -1 : 0) || String(a.slug || a.path).localeCompare(String(b.slug || b.path), 'es'));

  return (
    <div style={{ padding: 'clamp(16px, 4vw, 32px) clamp(14px, 4vw, 36px)', maxWidth: '1000px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
      <div>
        <h1 style={{ color: 'var(--text-1)', fontSize: '24px', fontWeight: 700, margin: 0, fontFamily: 'var(--font-display, inherit)' }}>⬆️ Subir notas</h1>
        <p style={{ color: 'var(--text-5)', fontSize: '13.5px', margin: '6px 0 0', lineHeight: 1.6, maxWidth: '720px' }}>
          Sube notas de Obsidian (.md) con sus imágenes: sueltas, una carpeta entera o un .zip. Se leen igual que en la sincronización
          (título, visibilidad, spoilers, índice, enemigo…) y la carpeta de cada archivo decide dónde va la página.
        </p>
      </div>

      {/* Elegir */}
      <div
        onDragOver={e => { e.preventDefault(); setDragging(true); }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        style={{
          ...card, borderStyle: 'dashed', borderWidth: 2, borderColor: dragging ? 'var(--accent)' : 'var(--border-input)',
          background: dragging ? 'var(--bg-active)' : 'var(--bg-card)', textAlign: 'center', padding: '28px 18px',
          display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '12px',
        }}
      >
        <div style={{ fontSize: '34px' }}>📥</div>
        <div style={{ color: 'var(--text-2)', fontSize: '15px', fontWeight: 600 }}>Arrastra aquí notas, carpetas o un .zip</div>
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', justifyContent: 'center' }}>
          <input ref={filesRef} type="file" multiple accept=".md,.zip,image/*" hidden onChange={fromInput} />
          <input ref={folderRef} type="file" hidden webkitdirectory="" directory="" multiple onChange={fromInput} />
          <input ref={zipRef} type="file" accept=".zip" hidden onChange={fromInput} />
          <Button onClick={() => filesRef.current?.click()}>📄 Archivos</Button>
          <Button onClick={() => folderRef.current?.click()}>📁 Carpeta</Button>
          <Button onClick={() => zipRef.current?.click()}>🗜️ .zip</Button>
        </div>
        {entries.length > 0 && (
          <div style={{ color: 'var(--text-4)', fontSize: '13px' }}>
            {notes.length} notas · {images.size} imágenes
            <button type="button" onClick={() => { setEntries([]); setPreview(null); }} style={{ marginLeft: 10, background: 'none', border: 'none', color: 'var(--accent-2)', cursor: 'pointer', fontSize: '13px', fontFamily: 'inherit' }}>Vaciar</button>
          </div>
        )}
      </div>

      {done && (
        <div style={{ ...card, borderColor: 'rgba(34,197,94,0.4)' }}>
          <div style={{ color: '#86efac', fontWeight: 700, fontSize: '15px', marginBottom: '8px' }}>
            ✓ {done.results.filter(r => r.done === 'created').length} creadas · {done.results.filter(r => r.done === 'replaced').length} reemplazadas
            · {done.results.filter(r => r.done === 'skipped').length} sin tocar{done.images.length ? ` · ${done.images.filter(i => i.ok).length} imágenes` : ''}
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
            {done.results.filter(r => r.done === 'created' || r.done === 'replaced').slice(0, 60).map(r => (
              <Link key={r.slug} href={wikiHref(campaignId, r.slug)} style={{ padding: '5px 10px', borderRadius: '99px', background: 'var(--bg-hover)', border: '1px solid var(--border-input)', color: 'var(--text-2)', fontSize: '12.5px', textDecoration: 'none' }}>
                📄 {r.title}
              </Link>
            ))}
          </div>
          {done.images.some(i => !i.ok) && (
            <div style={{ color: '#fca5a5', fontSize: '12.5px', marginTop: '8px' }}>
              No se pudieron subir: {done.images.filter(i => !i.ok).map(i => i.name).join(', ')}
            </div>
          )}
        </div>
      )}

      {notes.length > 0 && (
        <div style={{ ...card, display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '16px' }}>
          <div>
            <Label hint="opcional">Carpeta de destino</Label>
            <Input value={dest} onChange={e => setDest(e.target.value)} list="import-folders" placeholder="Ej.: Caminapiedras/Sesiones" />
            <datalist id="import-folders">{folders.map(f => <option key={f} value={f} />)}</datalist>
            {top && (
              <label style={{ display: 'flex', gap: '8px', alignItems: 'center', marginTop: '8px', color: 'var(--text-3)', fontSize: '13px', cursor: 'pointer' }}>
                <input type="checkbox" checked={stripTop} onChange={e => setStripTop(e.target.checked)} style={{ accentColor: 'var(--accent)' }} />
                Quitar «{top}/» del principio
              </label>
            )}
          </div>
          <div>
            <Label>Si la nota no dice quién la ve</Label>
            <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
              <button type="button" style={chip(defaultVis === 'dm')} onClick={() => setDefaultVis('dm')}>Solo DM (como Obsidian)</button>
              <button type="button" style={chip(defaultVis === 'all')} onClick={() => setDefaultVis('all')}>Todos</button>
            </div>
          </div>
          <div>
            <Label>Si la página ya existe</Label>
            <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
              <button type="button" style={chip(onExisting === 'skip')} onClick={() => setOnExisting('skip')}>No tocarla</button>
              <button type="button" style={chip(onExisting === 'replace')} onClick={() => setOnExisting('replace')}>Reemplazarla</button>
            </div>
            {images.size > 0 && (
              <label style={{ display: 'flex', gap: '8px', alignItems: 'center', marginTop: '8px', color: 'var(--text-3)', fontSize: '13px', cursor: 'pointer' }}>
                <input type="checkbox" checked={replaceImages} onChange={e => setReplaceImages(e.target.checked)} style={{ accentColor: 'var(--accent)' }} />
                Reemplazar también imágenes con el mismo nombre
              </label>
            )}
          </div>
        </div>
      )}

      {preview && (
        <div style={card}>
          <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap', marginBottom: '12px' }}>
            <div style={{ flex: 1, minWidth: 0, color: 'var(--text-2)', fontSize: '14px' }}>
              {counts.new > 0 && <span style={{ color: '#86efac' }}>{counts.new} nuevas </span>}
              {counts.exists > 0 && <span style={{ color: '#fcd34d' }}>· {counts.exists} ya existen ({onExisting === 'replace' ? 'se reemplazan' : 'no se tocan'}) </span>}
              {counts.same > 0 && <span style={{ color: 'var(--text-5)' }}>· {counts.same} sin cambios </span>}
              {counts.error > 0 && <span style={{ color: '#fca5a5' }}>· {counts.error} con errores</span>}
            </div>
            <Button variant="primary" onClick={apply} disabled={!!busy || (!willWrite && !imgStats.included.length)}>
              {busy || (willWrite ? `Crear ${willWrite === 1 ? '1 página' : `${willWrite} páginas`}` : 'Subir imágenes')}
            </Button>
          </div>

          {referenced.length > 0 && (
            <div style={{ fontSize: '12.5px', color: 'var(--text-4)', marginBottom: '12px', lineHeight: 1.6 }}>
              🖼️ {referenced.length} imágenes usadas: {imgStats.included.length} vienen en lo subido · {imgStats.inWiki.length} ya están en la wiki
              {imgStats.missing.length > 0 && (
                <div style={{ color: '#fcd34d' }}>⚠️ Faltan {imgStats.missing.length} (súbelas también o se verán rotas): {imgStats.missing.slice(0, 12).join(', ')}{imgStats.missing.length > 12 ? '…' : ''}</div>
              )}
              {imgStats.tooBig.length > 0 && (
                <div style={{ color: '#fca5a5' }}>⚠️ Pasan de 4 MB y no se pueden subir desde la web: {imgStats.tooBig.join(', ')}</div>
              )}
            </div>
          )}

          <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', maxHeight: '520px', overflowY: 'auto' }}>
            {sorted.map(r => {
              const [label, color, bg] = STATUS[r.status];
              return (
                <div key={r.path} className="import-row" style={{ display: 'flex', gap: '10px', alignItems: 'center', padding: '8px 10px', borderRadius: '8px', background: 'var(--bg-hover)', flexWrap: 'wrap' }}>
                  <span style={{ fontSize: '11px', fontWeight: 700, padding: '2px 8px', borderRadius: '99px', color, background: bg, whiteSpace: 'nowrap' }}>{label}</span>
                  <span style={{ flex: '1 1 240px', minWidth: 0 }}>
                    <span style={{ display: 'block', color: 'var(--text-1)', fontSize: '13.5px', fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{r.title || r.path}</span>
                    <span style={{ display: 'block', color: r.error ? '#fca5a5' : 'var(--text-6)', fontSize: '11.5px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{r.error || r.slug}</span>
                  </span>
                  {r.visibility && (
                    <span title={r.allowedUsers?.length ? r.allowedUsers.join(', ') : undefined} style={{ fontSize: '11px', color: VIS[r.visibility][1], whiteSpace: 'nowrap' }}>
                      {VIS[r.visibility][0]}{r.visibility === 'players' ? ` (${r.allowedUsers.length})` : ''}
                    </span>
                  )}
                  {r.isIndex && <span style={{ fontSize: '11px', color: '#93c5fd' }}>Índice</span>}
                  {r.isSubindex && <span style={{ fontSize: '11px', color: '#93c5fd' }}>Subíndice</span>}
                  {r.kind === 'enemy' && <span style={{ fontSize: '11px', color: '#fca5a5' }}>Enemigo</span>}
                  {r.spoilers && <span style={{ fontSize: '11px', color: '#fcd34d' }}>Spoilers</span>}
                </div>
              );
            })}
          </div>
        </div>
      )}
      <ErrorText>{error}</ErrorText>
    </div>
  );
}

export default function ImportPage() {
  return <CampaignShell requireDM>{ctx => <Importer ctx={ctx} />}</CampaignShell>;
}
