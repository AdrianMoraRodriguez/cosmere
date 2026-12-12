import bcrypt from 'bcryptjs';
import { apiHandler, HttpError, requireUser, db, check, validatePassword } from '../../../lib/api';

export default apiHandler({
  POST: async (req, res) => {
    const { username } = await requireUser(req);
    const newPassword = validatePassword(req.body?.newPassword);

    const user = check(
      await db().from('users').select('password_hash').eq('username', username).single()
    );
    const isValid = typeof req.body?.currentPassword === 'string'
      && await bcrypt.compare(req.body.currentPassword, user.password_hash);
    if (!isValid) throw new HttpError(400, 'La contraseña actual no es correcta');

    check(
      await db()
        .from('users')
        .update({ password_hash: await bcrypt.hash(newPassword, 10) })
        .eq('username', username)
    );
    res.status(200).json({ ok: true });
  },
});
