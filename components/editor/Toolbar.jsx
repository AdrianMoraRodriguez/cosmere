// Barra de herramientas del editor, al estilo del plugin Editing Toolbar de
// Obsidian, más el botón de sección DM.

import { useEffect, useRef, useState } from 'react';
import * as cmd from './commands';

// ─── Iconos (trazo de 24×24) ────────────────────────────────────────────────
const P = {
  undo: 'M9 14 4 9l5-5M4 9h10.5a5.5 5.5 0 0 1 0 11H11',
  redo: 'm15 14 5-5-5-5M20 9H9.5a5.5 5.5 0 0 0 0 11H13',
  eraser: 'm7 21-4.3-4.3a1 1 0 0 1 0-1.4l10-10a1 1 0 0 1 1.4 0l5.6 5.6a1 1 0 0 1 0 1.4L13 19M22 21H7M5 11l9 9',
  bold: 'M6 12h9a4 4 0 0 1 0 8H7a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1h7a4 4 0 0 1 0 8',
  italic: 'M19 4h-9M14 20H5M15 4 9 20',
  strike: 'M16 4H9a3 3 0 0 0-2.83 4M14 12a4 4 0 0 1 0 8H6M4 12h16',
  underline: 'M6 4v6a6 6 0 0 0 12 0V4M4 20h16',
  highlighter: 'm9 11-6 6v3h9l3-3M22 12l-4.6 4.6a2 2 0 0 1-2.8 0l-5.2-5.2a2 2 0 0 1 0-2.8L14 4',
  pen: 'M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z',
  clip: 'm21.4 11-9.2 9.2a6 6 0 0 1-8.5-8.5l9.2-9.2a4 4 0 0 1 5.7 5.7l-9.2 9.2a2 2 0 0 1-2.8-2.8l8.5-8.5',
  table: 'M3 3h18v18H3zM3 9h18M3 15h18M9 3v18M15 3v18',
  task: 'M22 11.1V12a10 10 0 1 1-5.9-9.1M22 4 12 14l-3-3',
  callout: 'M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z',
  size: 'M4 7V4h16v3M9 20h6M12 4v16',
  list: 'M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01',
  alignLeft: 'M21 6H3M15 12H3M17 18H3',
  alignCenter: 'M21 6H3M17 12H7M19 18H5',
  alignRight: 'M21 6H3M21 12H9M21 18H7',
  alignJustify: 'M3 6h18M3 12h18M3 18h18',
  link: 'M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7',
  code: 'm16 18 6-6-6-6M8 6l-6 6 6 6',
  minus: 'M5 12h14',
  maximize: 'M8 3H5a2 2 0 0 0-2 2v3M21 8V5a2 2 0 0 0-2-2h-3M3 16v3a2 2 0 0 0 2 2h3M16 21h3a2 2 0 0 0 2-2v-3',
  minimize: 'M8 3v3a2 2 0 0 1-2 2H3M21 8h-3a2 2 0 0 1-2-2V3M3 16h3a2 2 0 0 1 2 2v3M16 21v-3a2 2 0 0 1 2-2h3',
  lock: 'M5 11h14v10H5zM8 11V7a4 4 0 0 1 8 0v4',
};

function Icon({ name, size = 18 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={P[name]} />
    </svg>
  );
}

