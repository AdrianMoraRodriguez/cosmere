import { useEffect } from 'react';
import { useRouter } from 'next/router';
import { Loading } from '../../../components/ui';

export default function CampaignIndex() {
  const router = useRouter();
  useEffect(() => {
    if (router.isReady) router.replace(`/c/${encodeURIComponent(router.query.campaign)}/wiki`);
  }, [router]);
  return <Loading />;
}
