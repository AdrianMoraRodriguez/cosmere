import Link from 'next/link';
import CampaignShell from '../../../components/CampaignShell';
import { Avatar, RoleBadge } from '../../../components/ui';
import { campaignBase } from '../../../lib/wiki';

// Tarjeta de un participante: arriba su personaje (el principal, o el del
// DM) con su imagen; abajo, quién lo juega.
function ParticipantCard({ member, isMe, href }) {
  const character = member.role === 'dm' ? member.persona : member.mainCharacter;
  return (
    <Link href={href} style={{
      display: 'flex', flexDirection: 'column', textDecoration: 'none', overflow: 'hidden', borderRadius: '14px', minWidth: 0,
      background: 'var(--bg-card)', border: `1px solid ${isMe ? 'var(--accent)' : 'var(--border-card)'}`,
      transition: 'transform 0.15s, border-color 0.15s',
    }}
      onMouseEnter={e => { e.currentTarget.style.transform = 'translateY(-3px)'; e.currentTarget.style.borderColor = 'var(--accent-dim)'; }}
      onMouseLeave={e => { e.currentTarget.style.transform = 'none'; e.currentTarget.style.borderColor = isMe ? 'var(--accent)' : 'var(--border-card)'; }}
    >
      <div style={{ aspectRatio: '4 / 3', position: 'relative', background: 'linear-gradient(135deg, var(--bg-hover), var(--bg-card))', flexShrink: 0 }}>
        {character?.imageUrl ? (
          <img src={character.imageUrl} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
        ) : (
          <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            {character
              ? <span style={{ fontSize: '54px' }}>{member.role === 'dm' ? '👑' : '👤'}</span>
              : <Avatar name={member.username} url={member.avatarUrl} size={96} ring />}
          </div>
        )}
      </div>
      <div style={{ padding: '14px 16px 16px', display: 'flex', flexDirection: 'column', gap: '10px', flex: 1 }}>
        <div style={{
          color: character ? 'var(--text-1)' : 'var(--text-5)', fontFamily: character ? 'var(--font-display)' : 'inherit',
          fontStyle: character ? 'normal' : 'italic', fontSize: character ? '19px' : '14px', fontWeight: character ? 700 : 400,
          lineHeight: 1.25, overflowWrap: 'anywhere',
        }}>
          {character ? character.name : 'Sin personaje'}
        </div>
        <div style={{ marginTop: 'auto', display: 'flex', alignItems: 'center', gap: '6px 8px', minWidth: 0, flexWrap: 'wrap' }}>
          <Avatar name={member.username} url={member.avatarUrl} size={26} />
          <span style={{ color: 'var(--text-3)', fontSize: '13.5px', fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', flex: '1 1 60px', minWidth: 0 }}>
            {member.username}
          </span>
          <RoleBadge role={member.role} />
        </div>
      </div>
    </Link>
  );
}

function Participants({ ctx }) {
  const base = campaignBase(ctx.campaign.id);
  const members = [...ctx.members].sort((a, b) => (a.role === b.role ? 0 : a.role === 'dm' ? -1 : 1));
  return (
    <div style={{ padding: '32px 36px', maxWidth: '1200px' }}>
      <h1 style={{ color: 'var(--text-1)', fontSize: '26px', fontWeight: 700, margin: '0 0 6px' }}>Participantes</h1>
      <p style={{ color: 'var(--text-5)', fontSize: '14px', margin: '0 0 24px' }}>
        Quién juega en {ctx.campaign.name} y con qué personaje.{' '}
        <Link href={`${base}/perfil/${encodeURIComponent(ctx.me.username)}`} style={{ color: 'var(--accent-2)' }}>Editar mi perfil</Link>
      </p>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(220px, calc(50% - 6px)), 1fr))', gap: 'clamp(10px, 3vw, 18px)', alignItems: 'stretch' }}>
        {members.map(m => (
          <ParticipantCard key={m.username} member={m} isMe={m.username === ctx.me.username}
            href={`${base}/perfil/${encodeURIComponent(m.username)}`} />
        ))}
      </div>
    </div>
  );
}

export default function ParticipantsPage() {
  return <CampaignShell>{ctx => <Participants ctx={ctx} />}</CampaignShell>;
}
