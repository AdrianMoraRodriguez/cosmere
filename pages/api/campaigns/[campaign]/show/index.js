// «Enseñar ahora»: el DM enseña una imagen, un texto o una página de la wiki a
// todos los jugadores o a algunos, y les aparece al momento a pantalla completa.
//
//   GET ?since=<fecha>  → lo enseñado a ti desde esa fecha (sin since: solo { now })
//   GET ?id=<id>        → una cosa concreta (al abrir un aviso)
//   POST /show/<id>/seen (jugador) → lo ha cerrado: si tenía tiempo, ya no se puede volver a ver
//   POST (DM) { kind: 'image'|'text'|'page', title?, body?, image?, slug?, to: 'all'|[jugadores] }
//        image: la ruta que devuelve POST /show/image · imageUrl: enlace https de internet.
//        Una página oculta se revela a quien se le enseña.

import { apiHandler, HttpError, requireMember, db, check } from '../../../../../lib/api';
import { canViewPage, normalizeSlug, wikiHref } from '../../../../../lib/wiki';
import { loadPage } from '../../../../../lib/pages';
import { notify } from '../../../../../lib/notify';
import { campaignPlayers, openedVisibility } from '../../../../../lib/reveal';
import { removeImage } from '../../../../../lib/media';
import { deadlineFor, isExpired, loadViews } from '../../../../../lib/showings';

const COLUMNS = 'id, kind, title, body, image_path, page_slug, recipients, created_by, created_at, duration_seconds';
const KEEP_DAYS = 30;

const isFor = (row, member) => member.role === 'dm' || !row.recipients?.length || row.recipients.includes(member.username);

// Segundos de cuenta atrás que se le enseñan (sin los márgenes del servidor).
function remainingFor(row, view, nowMs) {
  const start = view?.opened_at ? new Date(view.opened_at).getTime() : nowMs;
  const left = (start + row.duration_seconds * 1000 - nowMs) / 1000;
  return Math.max(1, Math.min(row.duration_seconds, Math.round(left)));
}

function payload(row, member, pageTitles, view) {
  const base = `/api/campaigns/${encodeURIComponent(member.campaignId)}/show/${row.id}`;
  const isDM = member.role === 'dm';
  const nowMs = Date.now();
  const expired = !isDM && isExpired(row, nowMs, view);
  const end = !isDM ? deadlineFor(row, view) : null;
  return {
    id: row.id,
    kind: row.kind,
    title: row.title,
    body: expired ? '' : row.body,
    from: row.created_by,
    createdAt: row.created_at,
    duration: row.duration_seconds || null,
    // Segundos que le quedan a este jugador (con duración). La cuenta atrás
    // sale de aquí: reabrirlo no la reinicia.
    remaining: end !== null && !expired ? remainingFor(row, view, nowMs) : null,
    expired,
    // Ya lo abrió y lo cerró (o se le acabó el tiempo después de abrirlo).
    alreadySeen: expired && Boolean(view?.opened_at),
    imageUrl: row.image_path && !expired ? `${base}/image` : null,
    page: row.page_slug ? { slug: row.page_slug, title: pageTitles[row.page_slug] || row.title, href: wikiHref(member.campaignId, row.page_slug) } : null,
  };
}

// Solo se entregan páginas que el jugador puede ver (por si se ocultaron luego).
// A un jugador, lo que tiene duración se le apunta como abierto al entregárselo
// (desde ahí corre su tiempo). En la vista de jugador del DM no se apunta nada.
async function visibleItems(rows, member) {
  const slugs = [...new Set(rows.filter(r => r.page_slug).map(r => r.page_slug))];
  const pages = slugs.length
    ? check(await db().from('pages').select('slug, title, visibility, allowed_users').eq('campaign_id', member.campaignId).in('slug', slugs))
    : [];
  const bySlug = Object.fromEntries(pages.map(p => [p.slug, p]));
  const titles = Object.fromEntries(pages.map(p => [p.slug, p.title]));
  const mine = rows
    .filter(r => isFor(r, member))
    .filter(r => !r.page_slug || (bySlug[r.page_slug] && canViewPage(bySlug[r.page_slug], member)));
  let views = new Map();
  if (member.role !== 'dm') {
    const timed = mine.filter(r => r.duration_seconds);
    views = await loadViews(timed.map(r => r.id), member.username);
    const toOpen = timed.filter(r => !views.has(r.id) && !isExpired(r));
    if (toOpen.length && !member.viewAs) {
      const opened_at = new Date().toISOString();
      check(await db().from('showing_views').upsert(
        toOpen.map(r => ({ showing_id: r.id, username: member.username, opened_at })),
        { onConflict: 'showing_id,username', ignoreDuplicates: true },
      ));
      views = await loadViews(timed.map(r => r.id), member.username);
    }
  }
  return mine.map(r => payload(r, member, titles, views.get(r.id)));
}

