// Envoltorio de todas las páginas de una campaña (/c/[campaign]/…):
// carga la campaña, comprueba el acceso, pinta el layout y añade los botones
// flotantes de notas y mensajes.

import Link from 'next/link';
import { useRouter } from 'next/router';
import { createContext, useContext, useEffect, useState } from 'react';
import WikiLayout from './WikiLayout';
import NotesButton from './NotesButton';
import NotesPanel from './NotesPanel';
import MessageButton from './MessageButton';
import Messenger from './Messenger';
import { Loading, Screen } from './ui';
import { useCampaign } from '../hooks/useCampaign';
import { api } from '../lib/client';

const CampaignContext = createContext(null);

export function useCampaignContext() {
  return useContext(CampaignContext);
}

function FloatingTools({ ctx }) {
  const [notesOpen, setNotesOpen] = useState(false);
  const [messagesOpen, setMessagesOpen] = useState(false);
  const [unread, setUnread] = useState(0);
  const campaignId = ctx.campaign.id;

  useEffect(() => {
    let alive = true;
    const poll = () => api(`/api/campaigns/${encodeURIComponent(campaignId)}/messages`, { redirectOn401: false })
      .then(d => { if (alive) setUnread(d.unread); })
      .catch(() => {});
    poll();
    const t = setInterval(poll, 60000);
    return () => { alive = false; clearInterval(t); };
  }, [campaignId]);

  return (
    <>
      <NotesButton onClick={() => setNotesOpen(true)} />
      <MessageButton onClick={() => setMessagesOpen(true)} unreadCount={unread} isDM={ctx.isDM} />
      <NotesPanel campaignId={campaignId} isOpen={notesOpen} onClose={() => setNotesOpen(false)} />
      <Messenger
        campaignId={campaignId}
        me={ctx.me}
        members={ctx.members}
        isOpen={messagesOpen}
        onClose={() => setMessagesOpen(false)}
        onUnreadChange={setUnread}
      />
    </>
  );
}

// children puede ser un nodo o una función (ctx) => nodo.
// requireDM: la página es solo para el DM (editor, nueva página).
export default function CampaignShell({ children, requireDM = false, searchTerm, onSearch }) {
  const router = useRouter();
  const campaignId = router.isReady && typeof router.query.campaign === 'string' ? router.query.campaign : null;
  const ctx = useCampaign(campaignId);

  if (!campaignId || ctx.status === 'loading') return <Loading />;

  if (ctx.status === 'error') {
    const notFound = ctx.error?.status === 404;
    return (
      <Screen>
        <div style={{ fontSize: '40px' }}>{notFound ? '🔒' : '⚠️'}</div>
        <div style={{ color: 'var(--text-1)', fontSize: '18px', fontWeight: 700 }}>
          {notFound ? 'No tienes acceso a esta campaña' : 'No se pudo cargar la campaña'}
        </div>
        {!notFound && <div style={{ color: 'var(--text-5)', fontSize: '13px' }}>{ctx.error?.message}</div>}
        <Link href="/campaigns" style={{ color: 'var(--accent-2)', fontSize: '14px' }}>Ir a mis campañas</Link>
      </Screen>
    );
  }

  return (
    <CampaignContext.Provider value={ctx}>
      <WikiLayout campaign={ctx.campaign} me={ctx.me} pages={ctx.pages} searchTerm={searchTerm} onSearch={onSearch}>
        {requireDM && !ctx.isDM ? (
          <div style={{ padding: '48px', textAlign: 'center', color: 'var(--text-4)' }}>
            Solo el DM de la campaña puede ver esta página.
          </div>
        ) : typeof children === 'function' ? children(ctx) : children}
      </WikiLayout>
      <FloatingTools ctx={ctx} />
    </CampaignContext.Provider>
  );
}
