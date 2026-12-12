// Fichas de personaje: columnas editables y permisos. Solo servidor.

import { HttpError, db, check } from './api';

// Solo estas columnas se pueden escribir desde la web. id, username, campaign
// y fechas nunca vienen del navegador.
export const SHEET_COLUMNS = {
  character_name: 'text', nivel: 'int', caminos: 'text', ascendencia: 'text', image_url: 'text',
  fuerza: 'int', defensa_fisica: 'int', velocidad: 'int', salud_maxima: 'int', salud_actual: 'int', desvio: 'int',
  intelecto: 'int', defensa_cognitiva: 'int', voluntad: 'int', concentracion_maxima: 'int', concentracion_actual: 'int',
  discernimiento: 'int', defensa_espiritual: 'int', presencia: 'int', investidura_maxima: 'int', investidura_actual: 'int',
  currency: 'int',
  habilidades: 'json', potencias: 'json', talentos: 'json', armas: 'json', pericias: 'json', metas: 'json',
  aspecto_personaje: 'text', notas: 'text', conexiones: 'text',
};

export function pickSheetFields(body) {
  const out = {};
  for (const [key, type] of Object.entries(SHEET_COLUMNS)) {
    if (!(key in (body || {}))) continue;
    const value = body[key];
    if (value === null || value === '') { out[key] = type === 'json' ? [] : null; continue; }
    if (type === 'int') {
      const n = Number(value);
      if (!Number.isFinite(n)) throw new HttpError(400, `${key} debe ser un número`);
      out[key] = Math.trunc(n);
    } else if (type === 'json') {
      if (!Array.isArray(value)) throw new HttpError(400, `${key} debe ser una lista`);
      out[key] = value;
    } else {
      if (typeof value !== 'string') throw new HttpError(400, `${key} debe ser texto`);
      out[key] = value;
    }
  }
  if ('character_name' in out && !String(out.character_name || '').trim()) {
    throw new HttpError(400, 'El nombre del personaje es obligatorio');
  }
  return out;
}

// Ficha a la que el miembro tiene acceso: la suya, o cualquiera si es DM.
export async function requireSheet(member, id) {
  if (typeof id !== 'string' || !/^[0-9a-f-]{36}$/i.test(id)) throw new HttpError(404, 'Ficha no encontrada');
  const sheet = check(
    await db().from('character_sheets').select('*').eq('id', id).eq('campaign', member.campaignId).maybeSingle()
  );
  if (!sheet || (member.role !== 'dm' && sheet.username !== member.username)) {
    throw new HttpError(404, 'Ficha no encontrada');
  }
  return sheet;
}
