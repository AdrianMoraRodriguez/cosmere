// Editor de markdown con vista en vivo (CodeMirror 6). Solo navegador:
// impórtalo con next/dynamic y ssr: false.

import { useEffect, useImperativeHandle, useRef } from 'react';
import { EditorState } from '@codemirror/state';
import { EditorView, drawSelection, dropCursor, keymap, placeholder } from '@codemirror/view';
import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands';
import { markdown, markdownLanguage } from '@codemirror/lang-markdown';
import { HighlightStyle, syntaxHighlighting } from '@codemirror/language';
import { autocompletion, completionKeymap } from '@codemirror/autocomplete';
import { highlightSelectionMatches, search, searchKeymap } from '@codemirror/search';
import { tags } from '@lezer/highlight';
import { livePreview } from './livePreview';
import { bold, dmSection, italic, strike, wikiLink } from './commands';

const FONT = "-apple-system, BlinkMacSystemFont, 'Segoe UI', 'Helvetica Neue', sans-serif";
const MONO = "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";

const editorTheme = EditorView.theme({
  '&': { color: 'var(--text-2)', backgroundColor: 'transparent', fontSize: '16px', height: '100%' },
  '&.cm-focused': { outline: 'none' },
  '.cm-scroller': { fontFamily: FONT, lineHeight: '1.7', overflow: 'auto' },
  '.cm-content': { maxWidth: '780px', margin: '0 auto', padding: '28px 24px 40vh', caretColor: 'var(--accent-2)' },
  '.cm-line': { padding: '0 2px' },
  '.cm-cursor, .cm-dropCursor': { borderLeftColor: 'var(--accent-2)', borderLeftWidth: '2px' },
  '&.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground, .cm-selectionBackground, .cm-content ::selection': {
    backgroundColor: 'rgba(96,165,250,0.32) !important',
  },
  '.cm-placeholder': { color: 'var(--text-6)', fontStyle: 'italic' },

  '.cm-lp-h': { fontWeight: '700', color: 'var(--text-1)', lineHeight: '1.3' },
  '.cm-lp-h1': { fontSize: '1.95em', paddingTop: '0.5em' },
  '.cm-lp-h2': { fontSize: '1.55em', paddingTop: '0.45em' },
  '.cm-lp-h3': { fontSize: '1.3em', paddingTop: '0.4em' },
  '.cm-lp-h4': { fontSize: '1.12em', paddingTop: '0.3em' },
  '.cm-lp-h5': { fontSize: '1em' },
  '.cm-lp-h6': { fontSize: '0.92em', color: 'var(--text-3)' },
  '.cm-lp-strong': { fontWeight: '700', color: 'var(--text-1)' },
  '.cm-lp-em': { fontStyle: 'italic' },
  '.cm-lp-strike': { textDecoration: 'line-through', opacity: '0.7' },
  '.cm-lp-u': { textDecoration: 'underline' },
  '.cm-lp-mark, .cm-lp-listmark': { color: 'var(--text-6)' },
  '.cm-lp-code': { fontFamily: MONO, fontSize: '0.86em', background: 'rgba(255,255,255,0.08)', borderRadius: '4px', padding: '1px 4px', color: '#fbbf24' },
  '.cm-lp-codeblock': { fontFamily: MONO, fontSize: '0.86em', background: 'rgba(0,0,0,0.28)' },
  '.cm-lp-link, .cm-lp-wikilink': { color: 'var(--accent-2)', textDecoration: 'underline', textDecorationColor: 'rgba(147,197,253,0.45)' },
  '.cm-lp-wikilink-raw': { color: 'var(--accent-2)' },
  '.cm-lp-highlight': { backgroundColor: 'rgba(250,204,21,0.35)', borderRadius: '3px' },
  '.cm-lp-bullet': { color: 'var(--accent-2)', fontWeight: '700', padding: '0 6px 0 2px' },
  '.cm-lp-checkbox': { margin: '0 6px 0 0', verticalAlign: 'middle', accentColor: 'var(--accent)', cursor: 'pointer' },
  '.cm-lp-hr': { display: 'inline-block', width: '100%', height: '1px', background: 'var(--border-input)', verticalAlign: 'middle' },
  '.cm-lp-quote': { borderLeft: '3px solid var(--border-input)', paddingLeft: '14px !important', color: 'var(--text-3)' },
  '.cm-lp-callout': { borderLeft: '3px solid var(--callout, #60a5fa)', paddingLeft: '14px !important', backgroundColor: 'color-mix(in srgb, var(--callout, #60a5fa) 11%, transparent)' },
  '.cm-lp-callout-title': { fontWeight: '700', color: 'var(--callout, #60a5fa)' },
  '.cm-lp-callout-tip, .cm-lp-callout-hint, .cm-lp-callout-success, .cm-lp-callout-check, .cm-lp-callout-done': { '--callout': '#4ade80' },
  '.cm-lp-callout-warning, .cm-lp-callout-caution, .cm-lp-callout-attention, .cm-lp-callout-question, .cm-lp-callout-help': { '--callout': '#fbbf24' },
  '.cm-lp-callout-danger, .cm-lp-callout-error, .cm-lp-callout-failure, .cm-lp-callout-bug': { '--callout': '#f87171' },
  '.cm-lp-callout-example, .cm-lp-callout-dm': { '--callout': '#c084fc' },
  '.cm-lp-callout-quote, .cm-lp-callout-cite': { '--callout': '#a1a1aa' },
  '.cm-lp-dm': { backgroundColor: 'rgba(127,29,29,0.22)', borderLeft: '3px solid #b91c1c', paddingLeft: '14px !important' },
  '.cm-lp-dm-end': { lineHeight: '0.6' },
  '.cm-lp-dm-label': {
    display: 'inline-block', color: '#fca5a5', fontWeight: '700', fontSize: '12px', letterSpacing: '0.03em',
    background: 'rgba(185,28,28,0.25)', border: '1px solid rgba(248,113,113,0.35)', borderRadius: '5px', padding: '0 7px', marginRight: '6px',
  },
  '.cm-lp-tagline': { lineHeight: '0.6' },
  '.cm-lp-image': { display: 'inline-block', maxWidth: '100%' },
  '.cm-lp-image img': { maxWidth: '100%', maxHeight: '440px', borderRadius: '8px', border: '1px solid var(--border-card)', display: 'block', margin: '6px 0' },
  '.cm-lp-image-broken': { color: '#fca5a5', fontSize: '13px' },

  '.cm-tooltip': { background: 'var(--bg-panel)', backdropFilter: 'blur(16px)', border: '1px solid var(--border)', borderRadius: '8px', color: 'var(--text-2)', overflow: 'hidden' },
  '.cm-tooltip.cm-tooltip-autocomplete > ul': { fontFamily: `${FONT} !important`, maxHeight: '260px' },
  '.cm-tooltip-autocomplete > ul > li': { padding: '5px 10px !important' },
  '.cm-tooltip-autocomplete > ul > li[aria-selected]': { background: 'var(--bg-active)', color: 'var(--text-1)' },
  '.cm-completionDetail': { color: 'var(--text-6)', fontStyle: 'normal', marginLeft: '8px', fontSize: '12px' },
  '.cm-panels': { background: 'var(--bg-panel)', color: 'var(--text-2)', borderColor: 'var(--border)' },
  '.cm-panels input, .cm-panels button': { fontFamily: FONT },
  '.cm-searchMatch': { backgroundColor: 'rgba(250,204,21,0.3)' },
  '.cm-selectionMatch': { backgroundColor: 'rgba(96,165,250,0.15)' },
}, { dark: true });

