import Link from 'next/link';
import { useRouter } from 'next/router';
import { useEffect, useRef, useState } from 'react';
import CampaignShell from '../../../../components/CampaignShell';
import ImagePicker from '../../../../components/ImagePicker';
import SheetView from '../../../../components/sheets/SheetView';
import { Avatar, Button, ErrorText, Input, Loading } from '../../../../components/ui';
import { api } from '../../../../lib/client';
import { campaignBase } from '../../../../lib/wiki';
import { withDefaults } from '../../../../lib/sheetTemplates';

function Sheet({ ctx }) {
  const router = useRouter();
  const id = typeof router.query.id === 'string' ? router.query.id : '';
  const apiBase = `/api/campaigns/${encodeURIComponent(ctx.campaign.id)}`;
  const sheetUrl = `${apiBase}/sheets/${id}`;
  const base = campaignBase(ctx.campaign.id);
  const template = ctx.campaign.sheetTemplate;

  const [sheet, setSheet] = useState(null);
  const [draft, setDraft] = useState(null);          // { character_name, data } en modo edición
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState(null);
  const timers = useRef({});
  const pending = useRef({});

  const load = async () => {
    try {
      const d = await api(sheetUrl);
      const s = { ...d.sheet, data: withDefaults(template, d.sheet.data) };
      setSheet(s);
      return s;
    } catch (err) { setError(err.message); return null; }
  };

  useEffect(() => {
    if (!id) return;
    load().then(s => {
      if (s && router.query.editar === '1') setDraft({ character_name: s.character_name, data: JSON.parse(JSON.stringify(s.data)) });
    });
  }, [id]); // eslint-disable-line react-hooks/exhaustive-deps

  // Al salir con cambios rápidos pendientes, se mandan ya.
  useEffect(() => () => {
    const patch = pending.current;
    if (Object.keys(patch).length) api(sheetUrl, { method: 'PATCH', body: { data: patch } }).catch(() => {});
  }, [sheetUrl]);

  if (error && !sheet) return <div style={{ padding: '48px', color: 'var(--text-4)' }}>{error}</div>;
  if (!sheet) return <Loading />;

  const editMode = Boolean(draft);
  const isOwner = sheet.username === ctx.me.username;
  const myMain = ctx.members.find(m => m.username === ctx.me.username)?.mainCharacter?.id === sheet.id;

  // Campo "rápido" fuera del modo edición: se ve al momento y se guarda con
  // un pequeño retraso (para no mandar una petición por cada pulsación).
  const onQuick = (fieldId, value) => {
    setSheet(s => ({ ...s, data: { ...s.data, [fieldId]: value } }));
    pending.current[fieldId] = value;
    clearTimeout(timers.current.quick);
    timers.current.quick = setTimeout(async () => {
      const patch = pending.current;
      pending.current = {};
      try { await api(sheetUrl, { method: 'PATCH', body: { data: patch } }); }
      catch (err) { setNotice(`No se pudo guardar: ${err.message}`); }
    }, 500);
  };

  const onChange = (fieldId, value) => setDraft(d => ({ ...d, data: { ...d.data, [fieldId]: value } }));

  const startEdit = () => setDraft({ character_name: sheet.character_name, data: JSON.parse(JSON.stringify(sheet.data)) });

  const save = async () => {
    setSaving(true); setError(null);
    const changed = {};
    for (const [k, v] of Object.entries(draft.data)) {
      if (JSON.stringify(v) !== JSON.stringify(sheet.data[k])) changed[k] = v;
    }
    try {
      const body = { data: changed };
      if (draft.character_name !== sheet.character_name) body.character_name = draft.character_name;
      const d = await api(sheetUrl, { method: 'PATCH', body });
      setSheet({ ...d.sheet, data: withDefaults(template, d.sheet.data) });
      setDraft(null);
      if (body.character_name) ctx.reload({ pages: false });
      if (router.query.editar) router.replace(`${base}/fichas/${id}`, undefined, { shallow: true });
    } catch (err) { setError(err.message); }
    finally { setSaving(false); }
  };

  const remove = async () => {
    if (!confirm(`¿Borrar la ficha de ${sheet.character_name}? No se puede deshacer.`)) return;
    try {
      await api(sheetUrl, { method: 'DELETE' });
      ctx.reload({ pages: false });
      router.push(`${base}/fichas`);
    } catch (err) { setError(err.message); }
  };

  const toggleMain = async () => {
    try {
      await api(`${apiBase}/profile`, { method: 'PUT', body: { mainSheetId: myMain ? null : sheet.id } });
      await ctx.reload({ pages: false });
    } catch (err) { setError(err.message); }
  };

  return (
    <div style={{ padding: '28px 32px 60px', maxWidth: '1200px' }}>
      <Link href={`${base}/fichas`} style={{ color: 'var(--text-5)', fontSize: '13px', textDecoration: 'none' }}>← Fichas</Link>

      <div style={{ display: 'flex', alignItems: 'center', gap: '20px', margin: '16px 0 24px', flexWrap: 'wrap' }}>
        {editMode ? (
          <ImagePicker url={sheet.imageUrl} name={sheet.character_name} uploadUrl={`${sheetUrl}/image`} onDone={async () => { await load(); ctx.reload({ pages: false }); }} size={110} square label="Cambiar foto" />
        ) : (
          <Avatar name={sheet.character_name} url={sheet.imageUrl} size={110} square ring />
        )}
        <div style={{ flex: 1, minWidth: '220px' }}>
          {editMode ? (
            <Input value={draft.character_name} onChange={e => setDraft(d => ({ ...d, character_name: e.target.value }))} maxLength={80}
              style={{ fontSize: '24px', fontWeight: 700, maxWidth: '460px' }} />
          ) : (
            <h1 style={{ color: 'var(--text-1)', fontSize: '32px', fontWeight: 700, margin: 0 }}>{sheet.character_name}</h1>
          )}
          <div style={{ color: 'var(--text-5)', fontSize: '13px', marginTop: '6px', display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap' }}>
            {!isOwner && <span>Ficha de <strong style={{ color: 'var(--text-3)' }}>{sheet.username}</strong></span>}
            {myMain && <span>⭐ Tu personaje principal</span>}
          </div>
        </div>
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          {editMode ? (
            <>
              <Button variant="primary" onClick={save} disabled={saving || !draft.character_name.trim()}>{saving ? 'Guardando…' : '💾 Guardar'}</Button>
              <Button variant="ghost" onClick={() => setDraft(null)} disabled={saving}>Cancelar</Button>
            </>
          ) : (
            <>
              <Button variant="primary" onClick={startEdit}>✏️ Editar</Button>
              {isOwner && <Button onClick={toggleMain}>{myMain ? 'Quitar como principal' : '⭐ Hacer principal'}</Button>}
              <Button variant="danger" onClick={remove}>Borrar</Button>
            </>
          )}
        </div>
      </div>

      {!editMode && (
        <div style={{ color: 'var(--text-6)', fontSize: '12px', margin: '-12px 0 16px' }}>
          Los campos como la vida o la cordura se cambian aquí mismo y se guardan solos. Para lo demás, pulsa Editar.
        </div>
      )}
      {notice && <div style={{ color: '#fca5a5', fontSize: '13px', marginBottom: '12px' }}>{notice}</div>}
      <ErrorText>{error}</ErrorText>

      <SheetView
        template={template}
        data={editMode ? draft.data : sheet.data}
        editMode={editMode}
        canEditSheet
        isDM={ctx.isDM}
        onChange={onChange}
        onQuick={onQuick}
      />

      {editMode && (
        <div style={{ position: 'sticky', bottom: '16px', marginTop: '20px', display: 'flex', justifyContent: 'flex-end', gap: '8px', padding: '10px 12px', borderRadius: '14px', background: 'linear-gradient(var(--bg-panel), var(--bg-panel)), var(--body-gradient), #08070c', border: '1px solid var(--border)', boxShadow: '0 8px 30px rgba(0,0,0,0.45)', zIndex: 20, flexWrap: 'wrap' }}>
          <Button variant="ghost" onClick={() => setDraft(null)} disabled={saving} style={{ background: 'var(--bg-panel)' }}>Cancelar</Button>
          <Button variant="primary" onClick={save} disabled={saving || !draft.character_name.trim()}>{saving ? 'Guardando…' : '💾 Guardar cambios'}</Button>
        </div>
      )}
    </div>
  );
}

export default function SheetPage() {
  return <CampaignShell>{ctx => <Sheet ctx={ctx} />}</CampaignShell>;
}
