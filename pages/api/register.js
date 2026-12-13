import bcrypt from 'bcryptjs';
import {
  apiHandler, HttpError, db, check, findUserByName,
  validateUsername, validatePassword,
} from '../../lib/api';
import { createSessionCookie } from '../../lib/session';
import { inviteErrorMessage } from '../../lib/invites';
import { assertNotLimited, clientKey, recordAttempt, registrationOpen } from '../../lib/rateLimit';

// Crear cuenta.
//   · Con código de invitación: entra directamente en esa campaña.
//   · Sin código: cuenta vacía (puede crear su campaña o unirse luego con un
//     código). Se puede desactivar con OPEN_REGISTRATION=false: entonces solo
//     se puede registrar quien tenga invitación.
export default apiHandler({
  GET: async (req, res) => {
    res.status(200).json({ open: registrationOpen() });
  },

  POST: async (req, res) => {
    // Campo trampa: invisible para personas; los bots lo rellenan.
    if (req.body?.website) throw new HttpError(400, 'No se pudo crear la cuenta');

    const username = validateUsername(req.body?.username);
    const password = validatePassword(req.body?.password);
    const code = typeof req.body?.code === 'string' ? req.body.code.trim().slice(0, 64) : '';
    if (!code && !registrationOpen()) {
      throw new HttpError(403, 'El registro está cerrado: necesitas un enlace de invitación de tu DM');
    }

    const ipKey = clientKey(req);
    await assertNotLimited('register', ipKey, {
      max: 5, minutes: 60, message: 'Demasiadas cuentas creadas desde aquí. Prueba dentro de un rato.',
    });

    // Comprobar la invitación ANTES de crear el usuario.
    if (code) {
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
    await recordAttempt('register', ipKey);

    let campaignId = null;
    if (code) {
      // Canje atómico. Si falla (p. ej. alguien gastó el último uso a la vez),
      // se borra el usuario recién creado para no dejar cuentas huérfanas.
      const { data, error: redeemError } = await db().rpc('redeem_invite', { p_code: code, p_username: username });
      if (redeemError) {
        await db().from('users').delete().eq('username', username);
        throw new HttpError(400, inviteErrorMessage(redeemError.message));
      }
      campaignId = data;
    }

    res.setHeader('Set-Cookie', await createSessionCookie(username));
    res.status(201).json({ username, campaignId });
  },
});
