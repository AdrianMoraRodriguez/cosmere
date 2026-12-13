// Revelar contenido oculto (solo el DM) y avisar a quien ahora puede verlo.
//   POST { kind: 'page', slug, to: 'all' | ['Jugador', …] }
//   POST { kind: 'event', id, to: 'all' | ['Jugador', …] }
//
// Revelar solo abre la visibilidad (nunca oculta): con 'all' lo ven todos; con
// una lista, se añaden esos jugadores a los que ya podían verlo.

import { apiHandler, HttpError, requireMember, db, check } from '../../../../lib/api';
import { canViewPage, normalizeSlug, wikiHref } from '../../../../lib/wiki';
import { loadPage } from '../../../../lib/pages';
import { notify } from '../../../../lib/notify';

async function players(campaignId) {
  return check(
    await db().from('campaign_members').select('username').eq('campaign_id', campaignId).eq('role', 'player')
  ).map(r => r.username);
}

function opened(item, to, playerList) {
  if (to === 'all') return { visibility: 'all', allowed_users: [] };
  if (!Array.isArray(to) || !to.length) throw new HttpError(400, 'Elige a quién revelarlo');
  const wanted = to.map(String);
  const bad = wanted.filter(u => !playerList.includes(u));
  if (bad.length) throw new HttpError(400, `${bad.join(', ')} no es jugador de esta campaña`);
  if (item.visibility === 'all') return { visibility: 'all', allowed_users: [] };
  const current = item.visibility === 'players' ? item.allowed_users || [] : [];
  return { visibility: 'players', allowed_users: [...new Set([...current, ...wanted])] };
}

export default apiHandler({
  POST: async (req, res) => {
    const member = await requireMember(req, req.query.campaign, { dm: true });
    const { kind, to } = req.body || {};
    const playerList = await players(member.campaignId);
    const canSee = item => playerList.filter(u => canViewPage(item, { role: 'player', username: u }));
    const campaign = check(await db().from('campaigns').select('name').eq('id', member.campaignId).single());

    if (kind === 'page') {
      const slug = normalizeSlug(req.body.slug);
      const page = slug ? await loadPage(member.campaignId, slug, 'id, slug, title, visibility, allowed_users') : null;
      if (!page) throw new HttpError(404, 'Página no encontrada');
      const before = canSee(page);
      const next = opened(page, to, playerList);
      check(await db().from('pages').update({ ...next, revealed_at: new Date().toISOString() }).eq('id', page.id));
      const newcomers = canSee({ ...page, ...next }).filter(u => !before.includes(u));
      await notify({
        usernames: newcomers, campaignId: member.campaignId, kind: 'reveal',
        title: `Nueva página en ${campaign.name}: ${page.title}`, body: 'El DM te ha revelado una página.',
        link: wikiHref(member.campaignId, page.slug),
      });
      return res.status(200).json({ ok: true, ...next, notified: newcomers });
    }

    if (kind === 'event') {
      const id = String(req.body.id || '');
      if (!/^[0-9a-f-]{36}$/i.test(id)) throw new HttpError(404, 'Evento no encontrado');
      const event = check(
        await db().from('timeline_events').select('id, title, visibility, allowed_users')
          .eq('id', id).eq('campaign_id', member.campaignId).maybeSingle()
      );
      if (!event) throw new HttpError(404, 'Evento no encontrado');
      const before = canSee(event);
      const next = opened(event, to, playerList);
      check(await db().from('timeline_events').update({ ...next, revealed_at: new Date().toISOString(), updated_at: new Date().toISOString() }).eq('id', event.id));
      const newcomers = canSee({ ...event, ...next }).filter(u => !before.includes(u));
      await notify({
        usernames: newcomers, campaignId: member.campaignId, kind: 'reveal',
        title: `Nuevo en la cronología de ${campaign.name}: ${event.title}`, body: 'El DM ha revelado un acontecimiento.',
        link: `/c/${encodeURIComponent(member.campaignId)}/cronologia#evento-${event.id}`,
      });
      return res.status(200).json({ ok: true, ...next, notified: newcomers });
    }

    throw new HttpError(400, 'Tipo no válido');
  },
});
