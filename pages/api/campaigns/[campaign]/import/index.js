// Subir notas .md (DM). El navegador manda los archivos por tandas.
//   POST { mode: 'preview' | 'apply', files: [{ path, text, hash }],
//          defaultVisibility: 'dm' | 'all', onExisting: 'skip' | 'replace' }
//   preview → qué pasaría con cada archivo (nueva, ya existe, igual) y qué
//             imágenes faltan en la wiki
//   apply   → crea / reemplaza las páginas
//
// Las páginas quedan como si vinieran de la sincronización de Obsidian (con
// el hash del archivo): si luego sincronizas la misma nota, no hay conflicto.

import { apiHandler, HttpError, requireMember, db, check } from '../../../../../lib/api';
import { imagePath, listPrefix } from '../../../../../lib/storage';
import { imageRefs, parseNote } from '../../../../../lib/importNotes';

export const config = { api: { bodyParser: { sizeLimit: '4mb' } } };
const MAX_FILES = 200;
const COLUMNS = 'id, slug, source, obsidian_hash, web_edited, conflict, visibility, allowed_users, revealed_at';

export default apiHandler({
  POST: async (req, res) => {
    const member = await requireMember(req, req.query.campaign, { dm: true });
    const body = req.body || {};
    const files = Array.isArray(body.files) ? body.files : [];
    if (!files.length) throw new HttpError(400, 'No hay archivos');
    if (files.length > MAX_FILES) throw new HttpError(400, `Como mucho ${MAX_FILES} archivos por tanda`);
    const mode = body.mode === 'apply' ? 'apply' : 'preview';
    const onExisting = body.onExisting === 'replace' ? 'replace' : 'skip';
    const defaultVisibility = body.defaultVisibility === 'all' ? 'all' : 'dm';

    // Leer y validar cada nota.
    const notes = [];
    const results = [];
    const seen = new Set();
    for (const f of files) {
      const path = String(f?.path || '');
      try {
        if (typeof f?.text !== 'string') throw new HttpError(400, `${path}: archivo vacío o ilegible`);
        const note = parseNote(path, f.text, { defaultVisibility });
        if (seen.has(note.slug)) throw new HttpError(400, `${path}: hay dos archivos con la misma ruta`);
        seen.add(note.slug);
        note.hash = /^[0-9a-f]{64}$/.test(String(f.hash || '')) ? f.hash : null;
        notes.push({ path, note });
      } catch (err) {
        results.push({ path, status: 'error', error: err.message });
      }
    }

    const existing = new Map();
    const slugs = notes.map(n => n.note.slug);
    for (let i = 0; i < slugs.length; i += 100) {
      const rows = check(await db().from('pages').select(COLUMNS).eq('campaign_id', member.campaignId).in('slug', slugs.slice(i, i + 100)));
      for (const r of rows) existing.set(r.slug, r);
    }

    const now = new Date().toISOString();
    const inserts = [];
    for (const { path, note } of notes) {
      const page = existing.get(note.slug);
      const status = !page ? 'new' : note.hash && page.obsidian_hash === note.hash ? 'same' : 'exists';
      const item = {
        path, slug: note.slug, title: note.title, visibility: note.visibility, allowedUsers: note.allowed_users,
        isIndex: note.is_index, isSubindex: note.is_subindex, spoilers: note.spoilers, kind: note.kind,
        status, images: imageRefs(note.content),
      };
      results.push(item);
      if (mode !== 'apply') continue;

      const fields = {
        title: note.title, content: note.content, visibility: note.visibility, allowed_users: note.allowed_users,
        spoilers: note.spoilers, is_index: note.is_index, is_subindex: note.is_subindex, kind: note.kind, enemy: note.enemy,
      };
      const sync = { source: 'obsidian', obsidian_hash: note.hash, synced_at: now, updated_at: now, updated_by: member.username };
      if (!page) {
        inserts.push({ ...fields, ...sync, slug: note.slug, campaign_id: member.campaignId });
        item.done = 'created';
      } else if (status === 'same' || onExisting === 'skip') {
        item.done = 'skipped';
      } else {
        check(await db().from('pages').update({
          ...fields, ...sync, conflict: false, web_edited: false,
          obsidian_pending_content: null, obsidian_pending_meta: null, obsidian_pending_hash: null,
        }).eq('id', page.id));
        item.done = 'replaced';
      }
    }
    for (let i = 0; i < inserts.length; i += 50) check(await db().from('pages').insert(inserts.slice(i, i + 50)));

    // Qué imágenes ya están en la wiki (para avisar de las que faltan).
    const wanted = [...new Set(results.flatMap(r => r.images || []))];
    let present = new Set();
    if (wanted.length) {
      const all = new Set(await listPrefix(member.campaignId, { recursive: false }));
      present = new Set(wanted.filter(n => all.has(imagePath(member.campaignId, n))));
    }
    res.status(200).json({ results, images: Object.fromEntries(wanted.map(n => [n, present.has(n)])) });
  },
});
