// Comandos de formato para el editor. Todos trabajan sobre la selección
// actual y dejan el foco en el editor. Cada uno devuelve true (para que
// sirvan también como comandos de teclado de CodeMirror).

import { EditorSelection } from '@codemirror/state';
import { undo as cmUndo, redo as cmRedo } from '@codemirror/commands';
import { startCompletion } from '@codemirror/autocomplete';

function done(view) {
  view.focus();
  return true;
}

// Rodea la selección con `before`/`after`, o lo quita si ya estaba.
// Sin selección inserta un texto de ejemplo seleccionado.
export function toggleWrap(view, before, after = before, placeholderText = 'texto') {
  const { state } = view;
  const tr = state.changeByRange(range => {
    const text = state.sliceDoc(range.from, range.to);
    const outerBefore = state.sliceDoc(range.from - before.length, range.from);
    const outerAfter = state.sliceDoc(range.to, range.to + after.length);

    if (!range.empty && outerBefore === before && outerAfter === after) {
      return {
        changes: [
          { from: range.from - before.length, to: range.from },
          { from: range.to, to: range.to + after.length },
        ],
        range: EditorSelection.range(range.from - before.length, range.to - before.length),
      };
    }
    if (text.startsWith(before) && text.endsWith(after) && text.length >= before.length + after.length) {
      const inner = text.slice(before.length, text.length - after.length);
      return {
        changes: { from: range.from, to: range.to, insert: inner },
        range: EditorSelection.range(range.from, range.from + inner.length),
      };
    }
    const inner = range.empty ? placeholderText : text;
    return {
      changes: { from: range.from, to: range.to, insert: before + inner + after },
      range: EditorSelection.range(range.from + before.length, range.from + before.length + inner.length),
    };
  });
  view.dispatch(state.update(tr, { scrollIntoView: true, userEvent: 'input' }));
  return done(view);
}

function selectedLines(state) {
  const lines = [];
  const seen = new Set();
  for (const range of state.selection.ranges) {
    for (let n = state.doc.lineAt(range.from).number; n <= state.doc.lineAt(range.to).number; n++) {
      if (!seen.has(n)) { seen.add(n); lines.push(state.doc.line(n)); }
    }
  }
  return lines;
}

// Título de nivel `level` (0 = párrafo normal). Repetir el mismo nivel lo quita.
export function setHeading(view, level) {
  const { state } = view;
  const changes = selectedLines(state).map(line => {
    const m = line.text.match(/^(#{1,6})\s+/);
    const current = m ? m[1].length : 0;
    const target = current === level ? 0 : level;
    return { from: line.from, to: line.from + (m ? m[0].length : 0), insert: target ? `${'#'.repeat(target)} ` : '' };
  });
  view.dispatch({ changes, userEvent: 'input' });
  return done(view);
}

const LIST_PREFIX = /^(\s*)(?:[-*+]\s+\[[ xX]\]\s+|[-*+]\s+|\d+[.)]\s+)/;

// Lista con viñetas, numerada o de tareas. Si todas las líneas ya son de ese
// tipo, se quita.
export function toggleList(view, kind) {
  const { state } = view;
  const lines = selectedLines(state);
  const is = text => (kind === 'task' ? /^\s*[-*+]\s+\[[ xX]\]\s/.test(text)
    : kind === 'number' ? /^\s*\d+[.)]\s/.test(text)
      : /^\s*[-*+]\s/.test(text) && !/^\s*[-*+]\s+\[[ xX]\]\s/.test(text));
  const allSet = lines.every(l => is(l.text));
  let counter = 1;
  const changes = lines.map(line => {
    const m = line.text.match(LIST_PREFIX);
    const indent = m ? m[1] : (line.text.match(/^\s*/)[0]);
    const strip = m ? m[0].length : indent.length;
    let prefix = '';
    if (!allSet) prefix = kind === 'task' ? '- [ ] ' : kind === 'number' ? `${counter++}. ` : '- ';
    return { from: line.from, to: line.from + strip, insert: indent + prefix };
  });
  view.dispatch({ changes, userEvent: 'input' });
  return done(view);
}

// Envuelve las líneas seleccionadas entre una línea de apertura y otra de cierre.
export function wrapLines(view, open, close, placeholderText = '') {
  const { state } = view;
  const main = state.selection.main;
  const first = state.doc.lineAt(main.from);
  const last = state.doc.lineAt(main.to);

  if (main.empty && first.text.trim() === '') {
    const insert = `${open}\n${placeholderText}\n${close}`;
    view.dispatch({
      changes: { from: first.from, to: first.to, insert },
      selection: EditorSelection.range(first.from + open.length + 1, first.from + open.length + 1 + placeholderText.length),
      userEvent: 'input',
    });
    return done(view);
  }

  const body = state.sliceDoc(first.from, last.to);
  view.dispatch({
    changes: { from: first.from, to: last.to, insert: `${open}\n${body}\n${close}` },
    selection: EditorSelection.range(first.from + open.length + 1, first.from + open.length + 1 + body.length),
    userEvent: 'input',
  });
  return done(view);
}

