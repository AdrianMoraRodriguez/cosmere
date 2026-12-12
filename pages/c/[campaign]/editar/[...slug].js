import { useRouter } from 'next/router';
import CampaignShell from '../../../../components/CampaignShell';
import PageEditor from '../../../../components/editor/PageEditor';

export default function EditPage() {
  const router = useRouter();
  const parts = Array.isArray(router.query.slug) ? router.query.slug : [router.query.slug].filter(Boolean);
  const slug = parts.join('/');
  return (
    <CampaignShell requireDM>
      {ctx => (slug ? <PageEditor key={slug} ctx={ctx} mode="edit" slug={slug} /> : null)}
    </CampaignShell>
  );
}
