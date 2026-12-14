// Historial propio de la app (en memoria): sirve para saber si «Volver» tiene
// a dónde ir dentro de Arcanum. Si entraste directamente (un enlace, una
// notificación), no lo hay y «Volver» lleva al inicio de la wiki en vez de
// sacarte de la app.
//
// Next.js guarda una `key` distinta en cada entrada del historial: con eso se
// distingue ir hacia atrás/adelante (la key ya se conoce) de una navegación
// nueva. Las sustituciones (router.replace) no añaden entrada.

const stack = [];
let position = -1;
let replacing = false;

const currentKey = () => (typeof window !== 'undefined' ? window.history.state?.key : null);

export function initNavStack(router) {
  if (typeof window === 'undefined' || router.__arcanumNav) return;
  router.__arcanumNav = true;
  stack.push(currentKey());
  position = 0;

  const replace = router.replace.bind(router);
  router.replace = (...args) => { replacing = true; return replace(...args); };

  router.events.on('routeChangeComplete', () => {
    const key = currentKey();
    const known = stack.indexOf(key);
    if (known >= 0) position = known;                       // atrás / adelante
    else if (replacing) stack[position] = key;              // sustituir
    else { stack.splice(position + 1); stack.push(key); position = stack.length - 1; }
    replacing = false;
  });
  router.events.on('routeChangeError', () => { replacing = false; });
}

export const canGoBack = () => position > 0;
