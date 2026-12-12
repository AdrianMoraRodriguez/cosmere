// Sesión firmada en una cookie httpOnly.
//
// El navegador no puede leer ni modificar la cookie, así que ya no basta con
// cambiar el username en localStorage para hacerse pasar por otro: las API
// routes leen el usuario de aquí con getSession(req).

import { SignJWT, jwtVerify } from 'jose';

const COOKIE_NAME = 'cosmere_session';
const MAX_AGE_SECONDS = 60 * 60 * 24 * 30; // 30 días

function getSecret() {
  const secret = process.env.SESSION_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error('SESSION_SECRET falta o tiene menos de 32 caracteres');
  }
  return new TextEncoder().encode(secret);
}

function serializeCookie(value, maxAge) {
  const parts = [
    `${COOKIE_NAME}=${value}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${maxAge}`,
  ];
  if (process.env.NODE_ENV === 'production') parts.push('Secure');
  return parts.join('; ');
}

// Devuelve la cabecera Set-Cookie que abre la sesión de `username`.
export async function createSessionCookie(username) {
  const token = await new SignJWT({ sub: username })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime(`${MAX_AGE_SECONDS}s`)
    .sign(getSecret());
  return serializeCookie(token, MAX_AGE_SECONDS);
}

// Devuelve la cabecera Set-Cookie que cierra la sesión.
export function clearSessionCookie() {
  return serializeCookie('', 0);
}

// Lee la sesión de la petición. Devuelve { username } o null.
export async function getSession(req) {
  const token = req.cookies?.[COOKIE_NAME];
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, getSecret(), {
      algorithms: ['HS256'],
    });
    return typeof payload.sub === 'string' ? { username: payload.sub } : null;
  } catch {
    return null; // firma inválida, caducada o manipulada
  }
}

// Para API routes: devuelve la sesión o responde 401 y devuelve null.
//   const session = await requireSession(req, res);
//   if (!session) return;
export async function requireSession(req, res) {
  const session = await getSession(req);
  if (!session) {
    res.status(401).json({ message: 'No has iniciado sesión' });
    return null;
  }
  return session;
}
