import { apiHandler, HttpError, requireUser, db, check } from '../../../../lib/api';
import { sendImage } from '../../../../lib/media';

export default apiHandler({
  // Foto de perfil de un usuario (para cualquiera con sesión iniciada).
  GET: async (req, res) => {
    await requireUser(req);
    const user = check(
      await db().from('users').select('avatar_path').eq('username', String(req.query.username || '')).maybeSingle()
    );
    if (!user?.avatar_path) throw new HttpError(404, 'Sin foto');
    await sendImage(res, user.avatar_path, { raw: req.query.raw === '1' });
  },
});
