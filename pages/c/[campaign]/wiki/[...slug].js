import { useEffect, useState } from 'react';
import { useRouter } from 'next/router';
import Link from 'next/link';
import CampaignShell from '../../../../components/CampaignShell';
import WikiContent from '../../../../components/WikiContent';
import { getHubConfig, getVirtualSubpage } from '../../../../lib/characterHubs';
import { encodeWikiSlug, wikiHref } from '../../../../lib/wiki';
import { api } from '../../../../lib/client';
import { canGoBack } from '../../../../lib/navStack';
import RevealModal from '../../../../components/RevealModal';
import IndexAppearanceModal from '../../../../components/IndexAppearanceModal';
import { IndexPageIcon } from '../../../../components/WikiLayout';
import { hpRangeLabel } from '../../../../lib/enemies';

// ─── Hub card (shown on hub pages instead of content) ─────────────────────────
function HubCard({ href, icon, label, description, available }) {
  return (
    <Link href={href} style={{ textDecoration: 'none' }}>
      <div
        style={{
          background: 'var(--bg-card)',
          border: '1px solid var(--border-card)',
          borderRadius: '12px',
          padding: '32px 24px',
          textAlign: 'center',
          cursor: available ? 'pointer' : 'default',
          transition: 'border-color 0.2s, transform 0.2s, box-shadow 0.2s',
          opacity: available ? 1 : 0.45,
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: '10px',
        }}
        onMouseEnter={e => {
          if (!available) return;
          e.currentTarget.style.borderColor = 'var(--accent)';
          e.currentTarget.style.transform = 'translateY(-3px)';
          e.currentTarget.style.boxShadow = '0 8px 24px rgba(37,99,235,0.15)';
        }}
        onMouseLeave={e => {
          e.currentTarget.style.borderColor = 'var(--border-card)';
          e.currentTarget.style.transform = 'translateY(0)';
          e.currentTarget.style.boxShadow = 'none';
        }}
      >
        <div style={{ fontSize: '44px', lineHeight: 1 }}>{icon}</div>
        <div style={{ color: 'var(--text-1)', fontWeight: '700', fontSize: '17px' }}>{label}</div>
        <div style={{ color: 'var(--text-5)', fontSize: '13px', lineHeight: 1.5 }}>{description}</div>
        {!available && (
          <div style={{
            marginTop: '6px',
            background: 'rgba(59,130,246,0.08)',
            border: '1px solid rgba(59,130,246,0.15)',
            borderRadius: '6px',
            padding: '4px 12px',
            color: 'var(--text-5)',
            fontSize: '11px',
            fontStyle: 'italic',
          }}>
            Próximamente
          </div>
        )}
      </div>
    </Link>
  );
}

// ─── Stories grid for Short Stories sub-page ─────────────────────────────────

function StoriesGrid({ stories, baseHref }) {
  if (!stories || stories.length === 0) {
    return (
      <div style={{
        background: 'var(--bg-card)', border: '1px solid var(--border-card)', borderRadius: '12px',
        padding: '48px 32px', textAlign: 'center',
      }}>
        <div style={{ fontSize: '40px', marginBottom: '14px' }}>✨</div>
        <div style={{ color: 'var(--text-5)', fontSize: '14px', fontStyle: 'italic' }}>
          Aún no hay historias disponibles
        </div>
      </div>
    );
  }

  return (
    <div style={{
      display: 'grid',
      gridTemplateColumns: 'repeat(auto-fill, minmax(140px, 1fr))',
      gap: '10px',
    }}>
      {stories.map(story => (
        <Link
          key={story.key}
          href={`${baseHref}/${encodeURIComponent(story.key)}`}
          style={{ textDecoration: 'none' }}
        >
          <div
            style={{
              background: 'var(--bg-card)',
              border: '1px solid var(--border-card)',
              borderRadius: '8px',
              padding: '14px 12px',
              textAlign: 'center',
              cursor: 'pointer',
              transition: 'border-color 0.15s, background 0.15s',
            }}
            onMouseEnter={e => {
              e.currentTarget.style.borderColor = 'var(--accent-dim)';
              e.currentTarget.style.background = 'var(--bg-hover)';
            }}
            onMouseLeave={e => {
              e.currentTarget.style.borderColor = 'var(--border-card)';
              e.currentTarget.style.background = 'var(--bg-card)';
            }}
          >
            <div style={{ color: 'var(--text-5)', fontSize: '11px', fontWeight: '700', letterSpacing: '0.08em', marginBottom: '4px' }}>
              #{story.key}
            </div>
            <div style={{ color: 'var(--text-2)', fontWeight: '600', fontSize: '13px', lineHeight: 1.3 }}>
              {story.label}
            </div>
          </div>
        </Link>
      ))}
    </div>
  );
}

