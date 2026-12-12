import bcrypt from 'bcryptjs';
import {
  apiHandler, HttpError, db, check, findUserByName,
  requireString, validateUsername, validatePassword,
} from '../../lib/api';
import { createSessionCookie } from '../../lib/session';
import { inviteErrorMessage } from '../../lib/invites';

// Crear cuenta. Solo es posible con un código de invitación válido: así nadie
// puede registrarse en la web sin que un DM le haya invitado a una campaña.
export default apiHandler({
  POST: async (req, res) => {
    const username = validateUsername(req.body?.username);
    const password = validatePassword(req.body?.password);
    const code = requireString(req.body?.code, 'el código de invitación', { max: 64 });

    // Comprobar la invitación ANTES de crear el usuario.
    const invite = check(
      await db().from('campaign_invites').select('code, max_uses, uses, expires_at').eq('code', code).maybeSingle()
    );
    if (!invite) throw new HttpError(400, inviteErrorMessage('INVITE_NOT_FOUND'));
    if (invite.expires_at && new Date(invite.expires_at) < new Date()) {
      throw new HttpError(400, inviteErrorMessage('INVITE_EXPIRED'));
    }
    if (invite.max_uses !== null && invite.uses >= invite.max_uses) {
      throw new HttpError(400, inviteErrorMessage('INVITE_EXHAUSTED'));
    }

    if (await findUserByName(username)) {
      throw new HttpError(409, 'Ese nombre de usuario ya existe');
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const { error: insertError } = await db()
      .from('users')
      .insert({ username, password_hash: passwordHash });
    if (insertError) {
      if (insertError.code === '23505') throw new HttpError(409, 'Ese nombre de usuario ya existe');
      throw insertError;
    }

    // Canje atómico. Si falla (p. ej. alguien gastó el último uso a la vez),
    // se borra el usuario recién creado para no dejar cuentas huérfanas.
    const { data: campaignId, error: redeemError } = await db().rpc('redeem_invite', {
      p_code: code,
      p_username: username,
    });
    if (redeemError) {
      await db().from('users').delete().eq('username', username);
      throw new HttpError(400, inviteErrorMessage(redeemError.message));
    }

    res.setHeader('Set-Cookie', await createSessionCookie(username));
    res.status(201).json({ username, campaignId });
  },
});
