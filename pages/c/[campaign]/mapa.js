// El mapa ahora vive dentro de «Combate». Esta dirección se mantiene para los
// avisos y enlaces antiguos.

import { useRouter } from 'next/router';
import { useEffect } from 'react';
import { Loading } from '../../../components/ui';

export default function MapRedirect() {
  const router = useRouter();
  useEffect(() => {
    if (!router.isReady) return;
    router.replace(`/c/${encodeURIComponent(router.query.campaign)}/combate`);
  }, [router.isReady]); // eslint-disable-line react-hooks/exhaustive-deps
  return <Loading />;
}
