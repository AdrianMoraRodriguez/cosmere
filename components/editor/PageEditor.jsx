// Pantalla de edición de una página de la wiki (crear o editar). Solo DM.

import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { canGoBack } from '../../lib/navStack';
import { useCallback, useEffect, useRef, useState } from 'react';
import Toolbar from './Toolbar';
import { BUILTIN_TEMPLATES, TEMPLATE_FOLDER, fillTemplate, isTemplatePage } from '../../lib/pageTemplates';
import FolderPicker from './FolderPicker';
import { Badge, Button, ErrorText, Input, Label, Modal } from '../ui';
import { api } from '../../lib/client';
import { VISIBILITY_LABELS, normalizeSlug, wikiHref } from '../../lib/wiki';

const LiveEditor = dynamic(() => import('./LiveEditor'), {
  ssr: false,
  loading: () => <div style={{ padding: '28px', color: 'var(--text-5)' }}>Cargando editor…</div>,
});

function Toggle({ checked, onChange, children }) {
  return (
    <label style={{ display: 'inline-flex', alignItems: 'center', gap: '7px', color: 'var(--text-3)', fontSize: '13px', cursor: 'pointer' }}>
      <input type="checkbox" checked={checked} onChange={e => onChange(e.target.checked)} style={{ accentColor: 'var(--accent)', width: '15px', height: '15px' }} />
      {children}
    </label>
  );
}