const Caret = () => (
  <svg width="7" height="5" viewBox="0 0 10 7" fill="none" style={{ marginLeft: '2px', opacity: 0.6 }} aria-hidden="true">
    <path d="M1 1.5L5 5.5L9 1.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

const btnStyle = {
  height: '32px', minWidth: '32px', padding: '0 6px', borderRadius: '7px', border: 'none',
  background: 'transparent', color: 'var(--text-3)', cursor: 'pointer', display: 'inline-flex',
  alignItems: 'center', justifyContent: 'center', fontSize: '13px', fontWeight: 700, flexShrink: 0,
  fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
};

function Btn({ title, onRun, children, style }) {
  return (
    <button
      type="button"
      title={title}
      aria-label={title}
      style={{ ...btnStyle, ...style }}
      // mousedown + preventDefault: el editor no pierde la selección al pulsar
      onMouseDown={e => { e.preventDefault(); onRun(); }}
      onMouseEnter={e => { e.currentTarget.style.background = 'var(--bg-hover)'; e.currentTarget.style.color = 'var(--text-1)'; }}
      onMouseLeave={e => { e.currentTarget.style.background = style?.background || 'transparent'; e.currentTarget.style.color = style?.color || 'var(--text-3)'; }}
    >
      {children}
    </button>
  );
}

// Botón con menú desplegable. items: [{ label, onRun, icon?, swatch? }]
function Menu({ title, children, items, columns }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const onDown = e => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [open]);

  return (
    <div ref={ref} style={{ position: 'relative', flexShrink: 0 }}>
      <button
        type="button"
        title={title}
        aria-label={title}
        aria-expanded={open}
        style={{ ...btnStyle, background: open ? 'var(--bg-active)' : 'transparent' }}
        onMouseDown={e => { e.preventDefault(); setOpen(o => !o); }}
      >
        {children}<Caret />
      </button>
      {open && (
        <div style={{
          position: 'absolute', top: 'calc(100% + 4px)', left: 0, zIndex: 60, padding: '4px',
          minWidth: columns ? 'auto' : '180px', background: 'var(--bg-panel)', backdropFilter: 'blur(18px)',
          border: '1px solid var(--border)', borderRadius: '9px', boxShadow: '0 14px 40px rgba(0,0,0,0.5)',
          display: columns ? 'grid' : 'block', gridTemplateColumns: columns ? `repeat(${columns}, 28px)` : undefined, gap: columns ? '4px' : 0,
        }}>
          {items.map(item => (
            item.swatch ? (
              <button
                key={item.label}
                type="button"
                title={item.label}
                onMouseDown={e => { e.preventDefault(); setOpen(false); item.onRun(); }}
                style={{ width: '28px', height: '28px', borderRadius: '6px', border: '2px solid rgba(255,255,255,0.15)', background: item.swatch, cursor: 'pointer' }}
              />
            ) : (
              <button
                key={item.label}
                type="button"
                onMouseDown={e => { e.preventDefault(); setOpen(false); item.onRun(); }}
                style={{
                  width: '100%', display: 'flex', alignItems: 'center', gap: '10px', padding: '7px 10px',
                  border: 'none', borderRadius: '6px', background: 'transparent', color: 'var(--text-2)',
                  fontSize: '13px', textAlign: 'left', cursor: 'pointer', fontFamily: btnStyle.fontFamily, ...item.style,
                }}
                onMouseEnter={e => { e.currentTarget.style.background = 'var(--bg-hover)'; }}
                onMouseLeave={e => { e.currentTarget.style.background = 'transparent'; }}
              >
                {item.icon && <span style={{ width: '18px', display: 'inline-flex', justifyContent: 'center', color: 'var(--text-4)' }}>{item.icon}</span>}
                <span>{item.label}</span>
                {item.hint && <span style={{ marginLeft: 'auto', color: 'var(--text-6)', fontSize: '11px' }}>{item.hint}</span>}
              </button>
            )
          ))}
        </div>
      )}
    </div>
  );
}

const Sep = () => <span style={{ width: '1px', height: '20px', background: 'var(--border)', margin: '0 4px', flexShrink: 0 }} />;

const TEXT_COLORS = [
  ['Rojo', '#f87171'], ['Naranja', '#fb923c'], ['Amarillo', '#facc15'], ['Verde', '#4ade80'],
  ['Turquesa', '#2dd4bf'], ['Azul', '#60a5fa'], ['Morado', '#c084fc'], ['Rosa', '#f472b6'],
  ['Gris', '#a1a1aa'], ['Blanco', '#ffffff'],
];
const BG_COLORS = [
  ['Rojo', 'rgba(239,68,68,0.3)'], ['Naranja', 'rgba(249,115,22,0.3)'], ['Amarillo', 'rgba(250,204,21,0.35)'],
  ['Verde', 'rgba(34,197,94,0.3)'], ['Azul', 'rgba(59,130,246,0.3)'], ['Morado', 'rgba(168,85,247,0.3)'],
  ['Rosa', 'rgba(236,72,153,0.3)'], ['Gris', 'rgba(161,161,170,0.3)'],
];
const CALLOUTS = [
  ['info', 'Info', 'ℹ️'], ['note', 'Nota', '📝'], ['tip', 'Consejo', '💡'], ['warning', 'Aviso', '⚠️'],
  ['danger', 'Peligro', '🛑'], ['question', 'Pregunta', '❓'], ['example', 'Ejemplo', '📋'], ['quote', 'Cita', '💬'],
];

