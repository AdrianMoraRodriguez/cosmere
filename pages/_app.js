import { useEffect } from 'react';
import '../styles/globals.css';

export default function App({ Component, pageProps }) {
  // Aplica el tema guardado en todas las pantallas (login, campañas, wiki…).
  useEffect(() => {
    const saved = localStorage.getItem('wiki-theme') || 'caminapiedras';
    document.documentElement.setAttribute('data-theme', saved);
    document.body.setAttribute('data-theme', saved);
  }, []);

  return <Component {...pageProps} />;
}