export default apiHandler({
  GET: async (req, res) => {
    const member = await requireMember(req, req.query.campaign);
    res.setHeader('Cache-Control', 'private, no-store');
    const now = new Date().toISOString();

    if (typeof req.query.id === 'string') {
      if (!/^[0-9a-f-]{36}$/i.test(req.query.id)) throw new HttpError(404, 'No encontrado');
      const row = check(await db().from('showings').select(COLUMNS).eq('id', req.query.id).eq('campaign_id', member.campaignId).maybeSingle());
      const [item] = row ? await visibleItems([row], member) : [];
      if (!item) throw new HttpError(404, 'No encontrado');
      return res.status(200).json({ item, now });
    }

    // «since» se usa tal cual: las fechas de Postgres llevan microsegundos y
    // pasarlas por Date (milisegundos) volvería a entregar lo último.
    const since = typeof req.query.since === 'string' && /^\d{4}-\d\d-\d\dT[\d:.]+(Z|[+-]\d\d:?\d\d)$/.test(req.query.since)
      && !Number.isNaN(new Date(req.query.since).getTime()) ? req.query.since : null;
    // El DM no recibe lo que enseña (ni sin «since», que solo sirve para saber la hora).
    if (!since || member.role === 'dm') return res.status(200).json({ items: [], now });

    const rows = check(
      await db().from('showings').select(COLUMNS)
        .eq('campaign_id', member.campaignId).gt('created_at', since)
        .order('created_at', { ascending: true }).limit(10)
    );
    res.status(200).json({ items: await visibleItems(rows, member), now });
  },

  POST: async (req, res) => {
    const member = await requireMember(req, req.query.campaign, { dm: true });
    const b = req.body || {};
    const kind = String(b.kind || '');
    if (!['image', 'text', 'page'].includes(kind)) throw new HttpError(400, 'Elige qué enseñar');

    const playerList = await campaignPlayers(member.campaignId);
    let recipients;
    if (b.to === 'all' || b.to === undefined) recipients = [];
    else {
      if (!Array.isArray(b.to) || !b.to.length) throw new HttpError(400, 'Elige a quién enseñárselo');
      recipients = [...new Set(b.to.map(String))];
      const bad = recipients.filter(u => !playerList.includes(u));
      if (bad.length) throw new HttpError(400, `${bad.join(', ')} no es jugador de esta campaña`);
    }
    const audience = recipients.length ? recipients : playerList;

    const row = {
      campaign_id: member.campaignId, created_by: member.username, kind, recipients,
      title: String(b.title || '').trim().slice(0, 200),
      body: String(b.body || '').trim().slice(0, 5000),
      image_path: null, page_slug: null,
      duration_seconds: null,
    };
    // Las páginas se quedan reveladas: la duración solo tiene sentido con imagen o texto.
    if (kind !== 'page' && b.duration !== undefined && b.duration !== null && b.duration !== 0) {
      const d = Math.round(Number(b.duration));
      if (!Number.isFinite(d) || d < 3 || d > 600) throw new HttpError(400, 'La duración tiene que ser de 3 segundos a 10 minutos');
      row.duration_seconds = d;
    }

    if (kind === 'image') {
      if (b.imageUrl !== undefined && b.image === undefined) {
        // Imagen de internet: se guarda el enlace y se redirige a él.
        const url = String(b.imageUrl || '').trim();
        if (!/^https:\/\/[^\s"'<>]+$/i.test(url) || url.length > 2000) throw new HttpError(400, 'El enlace de la imagen tiene que empezar por https://');
        row.image_path = url;
      } else {
        const path = String(b.image || '');
        // Solo rutas que haya subido POST /show/image para esta campaña.
        if (!path.startsWith(`${member.campaignId}/_ensenar/`) || path.includes('..')) throw new HttpError(400, 'Sube primero la imagen');
        row.image_path = path;
      }
    } else if (kind === 'text') {
      if (!row.title && !row.body) throw new HttpError(400, 'Escribe algo para enseñar');
    } else {
      const slug = normalizeSlug(b.slug);
      const page = slug ? await loadPage(member.campaignId, slug, 'id, slug, title, visibility, allowed_users') : null;
      if (!page) throw new HttpError(404, 'Página no encontrada');
      // Si alguno no podía verla, se le revela.
      const hidden = audience.filter(u => !canViewPage(page, { role: 'player', username: u }));
      if (hidden.length) {
        const next = openedVisibility(page, recipients.length ? hidden : 'all', playerList);
        check(await db().from('pages').update({ ...next, revealed_at: new Date().toISOString() }).eq('id', page.id));
      }
      row.page_slug = page.slug;
      row.title = row.title || page.title;
    }

    const saved = check(await db().from('showings').insert(row).select('id, created_at').single());

    const campaign = check(await db().from('campaigns').select('name').eq('id', member.campaignId).single());
    const link = row.page_slug
      ? `${wikiHref(member.campaignId, row.page_slug)}?ensenar=${saved.id}`
      : `/c/${encodeURIComponent(member.campaignId)}/wiki?ensenar=${saved.id}`;
    const what = kind === 'image' ? 'una imagen' : kind === 'page' ? 'una página' : 'algo';
    await notify({
      usernames: audience, campaignId: member.campaignId, kind: 'show',
      title: `${campaign.name}: ${row.title || `el DM te enseña ${what}`}`,
      body: row.duration_seconds
        ? `⏳ Solo durante ${row.duration_seconds < 60 ? `${row.duration_seconds} segundos` : `${Math.round(row.duration_seconds / 60)} min`}. ¡Corre!`
        : kind === 'text' ? row.body : `El DM te enseña ${what}.`,
      link,
    });

    // Limpieza: lo enseñado hace más de un mes ya no hace falta.
    try {
      const old = new Date(Date.now() - KEEP_DAYS * 86400000).toISOString();
      const stale = check(await db().from('showings').select('id, image_path').eq('campaign_id', member.campaignId).lt('created_at', old));
      if (stale.length) {
        await Promise.all(stale.filter(s => s.image_path).map(s => removeImage(s.image_path)));
        check(await db().from('showings').delete().in('id', stale.map(s => s.id)));
      }
    } catch (err) { console.error('Limpieza de «Enseñar»:', err); }

    res.status(201).json({ id: saved.id, notified: audience });
  },
});
