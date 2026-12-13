// Miembros de una campaña con su perfil (foto, PJ principal, personaje del
// DM). Solo servidor.

import { db, check } from './api';
import { avatarUrl, personaImageUrl, sheetImageUrl } from './media';

const MEMBER_SELECT =
  'username, role, joined_at, bio, main_sheet_id, persona_name, persona_bio, persona_image, ' +
  'users(avatar_path), character_sheets(id, character_name, image_url)';

export function memberPayload(campaignId, m) {
  const sheet = m.character_sheets && m.main_sheet_id ? m.character_sheets : null;
  return {
    username: m.username,
    role: m.role,
    joinedAt: m.joined_at,
    avatarUrl: avatarUrl(m.username, m.users?.avatar_path),
    bio: m.bio || '',
    mainCharacter: sheet
      ? { id: sheet.id, name: sheet.character_name, imageUrl: sheetImageUrl(campaignId, sheet.id, sheet.image_url) }
      : null,
    persona: m.role === 'dm' && m.persona_name
      ? { name: m.persona_name, bio: m.persona_bio || '', imageUrl: personaImageUrl(campaignId, m.username, m.persona_image) }
      : null,
  };
}

export async function loadMembers(campaignId) {
  const rows = check(
    await db().from('campaign_members').select(MEMBER_SELECT)
      .eq('campaign_id', campaignId).order('joined_at', { ascending: true })
  );
  return rows.map(m => memberPayload(campaignId, m));
}

export async function loadMember(campaignId, username) {
  const row = check(
    await db().from('campaign_members').select(MEMBER_SELECT)
      .eq('campaign_id', campaignId).eq('username', username).maybeSingle()
  );
  return row ? memberPayload(campaignId, row) : null;
}
