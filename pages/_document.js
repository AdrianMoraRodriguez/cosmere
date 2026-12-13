import { Html, Head, Main, NextScript } from 'next/document';

export default function Document() {
  return (
    <Html lang="es">
      <Head>
        <link rel="icon" href="/favicon.svg" type="image/svg+xml" />
        <link rel="manifest" href="/manifest.webmanifest" />
        <link rel="apple-touch-icon" href="/icons/apple-touch-icon.png" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
        <meta name="apple-mobile-web-app-title" content="Arcanum" />
        <meta name="theme-color" content="#07060b" />
        <meta name="description" content="Arcanum: el grimorio de tus campañas de rol." />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Cinzel:wght@500;600;700&family=Cormorant+Garamond:ital,wght@0,500;1,500&family=Noto+Sans+Runic&family=MedievalSharp&family=Pirata+One&family=Special+Elite&family=Orbitron:wght@600;700&display=swap"
        />
      </Head>
      <body>
        {/* Pinta ya con el tema de la campaña (guardado en la última visita), sin parpadeo */}
        <script
          dangerouslySetInnerHTML={{
            __html: "try{var m=location.pathname.match(/^\\/c\\/([^/]+)/);if(m){var v=JSON.parse(localStorage.getItem('arcanum-theme-vars:'+decodeURIComponent(m[1]))||'null');if(v){for(var k in v)document.documentElement.style.setProperty(k,v[k])}}}catch(e){}",
          }}
        />
        <Main />
        <NextScript />
      </body>
    </Html>
  );
}
