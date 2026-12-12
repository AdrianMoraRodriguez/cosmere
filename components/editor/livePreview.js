// Vista en vivo al estilo Obsidian para CodeMirror 6.
//
// El documento sigue siendo markdown puro. Lo que cambia es cómo se ve:
// en las líneas donde NO está el cursor se ocultan los símbolos (##, **, [[ ]],
// etiquetas…) y se muestra el resultado (títulos grandes, negrita, enlaces,
// imágenes, casillas, secciones DM en rojo). En la línea donde está el cursor
// se ve el markdown tal cual, para poder editarlo.

import { Decoration, EditorView, WidgetType } from '@codemirror/view';
import { StateField } from '@codemirror/state';
import { ensureSyntaxTree, syntaxTree } from '@codemirror/language';
import { IMAGE_EXTENSIONS, imageBaseName, imageUrl } from '../../lib/wiki';

const IMAGE_EXT_RE = new RegExp(`\\.(${IMAGE_EXTENSIONS.join('|')})$`, 'i');

const CALLOUT_ICONS = {
  note: '📝', info: 'ℹ️', tip: '💡', hint: '💡', important: '❗', success: '✅', check: '✅', done: '✅',
  question: '❓', help: '❓', faq: '❓', warning: '⚠️', caution: '⚠️', attention: '⚠️', danger: '🛑',
  error: '🛑', failure: '❌', fail: '❌', bug: '🐛', example: '📋', quote: '💬', cite: '💬',
  abstract: '📄', summary: '📄', tldr: '📄', todo: '☑️', dm: '🔒',
};

// ─── Widgets ────────────────────────────────────────────────────────────────

class ImageWidget extends WidgetType {
  constructor(src, width) { super(); this.src = src; this.width = width; }
  eq(other) { return other.src === this.src && other.width === this.width; }
  toDOM() {
    const wrap = document.createElement('span');
    wrap.className = 'cm-lp-image';
    const img = document.createElement('img');
    img.src = this.src;
    img.alt = '';
    if (this.width) img.style.width = `${this.width}px`;
    img.onerror = () => {
      wrap.className = 'cm-lp-image-broken';
      wrap.textContent = '🖼️ Imagen no encontrada';
    };
    wrap.appendChild(img);
    return wrap;
  }
  ignoreEvent() { return false; }
}

class TextWidget extends WidgetType {
  constructor(text, className) { super(); this.text = text; this.className = className; }
  eq(other) { return other.text === this.text && other.className === this.className; }
  toDOM() {
    const el = document.createElement('span');
    el.className = this.className;
    el.textContent = this.text;
    return el;
  }
  ignoreEvent() { return false; }
}

class HrWidget extends WidgetType {
  eq() { return true; }
  toDOM() {
    const el = document.createElement('span');
    el.className = 'cm-lp-hr';
    return el;
  }
  ignoreEvent() { return false; }
}

class CheckboxWidget extends WidgetType {
  constructor(checked) { super(); this.checked = checked; }
  eq(other) { return other.checked === this.checked; }
  toDOM(view) {
    const box = document.createElement('input');
    box.type = 'checkbox';
    box.className = 'cm-lp-checkbox';
    box.checked = this.checked;
    box.addEventListener('mousedown', e => {
      e.preventDefault();
      const pos = view.posAtDOM(box);
      const marker = view.state.doc.sliceString(pos, pos + 3);
      if (!/^\[[ xX]\]$/.test(marker)) return;
      view.dispatch({ changes: { from: pos + 1, to: pos + 2, insert: this.checked ? ' ' : 'x' } });
    });
    return box;
  }
  ignoreEvent() { return true; }
}