// Colores suaves para lo que la vista en vivo no transforma.
const highlightStyle = HighlightStyle.define([
  { tag: tags.processingInstruction, color: 'var(--text-6)' },
  { tag: [tags.meta, tags.comment], color: 'var(--text-5)' },
  { tag: tags.url, color: 'var(--text-5)' },
  { tag: tags.monospace, fontFamily: MONO },
  { tag: [tags.keyword, tags.tagName], color: '#c084fc' },
  { tag: [tags.string, tags.attributeValue], color: '#86efac' },
  { tag: tags.number, color: '#fbbf24' },
]);

// Autocompletado de [[enlaces]] con las páginas de la campaña.
function wikiLinkCompletion(getPages) {
  return context => {
    const before = context.matchBefore(/\[\[[^\]|#\n]*$/);
    if (!before) return null;
    const from = before.from + 2;
    const pages = getPages() || [];
    const titleCount = {};
    for (const p of pages) titleCount[p.title.toLowerCase()] = (titleCount[p.title.toLowerCase()] || 0) + 1;

    return {
      from,
      validFor: /^[^\]|#\n]*$/,
      options: pages.map(p => {
        // Igual que Obsidian: el título si es único; si no, la ruta completa.
        const target = titleCount[p.title.toLowerCase()] > 1 ? p.slug : p.title;
        return {
          label: p.title,
          detail: p.slug !== p.title ? p.slug : undefined,
          apply: (view, _completion, applyFrom, applyTo) => {
            const after = view.state.sliceDoc(applyTo, applyTo + 2);
            const insert = after === ']]' ? target : `${target}]]`;
            view.dispatch({
              changes: { from: applyFrom, to: applyTo, insert },
              selection: { anchor: applyFrom + target.length + 2 },
            });
          },
        };
      }),
    };
  };
}

// handleRef recibe { view, focus, getValue, uploadFiles } para la barra de
// herramientas (se pasa como prop porque next/dynamic no reenvía ref).
export default function LiveEditor({ initialValue, onChange, campaignId, getPages, onUploadImage, onSave, handleRef }) {
  const hostRef = useRef(null);
  const viewRef = useRef(null);
  const callbacks = useRef({});
  callbacks.current = { onChange, getPages, onUploadImage, onSave };

  useImperativeHandle(handleRef, () => ({
    get view() { return viewRef.current; },
    focus: () => viewRef.current?.focus(),
    getValue: () => viewRef.current?.state.doc.toString() ?? '',
    uploadFiles: (files, pos) => uploadFiles(viewRef.current, files, pos),
  }));

  // Sube imágenes y pone ![[nombre]] donde estaba el cursor (o donde se soltaron).
  async function uploadFiles(view, files, pos) {
    if (!view) return;
    for (const file of files) {
      if (!file.type.startsWith('image/')) continue;
      const marker = `⏳ Subiendo ${file.name}…`;
      const at = pos ?? view.state.selection.main.head;
      view.dispatch({ changes: { from: at, insert: marker } });
      const find = () => {
        const idx = view.state.doc.toString().indexOf(marker);
        return idx >= 0 ? { from: idx, to: idx + marker.length } : null;
      };
      try {
        const { markdown: md } = await callbacks.current.onUploadImage(file);
        const range = find();
        if (range) view.dispatch({ changes: { ...range, insert: md }, selection: { anchor: range.from + md.length } });
      } catch (err) {
        const range = find();
        if (range) view.dispatch({ changes: { ...range, insert: '' } });
        alert(`No se pudo subir ${file.name}: ${err.message}`);
      }
      pos = null;
    }
  }

  useEffect(() => {
    const imageFiles = list => Array.from(list || []).filter(f => f.type.startsWith('image/'));

    const view = new EditorView({
      parent: hostRef.current,
      state: EditorState.create({
        doc: initialValue || '',
        extensions: [
          history(),
          drawSelection(),
          dropCursor(),
          EditorView.lineWrapping,
          markdown({ base: markdownLanguage }),
          syntaxHighlighting(highlightStyle),
          livePreview(campaignId),
          autocompletion({ override: [wikiLinkCompletion(() => callbacks.current.getPages?.())], icons: false }),
          search({ top: true }),
          highlightSelectionMatches(),
          placeholder('Empieza a escribir… Usa [[ para enlazar otra página.'),
          keymap.of([
            { key: 'Mod-b', run: bold },
            { key: 'Mod-i', run: italic },
            { key: 'Mod-Shift-x', run: strike },
            { key: 'Mod-k', run: wikiLink },
            { key: 'Mod-Shift-d', run: dmSection },
            { key: 'Mod-s', preventDefault: true, run: () => { callbacks.current.onSave?.(); return true; } },
            ...completionKeymap,
            ...searchKeymap,
            ...historyKeymap,
            indentWithTab,
            ...defaultKeymap,
          ]),
          EditorView.updateListener.of(update => {
            if (update.docChanged) callbacks.current.onChange?.(update.state.doc.toString());
          }),
          EditorView.domEventHandlers({
            paste(event, v) {
              const files = imageFiles(event.clipboardData?.files);
              if (!files.length) return false;
              event.preventDefault();
              uploadFiles(v, files, null);
              return true;
            },
            drop(event, v) {
              const files = imageFiles(event.dataTransfer?.files);
              if (!files.length) return false;
              event.preventDefault();
              const pos = v.posAtCoords({ x: event.clientX, y: event.clientY });
              uploadFiles(v, files, pos);
              return true;
            },
          }),
          editorTheme,
        ],
      }),
    });
    viewRef.current = view;
    return () => { view.destroy(); viewRef.current = null; };
    // El contenido inicial solo se usa al crear el editor.
  }, [campaignId]); // eslint-disable-line react-hooks/exhaustive-deps

  return <div ref={hostRef} style={{ height: '100%' }} />;
}
