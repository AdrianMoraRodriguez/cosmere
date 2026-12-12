# Rework: campañas, editor online y sincronización con Obsidian

Este zip sustituye al de la "Fase 1": si lo llegaste a aplicar, sobrescríbelo con este.

## Qué cambia

- **Pantalla de Campañas** al entrar: ves tus campañas con tu rol en cada una y los mensajes sin leer. Puedes crear una campaña (quedas como DM) o unirte con un código.
- **El rol es por campaña**: puedes ser DM en una y jugador en otra.
- **Invitaciones**: el DM crea enlaces (`/unirse/CODIGO`) con usos y caducidad, o añade a alguien por su nombre. Solo se puede crear una cuenta nueva desde un enlace de invitación.
- **Editor online** con vista en vivo al estilo Obsidian, la misma barra de herramientas y el botón 🔒 DM. Al crear una página eliges quién la ve: todos, solo el DM o jugadores concretos.
- **Las páginas viven en Supabase.** Ya no hace falta hacer push para publicar.
- **Sincronización con Obsidian** (`sync_obsidian.py`): sigues escribiendo en tu vault y lo subes con un comando, sin desplegar. Si una página cambia en Obsidian y también en la web, no se pisa nada: te aparece como conflicto y eliges cuál mantener.
- **Seguridad**: la información DM ya no llega nunca al navegador de los jugadores (antes estaba en `pages.json`, descargable por cualquiera). Las imágenes van a un bucket privado. La sesión va en una cookie firmada. Todos los datos pasan por el servidor, y las tablas de Supabase quedan cerradas a la clave pública.
- Pasas a llamarte **Adri** (antes `admin`/`DM`). Tus mensajes, fichas y notas antiguas se renombran solos.
- Las URLs ahora llevan la campaña (`/c/archivo/wiki/...`). Los enlaces antiguos `/wiki/...` y `/fichas/...` redirigen a Caminapiedras.

---

## Instalación (en este orden)

> ⚠️ **Haz los pasos 4 a 7 seguidos.** En cuanto ejecutes el SQL del paso 4, la web que está desplegada ahora deja de poder leer los datos, hasta que despliegues la nueva en el paso 7.

### 1. Copiar los archivos

Descomprime el zip en la raíz del proyecto, sobrescribiendo. Las carpetas coinciden con las del repo.

### 2. Borrar lo que ya no se usa

```bash
git rm add-user.js generate-user.js gitupdate.sh updater.py \
  lib/supabase.js lib/auth.js lib/content.js \
  components/DMMessenger.jsx components/PlayerMessenger.jsx components/PlayerMessages.jsx \
  pages/api/page.js pages/api/telegram/notify.js \
  pages/wiki/index.js "pages/wiki/[...slug].js" \
  pages/fichas/index.js "pages/fichas/[id].js" \
  public/content/campaigns.json
git rm -r public/content/archivo public/content/mistborn
```

- `updater.py` y `gitupdate.sh` los sustituye `sync_obsidian.py`. Bórralos: si algún día ejecutaras `updater.py` y subieras el resultado, volverías a publicar la información DM en `public/`.
- `public/content/images/` (los iconos de las campañas) **se queda**.

### 3. Dependencias

```bash
npm install
```

### 4. Base de datos

En Supabase → SQL Editor, ejecuta `supabase/migrations/001_rework_campanas.sql`. Se puede repetir sin romper nada. Esto hace lo siguiente:

- Crea las tablas nuevas (usuarios, campañas, miembros, invitaciones, páginas) y el bucket privado de imágenes.
- Añade la campaña a los mensajes y notas antiguos (todos pasan a Caminapiedras).
- Renombra `DM` → `Adri` en mensajes, fichas y notas.
- Borra las políticas "Allow all" y cierra todas las tablas a la clave pública.

### 5. Variables de entorno

En `.env.local` **y** en Vercel → Settings → Environment Variables:

