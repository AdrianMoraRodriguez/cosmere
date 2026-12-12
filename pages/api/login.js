import bcrypt from 'bcryptjs';
import { apiHandler, HttpError, findUserByName, requireString } from '../../lib/api';
import { createSessionCookie } from '../../lib/session';

// Hash de una contraseña aleatoria que nadie conoce. Se compara contra él
// cuando el usuario no existe, para que la respuesta tarde lo mismo y no
// delate qué nombres de usuario son válidos.
const DUMMY_HASH = '$2b$10$UxFE03VfnLd8DMXIDXpUserVXesqHosxlTAt4.0wMToal4VcoFuBS';

export default apiHandler({
  POST: async (req, res) => {
    const username = requireString(req.body?.username, 'el usuario', { max: 24 });
    if (typeof req.body?.password !== 'string' || !req.body.password) {
      throw new HttpError(400, 'Falta la contraseña');
    }

    const user = await findUserByName(username, 'username, password_hash, is_active');
    const isValid = await bcrypt.compare(req.body.password, user?.password_hash || DUMMY_HASH);
    if (!user || !user.is_active || !isValid) {
      throw new HttpError(401, 'Credenciales inválidas');
    }

    res.setHeader('Set-Cookie', await createSessionCookie(user.username));
    res.status(200).json({ username: user.username });
  },
});
