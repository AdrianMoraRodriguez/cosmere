// Códigos aleatorios y mensajes de error de invitaciones. Solo servidor.

import { randomInt } from 'node:crypto';

// Sin caracteres que se confunden al leerlos (0/O, 1/l/I).
const ALPHABET = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789';

export function randomCode(length = 10) {
  return Array.from({ length }, () => ALPHABET[randomInt(ALPHABET.length)]).join('');
}

export function inviteErrorMessage(code) {
  if (String(code).includes('INVITE_EXPIRED')) return 'La invitación ha caducado';
  if (String(code).includes('INVITE_EXHAUSTED')) return 'La invitación ya no tiene usos disponibles';
  if (String(code).includes('INVITE_NOT_FOUND')) return 'La invitación no existe';
  return 'No se pudo usar la invitación';
}
