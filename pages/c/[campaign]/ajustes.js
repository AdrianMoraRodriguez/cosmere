import { useRouter } from 'next/router';
import { useEffect, useRef, useState } from 'react';
import CampaignShell from '../../../components/CampaignShell';
import {
  Badge, Button, Card, ErrorText, Input, Label, Modal, RoleBadge, Select, copyToClipboard,
} from '../../../components/ui';
import { api } from '../../../lib/client';
import { forgetCampaign } from '../../../hooks/useCampaign';
import ThemeEditor from '../../../components/ThemeEditor';
import TemplateEditor from '../../../components/sheets/TemplateEditor';
import BackupCard from '../../../components/BackupCard';

const sectionTitle = { color: 'var(--text-1)', fontSize: '16px', fontWeight: 700, margin: '0 0 14px' };

function GeneralSection({ ctx }) {
  const { campaign } = ctx;
  const base = `/api/campaigns/${encodeURIComponent(campaign.id)}`;
  const [name, setName] = useState(campaign.name);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [saved, setSaved] = useState(false);
  const fileRef = useRef(null);

  const rename = async e => {
    e.preventDefault();
    setBusy(true); setError(null); setSaved(false);
    try {
      await api(base, { method: 'PATCH', body: { name } });
      await ctx.reload({ pages: false });
      setSaved(true);
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  };

  const uploadIcon = async e => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setBusy(true); setError(null);
    try {
      await api(`${base}/icon`, { method: 'POST', file });
      await ctx.reload({ pages: false });
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  };

  return (
    <Card>
      <h2 style={sectionTitle}>General</h2>
      <div style={{ display: 'flex', gap: '20px', alignItems: 'flex-start', flexWrap: 'wrap' }}>
        <div style={{ textAlign: 'center' }}>
          <div style={{
            width: '84px', height: '84px', borderRadius: '14px', overflow: 'hidden', background: 'var(--bg-hover)',
            border: '1px solid var(--border)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '36px',
          }}>
            {campaign.icon ? <img src={campaign.icon} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : '🎲'}
          </div>
          <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp,image/gif,image/svg+xml" hidden onChange={uploadIcon} />
          <Button size="sm" style={{ marginTop: '8px' }} onClick={() => fileRef.current?.click()} disabled={busy}>Cambiar icono</Button>
        </div>
        <form onSubmit={rename} style={{ flex: 1, minWidth: '240px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
          <div>
            <Label>Nombre de la campaña</Label>
            <Input value={name} onChange={e => { setName(e.target.value); setSaved(false); }} maxLength={80} />
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <Button type="submit" variant="primary" disabled={busy || !name.trim() || name.trim() === campaign.name}>Guardar</Button>
            {saved && <span style={{ color: '#86efac', fontSize: '13px' }}>✓ Guardado</span>}
          </div>
          <div style={{ color: 'var(--text-6)', fontSize: '12px' }}>Identificador: <code>{campaign.id}</code> (no cambia)</div>
        </form>
      </div>
      <div style={{ marginTop: '12px' }}><ErrorText>{error}</ErrorText></div>
    </Card>
  );
}

function MembersSection({ ctx }) {
  const router = useRouter();
  const { campaign, members, me, isDM } = ctx;
  const base = `/api/campaigns/${encodeURIComponent(campaign.id)}/members`;
  const [newUser, setNewUser] = useState('');
  const [newRole, setNewRole] = useState('player');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  const run = async fn => {
    setBusy(true); setError(null);
    try { await fn(); await ctx.reload({ pages: false }); }
    catch (err) { setError(err.message); }
    finally { setBusy(false); }
  };

  const add = e => {
    e.preventDefault();
    run(async () => {
      await api(base, { method: 'POST', body: { username: newUser.trim(), role: newRole } });
      setNewUser('');
    });
  };

  const changeRole = (username, role) => run(() => api(base, { method: 'PATCH', body: { username, role } }));

  const remove = username => {
    if (!confirm(`¿Quitar a ${username} de la campaña?`)) return;
    run(() => api(`${base}?username=${encodeURIComponent(username)}`, { method: 'DELETE' }));
  };

  const leave = async () => {
    if (!confirm(`¿Salir de ${campaign.name}? Necesitarás una invitación nueva para volver.`)) return;
    setBusy(true); setError(null);
    try {
      await api(base, { method: 'DELETE' });
      forgetCampaign(campaign.id);
      router.push('/campaigns');
    } catch (err) { setError(err.message); setBusy(false); }
  };

  return (
    <Card>
      <h2 style={sectionTitle}>Miembros <span style={{ color: 'var(--text-6)', fontWeight: 400, fontSize: '13px' }}>({members.length})</span></h2>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
        {members.map(m => (
          <div key={m.username} style={{
            display: 'flex', alignItems: 'center', gap: '10px', padding: '8px 10px', borderRadius: '8px',
            background: m.username === me.username ? 'var(--bg-hover)' : 'transparent',
          }}>
            <span style={{ color: 'var(--text-2)', fontSize: '14px', fontWeight: 500, flex: 1 }}>
              {m.username}{m.username === me.username && <span style={{ color: 'var(--text-6)', fontWeight: 400 }}> (tú)</span>}
              {m.username === campaign.createdBy && <span style={{ color: 'var(--text-6)', fontWeight: 400, fontSize: '12px' }}> · creador</span>}
            </span>
            {isDM ? (
              <Select value={m.role} onChange={e => changeRole(m.username, e.target.value)} disabled={busy}
                style={{ width: '130px', padding: '5px 8px', fontSize: '13px' }}>
                <option value="player">Jugador</option>
                <option value="dm">👑 DM</option>
              </Select>
            ) : <RoleBadge role={m.role} />}
            {isDM && m.username !== me.username && (
              <Button size="sm" variant="danger" onClick={() => remove(m.username)} disabled={busy}>Quitar</Button>
            )}
          </div>
        ))}
      </div>

      {isDM && (
        <form onSubmit={add} style={{ display: 'flex', gap: '8px', marginTop: '16px', flexWrap: 'wrap', alignItems: 'flex-end' }}>
          <div style={{ flex: 1, minWidth: '180px' }}>
            <Label hint="tiene que tener ya una cuenta">Añadir por nombre de usuario</Label>
            <Input value={newUser} onChange={e => setNewUser(e.target.value)} placeholder="Usuario" />
          </div>
          <Select value={newRole} onChange={e => setNewRole(e.target.value)} style={{ width: '130px' }}>
            <option value="player">Jugador</option>
            <option value="dm">👑 DM</option>
          </Select>
          <Button type="submit" variant="primary" disabled={busy || !newUser.trim()}>Añadir</Button>
        </form>
      )}

      <div style={{ marginTop: '12px' }}><ErrorText>{error}</ErrorText></div>

      <div style={{ marginTop: '18px', paddingTop: '14px', borderTop: '1px solid var(--border)' }}>
        <Button variant="danger" size="sm" onClick={leave} disabled={busy}>Salir de la campaña</Button>
      </div>
    </Card>
  );
}

function InvitesSection({ ctx }) {
  const { campaign } = ctx;
  const base = `/api/campaigns/${encodeURIComponent(campaign.id)}/invites`;
  const [invites, setInvites] = useState(null);
  const [role, setRole] = useState('player');
  const [maxUses, setMaxUses] = useState('');
  const [days, setDays] = useState('7');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [copied, setCopied] = useState(null);

  const load = () => api(base).then(d => setInvites(d.invites)).catch(err => setError(err.message));
  useEffect(() => { load(); }, [campaign.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const linkFor = code => `${window.location.origin}/unirse/${code}`;

  const create = async e => {
    e.preventDefault();
    setBusy(true); setError(null);
    try {
      const { invite } = await api(base, { method: 'POST', body: { role, maxUses, expiresInDays: days } });
      await load();
      await copyToClipboard(linkFor(invite.code));
      setCopied(invite.code);
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  };

  const revoke = async code => {
    if (!confirm('¿Anular esta invitación? El enlace dejará de funcionar.')) return;
    try { await api(`${base}?code=${encodeURIComponent(code)}`, { method: 'DELETE' }); load(); }
    catch (err) { setError(err.message); }
  };

  const status = inv => {
    if (inv.expires_at && new Date(inv.expires_at) < new Date()) return <Badge tone="danger">Caducada</Badge>;
    if (inv.max_uses !== null && inv.uses >= inv.max_uses) return <Badge tone="danger">Agotada</Badge>;
    return <Badge tone="ok">Activa</Badge>;
  };

  return (
    <Card>
      <h2 style={sectionTitle}>Invitaciones</h2>
      <p style={{ color: 'var(--text-4)', fontSize: '13px', margin: '-6px 0 16px', lineHeight: 1.5 }}>
        Comparte el enlace: quien no tenga cuenta podrá crearse una al abrirlo.
      </p>
      <form onSubmit={create} style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'flex-end' }}>
        <div>
          <Label>Entra como</Label>
          <Select value={role} onChange={e => setRole(e.target.value)} style={{ width: '130px' }}>
            <option value="player">Jugador</option>
            <option value="dm">👑 DM</option>
          </Select>
        </div>
        <div>
          <Label hint="vacío = sin límite">Usos</Label>
          <Input type="number" min="1" value={maxUses} onChange={e => setMaxUses(e.target.value)} style={{ width: '110px' }} placeholder="∞" />
        </div>
        <div>
          <Label hint="vacío = no caduca">Caduca en (días)</Label>
          <Input type="number" min="1" max="365" value={days} onChange={e => setDays(e.target.value)} style={{ width: '130px' }} placeholder="nunca" />
        </div>
        <Button type="submit" variant="primary" disabled={busy}>Crear y copiar enlace</Button>
      </form>
      <div style={{ marginTop: '12px' }}><ErrorText>{error}</ErrorText></div>

      {invites && invites.length > 0 && (
        <div style={{ marginTop: '18px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
          {invites.map(inv => (
            <div key={inv.code} style={{
              display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap', padding: '10px 12px',
              background: 'var(--bg-input)', border: '1px solid var(--border)', borderRadius: '8px',
            }}>
              <code style={{ color: 'var(--text-1)', fontSize: '13px' }}>{inv.code}</code>
              {status(inv)}
              <RoleBadge role={inv.role} />
              <span style={{ color: 'var(--text-5)', fontSize: '12px', flex: 1 }}>
                {inv.uses}{inv.max_uses !== null ? `/${inv.max_uses}` : ''} usos
                {inv.expires_at ? ` · caduca el ${new Date(inv.expires_at).toLocaleDateString('es-ES')}` : ' · sin caducidad'}
              </span>
              <Button size="sm" onClick={() => copyToClipboard(linkFor(inv.code)).then(() => setCopied(inv.code))}>
                {copied === inv.code ? '✓ Copiado' : 'Copiar enlace'}
              </Button>
              <Button size="sm" variant="ghost" onClick={() => revoke(inv.code)}>Anular</Button>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}

function DangerSection({ ctx }) {
  const router = useRouter();
  const { campaign } = ctx;
  const [open, setOpen] = useState(false);
  const [confirmName, setConfirmName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  const destroy = async e => {
    e.preventDefault();
    setBusy(true); setError(null);
    try {
      await api(`/api/campaigns/${encodeURIComponent(campaign.id)}`, { method: 'DELETE', body: { confirmName } });
      forgetCampaign(campaign.id);
      router.push('/campaigns');
    } catch (err) { setError(err.message); setBusy(false); }
  };

  return (
    <Card style={{ borderColor: 'rgba(239,68,68,0.3)' }}>
      <h2 style={{ ...sectionTitle, color: '#fca5a5' }}>Zona peligrosa</h2>
      <p style={{ color: 'var(--text-4)', fontSize: '13px', margin: '0 0 14px', lineHeight: 1.5 }}>
        Eliminar la campaña borra para siempre sus páginas, imágenes, fichas, mensajes y notas.
      </p>
      <Button variant="danger" onClick={() => { setOpen(true); setConfirmName(''); setError(null); }}>Eliminar campaña</Button>
      <Modal open={open} onClose={() => setOpen(false)} title="Eliminar campaña">
        <form onSubmit={destroy} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          <p style={{ color: 'var(--text-3)', fontSize: '13.5px', margin: 0, lineHeight: 1.5 }}>
            Esto no se puede deshacer. Escribe <strong style={{ color: 'var(--text-1)' }}>{campaign.name}</strong> para confirmar.
          </p>
          <Input value={confirmName} onChange={e => setConfirmName(e.target.value)} autoFocus />
          <ErrorText>{error}</ErrorText>
          <div style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end' }}>
            <Button type="button" onClick={() => setOpen(false)}>Cancelar</Button>
            <Button type="submit" variant="danger" disabled={busy || confirmName !== campaign.name}>Eliminar para siempre</Button>
          </div>
        </form>
      </Modal>
    </Card>
  );
}

function Settings({ ctx }) {
  const router = useRouter();
  const isNew = router.query.nueva === '1';
  return (
    <div style={{ padding: '32px 36px', maxWidth: '980px', display: 'flex', flexDirection: 'column', gap: '18px' }}>
      <h1 style={{ color: 'var(--text-1)', fontSize: '24px', fontWeight: 700, margin: 0 }}>
        {ctx.isDM ? 'Ajustes de la campaña' : 'Ajustes'}
      </h1>
      {isNew && ctx.isDM && (
        <div style={{
          background: 'rgba(34,197,94,0.1)', border: '1px solid rgba(34,197,94,0.3)', borderRadius: '10px',
          padding: '14px 16px', color: '#bbf7d0', fontSize: '13.5px', lineHeight: 1.55,
        }}>
          🎉 Campaña creada. Sube un icono, invita a tus jugadores y crea la primera página con <strong>＋ Página</strong>.
        </div>
      )}
      {ctx.isDM && <GeneralSection ctx={ctx} />}
      {ctx.isDM && <ThemeEditor ctx={ctx} />}
      {ctx.isDM && <TemplateEditor ctx={ctx} />}
      <MembersSection ctx={ctx} />
      {ctx.isDM && <InvitesSection ctx={ctx} />}
      {ctx.isDM && <BackupCard ctx={ctx} />}
      {ctx.isDM && <DangerSection ctx={ctx} />}
    </div>
  );
}

export default function SettingsPage() {
  return (
    <CampaignShell>
      {ctx => <Settings ctx={ctx} />}
    </CampaignShell>
  );
}