export default function Toolbar({ editorRef, onPickImage, fullscreen, onToggleFullscreen }) {
  // Ejecuta un comando sobre la vista de CodeMirror, si ya existe.
  const run = fn => () => { const view = editorRef.current?.view; if (view) fn(view); };

  return (
    <div
      role="toolbar"
      aria-label="Formato"
      style={{
        display: 'flex', alignItems: 'center', gap: '2px', flexWrap: 'wrap', padding: '5px 8px',
        background: 'var(--bg-panel)', backdropFilter: 'blur(14px)', border: '1px solid var(--border)',
        borderRadius: '10px',
      }}
    >
      <Btn title="Deshacer (Ctrl+Z)" onRun={run(cmd.undo)}><Icon name="undo" /></Btn>
      <Btn title="Rehacer (Ctrl+Shift+Z)" onRun={run(cmd.redo)}><Icon name="redo" /></Btn>
      <Btn title="Quitar formato" onRun={run(cmd.clearFormatting)}><Icon name="eraser" /></Btn>
      <Sep />
      <Btn title="Título 2" onRun={run(v => cmd.setHeading(v, 2))}>H₂</Btn>
      <Btn title="Título 3" onRun={run(v => cmd.setHeading(v, 3))}>H₃</Btn>
      <Menu title="Más títulos" items={[
        { label: 'Título 1', hint: '#', onRun: run(v => cmd.setHeading(v, 1)), style: { fontSize: '17px', fontWeight: 700 } },
        { label: 'Título 2', hint: '##', onRun: run(v => cmd.setHeading(v, 2)), style: { fontSize: '15px', fontWeight: 700 } },
        { label: 'Título 3', hint: '###', onRun: run(v => cmd.setHeading(v, 3)), style: { fontWeight: 700 } },
        { label: 'Título 4', hint: '####', onRun: run(v => cmd.setHeading(v, 4)) },
        { label: 'Título 5', hint: '#####', onRun: run(v => cmd.setHeading(v, 5)) },
        { label: 'Título 6', hint: '######', onRun: run(v => cmd.setHeading(v, 6)) },
        { label: 'Texto normal', onRun: run(v => cmd.setHeading(v, 0)) },
      ]}>Hₙ</Menu>
      <Sep />
      <Btn title="Negrita (Ctrl+B)" onRun={run(cmd.bold)}><Icon name="bold" /></Btn>
      <Btn title="Cursiva (Ctrl+I)" onRun={run(cmd.italic)}><Icon name="italic" /></Btn>
      <Btn title="Tachado (Ctrl+Shift+X)" onRun={run(cmd.strike)}><Icon name="strike" /></Btn>
      <Btn title="Subrayado" onRun={run(cmd.underline)}><Icon name="underline" /></Btn>
      <Btn title="Resaltar" onRun={run(cmd.highlight)}><Icon name="highlighter" /></Btn>
      <Menu title="Más formatos" items={[
        { label: 'Enlace a otra página', hint: 'Ctrl+K', icon: <Icon name="link" size={15} />, onRun: run(cmd.wikiLink) },
        { label: 'Enlace web', icon: <Icon name="link" size={15} />, onRun: run(v => cmd.toggleWrap(v, '[', '](https://)', 'texto')) },
        { label: 'Código', icon: <Icon name="code" size={15} />, onRun: run(cmd.inlineCode) },
        { label: 'Bloque de código', icon: <Icon name="code" size={15} />, onRun: run(v => cmd.wrapLines(v, '```', '```', 'código')) },
        { label: 'Línea separadora', icon: <Icon name="minus" size={15} />, onRun: run(v => cmd.insertBlock(v, '---\n')) },
        { label: 'Cita', icon: '❝', onRun: run(v => cmd.callout(v, 'quote', 'Cita')) },
      ]}><Icon name="pen" /></Menu>
      <Sep />
      <Btn title="Insertar imagen (también puedes pegarla o arrastrarla)" onRun={onPickImage}><Icon name="clip" /></Btn>
      <Btn title="Insertar tabla" onRun={run(cmd.insertTable)}><Icon name="table" /></Btn>
      <Btn title="Lista de tareas" onRun={run(v => cmd.toggleList(v, 'task'))}><Icon name="task" /></Btn>
      <Menu title="Callout" items={CALLOUTS.map(([type, label, emoji]) => ({
        label, icon: emoji, onRun: run(v => cmd.callout(v, type, label)),
      }))}><Icon name="callout" /></Menu>
      <Menu title="Tamaño del texto" items={[
        { label: 'Pequeño', onRun: run(v => cmd.textStyle(v, 'font-size', '0.85em')), style: { fontSize: '11px' } },
        { label: 'Grande', onRun: run(v => cmd.textStyle(v, 'font-size', '1.25em')), style: { fontSize: '15px' } },
        { label: 'Muy grande', onRun: run(v => cmd.textStyle(v, 'font-size', '1.6em')), style: { fontSize: '18px' } },
      ]}><Icon name="size" /></Menu>
      <Menu title="Listas" items={[
        { label: 'Viñetas', icon: '•', onRun: run(v => cmd.toggleList(v, 'bullet')) },
        { label: 'Numerada', icon: '1.', onRun: run(v => cmd.toggleList(v, 'number')) },
        { label: 'Tareas', icon: '☐', onRun: run(v => cmd.toggleList(v, 'task')) },
      ]}><Icon name="list" /></Menu>
      <Menu title="Alineación" items={[
        { label: 'Izquierda', icon: <Icon name="alignLeft" size={15} />, onRun: run(v => cmd.alignment(v, 'left')) },
        { label: 'Centro', icon: <Icon name="alignCenter" size={15} />, onRun: run(v => cmd.alignment(v, 'center')) },
        { label: 'Derecha', icon: <Icon name="alignRight" size={15} />, onRun: run(v => cmd.alignment(v, 'right')) },
        { label: 'Justificado', icon: <Icon name="alignJustify" size={15} />, onRun: run(v => cmd.alignment(v, 'justify')) },
      ]}><Icon name="alignCenter" /></Menu>
      <Menu title="Color del texto" columns={5} items={TEXT_COLORS.map(([label, color]) => ({
        label, swatch: color, onRun: run(v => cmd.textStyle(v, 'color', color)),
      }))}>
        <span style={{ fontSize: '15px', fontWeight: 800, borderBottom: '3px solid #60a5fa', lineHeight: 1 }}>A</span>
      </Menu>
      <Menu title="Color de fondo" columns={4} items={BG_COLORS.map(([label, color]) => ({
        label, swatch: color, onRun: run(v => cmd.textStyle(v, 'background-color', color)),
      }))}><Icon name="highlighter" /></Menu>
      <Sep />
      <Btn
        title="Sección solo para el DM (Ctrl+Shift+D)"
        onRun={run(cmd.dmSection)}
        style={{ color: '#fca5a5', gap: '5px', padding: '0 9px', background: 'rgba(185,28,28,0.18)' }}
      >
        <Icon name="lock" size={16} /><span style={{ fontSize: '12px' }}>DM</span>
      </Btn>
      <span style={{ flex: 1 }} />
      <Btn title={fullscreen ? 'Salir de pantalla completa' : 'Pantalla completa'} onRun={onToggleFullscreen}>
        <Icon name={fullscreen ? 'minimize' : 'maximize'} />
      </Btn>
    </div>
  );
}