// ─── Placeholder for sub-pages without content yet ───────────────────────────

function PlaceholderContent({ subpage }) {
  return (
    <div style={{
      background: 'var(--bg-card)',
      border: '1px solid var(--border-card)',
      borderRadius: '12px',
      padding: '64px 32px',
      textAlign: 'center',
      marginTop: '8px',
    }}>
      <div style={{ fontSize: '56px', lineHeight: 1, marginBottom: '20px' }}>{subpage.icon}</div>
      <div style={{ color: 'var(--text-4)', fontSize: '20px', fontWeight: '600', marginBottom: '10px' }}>
        {subpage.label}
      </div>
      <div style={{ color: 'var(--text-6)', fontSize: '14px', maxWidth: '360px', margin: '0 auto', lineHeight: 1.6 }}>
        {subpage.description}
      </div>
      <div style={{
        display: 'inline-block',
        marginTop: '28px',
        background: 'rgba(59,130,246,0.08)',
        border: '1px solid rgba(59,130,246,0.15)',
        borderRadius: '8px',
        padding: '8px 20px',
        color: 'var(--text-5)',
        fontSize: '13px',
        fontStyle: 'italic',
      }}>
        Contenido próximamente disponible
      </div>
    </div>
  );
}

// ─── Página ───────────────────────────────────────────────────────────────────

const badge = (bg, fg, bd) => ({
  background: bg, color: fg, border: `1px solid ${bd}`, borderRadius: '6px',
  fontSize: '11.5px', fontWeight: '600', padding: '3px 10px',
});

// Estrella para añadir o quitar la página de tus favoritos (barra lateral).
function FavoriteButton({ ctx, slug }) {
  const fav = (ctx.me.favorites || []).includes(slug);
  const [busy, setBusy] = useState(false);
  const toggle = async () => {
    setBusy(true);
    try {
      await api(`/api/campaigns/${encodeURIComponent(ctx.campaign.id)}/favorites`, { method: fav ? 'DELETE' : 'POST', body: { slug } });
      await ctx.reload({ pages: false });
    } catch { /* se queda como estaba */ }
    finally { setBusy(false); }
  };
  return (
    <button type="button" onClick={toggle} disabled={busy} title={fav ? 'Quitar de favoritos' : 'Añadir a favoritos'} aria-pressed={fav}
      style={{
        flexShrink: 0, width: '34px', height: '32px', borderRadius: '8px', cursor: 'pointer', fontSize: '16px', lineHeight: 1,
        background: fav ? 'var(--bg-active)' : 'var(--bg-hover)', border: `1px solid ${fav ? 'var(--accent)' : 'var(--border-input)'}`,
        color: fav ? 'var(--accent)' : 'var(--text-5)',
      }}>
      {fav ? '★' : '☆'}
    </button>
  );
}

