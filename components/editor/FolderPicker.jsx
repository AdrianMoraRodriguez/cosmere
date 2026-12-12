// Explorador de carpetas para elegir dónde va una página. Las carpetas salen
// de las rutas de las páginas que ya existen; las carpetas nuevas existen en
// cuanto guardas una página dentro.

import { useEffect, useMemo, useRef, useState } from 'react';
import { Button, Input, Modal } from '../ui';

// Construye el árbol { nombre, ruta, hijos[] } a partir de las rutas.
function buildTree(folderPaths) {
  const root = { name: '', path: '', children: new Map() };
  for (const path of folderPaths) {
    let node = root;
    let acc = '';
    for (const part of path.split('/')) {
      acc = acc ? `${acc}/${part}` : part;
      if (!node.children.has(part)) node.children.set(part, { name: part, path: acc, children: new Map() });
      node = node.children.get(part);
    }
  }
  return root;
}

// Minúsculas y sin tildes, para buscar "indice" y encontrar "Índice".
const fold = text => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

const hasMatch = (node, filter) =>
  fold(node.name).includes(filter) || [...node.children.values()].some(c => hasMatch(c, filter));

const sortedChildren = node => [...node.children.values()].sort((a, b) => a.name.localeCompare(b.name, 'es'));

function FolderRow({ node, depth, selected, expanded, onToggle, onSelect, filter, countByFolder }) {
  const kids = sortedChildren(node);
  // Con filtro, todo se despliega y se ocultan las ramas sin coincidencias.
  if (filter && !hasMatch(node, filter)) return null;
  const isOpen = expanded.has(node.path) || Boolean(filter);
  const childRows = kids.map(child => (
    <FolderRow key={child.path} node={child} depth={depth + 1} selected={selected} expanded={expanded}
      onToggle={onToggle} onSelect={onSelect} filter={filter} countByFolder={countByFolder} />
  ));
  const active = selected === node.path;

  return (
    <>
      <div
        role="treeitem"
        aria-selected={active}
        onClick={() => onSelect(node.path)}
        onDoubleClick={() => onToggle(node.path)}
        style={{
          display: 'flex', alignItems: 'center', gap: '6px', padding: '5px 8px', paddingLeft: `${8 + depth * 18}px`,
          borderRadius: '6px', cursor: 'pointer', fontSize: '13.5px',
          background: active ? 'var(--bg-active)' : 'transparent',
          color: active ? 'var(--text-1)' : 'var(--text-2)',
          fontWeight: active ? 600 : 400,
        }}
        onMouseEnter={e => { if (!active) e.currentTarget.style.background = 'var(--bg-hover)'; }}
        onMouseLeave={e => { if (!active) e.currentTarget.style.background = 'transparent'; }}
      >
        <span
          onClick={e => { e.stopPropagation(); if (kids.length) onToggle(node.path); }}
          style={{ width: '14px', color: 'var(--text-5)', fontSize: '10px', textAlign: 'center', flexShrink: 0 }}
        >
          {kids.length ? (isOpen ? '▾' : '▸') : ''}
        </span>
        <span style={{ flexShrink: 0 }}>{isOpen && kids.length ? '📂' : '📁'}</span>
        <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{node.name}</span>
        {countByFolder.get(node.path) > 0 && (
          <span style={{ color: 'var(--text-6)', fontSize: '11px' }}>{countByFolder.get(node.path)}</span>
        )}
      </div>
      {isOpen && childRows}
    </>
  );
}

