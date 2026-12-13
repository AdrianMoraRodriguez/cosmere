import { apiHandler, requireUser, db, check } from '../../../lib/api';
import { removeImage, uploadImage, userKey } from '../../../lib/media';

export const config = { api: { bodyParser: false } };

async function currentPath(username) {
  return check(await db().from('users').select('avatar_path').eq('username', username).single()).avatar_path;
}

export default apiHandler({
  // Cambiar tu foto de perfil. Cuerpo = archivo; nombre en X-Filename.
  POST: async (req, res) => {
    const { username } = await requireUser(req);
    const previous = await currentPath(username);
    const path = await uploadImage(req, `_users/${userKey(username)}/avatar`);
    check(await db().from('users').update({ avatar_path: path }).eq('username', username));
    await removeImage(previous);
    res.status(200).json({ ok: true });
  },

  DELETE: async (req, res) => {
    const { username } = await requireUser(req);
    const previous = await currentPath(username);
    check(await db().from('users').update({ avatar_path: null }).eq('username', username));
    await removeImage(previous);
    res.status(200).json({ ok: true });
  },
});