| Variable | Qué poner |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | La que ya tienes |
| `SUPABASE_SERVICE_ROLE_KEY` | **Nueva.** Supabase → Project Settings → API → `service_role`. Nunca con el prefijo `NEXT_PUBLIC_`. |
| `SESSION_SECRET` | **Nueva.** Genera una con `openssl rand -base64 48` |
| `TELEGRAM_BOT_TOKEN` | La que ya tienes |
| `TELEGRAM_WEBHOOK_SECRET` | **Nueva, recomendada.** Otra cadena aleatoria (paso 8) |
| `TELEGRAM_BOT_USERNAME` | **Opcional.** El @ del bot sin la arroba, para mostrar el enlace en "Mi cuenta" |

Ya no se usan (puedes borrarlas): `NEXT_PUBLIC_SUPABASE_ANON_KEY` y `DM_TELEGRAM_ID`.

### 6. Usuarios y contenido

**Usuarios:**

```bash
cp scripts/users.config.example.json scripts/users.config.json
```

Abre `scripts/users.config.json` y **añade a los jugadores de Legado** (no sé quiénes son). Por defecto tú (`Adri`) eres DM de las dos campañas y el resto son jugadores de Caminapiedras. Después:

```bash
node --env-file=.env.local scripts/migrate-users.mjs
```

Genera contraseñas nuevas para todos (las antiguas estaban en el repo público) y las guarda en `scripts/out/`. Repártelas por privado y **borra ese archivo**. Cada uno puede cambiar la suya en "Mi cuenta". Para resetear la de alguien más adelante: `--only=Salva`.

**Contenido** (sube tu vault a la web):

```bash
python3 sync_obsidian.py --dry-run   # primero mira qué haría
python3 sync_obsidian.py
```

Revisa antes las rutas al principio de `sync_obsidian.py` (`REPO_DIR`, `IMAGES_DIR`, `CAMPAIGNS`): son las mismas que tenía `updater.py`.

### 7. Desplegar

```bash
git add -A
git commit -m "Rework: campañas, editor online y sincronización con Obsidian"
git push
```

Entra como **Adri** con la contraseña nueva.

### 8. Telegram

Configura el webhook con el secreto (sustituye `<TOKEN>` y `<SECRETO>`):

```
https://api.telegram.org/bot<TOKEN>/setWebhook?url=https://cosmere-gamma.vercel.app/api/telegram/webhook&secret_token=<SECRETO>
```

Cada persona, incluido tú, vincula su Telegram desde **Mi cuenta → Generar código** y envía al bot `/vincular CODIGO`. Antes cualquiera podía hacer `/register Salva` y leer los mensajes de Salva. Las vinculaciones antiguas de jugadores siguen funcionando; la tuya hay que rehacerla.

En el bot:
- Un texto normal responde a la última persona que te escribió.
- `/reply_Usuario` (y en la línea siguiente el mensaje) elige a quién escribir.

---

## Uso diario

- **Escribir en Obsidian**: guarda la nota y ejecuta `npm run sync`. También puedes dejar `npm run watch` abierto: sincroniza solo, 10 segundos después de tu último cambio.
- **Escribir en la web**: botón **＋ Página** o **✏️ Editar** en cualquier página. Ctrl+S guarda.
  - **Sección DM**: botón 🔒 DM o Ctrl+Shift+D. Tus comentarios de Obsidian `<!-- DM … -->` siguen funcionando igual.
  - **Imágenes**: pégalas o arrástralas al editor (máximo 4 MB).
  - **Enlaces**: escribe `[[` y te sugiere páginas.
- **Conflictos**: si editas una página en la web y también en Obsidian antes de sincronizar, la sincronización no la sobrescribe. Aparece en la barra lateral, en "⚠️ Conflictos con Obsidian", y desde el editor eliges qué versión mantener.
- `sync_obsidian.py --prune` borra de la web las páginas que hayas quitado del vault, si no se han editado en la web.

## Cosas a saber

- La información DM que estuvo en `public/content/*/pages.json` sigue en el **historial de git** del repo público. Borrar las carpetas evita que se siga publicando, pero no borra el historial. Si eso te preocupa, la solución sería hacer el repo privado.
- Cualquier usuario puede crear campañas, pero solo se pueden crear cuentas desde una invitación.
- Si un jugador abre una página que no puede ver, le sale "Página no encontrada", no "sin permiso", para no revelar que existe.
