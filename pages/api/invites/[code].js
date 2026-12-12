import { apiHandler, HttpError, requireUser, db, check } from '../../../lib/api';
import { getSession } from '../../../lib/session';
import { inviteErrorMessage } from '../../../lib/invites';

export default apiHandler({
  // Vista previa de la invitación (para la página /unirse/CODIGO). No requiere
  // sesión: quien tiene el código puede ver a qué campaña le invitan.
  GET: async (req, res) => {
    const code = String(req.query.code || '');
    const invite = check(
      await db()
        .from('campaign_invites')
        .select('campaign_id, role, max_uses, uses, expires_at, campaigns ( name )')
        .eq('code', code)
        .maybeSingle()
    );
    if (!invite) throw new HttpError(404, inviteErrorMessage('INVITE_NOT_FOUND'));

    let error = null;
    if (invite.expires_at && new Date(invite.expires_at) < new Date()) error = inviteErrorMessage('INVITE_EXPIRED');
    else if (invite.max_uses !== null && invite.uses >= invite.max_uses) error = inviteErrorMessage('INVITE_EXHAUSTED');

    let alreadyMember = false;
    const session = await getSession(req);
    if (session) {
      alreadyMember = Boolean(check(
        await db().from('campaign_members').select('role')
          .eq('campaign_id', invite.campaign_id).eq('username', session.username).maybeSingle()
      ));
    }

    res.status(200).json({
      campaignId: invite.campaign_id,
      campaignName: invite.campaigns?.name || '',
      role: invite.role,
      error,
      loggedIn: Boolean(session),
      alreadyMember,
    });
  },

  // Unirse con la sesión iniciada.
  POST: async (req, res) => {
    const { username } = await requireUser(req);
    const { data, error } = await db().rpc('redeem_invite', {
      p_code: String(req.query.code || ''),
      p_username: username,
    });
    if (error) throw new HttpError(400, inviteErrorMessage(error.message));
    res.status(200).json({ campaignId: data });
  },
});
