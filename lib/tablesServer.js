// Validación de las tablas aleatorias que manda el DM. Solo servidor.

import { HttpError, requireString } from './api';
import { normalizeEntries } from './randomTables';

export function parseTable(body) {
  const name = requireString(body?.name, 'el nombre de la tabla', { max: 60 });
  const entries = normalizeEntries(body?.entries);
  if (!entries.length) throw new HttpError(400, 'La tabla necesita al menos una entrada');
  return {
    name,
    description: String(body?.description ?? '').trim().slice(0, 500) || null,
    visibility: body?.visibility === 'all' ? 'all' : 'dm',
    entries,
  };
}