export default function FolderPicker({ open, onClose, pages, value, onSelect }) {
  const [extraFolders, setExtraFolders] = useState([]);
  const [selected, setSelected] = useState(value || '');
  const [expanded, setExpanded] = useState(new Set());
  const [filter, setFilter] = useState('');
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState('');
  const [error, setError] = useState(null);
  const newRef = useRef(null);

  // Al abrir: selecciona la carpeta actual y despliega sus padres.
  useEffect(() => {
    if (!open) return;
    setSelected(value || '');
    setFilter('');
    setCreating(false);
    setError(null);
    const parents = new Set();
    let acc = '';
    for (const part of (value || '').split('/').filter(Boolean)) {
      acc = acc ? `${acc}/${part}` : part;
      parents.add(acc);
    }
    setExpanded(prev => new Set([...prev, ...parents]));
    if (value) setExtraFolders(prev => (prev.includes(value) ? prev : [...prev, value]));
  }, [open, value]);

  useEffect(() => { if (creating) newRef.current?.focus(); }, [creating]);

  const { tree, countByFolder } = useMemo(() => {
    const folders = new Set(extraFolders);
    const counts = new Map();
    for (const p of pages) {
      const parts = p.slug.split('/');
      parts.pop();
      if (parts.length) {
        const folder = parts.join('/');
        folders.add(folder);
        counts.set(folder, (counts.get(folder) || 0) + 1);
      } else {
        counts.set('', (counts.get('') || 0) + 1);
      }
    }
    return { tree: buildTree([...folders]), countByFolder: counts };
  }, [pages, extraFolders]);

  const toggle = path => setExpanded(prev => {
    const next = new Set(prev);
    if (next.has(path)) next.delete(path); else next.add(path);
    return next;
  });

  const createFolder = e => {
    e.preventDefault();
    const name = newName.trim().replace(/\/+/g, ' ');
    if (!name) return;
    if (/[[\]|#^\\]/.test(name)) { setError('El nombre no puede llevar [ ] | # ^ \\'); return; }
    const path = selected ? `${selected}/${name}` : name;
    setExtraFolders(prev => (prev.includes(path) ? prev : [...prev, path]));
    setExpanded(prev => new Set([...prev, selected, path].filter(Boolean)));
    setSelected(path);
    setNewName('');
    setCreating(false);
    setError(null);
  };

  const filterText = fold(filter.trim());
  const noResults = filterText && !sortedChildren(tree).some(n => hasMatch(n, filterText));

  return (
    <Modal open={open} onClose={onClose} title="Elegir carpeta" width={520}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
        <Input value={filter} onChange={e => setFilter(e.target.value)} placeholder="Buscar carpeta…" style={{ fontSize: '13px', padding: '7px 10px' }} />

        <div role="tree" style={{
          height: '340px', overflowY: 'auto', background: 'var(--bg-input)', border: '1px solid var(--border)',
          borderRadius: '8px', padding: '4px',
        }}>
          {!filterText && (
            <div
              role="treeitem"
              aria-selected={selected === ''}
              onClick={() => setSelected('')}
              style={{
                display: 'flex', alignItems: 'center', gap: '6px', padding: '5px 8px', borderRadius: '6px', cursor: 'pointer',
                fontSize: '13.5px', background: selected === '' ? 'var(--bg-active)' : 'transparent',
                color: selected === '' ? 'var(--text-1)' : 'var(--text-3)', fontWeight: selected === '' ? 600 : 400,
              }}
            >
              <span style={{ width: '14px' }} />🏠 <span style={{ flex: 1 }}>Raíz de la campaña</span>
            </div>
          )}
          {sortedChildren(tree).map(node => (
            <FolderRow key={node.path} node={node} depth={filterText ? 0 : 1} selected={selected} expanded={expanded}
              onToggle={toggle} onSelect={setSelected} filter={filterText} countByFolder={countByFolder} />
          ))}
          {noResults && (
            <div style={{ padding: '16px', color: 'var(--text-5)', fontSize: '13px', textAlign: 'center' }}>
              Ninguna carpeta coincide con «{filter.trim()}».
            </div>
          )}
        </div>

        <div style={{ color: 'var(--text-5)', fontSize: '12.5px', minHeight: '18px' }}>
          Seleccionada: <strong style={{ color: 'var(--text-2)' }}>{selected || 'Raíz de la campaña'}</strong>
        </div>

        {creating ? (
          <form onSubmit={createFolder} style={{ display: 'flex', gap: '8px' }}>
            <Input ref={newRef} value={newName} onChange={e => setNewName(e.target.value)}
              placeholder={`Nueva carpeta dentro de ${selected || 'la raíz'}`} style={{ fontSize: '13px', padding: '7px 10px' }} />
            <Button type="submit" variant="primary" disabled={!newName.trim()}>Crear</Button>
            <Button type="button" onClick={() => { setCreating(false); setError(null); }}>Cancelar</Button>
          </form>
        ) : null}
        {error && <div style={{ color: '#fca5a5', fontSize: '12.5px' }}>{error}</div>}

        <div style={{ display: 'flex', gap: '10px', justifyContent: 'space-between', flexWrap: 'wrap' }}>
          <Button onClick={() => setCreating(true)} disabled={creating}>📁＋ Nueva carpeta</Button>
          <div style={{ display: 'flex', gap: '10px' }}>
            <Button onClick={onClose}>Cancelar</Button>
            <Button variant="primary" onClick={() => { onSelect(selected); onClose(); }}>Elegir esta carpeta</Button>
          </div>
        </div>
        <div style={{ color: 'var(--text-6)', fontSize: '11.5px' }}>
          Las carpetas nuevas se crean al guardar una página dentro.
        </div>
      </div>
    </Modal>
  );
}