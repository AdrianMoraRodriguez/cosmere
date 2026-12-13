// Fichas de personaje: permisos y lo que se manda al navegador. Solo servidor.

import { HttpError, db, check } from './api';
import { sheetImageUrl } from './media';
import { campaignTemplate } from './sheetTemplates';

export const SHEET_SELECT = 'id, campaign, username, character_name, data, image_url, created_at, updated_at';

// Ficha a la que el miembro tiene acceso: la suya, o cualquiera si es DM.
export async function requireSheet(member, id) {
  if (typeof id !== 'string' || !/^[0-9a-f-]{36}$/i.test(id)) throw new HttpError(404, 'Ficha no encontrada');
  const sheet = check(
    await db().from('character_sheets').select(SHEET_SELECT).eq('id', id).eq('campaign', member.campaignId).maybeSingle()
  );
  if (!sheet || (member.role !== 'dm' && sheet.username !== member.username)) {
    throw new HttpError(404, 'Ficha no encontrada');
  }
  return sheet;
}

export function sheetPayload(sheet) {
  return {
    id: sheet.id,
    username: sheet.username,
    character_name: sheet.character_name,
    data: sheet.data || {},
    imageUrl: sheetImageUrl(sheet.campaign, sheet.id, sheet.image_url),
    created_at: sheet.created_at,
    updated_at: sheet.updated_at,
  };
}

export async function loadTemplate(campaignId) {
  const campaign = check(
    await db().from('campaigns').select('sheet_preset, sheet_template').eq('id', campaignId).single()
  );
  return campaignTemplate(campaign);
}

export function requireCharacterName(value) {
  const name = String(value ?? '').trim();
  if (!name) throw new HttpError(400, 'El nombre del personaje es obligatorio');
  if (name.length > 80) throw new HttpError(400, 'El nombre del personaje es demasiado largo (máx. 80)');
  return name;
}