// Datos de combate de un enemigo (solo el DM).
// «📍 En el mapa»: lugares del mapa del mundo que enlazan a esta página.
function MapPinsButton({ campaignId, slug }) {
  const [pins, setPins] = useState([]);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    let alive = true;
    setPins([]); setOpen(false);
    api(`/api/campaigns/${encodeURIComponent(campaignId)}/world?page=${encodeURIComponent(slug)}`, { redirectOn401: false })
      .then(d => { if (alive) setPins(d.pins || []); }).catch(() => {});
    return () => { alive = false; };
  }, [campaignId, slug]);
  if (!pins.length) return null;
  const href = p => `/c/${encodeURIComponent(campaignId)}/mundo?mapa=${p.mapId}&lugar=${p.id}`;
  const style = {
    flexShrink: 0, padding: '6px 12px', borderRadius: '8px', background: 'var(--bg-hover)', cursor: 'pointer',
    border: '1px solid var(--border-input)', color: 'var(--text-2)', fontSize: '12.5px', fontWeight: 600, textDecoration: 'none',
    fontFamily: 'inherit', display: 'inline-flex', alignItems: 'center', gap: '6px',
  };
  if (pins.length === 1) return <Link href={href(pins[0])} title={`Ver en «${pins[0].mapName}»`} style={style}>📍 En el mapa</Link>;
  return (
    <span style={{ position: 'relative', flexShrink: 0 }}>
      <button type="button" style={style} onClick={() => setOpen(o => !o)}>📍 En el mapa ({pins.length})</button>
      {open && (
        <span style={{
          position: 'absolute', right: 0, top: 'calc(100% + 6px)', zIndex: 50, minWidth: '220px', display: 'flex', flexDirection: 'column',
          background: 'var(--bg-panel)', border: '1px solid var(--border)', borderRadius: '10px', padding: '6px', boxShadow: '0 10px 30px rgba(0,0,0,0.5)',
        }}>
          {pins.map(p => (
            <Link key={p.id} href={href(p)} style={{ padding: '8px 10px', borderRadius: '6px', color: 'var(--text-2)', fontSize: '13px', textDecoration: 'none' }}>
              {p.label} <span style={{ color: 'var(--text-6)' }}>· {p.mapName}</span>
            </Link>
          ))}
        </span>
      )}
    </span>
  );
}

function EnemyCard({ campaignId, page }) {
  const e = page.enemy;
  return (
    <div style={{
      display: 'flex', gap: '14px', alignItems: 'center', flexWrap: 'wrap', marginBottom: '22px', padding: '12px 16px',
      borderRadius: '12px', background: 'rgba(239,68,68,0.07)', border: '1px solid rgba(239,68,68,0.28)',
    }}>
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', minWidth: '64px' }}>
        <span style={{ color: '#fca5a5', fontSize: '10.5px', fontWeight: 700, letterSpacing: '0.08em' }}>PV</span>
        <span style={{ color: 'var(--text-1)', fontSize: '22px', fontWeight: 800, fontVariantNumeric: 'tabular-nums' }}>{hpRangeLabel(e)}</span>
      </div>
      <div style={{ flex: '1 1 220px', color: 'var(--text-3)', fontSize: '13.5px', lineHeight: 1.45 }}>
        {e.notes || <span style={{ color: 'var(--text-6)' }}>Sin notas de combate</span>}
      </div>
      <Link href={`/c/${encodeURIComponent(campaignId)}/combate?anadir=${encodeURIComponent(page.slug)}`} style={{
        padding: '7px 12px', borderRadius: '8px', background: 'var(--accent)', color: 'var(--accent-contrast)',
        fontSize: '12.5px', fontWeight: 700, textDecoration: 'none', flexShrink: 0,
      }}>
        ⚔️ Añadir a un combate
      </Link>
    </div>
  );
}