function Segmented({ value, onChange, options }) {
  return (
    <div style={{ display: 'inline-flex', background: 'var(--bg-input)', border: '1px solid var(--border-input)', borderRadius: '8px', padding: '3px', gap: '2px' }}>
      {options.map(([key, label]) => (
        <button
          key={key}
          type="button"
          onClick={() => onChange(key)}
          style={{
            border: 'none', borderRadius: '6px', padding: '5px 11px', fontSize: '12.5px', fontWeight: 600, cursor: 'pointer',
            background: value === key ? 'var(--bg-active)' : 'transparent',
            color: value === key ? 'var(--text-1)' : 'var(--text-4)',
          }}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

function ConflictPanel({ conflictData, onResolve, busy }) {
  const [show, setShow] = useState(false);
  return (
    <div style={{
      background: 'rgba(245,158,11,0.1)', border: '1px solid rgba(245,158,11,0.35)', borderRadius: '10px',
      padding: '12px 14px', display: 'flex', flexDirection: 'column', gap: '10px',
    }}>
      <div style={{ color: '#fbbf24', fontSize: '13.5px', lineHeight: 1.5 }}>
        ⚠️ <strong>Conflicto con Obsidian.</strong> La página se editó aquí y también en tu vault desde la última sincronización.
        El editor muestra la versión de la web. ¿Con cuál te quedas?
      </div>
      <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
        <Button size="sm" onClick={() => setShow(true)}>Ver versión de Obsidian</Button>
        <Button size="sm" variant="primary" disabled={busy} onClick={() => onResolve('obsidian')}>Usar la de Obsidian</Button>
        <Button size="sm" disabled={busy} onClick={() => onResolve('web')}>Mantener la de la web</Button>
      </div>
      <Modal open={show} onClose={() => setShow(false)} title="Versión de Obsidian" width={760}>
        {conflictData?.meta?.title && <div style={{ color: 'var(--text-4)', fontSize: '13px', marginBottom: '8px' }}>Título: <strong style={{ color: 'var(--text-2)' }}>{conflictData.meta.title}</strong></div>}
        <pre style={{
          whiteSpace: 'pre-wrap', wordBreak: 'break-word', maxHeight: '60vh', overflowY: 'auto', margin: 0,
          background: 'var(--bg-input)', border: '1px solid var(--border)', borderRadius: '8px', padding: '14px',
          color: 'var(--text-2)', fontSize: '13px', fontFamily: 'ui-monospace, Menlo, monospace',
        }}>{conflictData?.content || '(vacía)'}</pre>
        <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '14px' }}>
          <Button onClick={() => setShow(false)}>Cerrar</Button>
        </div>
      </Modal>
    </div>
  );
}

export default function PageEditor({ ctx, mode, slug: editSlug }) {
  const router = useRouter();
  const { campaign, members, pages } = ctx;
  const apiBase = `/api/campaigns/${encodeURIComponent(campaign.id)}`;
  const isNew = mode === 'new';
  // Al terminar, el editor no se queda en el historial: «Volver» lleva a donde
  // estabas antes de editar. Si se abrió desde la propia página (?desde=pagina)
  // se vuelve atrás hasta ella; si no, se sustituye el editor por el destino.
  const fromPage = !isNew && router.query.desde === 'pagina';
  const leaveTo = useCallback(href => {
    // (Si se recargó el editor, ya no hay página detrás a la que volver.)
    if (!fromPage || !canGoBack()) { router.replace(href); return; }
    const done = () => {
      router.events.off('routeChangeComplete', done);
      if (router.asPath.split('?')[0] !== href) router.replace(href);
    };
    router.events.on('routeChangeComplete', done);
    router.back();
  }, [fromPage, router]);

  const [loaded, setLoaded] = useState(isNew);
  const [loadError, setLoadError] = useState(null);
  const [editorKey, setEditorKey] = useState(0);
  const [initialContent, setInitialContent] = useState('');
  const contentRef = useRef('');
  const editorRef = useRef(null);
  const fileRef = useRef(null);

  // Plantillas: las de siempre y las páginas de la carpeta "Plantillas/".
  const customTemplates = pages.filter(p => isTemplatePage(p.slug));
  const [templateNote, setTemplateNote] = useState(null);
  const applyTemplate = async value => {
    if (!value) return;
    let text = '';
    if (value.startsWith('page:')) {
      try {
        const page = await api(`${apiBase}/wiki-page?slug=${encodeURIComponent(value.slice(5))}&raw=1`);
        text = page.content || '';
      } catch (err) { setTemplateNote(`No se pudo cargar la plantilla: ${err.message}`); return; }
    } else {
      text = BUILTIN_TEMPLATES.find(t => t.id === value)?.content || '';
    }
    text = fillTemplate(text, { title: title.trim() });
    const current = editorRef.current?.getValue() ?? contentRef.current;
    if (!current.trim()) {
      // Página vacía: la plantilla es el contenido.
      contentRef.current = text;
      setInitialContent(text);
      setEditorKey(k => k + 1);
    } else {
      // Ya hay texto: se inserta donde esté el cursor.
      const view = editorRef.current?.view;
      if (view) {
        const { from, to } = view.state.selection.main;
        view.dispatch({ changes: { from, to, insert: text }, selection: { anchor: from + text.length } });
        view.focus();
      }
    }
    setDirty(true);
    setTemplateNote(null);
  };

  const queryFolder = typeof router.query.carpeta === 'string' ? router.query.carpeta.replace(/\/+$/, '') : '';
  const [pickedFolder, setPickedFolder] = useState(null);
  const [folderPickerOpen, setFolderPickerOpen] = useState(false);
  const folder = pickedFolder ?? queryFolder;
  const [title, setTitle] = useState('');
  const [slug, setSlug] = useState(folder ? `${folder}/` : '');
  const [slugTouched, setSlugTouched] = useState(false);
  const [visibility, setVisibility] = useState(router.query.tipo === 'enemigo' ? 'dm' : 'all');
  const [allowedUsers, setAllowedUsers] = useState([]);
  const [spoilers, setSpoilers] = useState(false);
  const [isIndex, setIsIndex] = useState(false);
  const [isSubindex, setIsSubindex] = useState(false);
  // Tipo de página: normal o enemigo (con PV para el control de combate).
  const [kind, setKind] = useState(router.query.tipo === 'enemigo' ? 'enemy' : 'page');
  const [hpMin, setHpMin] = useState('');
  const [hpMax, setHpMax] = useState('');
  const [combatNotes, setCombatNotes] = useState('');
  const [movement, setMovement] = useState('');
  const [meta, setMeta] = useState(null); // { updated_at, source, conflictData }

  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const [fullscreen, setFullscreen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);

  const players = members.filter(m => m.role === 'player');

  // ── Cargar la página (modo edición) ───────────────────────────────────────
  const load = useCallback(async () => {
    try {
      const page = await api(`${apiBase}/wiki-page?slug=${encodeURIComponent(editSlug)}&raw=1`);
      setTitle(page.title);
      setSlug(page.slug);
      setSlugTouched(true);
      setVisibility(page.visibility);
      setAllowedUsers(page.allowed_users || []);
      setSpoilers(page.spoilers);
      setIsIndex(page.is_index);
      setIsSubindex(page.is_subindex);
      setKind(page.kind === 'enemy' ? 'enemy' : 'page');
      setHpMin(page.enemy ? String(page.enemy.hpMin) : '');
      setHpMax(page.enemy ? String(page.enemy.hpMax) : '');
      setMovement(page.enemy?.movement ? String(page.enemy.movement) : '');
      setCombatNotes(page.enemy?.notes || '');
      setMeta({ updated_at: page.updated_at, source: page.source, conflictData: page.conflictData });
      setInitialContent(page.content);
      contentRef.current = page.content;
      setEditorKey(k => k + 1);
      setDirty(false);
      setLoaded(true);
    } catch (err) {
      setLoadError(err);
    }
  }, [apiBase, editSlug]);

  useEffect(() => { if (!isNew && editSlug) load(); }, [isNew, editSlug, load]);

  // ?borrador=1: página nueva con título y contenido preparados (p. ej. desde el generador de PNJ).
  useEffect(() => {
    if (!isNew || router.query.borrador !== '1') return;
    try {
      const draft = JSON.parse(sessionStorage.getItem('arcanum-draft') || 'null');
      if (!draft) return;
      sessionStorage.removeItem('arcanum-draft');
      if (draft.title) setTitle(draft.title);
      if (draft.content) { contentRef.current = draft.content; setInitialContent(draft.content); setEditorKey(k => k + 1); setDirty(true); }
    } catch { /* sin borrador */ }
  }, [isNew, router.query.borrador]); // eslint-disable-line react-hooks/exhaustive-deps

  // En una página nueva, la ruta sigue al título hasta que la toques.
  useEffect(() => {
    if (isNew && !slugTouched) setSlug(`${folder ? `${folder}/` : ''}${title.trim()}`);
  }, [title, isNew, slugTouched, folder]);

  // ── Avisar antes de salir con cambios sin guardar ─────────────────────────
  const dirtyRef = useRef(false);
  dirtyRef.current = dirty;
  useEffect(() => {
    const onBeforeUnload = e => { if (dirtyRef.current) { e.preventDefault(); e.returnValue = ''; } };
    const onRouteChange = url => {
      if (dirtyRef.current && !confirm('Tienes cambios sin guardar. ¿Salir igualmente?')) {
        router.events.emit('routeChangeError', new Error('cancelado'), url);
        throw new Error('Navegación cancelada para no perder cambios');
      }
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    router.events.on('routeChangeStart', onRouteChange);
    return () => {
      window.removeEventListener('beforeunload', onBeforeUnload);
      router.events.off('routeChangeStart', onRouteChange);
    };
  }, [router]);

  const touch = setter => value => { setter(value); setDirty(true); };

  // Carpeta de la ruta actual (todo menos el último tramo).
  const currentFolder = isNew && !slugTouched ? folder : slug.split('/').filter(Boolean).slice(0, -1).join('/');

  // Elegir carpeta en el explorador: cambia solo la carpeta y mantiene el nombre.
  const chooseFolder = f => {
    setPickedFolder(f);
    setDirty(true);
    if (isNew && !slugTouched) return; // la ruta se recalcula sola con el título
    const name = slug.split('/').filter(Boolean).pop() || title.trim();
    setSlug(f ? `${f}/${name}` : name);
  };

  const uploadImage = useCallback(file => api(`${apiBase}/images`, { method: 'POST', file }), [apiBase]);

  // ── Guardar ───────────────────────────────────────────────────────────────
  const save = useCallback(async () => {
    if (saving) return;
    setError(null);
    const cleanSlug = normalizeSlug(slug);
    if (!title.trim()) { setError('La página necesita un título.'); return; }
    if (!cleanSlug) { setError('La ruta no es válida. Usa carpetas separadas por / y no uses [ ] | # ^ \\'); return; }
    if (kind === 'enemy' && !(Number(hpMin) > 0 || Number(hpMax) > 0)) { setError('Pon los PV del enemigo (mínimo y máximo, o solo uno si siempre son los mismos).'); return; }

    const body = {
      title: title.trim(),
      content: contentRef.current,
      visibility,
      allowedUsers: visibility === 'players' ? allowedUsers : [],
      spoilers,
      isIndex,
      isSubindex,
      kind,
      enemy: kind === 'enemy' ? { hpMin: hpMin || hpMax, hpMax: hpMax || hpMin, notes: combatNotes, movement: movement || null } : undefined,
    };
    setSaving(true);
    try {
      let saved;
      if (isNew) {
        saved = await api(`${apiBase}/wiki-page`, { method: 'POST', body: { ...body, slug: cleanSlug } });
      } else {
        saved = await api(`${apiBase}/wiki-page`, {
          method: 'PUT',
          body: { ...body, slug: editSlug, newSlug: cleanSlug, expectedUpdatedAt: meta?.updated_at },
        });
      }
      dirtyRef.current = false;
      setDirty(false);
      await ctx.reload({ info: false });
      leaveTo(wikiHref(campaign.id, saved.slug));
    } catch (err) {
      setError(err.message);
      setSaving(false);
    }
  }, [saving, slug, title, visibility, allowedUsers, spoilers, isIndex, isSubindex, kind, hpMin, hpMax, combatNotes, movement, isNew, apiBase, editSlug, meta, ctx, router, campaign.id, leaveTo]);

  const saveRef = useRef(save);
  saveRef.current = save;

  const remove = async () => {
    setSaving(true);
    try {
      await api(`${apiBase}/wiki-page?slug=${encodeURIComponent(editSlug)}`, { method: 'DELETE' });
      dirtyRef.current = false;
      await ctx.reload({ info: false });
      leaveTo(`/c/${encodeURIComponent(campaign.id)}/wiki`);
    } catch (err) {
      setError(err.message);
      setSaving(false);
      setDeleteOpen(false);
    }
  };

  const resolveConflict = async keep => {
    if (dirty && !confirm('Tienes cambios sin guardar en el editor y se perderán. ¿Continuar?')) return;
    setSaving(true);
    setError(null);
    try {
      await api(`${apiBase}/page-conflict`, { method: 'POST', body: { slug: editSlug, keep } });
      await ctx.reload({ info: false });
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const pickImage = () => fileRef.current?.click();
  const onFilePicked = e => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length) editorRef.current?.uploadFiles(files, null);
  };

  if (loadError) {
    return (
      <div style={{ padding: '48px 40px', color: 'var(--text-3)' }}>
        <div style={{ fontSize: '18px', fontWeight: 700, color: 'var(--text-1)' }}>
          {loadError.status === 404 ? 'Página no encontrada' : 'No se pudo cargar la página'}
        </div>
        <Link href={`/c/${encodeURIComponent(campaign.id)}/wiki`} style={{ color: 'var(--accent-2)', display: 'inline-block', marginTop: '12px' }}>← Volver a la wiki</Link>
      </div>
    );
  }
  if (!loaded) return <div style={{ padding: '48px', color: 'var(--accent-2)' }}>Cargando…</div>;

  const wrapper = fullscreen
    ? { position: 'fixed', inset: 0, zIndex: 500, background: 'var(--body-gradient)', padding: '14px 18px' }
    : { height: '100%', padding: '18px 28px 0' };

  return (
    <div style={{ ...wrapper, display: 'flex', flexDirection: 'column', gap: '12px', boxSizing: 'border-box' }}>
      {/* Cabecera: título y acciones */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
        <input
          value={title}
          onChange={e => touch(setTitle)(e.target.value)}
          placeholder="Título de la página"
          maxLength={200}
          style={{
            flex: 1, minWidth: '240px', background: 'transparent', border: 'none', outline: 'none',
            color: 'var(--text-1)', fontSize: '26px', fontWeight: 700, padding: '4px 0',
            fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
          }}
        />
        {dirty && <Badge tone="warn">Sin guardar</Badge>}
        {!isNew && meta?.source === 'obsidian' && <Badge tone="neutral">Obsidian</Badge>}
        {!isNew && (
          <Button size="sm" variant="ghost" onClick={() => (fromPage && canGoBack() ? router.back() : router.replace(wikiHref(campaign.id, editSlug)))}>Ver página</Button>
        )}
        {!isNew && <Button size="sm" variant="danger" onClick={() => setDeleteOpen(true)} disabled={saving}>Eliminar</Button>}
        {isNew && (
          <Button size="sm" variant="ghost" onClick={() => router.push(`/c/${encodeURIComponent(campaign.id)}/importar`)} title="Crear páginas subiendo notas .md de Obsidian">
            ⬆️ Subir .md
          </Button>
        )}
        <Button variant="primary" onClick={save} disabled={saving}>{saving ? 'Guardando…' : 'Guardar'}</Button>
      </div>

      {/* Propiedades */}
      <div style={{
        display: 'flex', gap: '18px', flexWrap: 'wrap', alignItems: 'flex-end', padding: '12px 14px',
        background: 'var(--bg-card)', border: '1px solid var(--border-card)', borderRadius: '10px',
      }}>
        <div style={{ flex: '1 1 260px' }}>
          <Label hint="carpetas separadas por /">Ruta</Label>
          <div style={{ display: 'flex', gap: '6px' }}>
            <Input
              value={slug}
              onChange={e => { setSlugTouched(true); touch(setSlug)(e.target.value); }}
              placeholder="Caminapiedras/Personajes/Nombre"
              style={{ fontSize: '13px', padding: '7px 10px' }}
            />
            <Button type="button" title="Elegir carpeta" onClick={() => setFolderPickerOpen(true)}
              style={{ padding: '6px 10px', flexShrink: 0 }}>📁</Button>
          </div>
          <FolderPicker
            open={folderPickerOpen}
            onClose={() => setFolderPickerOpen(false)}
            pages={pages}
            value={currentFolder}
            onSelect={chooseFolder}
          />
        </div>
        <div>
          <Label>Tipo</Label>
          <Segmented
            value={kind}
            onChange={value => {
              touch(setKind)(value);
              // Un enemigo nuevo empieza oculto: es material del DM.
              if (value === 'enemy' && isNew) setVisibility('dm');
            }}
            options={[['page', '📄 Página'], ['enemy', '👹 Enemigo']]}
          />
        </div>
        <div>
          <Label>¿Quién la ve?</Label>
          <Segmented
            value={visibility}
            onChange={touch(setVisibility)}
            options={Object.entries(VISIBILITY_LABELS)}
          />
        </div>
        <div style={{ display: 'flex', gap: '16px', flexWrap: 'wrap', paddingBottom: '6px' }}>
          <Toggle checked={spoilers} onChange={touch(setSpoilers)}>Spoilers</Toggle>
          <Toggle checked={isIndex} onChange={touch(setIsIndex)}>Página índice</Toggle>
          <Toggle checked={isSubindex} onChange={touch(setIsSubindex)}>Subíndice</Toggle>
        </div>
        {kind === 'enemy' && (
          <div style={{ flexBasis: '100%', display: 'flex', gap: '12px', flexWrap: 'wrap', alignItems: 'flex-end', paddingTop: '10px', borderTop: '1px solid var(--border)' }}>
            <div style={{ width: '170px' }}>
              <Label hint="mín – máx">Puntos de vida</Label>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <Input type="number" min="1" inputMode="numeric" value={hpMin} onChange={e => touch(setHpMin)(e.target.value)} placeholder="20" style={{ fontSize: '13px', padding: '7px 8px' }} />
                <span style={{ color: 'var(--text-5)' }}>–</span>
                <Input type="number" min="1" inputMode="numeric" value={hpMax} onChange={e => touch(setHpMax)(e.target.value)} placeholder="30" style={{ fontSize: '13px', padding: '7px 8px' }} />
              </div>
            </div>
            <div style={{ width: '120px' }}>
              <Label hint="por acción">Movimiento</Label>
              <Input type="number" min="0" step="any" inputMode="decimal" value={movement} onChange={e => touch(setMovement)(e.target.value)} placeholder="7,5" style={{ fontSize: '13px', padding: '7px 8px' }} />
            </div>
            <div style={{ flex: '1 1 280px' }}>
              <Label hint="defensa, ataques… se ve en el combate">Notas de combate</Label>
              <Input value={combatNotes} onChange={e => touch(setCombatNotes)(e.target.value)} maxLength={1000}
                placeholder="Defensa 14 · Garras +5 (2d6) · Vulnerable al fuego" style={{ fontSize: '13px', padding: '7px 10px' }} />
            </div>
            <div style={{ flexBasis: '100%', color: 'var(--text-6)', fontSize: '11.5px' }}>
              Los PV, el movimiento y las notas de combate solo los ve el DM, aunque reveles la página. El movimiento va en la misma unidad que la cuadrícula del mapa (metros, pies…). La primera imagen de la página será su retrato en el combate.
            </div>
          </div>
        )}
        {visibility === 'players' && (
          <div style={{ flexBasis: '100%' }}>
            <Label hint="el DM siempre la ve">Jugadores que pueden verla</Label>
            {players.length > 0 && allowedUsers.length === 0 && (
              <div style={{ color: '#fbbf24', fontSize: '12px', marginBottom: '6px' }}>Nadie seleccionado: de momento solo la verá el DM.</div>
            )}
            {players.length === 0 ? (
              <div style={{ color: 'var(--text-6)', fontSize: '12.5px' }}>Todavía no hay jugadores en la campaña.</div>
            ) : (
              <div style={{ display: 'flex', gap: '14px', flexWrap: 'wrap' }}>
                {players.map(p => (
                  <Toggle
                    key={p.username}
                    checked={allowedUsers.includes(p.username)}
                    onChange={on => touch(setAllowedUsers)(on ? [...allowedUsers, p.username] : allowedUsers.filter(u => u !== p.username))}
                  >
                    {p.username}
                  </Toggle>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {meta?.conflictData && <ConflictPanel conflictData={meta.conflictData} onResolve={resolveConflict} busy={saving} />}
      <ErrorText>{error}</ErrorText>

      <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
        <select value="" onChange={e => { applyTemplate(e.target.value); e.target.value = ''; }}
          title="Rellena la página con una plantilla (si ya hay texto, se inserta donde esté el cursor)"
          style={{ background: 'var(--bg-input)', border: '1px solid var(--border-input)', borderRadius: '8px', padding: '6px 10px', color: 'var(--text-2)', fontSize: '13px', cursor: 'pointer' }}>
          <option value="">📄 Usar plantilla…</option>
          <optgroup label="Plantillas">
            {BUILTIN_TEMPLATES.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
          </optgroup>
          {customTemplates.length > 0 && (
            <optgroup label={`Tus plantillas (${TEMPLATE_FOLDER}/)`}>
              {customTemplates.map(p => <option key={p.slug} value={`page:${p.slug}`}>{p.title}</option>)}
            </optgroup>
          )}
        </select>
        <span style={{ color: 'var(--text-6)', fontSize: '11.5px' }}>
          Crea tus propias plantillas como páginas dentro de la carpeta «{TEMPLATE_FOLDER}». Puedes usar {'{{title}}'} y {'{{date}}'}.
        </span>
        {templateNote && <span style={{ color: '#fca5a5', fontSize: '12px' }}>{templateNote}</span>}
      </div>

      <Toolbar editorRef={editorRef} onPickImage={pickImage} fullscreen={fullscreen} onToggleFullscreen={() => setFullscreen(f => !f)} />
      <input ref={fileRef} type="file" accept="image/*" multiple hidden onChange={onFilePicked} />

      {/* Editor */}
      <div style={{
        flex: 1, minHeight: '320px', background: 'var(--bg-card)', border: '1px solid var(--border-card)',
        borderRadius: fullscreen ? '10px' : '10px 10px 0 0', overflow: 'hidden',
      }}>
        <LiveEditor
          key={editorKey}
          handleRef={editorRef}
          initialValue={initialContent}
          campaignId={campaign.id}
          getPages={() => pages}
          onChange={value => { contentRef.current = value; setDirty(true); }}
          onUploadImage={uploadImage}
          onSave={() => saveRef.current()}
        />
      </div>

      <Modal open={deleteOpen} onClose={() => setDeleteOpen(false)} title="Eliminar página">
        <p style={{ color: 'var(--text-3)', fontSize: '14px', lineHeight: 1.5, margin: '0 0 18px' }}>
          ¿Eliminar <strong style={{ color: 'var(--text-1)' }}>{title}</strong>? No se puede deshacer.
          {meta?.source === 'obsidian' && ' Si sigue en tu vault, volverá a aparecer en la próxima sincronización.'}
        </p>
        <div style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end' }}>
          <Button onClick={() => setDeleteOpen(false)}>Cancelar</Button>
          <Button variant="danger" onClick={remove} disabled={saving}>Eliminar</Button>
        </div>
      </Modal>
    </div>
  );
}
