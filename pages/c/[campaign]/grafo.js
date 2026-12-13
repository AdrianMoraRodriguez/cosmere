import dynamic from 'next/dynamic';
import { useRouter } from 'next/router';
import { useEffect, useState } from 'react';
import CampaignShell from '../../../components/CampaignShell';
import { Input, Loading } from '../../../components/ui';
import { api } from '../../../lib/client';
import { wikiHref } from '../../../lib/wiki';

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

  if (error) return <div style={{ padding: '48px', color: 'var(--text-4)' }}>{error}</div>;
  if (!data) return <Loading />;

  return (
    <div style={{ padding: '24px 28px' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '14px', flexWrap: 'wrap', marginBottom: '14px' }}>
        <div style={{ flex: 1, minWidth: '200px' }}>
          <h1 style={{ color: 'var(--text-1)', fontSize: '24px', fontWeight: 700, margin: 0 }}>Grafo</h1>
          <p style={{ color: 'var(--text-5)', fontSize: '13px', margin: '4px 0 0' }}>
            {data.nodes.length} páginas y {data.edges.length} enlaces. Arrastra para moverte, rueda para acercar, pulsa un punto para abrir la página.
            {ctx.isDM && ' Los puntos con borde morado son páginas ocultas.'}
          </p>
        </div>
        <Input value={search} onChange={e => setSearch(e.target.value)} placeholder="Resaltar páginas…" style={{ width: '220px', padding: '7px 10px', fontSize: '13px' }} />
        <label style={{ display: 'flex', alignItems: 'center', gap: '6px', color: 'var(--text-4)', fontSize: '13px', cursor: 'pointer' }}>
          <input type="checkbox" checked={labels} onChange={e => setLabels(e.target.checked)} style={{ accentColor: 'var(--accent)' }} /> Nombres
        </label>
      </div>
      <WikiGraph nodes={data.nodes} edges={data.edges} search={search} showLabels={labels} height={height}
        onOpen={slug => router.push(wikiHref(ctx.campaign.id, slug))} />
    </div>
  );
}

export default function GraphPage() {
  return <CampaignShell>{ctx => <Graph ctx={ctx} />}</CampaignShell>;
}
