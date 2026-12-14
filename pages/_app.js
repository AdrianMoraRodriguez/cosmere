import Head from 'next/head';
import { useRouter } from 'next/router';
import { useEffect } from 'react';
import '../styles/globals.css';
import { applyAppTheme } from '../hooks/useTheme';
import { initNavStack } from '../lib/navStack';

export default function App({ Component, pageProps }) {
  const router = useRouter();
  const inCampaign = router.pathname.startsWith('/c/');
  // Historial propio (para que «Volver» no saque de la app).
  if (typeof window !== 'undefined') initNavStack(router);

  // Dentro de una campaña el tema lo pone la propia campaña (WikiLayout);
  // en el resto de pantallas, Arcanum.
  useEffect(() => {
    if (!inCampaign) applyAppTheme();
  }, [inCampaign]);

  // Service worker: instalar como app y recibir notificaciones.
  useEffect(() => {
    if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
  }, []);

  return (
    <>
      <Head>
        <title>Arcanum</title>
        <meta name="viewport" content="width=device-width, initial-scale=1" />
      </Head>
      <Component {...pageProps} />
    </>
  );
}
