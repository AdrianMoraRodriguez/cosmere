import dynamic from 'next/dynamic';
import { useRouter } from 'next/router';
import { useEffect, useMemo, useState } from 'react';
import CampaignShell from '../../../components/CampaignShell';
import { IndexPageIcon, isMainIndexPage } from '../../../components/WikiLayout';
import { Input, Loading } from '../../../components/ui';
import { api } from '../../../lib/client';
import { wikiHref } from '../../../lib/wiki';

// Un color por sección (página índice), en el mismo orden que el menú.
const PALETTE = ['#e0b45a', '#7c9cff', '#5ad1a4', '#ff7a9a', '#b48cff', '#f2994a', '#4fc3f7', '#c0d860', '#ff8a65', '#9fa8da', '#f472b6', '#2dd4bf', '#a3e635', '#fb7185'];

const WikiGraph = dynamic(() => import('../../../components/WikiGraph'), { ssr: false, loading: () => <Loading /> });

function Graph({ ctx }) {
  const router = useRouter();
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [search, setSearch] = useState('');
  const [labels, setLabels] = useState(true);
  const [height, setHeight] = useState(640);

  useEffect(() => {
    api(`/api/campaigns/${encodeURIComponent(ctx.campaign.id)}/graph`).then(setData).catch(err => setError(err.message));
  }, [ctx.campaign.id]);
  useEffect(() => {
    const fit = () => setHeight(Math.max(420, window.innerHeight - 210));
    fit(); window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, []);

  const groups = useMemo(() => {
    const indexes = ctx.pages.filter(p => p.is_index);
    const ordered = [...indexes.filter(isMainIndexPage), ...indexes.filter(p => !isMainIndexPage(p))];
    return ordered.map((p, i) => ({
      id: p.slug, title: p.title, color: PALETTE[i % PALETTE.length], icon: <IndexPageIcon page={p} />,
    }));
  }, [ctx.pages]);

  if (error) return <div style={{ padding: '48px', color: 'var(--text-4)' }}>{error}</div>;
  if (!data) return <Loading />;

  return (
    <div style={{ padding: '24px 28px' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '14px', flexWrap: 'wrap', marginBottom: '14px' }}>
        <div style={{ flex: 1, minWidth: '200px' }}>
          <h1 style={{ color: 'var(--text-1)', fontSize: '24px', fontWeight: 700, margin: 0 }}>Grafo</h1>
          <p style={{ color: 'var(--text-5)', fontSize: '13px', margin: '4px 0 0' }}>
            {data.nodes.length} páginas y {data.edges.length} enlaces. Arrastra para moverte, rueda para acercar, pulsa un punto para abrir la página.
            {' '}Cada color es una sección (página índice); pulsa en la leyenda para ocultarla o haz doble clic para ver solo esa.
            {ctx.isDM && ' Los puntos con borde morado son páginas ocultas.'}
          </p>
        </div>
        <Input value={search} onChange={e => setSearch(e.target.value)} placeholder="Resaltar páginas…" style={{ width: '220px', padding: '7px 10px', fontSize: '13px' }} />
        <label style={{ display: 'flex', alignItems: 'center', gap: '6px', color: 'var(--text-4)', fontSize: '13px', cursor: 'pointer' }}>
          <input type="checkbox" checked={labels} onChange={e => setLabels(e.target.checked)} style={{ accentColor: 'var(--accent)' }} /> Nombres
        </label>
      </div>
      <WikiGraph nodes={data.nodes} edges={data.edges} groups={groups} search={search} showLabels={labels} height={height}
        onOpen={slug => router.push(wikiHref(ctx.campaign.id, slug))} />
    </div>
  );
}

export default function GraphPage() {
  return <CampaignShell>{ctx => <Graph ctx={ctx} />}</CampaignShell>;
}