function WikiPageView({ ctx }) {
  const router = useRouter();
  const { campaign, pages, me, isDM } = ctx;
  const parts = Array.isArray(router.query.slug) ? router.query.slug : [router.query.slug].filter(Boolean);
  const fullSlug = parts.join('/');

  const [state, setState] = useState({ status: 'loading' });
  const [revealing, setRevealing] = useState(false);
  const [styling, setStyling] = useState(false);
  const [revealNote, setRevealNote] = useState(null);

  useEffect(() => {
    if (!fullSlug) return;
    let alive = true;
    const vsp = getVirtualSubpage(campaign.id, fullSlug);
    const target = vsp ? vsp.hubSlug : fullSlug;
    setState({ status: 'loading' });
    api(`/api/campaigns/${encodeURIComponent(campaign.id)}/wiki-page?slug=${encodeURIComponent(target)}`)
      .then(page => { if (alive) setState({ status: 'ready', page, vsp }); })
      .catch(err => { if (alive) setState({ status: 'error', error: err }); });
    return () => { alive = false; };
  }, [campaign.id, fullSlug]);

  if (state.status === 'loading') {
    return <div style={{ padding: '48px', color: 'var(--accent-2)' }}>Cargando…</div>;
  }
  if (state.status === 'error') {
    return (
      <div style={{ padding: '48px 40px' }}>
        <div style={{ fontSize: '36px', marginBottom: '10px' }}>🔍</div>
        <div style={{ color: 'var(--text-1)', fontSize: '18px', fontWeight: 700 }}>
          {state.error.status === 404 ? 'Página no encontrada' : 'No se pudo cargar la página'}
        </div>
        <div style={{ color: 'var(--text-5)', fontSize: '13px', marginTop: '6px' }}>
          {state.error.status === 404 ? 'No existe o no tienes acceso.' : state.error.message}
        </div>
        <Link href={`/c/${encodeURIComponent(campaign.id)}/wiki`} style={{ display: 'inline-block', marginTop: '16px', color: 'var(--accent-2)', fontSize: '14px' }}>
          ← Volver a la wiki
        </Link>
      </div>
    );
  }

  const { page, vsp: virtualSubpage } = state;
  const content = page.content;

  const hubConfig = !virtualSubpage ? getHubConfig(campaign.id, page.slug) : null;
  const isHubPage = !!hubConfig;
  const hubImageUrl = isHubPage ? page.image : null;
  const isPhotoGridPage = !virtualSubpage && !isHubPage && (page.is_index || page.is_subindex);

  const displayTitle = virtualSubpage ? virtualSubpage.subpage.label : page.title;
  const hubHref = slug => wikiHref(campaign.id, slug);
  // ?desde=pagina: al guardar, el editor vuelve atrás en vez de abrir la página encima.
  const editHref = `/c/${encodeURIComponent(campaign.id)}/editar/${encodeWikiSlug(page.slug)}?desde=pagina`;

  return (
    <div style={{ padding: '32px 40px', maxWidth: isPhotoGridPage ? '1200px' : '860px' }}>

      {/* Breadcrumb */}
      <div style={{ marginBottom: '20px', display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
        <button
          onClick={() => {
            // Si se entró directamente (enlace, notificación), no hay «atrás» dentro de la wiki.
            if (canGoBack()) router.back();
            else router.push(`/c/${encodeURIComponent(campaign.id)}/wiki`);
          }}
          style={{ background: 'none', border: 'none', color: 'var(--text-5)', fontSize: '13px', cursor: 'pointer', padding: '0', display: 'flex', alignItems: 'center', gap: '4px' }}
        >
          <svg width="14" height="14" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
            <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
          </svg>
          Volver
        </button>
        {virtualSubpage && (
          <>
            <span style={{ color: 'var(--text-7)', fontSize: '13px' }}>/</span>
            <Link
              href={hubHref(virtualSubpage.hubSlug)}
              style={{ color: 'var(--text-5)', fontSize: '13px', textDecoration: 'none' }}
            >
              {page.title}
            </Link>
          </>
        )}
        <span style={{ color: 'var(--text-7)', fontSize: '13px' }}>/</span>
        <span style={{ color: 'var(--text-6)', fontSize: '13px' }}>{displayTitle}</span>
      </div>

      {/* Conflicto de sincronización (solo DM) */}
      {isDM && page.conflict && (
        <div style={{
          background: 'rgba(245,158,11,0.1)', border: '1px solid rgba(245,158,11,0.35)', borderRadius: '10px',
          padding: '12px 16px', marginBottom: '20px', display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap',
        }}>
          <span style={{ color: '#fbbf24', fontSize: '13px', flex: 1, minWidth: '240px' }}>
            ⚠️ Esta página cambió en Obsidian y también en la web. Se muestra la versión web.
          </span>
          <Link href={editHref} style={{ color: '#fbbf24', fontSize: '13px', fontWeight: 600 }}>Resolver →</Link>
        </div>
      )}

      <article>
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: '10px', marginBottom: '14px', flexWrap: 'wrap' }}>
          <h1 style={{ color: 'var(--text-1)', fontSize: '26px', fontWeight: '700', margin: 0, lineHeight: '1.25', textAlign: 'left', flex: '1 1 220px' }}>
            {displayTitle}
          </h1>
          {!virtualSubpage && (
            <FavoriteButton ctx={ctx} slug={page.slug} />
          )}
          {!virtualSubpage && <MapPinsButton campaignId={campaign.id} slug={page.slug} />}
          {isDM && !virtualSubpage && page.is_index && (
            <button type="button" onClick={() => setStyling(true)} title="Cambiar el icono de esta página índice" style={{
              flexShrink: 0, padding: '6px 12px', borderRadius: '8px', background: 'var(--bg-hover)', cursor: 'pointer',
              border: '1px solid var(--border-input)', color: 'var(--text-2)', fontSize: '12.5px', fontWeight: 600, fontFamily: 'inherit',
              display: 'inline-flex', alignItems: 'center', gap: '6px',
            }}>
              <span style={{ color: 'var(--accent-2)', display: 'flex' }}><IndexPageIcon page={ctx.pages.find(p => p.slug === page.slug) || page} /></span>
              Icono
            </button>
          )}
          {isDM && !virtualSubpage && page.visibility !== 'all' && (
            <button type="button" onClick={() => setRevealing(true)} title="Revelar a los jugadores" style={{
              flexShrink: 0, padding: '6px 12px', borderRadius: '8px', background: 'var(--accent)', cursor: 'pointer',
              border: '1px solid var(--accent)', color: 'var(--accent-contrast, #fff)', fontSize: '12.5px', fontWeight: 700,
            }}>
              👁️ Revelar
            </button>
          )}
          {isDM && !virtualSubpage && (
            <button type="button" title="Enseñar esta página a los jugadores ahora"
              onClick={() => window.dispatchEvent(new CustomEvent('arcanum:show', { detail: { kind: 'page', slug: page.slug, title: page.title } }))}
              style={{
                flexShrink: 0, padding: '6px 12px', borderRadius: '8px', background: 'var(--bg-hover)', cursor: 'pointer',
                border: '1px solid var(--border-input)', color: 'var(--text-2)', fontSize: '12.5px', fontWeight: 600,
              }}>
              📣 Enseñar
            </button>
          )}
          {isDM && (
            <Link href={editHref} title="Editar página" style={{
              flexShrink: 0, padding: '6px 12px', borderRadius: '8px', background: 'var(--bg-hover)',
              border: '1px solid var(--border-input)', color: 'var(--text-2)', fontSize: '12.5px',
              fontWeight: 600, textDecoration: 'none', display: 'flex', alignItems: 'center', gap: '6px',
            }}>
              ✏️ Editar
            </Link>
          )}
        </div>

        {!virtualSubpage && (page.spoilers || page.visibility !== 'all' || page.is_index || (isDM && page.kind === 'enemy')) && (
          <div style={{ display: 'flex', gap: '8px', marginBottom: '24px', flexWrap: 'wrap' }}>
            {page.spoilers && <span style={badge('rgba(245,158,11,0.1)', '#f59e0b', 'rgba(245,158,11,0.25)')}>Contiene spoilers</span>}
            {page.visibility === 'dm' && <span style={badge('rgba(168,85,247,0.12)', '#d8b4fe', 'rgba(168,85,247,0.3)')}>Solo DM</span>}
            {page.visibility === 'players' && (
              <span style={badge('rgba(239,68,68,0.1)', '#f87171', 'rgba(239,68,68,0.25)')}>
                {isDM && page.allowed_users?.length ? `Privado · ${page.allowed_users.join(', ')}` : 'Contenido privado'}
              </span>
            )}
            {isDM && page.kind === 'enemy' && <span style={badge('rgba(239,68,68,0.1)', '#fca5a5', 'rgba(239,68,68,0.3)')}>👹 Enemigo</span>}
            {page.is_index && <span style={badge('rgba(59,130,246,0.1)', 'var(--accent-2)', 'rgba(59,130,246,0.25)')}>Página índice</span>}
          </div>
        )}

        {revealNote && (
          <div style={{ background: 'rgba(34,197,94,0.1)', border: '1px solid rgba(34,197,94,0.3)', borderRadius: '10px', padding: '10px 14px', marginBottom: '18px', color: '#bbf7d0', fontSize: '13px' }}>
            {revealNote}
          </div>
        )}
        <RevealModal
          open={revealing} onClose={() => setRevealing(false)} ctx={ctx} kind="page" target={page.slug} title={page.title}
          visibility={page.visibility} allowedUsers={page.allowed_users || []}
          onDone={res => {
            setState(st => ({ ...st, page: { ...st.page, visibility: res.visibility, allowed_users: res.allowed_users } }));
            setRevealNote(res.notified.length ? `👁️ Revelada. Avisados: ${res.notified.join(', ')}.` : '👁️ Revelada.');
            ctx.reload({ pages: true });
          }}
        />

        {isDM && page.is_index && (
          <IndexAppearanceModal
            open={styling} onClose={() => setStyling(false)} ctx={ctx}
            page={ctx.pages.find(p => p.slug === page.slug) || page}
            onSaved={() => ctx.reload({ pages: true })}
          />
        )}

        {isDM && !virtualSubpage && page.kind === 'enemy' && page.enemy && (
          <EnemyCard campaignId={campaign.id} page={page} />
        )}

        <div style={{ height: '1px', background: 'linear-gradient(90deg, var(--border-card) 0%, transparent 100%)', marginBottom: '28px' }} />

        {isHubPage ? (
          <div>
            {hubImageUrl && (
              <div style={{ marginBottom: '28px' }}>
                <img
                  src={hubImageUrl}
                  alt={page.title}
                  style={{
                    width: '280px', height: '280px', objectFit: 'cover', objectPosition: 'top center',
                    borderRadius: '10px', border: '1px solid var(--border-card)', display: 'block',
                  }}
                />
              </div>
            )}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: '16px' }}>
              {hubConfig.subpages.map(sub => (
                <HubCard
                  key={sub.key}
                  href={hubHref(`${page.slug}/${sub.key}`)}
                  icon={sub.icon}
                  label={sub.label}
                  description={sub.description}
                  available={sub.contentSource !== 'placeholder'}
                />
              ))}
            </div>
          </div>
        ) : virtualSubpage ? (
          virtualSubpage.subpage.contentSource === 'parent' ? (
            <div style={{ color: 'var(--text-3)' }}>
              <WikiContent content={content} pages={pages} campaignId={campaign.id} role={me.role} currentPage={page} />
            </div>
          ) : virtualSubpage.subpage.contentSource === 'stories' ? (
            <StoriesGrid
              stories={virtualSubpage.subpage.stories}
              baseHref={hubHref(`${virtualSubpage.hubSlug}/${virtualSubpage.subpage.key}`)}
            />
          ) : (
            <PlaceholderContent subpage={virtualSubpage.subpage} />
          )
        ) : (
          <div style={{ color: 'var(--text-3)' }}>
            <WikiContent content={content} pages={pages} campaignId={campaign.id} role={me.role} currentPage={page} />
          </div>
        )}
      </article>
    </div>
  );
}

export default function WikiPage() {
  return (
    <CampaignShell>
      {ctx => <WikiPageView ctx={ctx} />}
    </CampaignShell>
  );
}