// Sección solo para el DM.
export function dmSection(view) {
  return wrapLines(view, '<dm-section>', '</dm-section>', 'Solo lo verá el DM');
}

// Callout de Obsidian: > [!tipo] Título
export function callout(view, type, title) {
  const { state } = view;
  const main = state.selection.main;
  const first = state.doc.lineAt(main.from);
  const last = state.doc.lineAt(main.to);
  const body = main.empty && first.text.trim() === '' ? 'Contenido' : state.sliceDoc(first.from, last.to);
  const quoted = body.split('\n').map(l => `> ${l}`).join('\n');
  const header = `> [!${type}] ${title}`;
  view.dispatch({
    changes: { from: first.from, to: last.to, insert: `${header}\n${quoted}` },
    selection: EditorSelection.range(first.from + header.length + 3, first.from + header.length + 1 + quoted.length),
    userEvent: 'input',
  });
  return done(view);
}

// Inserta texto en una línea nueva (con línea en blanco antes si hace falta).
export function insertBlock(view, text, selectFrom = null, selectTo = null) {
  const { state } = view;
  const line = state.doc.lineAt(state.selection.main.head);
  const atEmpty = line.text.trim() === '';
  const prefix = atEmpty ? '' : '\n\n';
  const from = atEmpty ? line.from : line.to;
  const insert = prefix + text;
  const base = from + prefix.length;
  view.dispatch({
    changes: { from, to: atEmpty ? line.to : line.to, insert },
    selection: selectFrom === null ? EditorSelection.cursor(base + text.length)
      : EditorSelection.range(base + selectFrom, base + (selectTo ?? selectFrom)),
    userEvent: 'input',
    scrollIntoView: true,
  });
  return done(view);
}

export function insertTable(view) {
  const table = '| Columna 1 | Columna 2 | Columna 3 |\n| --- | --- | --- |\n|  |  |  |\n|  |  |  |\n';
  return insertBlock(view, table, 2, 11);
}

export function insertText(view, text) {
  view.dispatch(view.state.replaceSelection(text));
  return done(view);
}

// [[enlace interno]]: abre el autocompletado de páginas.
export function wikiLink(view) {
  const { state } = view;
  const main = state.selection.main;
  if (main.empty) {
    view.dispatch({
      changes: { from: main.from, insert: '[[]]' },
      selection: EditorSelection.cursor(main.from + 2),
      userEvent: 'input',
    });
  } else {
    toggleWrap(view, '[[', ']]');
  }
  startCompletion(view);
  return done(view);
}

export function alignment(view, value) {
  const { state } = view;
  const main = state.selection.main;
  const first = state.doc.lineAt(main.from);
  const last = state.doc.lineAt(main.to);
  const before = first.number > 1 ? state.doc.line(first.number - 1) : null;
  const after = last.number < state.doc.lines ? state.doc.line(last.number + 1) : null;
  const isOpen = l => l && /^\s*<div style="text-align:\s*\w+;?\s*">\s*$/.test(l.text);
  const isClose = l => l && /^\s*<\/div>\s*$/.test(l.text);

  // Si ya está alineado, se cambia o se quita el envoltorio.
  if (isOpen(before) && isClose(after)) {
    if (value === 'left') {
      view.dispatch({ changes: [{ from: before.from, to: first.from }, { from: last.to, to: after.to }], userEvent: 'input' });
    } else {
      view.dispatch({ changes: { from: before.from, to: before.to, insert: `<div style="text-align: ${value}">` }, userEvent: 'input' });
    }
    return done(view);
  }
  if (value === 'left') return done(view);
  return wrapLines(view, `<div style="text-align: ${value}">`, '</div>', 'Texto');
}

export function textStyle(view, property, value) {
  return toggleWrap(view, `<span style="${property}: ${value}">`, '</span>');
}

// Quita el formato (markdown y etiquetas) del texto seleccionado.
export function clearFormatting(view) {
  const { state } = view;
  const tr = state.changeByRange(range => {
    if (range.empty) return { range };
    const text = state.sliceDoc(range.from, range.to);
    const clean = text
      .replace(/<\/?(?:u|mark|span|font|center)\b[^>]*>/gi, '')
      .replace(/(\*\*|__|~~|==)(.+?)\1/g, '$2')
      .replace(/([*_])(.+?)\1/g, '$2')
      .replace(/`([^`]+)`/g, '$1')
      .replace(/^#{1,6}\s+/gm, '');
    return { changes: { from: range.from, to: range.to, insert: clean }, range: EditorSelection.range(range.from, range.from + clean.length) };
  });
  view.dispatch(state.update(tr, { userEvent: 'input' }));
  return done(view);
}

export function undo(view) { cmUndo(view); return done(view); }
export function redo(view) { cmRedo(view); return done(view); }

export const bold = view => toggleWrap(view, '**');
export const italic = view => toggleWrap(view, '*');
export const strike = view => toggleWrap(view, '~~');
export const underline = view => toggleWrap(view, '<u>', '</u>');
export const highlight = view => toggleWrap(view, '==');
export const inlineCode = view => toggleWrap(view, '`', '`', 'código');