// Solo se aplican al editor los estilos inofensivos de un <span style="…">.
function safeStyle(style) {
  return style
    .split(';')
    .map(s => s.trim())
    .filter(s => /^(color|background|background-color|font-size)\s*:\s*[#\w\s.,%()-]+$/i.test(s))
    .join('; ');
}

// ─── Construcción de decoraciones ───────────────────────────────────────────

function buildDecorations(state, campaignId) {
  const doc = state.doc;
  const decos = [];
  const replaced = [];

  const activeLines = new Set();
  for (const range of state.selection.ranges) {
    const a = doc.lineAt(range.from).number;
    const b = doc.lineAt(range.to).number;
    for (let i = a; i <= b; i++) activeLines.add(i);
  }
  const lineActive = pos => activeLines.has(doc.lineAt(pos).number);

  const hide = (from, to, widget) => {
    if (from >= to) return;
    if (replaced.some(([a, b]) => from < b && to > a)) return;
    replaced.push([from, to]);
    decos.push(Decoration.replace(widget ? { widget } : {}).range(from, to));
  };
  const mark = (from, to, cls, attributes) => {
    if (from < to) decos.push(Decoration.mark(attributes ? { class: cls, attributes } : { class: cls }).range(from, to));
  };
  const lineDeco = (pos, spec) => decos.push(Decoration.line(spec).range(doc.lineAt(pos).from));
  const forLines = (from, to, fn) => {
    for (let n = doc.lineAt(from).number; n <= doc.lineAt(to).number; n++) fn(doc.line(n), n);
  };
  const resolveSrc = src => (/^(https?:)?\/\//i.test(src) || /^data:/i.test(src) ? src : imageUrl(campaignId, imageBaseName(src)));

  const codeLines = new Set();
  const tree = ensureSyntaxTree(state, doc.length, 200) || syntaxTree(state);

  tree.iterate({
    enter(ref) {
      const { name, from, to } = ref;
      const node = ref.node;

      const heading = name.match(/^(ATX|Setext)Heading(\d)$/);
      if (heading) {
        forLines(from, to, line => lineDeco(line.from, { class: `cm-lp-h cm-lp-h${heading[2]}` }));
        return undefined;
      }

      switch (name) {
        case 'HeaderMark': {
          if (lineActive(from)) { mark(from, to, 'cm-lp-mark'); break; }
          if (node.parent?.name.startsWith('Setext')) { hide(from, to); break; }
          hide(from, doc.sliceString(to, to + 1) === ' ' ? to + 1 : to);
          break;
        }
        case 'StrongEmphasis': mark(from, to, 'cm-lp-strong'); break;
        case 'Emphasis': mark(from, to, 'cm-lp-em'); break;
        case 'Strikethrough': mark(from, to, 'cm-lp-strike'); break;
        case 'EmphasisMark':
        case 'StrikethroughMark':
          if (lineActive(from)) mark(from, to, 'cm-lp-mark'); else hide(from, to);
          break;
        case 'InlineCode': mark(from, to, 'cm-lp-code'); break;
        case 'CodeMark':
          if (node.parent?.name === 'InlineCode') {
            if (lineActive(from)) mark(from, to, 'cm-lp-mark'); else hide(from, to);
          }
          break;
        case 'FencedCode':
        case 'CodeBlock':
          forLines(from, to, (line, n) => { codeLines.add(n); lineDeco(line.from, { class: 'cm-lp-codeblock' }); });
          return false;
        case 'Link': {
          const marks = node.getChildren('LinkMark');
          const url = node.getChild('URL');
          if (!url || marks.length < 2) break;
          const textEnd = marks[1].from;
          mark(from + 1, textEnd, 'cm-lp-link');
          if (!lineActive(from)) { hide(from, from + 1); hide(textEnd, to); } else { mark(textEnd, to, 'cm-lp-mark'); }
          return false;
        }
        case 'Image': {
          const url = node.getChild('URL');
          if (!url) break;
          if (lineActive(from)) mark(from, to, 'cm-lp-mark');
          else hide(from, to, new ImageWidget(resolveSrc(doc.sliceString(url.from, url.to)), null));
          return false;
        }
        case 'Blockquote': {
          const first = doc.lineAt(from);
          const callout = first.text.match(/^(\s*>\s*)\[!([a-zA-Z-]+)\][+-]?\s?/);
          if (callout) {
            const type = callout[2].toLowerCase();
            forLines(from, to, line => lineDeco(line.from, { class: `cm-lp-callout cm-lp-callout-${type}` }));
            lineDeco(first.from, { class: 'cm-lp-callout-title' });
            if (!lineActive(first.from)) {
              const start = first.from + callout[1].length;
              hide(start, first.from + callout[0].length, new TextWidget(`${CALLOUT_ICONS[type] || '📌'} `, 'cm-lp-callout-icon'));
            }
          } else {
            forLines(from, to, line => lineDeco(line.from, { class: 'cm-lp-quote' }));
          }
          break;
        }
        case 'QuoteMark':
          if (lineActive(from)) mark(from, to, 'cm-lp-mark');
          else hide(from, doc.sliceString(to, to + 1) === ' ' ? to + 1 : to);
          break;
        case 'ListMark': {
          const text = doc.sliceString(from, to);
          const isTask = Boolean(node.parent?.getChild('Task'));
          if (/^[-*+]$/.test(text) && !lineActive(from)) {
            if (isTask) hide(from, doc.sliceString(to, to + 1) === ' ' ? to + 1 : to);
            else hide(from, to, new TextWidget('•', 'cm-lp-bullet'));
          } else {
            mark(from, to, 'cm-lp-listmark');
          }
          break;
        }
        case 'TaskMarker':
          if (!lineActive(from)) hide(from, to, new CheckboxWidget(/x/i.test(doc.sliceString(from, to))));
          break;
        case 'HorizontalRule':
          if (!lineActive(from)) hide(from, to, new HrWidget());
          break;
        default:
          break;
      }
      return undefined;
    },
  });

  // ── Pasadas por línea: sintaxis que el parser de markdown no conoce ───────
  let inDm = false;
  let inComment = false;
  let align = null;

  for (let n = 1; n <= doc.lines; n++) {
    if (codeLines.has(n)) continue;
    const line = doc.line(n);
    const text = line.text;
    const active = activeLines.has(n);
    const at = i => line.from + i;

    // Bloques de alineación: <div style="text-align: center"> … </div>
    const alignOpen = text.match(/^\s*<div style="text-align:\s*(left|center|right|justify);?\s*">\s*$/i);
    if (alignOpen) {
      align = alignOpen[1].toLowerCase();
      if (active) mark(line.from, line.to, 'cm-lp-mark'); else { hide(line.from, line.to); lineDeco(line.from, { class: 'cm-lp-tagline' }); }
      continue;
    }
    if (align && /^\s*<\/div>\s*$/.test(text)) {
      align = null;
      if (active) mark(line.from, line.to, 'cm-lp-mark'); else { hide(line.from, line.to); lineDeco(line.from, { class: 'cm-lp-tagline' }); }
      continue;
    }
    if (align) lineDeco(line.from, { attributes: { style: `text-align: ${align}` } });

    // Secciones DM: <dm-section> … </dm-section> y comentarios <!-- … -->
    let lineIsDm = inDm || inComment;
    let onlyClosing = false;
    for (const m of text.matchAll(/<dm-section\b[^>]*>|<\/dm-section\s*>|<!--|-->/gi)) {
      const from = at(m.index);
      const token = m[0].toLowerCase();
      if (token.startsWith('<dm-section')) {
        inDm = true; lineIsDm = true;
        if (active) mark(from, from + m[0].length, 'cm-lp-mark');
        else hide(from, from + m[0].length, new TextWidget('🔒 Sección DM', 'cm-lp-dm-label'));
      } else if (token.startsWith('</dm-section')) {
        inDm = false;
        onlyClosing = text.trim() === m[0];
        if (active) mark(from, from + m[0].length, 'cm-lp-mark'); else hide(from, from + m[0].length);
      } else if (token === '<!--') {
        inComment = true; lineIsDm = true;
        const dmWord = text.slice(m.index + 4).match(/^\s*DM\b\s*/i);
        const end = from + 4 + (dmWord ? dmWord[0].length : 0);
        if (active) mark(from, end, 'cm-lp-mark');
        else hide(from, end, new TextWidget('🔒 DM', 'cm-lp-dm-label'));
      } else {
        inComment = false;
        onlyClosing = onlyClosing || text.trim() === '-->';
        if (active) mark(from, from + 3, 'cm-lp-mark'); else hide(from, from + 3);
      }
    }
    if (lineIsDm) lineDeco(line.from, { class: onlyClosing && !active ? 'cm-lp-dm cm-lp-dm-end' : 'cm-lp-dm' });

    // ![[imagen.png|300]]
    for (const m of text.matchAll(/!\[\[([^\]|]+?)(?:\|([^\]]*))?\]\]/g)) {
      if (!IMAGE_EXT_RE.test(m[1].trim())) continue;
      const from = at(m.index);
      const to = from + m[0].length;
      if (active) mark(from, to, 'cm-lp-wikilink-raw');
      else {
        const width = parseInt(m[2], 10);
        hide(from, to, new ImageWidget(imageUrl(campaignId, imageBaseName(m[1])), Number.isFinite(width) ? width : null));
      }
    }

    // ![alt](imagen con espacios.png): Obsidian lo admite aunque el markdown
    // estándar no, así que el analizador no lo ve como imagen.
    for (const m of text.matchAll(/!\[([^\]]*)\]\(<?([^)>]+?)>?\)/g)) {
      if (!IMAGE_EXT_RE.test(m[2].trim())) continue;
      const from = at(m.index);
      const to = from + m[0].length;
      if (active) mark(from, to, 'cm-lp-mark');
      else hide(from, to, new ImageWidget(resolveSrc(m[2].trim()), null));
    }

    // [[Página]] · [[Página|alias]] · ![[nota]]
    for (const m of text.matchAll(/(!?)\[\[([^\]|]+?)(?:\|([^\]]*))?\]\]/g)) {
      if (m[1] && IMAGE_EXT_RE.test(m[2].trim())) continue;
      const from = at(m.index);
      const to = from + m[0].length;
      if (active) { mark(from, to, 'cm-lp-wikilink-raw'); continue; }
      const shown = m[3] !== undefined ? m[3] : m[2];
      const shownFrom = to - 2 - shown.length;
      hide(from, shownFrom);
      mark(shownFrom, to - 2, 'cm-lp-wikilink');
      hide(to - 2, to);
    }

    // ==resaltado==
    for (const m of text.matchAll(/==([^=\n]+)==/g)) {
      const from = at(m.index);
      const to = from + m[0].length;
      mark(from + 2, to - 2, 'cm-lp-highlight');
      if (active) { mark(from, from + 2, 'cm-lp-mark'); mark(to - 2, to, 'cm-lp-mark'); } else { hide(from, from + 2); hide(to - 2, to); }
    }

    // <u>…</u> · <mark>…</mark> · <span style="…">…</span>
    for (const m of text.matchAll(/<(u|mark)>(.*?)<\/\1>/gi)) {
      const from = at(m.index);
      const openEnd = from + m[1].length + 2;
      const closeStart = from + m[0].length - m[1].length - 3;
      mark(openEnd, closeStart, m[1].toLowerCase() === 'u' ? 'cm-lp-u' : 'cm-lp-highlight');
      if (active) { mark(from, openEnd, 'cm-lp-mark'); mark(closeStart, from + m[0].length, 'cm-lp-mark'); }
      else { hide(from, openEnd); hide(closeStart, from + m[0].length); }
    }
    for (const m of text.matchAll(/<span style="([^"]*)">(.*?)<\/span>/gi)) {
      const from = at(m.index);
      const openEnd = from + m[0].length - m[2].length - 7;
      const closeStart = from + m[0].length - 7;
      const style = safeStyle(m[1]);
      if (style) mark(openEnd, closeStart, 'cm-lp-styled', { style });
      if (active) { mark(from, openEnd, 'cm-lp-mark'); mark(closeStart, from + m[0].length, 'cm-lp-mark'); }
      else { hide(from, openEnd); hide(closeStart, from + m[0].length); }
    }
  }

  return Decoration.set(decos, true);
}

export function livePreview(campaignId) {
  return StateField.define({
    create: state => buildDecorations(state, campaignId),
    update(value, tr) {
      if (tr.docChanged || tr.selection || syntaxTree(tr.state) !== syntaxTree(tr.startState)) {
        return buildDecorations(tr.state, campaignId);
      }
      return value;
    },
    provide: field => EditorView.decorations.from(field),
  });
}
