#!/usr/bin/env python3
"""
Sincroniza las notas de Obsidian con la wiki (Supabase).

Sustituye a updater.py + git push: ya no hace falta desplegar para publicar
una nota. Lee el vault con las mismas reglas que updater.py (ruta = slug,
frontmatter title/visibility/allowed_users/spoilers/is_index/is_subindex,
imágenes buscadas por nombre en Multimedia) y escribe en la tabla `pages`
y en el bucket `campaign-images`.

Regla de conflictos (doble vía), sin depender de relojes: la web marca
`web_edited` al guardar una página y la sincronización lo borra.
  · La nota no ha cambiado desde la última sincronización     → no se toca.
  · Cambió en Obsidian y NO se ha editado en la web           → se actualiza.
  · Cambió en Obsidian y TAMBIÉN se editó en la web           → conflicto: no
    se sobrescribe; la versión del vault se guarda aparte y el DM elige en
    la web cuál mantener.
  · Existe una página creada en la web con la misma ruta      → conflicto.
  · Una página de Obsidian ya no está en el vault             → se avisa
    (con --prune se borra si no se ha editado en la web).

Uso:
  python3 sync_obsidian.py                  sincroniza todas las campañas
  python3 sync_obsidian.py --dry-run        muestra qué haría, sin escribir
  python3 sync_obsidian.py --campaign archivo
  python3 sync_obsidian.py --prune          borra las páginas que quitaste del vault
  python3 sync_obsidian.py --reupload-images  vuelve a subir todas las imágenes

Necesita en .env.local: NEXT_PUBLIC_SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY.
Dependencias: PyYAML (la misma que ya usaba updater.py).
"""

import argparse
import hashlib
import json
import mimetypes
import os
import re
import sys
import unicodedata
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timedelta, timezone
from pathlib import Path

import yaml

try:
    sys.stdout.reconfigure(line_buffering=True)
except Exception:
    pass

# ============================================================================
# CONFIGURACIÓN - EDITA ESTAS RUTAS SEGÚN TU PROYECTO
# ============================================================================

# Se pueden cambiar sin tocar el archivo con OBSIDIAN_REPO_DIR / OBSIDIAN_IMAGES_DIR.
REPO_DIR = os.environ.get("OBSIDIAN_REPO_DIR", "/Users/adrian/Documents/Obsidian Vault/Repo")           # Una subcarpeta por campaña
IMAGES_DIR = os.environ.get("OBSIDIAN_IMAGES_DIR", "/Users/adrian/Documents/Obsidian Vault/Repo/Multimedia")  # Donde buscar las imágenes

# Carpeta del vault → id de la campaña en la web
CAMPAIGNS = {
    "Archivo": "archivo",
    "Mistborn": "mistborn",
}

ENV_FILE = Path(__file__).resolve().parent / ".env.local"

# ============================================================================

BUCKET = "campaign-images"
IMAGE_EXTENSIONS = ("png", "jpg", "jpeg", "gif", "webp", "svg", "avif", "bmp")
EXT = "|".join(IMAGE_EXTENSIONS)
WIKI_IMAGE_RE = re.compile(r"!\[\[([^\]|]+?\.(?:%s))(?:\|[^\]]*)?\]\]" % EXT, re.IGNORECASE)
MD_IMAGE_RE = re.compile(r"!\[[^\]]*\]\(<?([^)>]+?\.(?:%s))>?(?:\s+\"[^\"]*\")?\)" % EXT, re.IGNORECASE)


# ─── Utilidades ─────────────────────────────────────────────────────────────

def load_env(path):
    """Lee un .env sencillo (CLAVE=valor) sin dependencias externas."""
    env = {}
    if not path.exists():
        return env
    for raw in path.read_text(encoding="utf-8").splitlines():
        line = raw.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        value = value.strip()
        if len(value) >= 2 and value[0] == value[-1] and value[0] in "\"'":
            value = value[1:-1]
        env[key.strip()] = value
    return env


def storage_key(name):
    """Misma regla que lib/storage.js: minúsculas y caracteres raros codificados."""
    out = []
    for ch in unicodedata.normalize("NFC", name).lower():
        out.append(ch if re.match(r"[a-z0-9 ._()-]", ch) else "_x%x_" % ord(ch))
    return "".join(out)


def image_base_name(ref):
    clean = urllib.parse.unquote(ref.strip())
    return re.split(r"[\\/]", clean)[-1]


def parse_time(value):
    """Convierte las fechas de PostgREST (con o sin microsegundos) a datetime."""
    if not value:
        return None
    m = re.match(r"(\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d)(\.\d+)?(Z|[+-]\d\d:?\d\d)?$", value)
    if not m:
        return None
    base = datetime.strptime(m.group(1), "%Y-%m-%dT%H:%M:%S")
    micro = int((m.group(2) or ".0")[1:7].ljust(6, "0"))
    tz = m.group(3) or "+00:00"
    if tz == "Z":
        offset = timedelta(0)
    else:
        sign = 1 if tz[0] == "+" else -1
        digits = tz[1:].replace(":", "")
        offset = sign * timedelta(hours=int(digits[:2]), minutes=int(digits[2:]))
    return base.replace(microsecond=micro, tzinfo=timezone(offset))


def now_iso():
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%S.%f+00:00")


# ─── Lectura de notas (mismas reglas que updater.py) ────────────────────────

def parse_frontmatter(content):
    if not content.startswith("---"):
        return {}, content
    end = content.find("---", 3)
    if end == -1:
        return {}, content
    try:
        data = yaml.safe_load(content[3:end].strip()) or {}
        if not isinstance(data, dict):
            data = {}
    except Exception:
        return {}, content
    return data, content[end + 3:].strip()


def parse_allowed_users(value):
    if not value:
        return []
    if isinstance(value, list):
        return [str(u).strip() for u in value if str(u).strip()]
    cleaned = str(value).strip("[]").strip()
    return [u.strip() for u in cleaned.split(",") if u.strip()]


def to_bool(value):
    if isinstance(value, bool):
        return value
    return str(value).strip().lower() in ("true", "yes", "sí", "si", "1")


def parse_enemy(fm):
    """Frontmatter de un enemigo: tipo: enemigo · pv: 20-30 · movimiento: 7.5 · combate: "notas"."""
    tipo = str(fm.get("tipo", fm.get("type", ""))).strip().lower()
    if tipo not in ("enemigo", "enemy"):
        return "page", {}
    pv = str(fm.get("pv", fm.get("hp", "1"))).strip()
    m = re.match(r"^(\d+)\s*(?:[-–—]\s*(\d+))?$", pv)
    lo, hi = (int(m.group(1)), int(m.group(2) or m.group(1))) if m else (1, 1)
    lo, hi = max(1, min(lo, 99999)), max(1, min(hi, 99999))
    if hi < lo:
        lo, hi = hi, lo
    notes = str(fm.get("combate", fm.get("notas_combate", "")) or "").strip()[:1000]
    enemy = {"hpMin": lo, "hpMax": hi, "notes": notes}
    try:
        mov = float(str(fm.get("movimiento", fm.get("movement", ""))).replace(",", ".").strip())
        if mov > 0:
            enemy["movement"] = min(mov, 10000)
    except ValueError:
        pass
    return "enemy", enemy


def read_note(path, campaign_dir):
    raw = path.read_bytes()
    text = raw.decode("utf-8")
    fm, body = parse_frontmatter(text)

    allowed = parse_allowed_users(fm.get("allowed_users", ""))
    # updater.py: visibility por defecto 'private'. Privada sin jugadores = solo DM.
    vis = str(fm.get("visibility", "private")).strip().lower()
    if vis == "public":
        visibility = "all"
    elif allowed:
        visibility = "players"
    else:
        visibility = "dm"

    rel = path.relative_to(campaign_dir)
    slug = str(rel.with_suffix("")).replace("\\", "/")
    title = str(fm.get("title") or rel.stem)
    kind, enemy = parse_enemy(fm)

    return {
        "slug": slug,
        "title": title[:200],
        "content": body,
        "visibility": visibility,
        "allowed_users": allowed if visibility == "players" else [],
        "spoilers": to_bool(fm.get("spoilers", False)),
        "is_index": to_bool(fm.get("is_index", False)),
        "is_subindex": to_bool(fm.get("is_subindex", False)),
        "kind": kind,
        "enemy": enemy,
        "hash": hashlib.sha256(raw).hexdigest(),
    }


VISIBILITY_RANK = {"dm": 0, "players": 1, "all": 2}


def keep_revealed(page, fields):
    """Si el DM reveló la página desde la web, la sincronización no la vuelve
    a ocultar: se queda con la visibilidad más abierta de las dos."""
    if not page.get("revealed_at"):
        return fields
    db_vis = page.get("visibility") or "dm"
    note_vis = fields["visibility"]
    if VISIBILITY_RANK.get(db_vis, 0) > VISIBILITY_RANK.get(note_vis, 0):
        return {**fields, "visibility": db_vis, "allowed_users": page.get("allowed_users") or []}
    if db_vis == note_vis == "players":
        users = sorted(set(fields["allowed_users"]) | set(page.get("allowed_users") or []))
        return {**fields, "allowed_users": users}
    return fields


def note_meta(note):
    return {k: note[k] for k in ("title", "visibility", "allowed_users", "spoilers", "is_index", "is_subindex", "kind", "enemy")}


def image_refs(content):
    names = []
    for m in WIKI_IMAGE_RE.finditer(content):
        names.append(image_base_name(m.group(1)))
    for m in MD_IMAGE_RE.finditer(content):
        ref = m.group(1)
        if not re.match(r"^(https?:)?//", ref, re.IGNORECASE):
            names.append(image_base_name(ref))
    return names


def index_images(*dirs):
    found = {}
    for d in dirs:
        d = Path(d)
        if not d.exists():
            continue
        for root, subdirs, files in os.walk(d):
            subdirs[:] = [s for s in subdirs if not s.startswith(".")]
            for f in files:
                if f.lower().endswith(tuple("." + e for e in IMAGE_EXTENSIONS)):
                    found.setdefault(f.lower(), Path(root) / f)
    return found


# ─── Cliente de Supabase (REST, sin dependencias) ───────────────────────────

class Supabase:
    def __init__(self, url, key):
        self.url = url.rstrip("/")
        self.key = key

    def request(self, method, path, body=None, headers=None, raw=None):
        data = raw if raw is not None else (json.dumps(body).encode("utf-8") if body is not None else None)
        req = urllib.request.Request(self.url + path, data=data, method=method)
        req.add_header("apikey", self.key)
        req.add_header("Authorization", "Bearer " + self.key)
        if raw is None and body is not None:
            req.add_header("Content-Type", "application/json")
        for k, v in (headers or {}).items():
            req.add_header(k, v)
        try:
            with urllib.request.urlopen(req, timeout=60) as res:
                payload = res.read()
                return json.loads(payload) if payload else None
        except urllib.error.HTTPError as err:
            detail = err.read().decode("utf-8", "replace")
            raise RuntimeError(f"{method} {path} → {err.code}: {detail}") from None
        except (urllib.error.URLError, TimeoutError, OSError) as err:
            reason = getattr(err, "reason", err)
            raise RuntimeError(f"No se pudo conectar con {self.url} ({reason}). ¿Hay internet y la URL de .env.local es correcta?") from None

    def select_all(self, path):
        rows, start = [], 0
        while True:
            chunk = self.request("GET", path, headers={"Range-Unit": "items", "Range": f"{start}-{start + 999}"})
            rows.extend(chunk or [])
            if not chunk or len(chunk) < 1000:
                return rows
            start += 1000

    def list_objects(self, prefix):
        names, offset = set(), 0
        while True:
            chunk = self.request("POST", f"/storage/v1/object/list/{BUCKET}",
                                 {"prefix": prefix, "limit": 1000, "offset": offset})
            for obj in chunk or []:
                names.add(obj["name"])
            if not chunk or len(chunk) < 1000:
                return names
            offset += 1000

    def upload(self, path, data, content_type, upsert):
        encoded = "/".join(urllib.parse.quote(seg) for seg in path.split("/"))
        self.request("POST", f"/storage/v1/object/{BUCKET}/{encoded}", raw=data,
                     headers={"Content-Type": content_type, "x-upsert": "true" if upsert else "false"})


# ─── Sincronización de una campaña ──────────────────────────────────────────

def sync_campaign(db, folder, campaign_id, args, images_index):
    campaign_dir = Path(REPO_DIR) / folder
    print(f"\n{'=' * 60}\n🎯 {folder} → {campaign_id}\n{'=' * 60}")

    if not campaign_dir.exists():
        # Igual que updater.py: se avisa y se sigue con las demás campañas.
        print(f"⚠️  No existe la carpeta {campaign_dir}, se omite")
        return True
    print("🔌 Conectando con Supabase…")
    if not db.request("GET", f"/rest/v1/campaigns?id=eq.{urllib.parse.quote(campaign_id)}&select=id"):
        print(f"❌ La campaña '{campaign_id}' no existe en la web. Créala o revisa CAMPAIGNS.")
        return False

    notes = {}
    for root, dirs, files in os.walk(campaign_dir):
        dirs[:] = [d for d in dirs if not d.startswith(".")]
        for f in files:
            if f.endswith(".md"):
                try:
                    note = read_note(Path(root) / f, campaign_dir)
                    notes[note["slug"]] = note
                except Exception as e:
                    print(f"  ❌ Error leyendo {Path(root) / f}: {e}")

    print(f"📄 {len(notes)} notas leídas del vault")
    existing = {
        row["slug"]: row
        for row in db.select_all(
            f"/rest/v1/pages?campaign_id=eq.{urllib.parse.quote(campaign_id)}"
            "&select=id,slug,source,obsidian_hash,web_edited,conflict,visibility,allowed_users,revealed_at"
        )
    }

    created, updated, unchanged, conflicts, missing = [], [], [], [], []
    to_insert = []

    for slug, note in sorted(notes.items()):
        page = existing.get(slug)
        stamp = now_iso()
        fields = {k: note[k] for k in ("title", "content", "visibility", "allowed_users", "spoilers", "is_index", "is_subindex", "kind", "enemy")}

        if page is None:
            created.append(slug)
            to_insert.append({
                **fields, "slug": slug, "campaign_id": campaign_id, "source": "obsidian",
                "obsidian_hash": note["hash"], "synced_at": stamp, "updated_at": stamp,
            })
            continue

        if page["obsidian_hash"] == note["hash"]:
            unchanged.append(slug)
            continue

        # Creada en la web y ahora también en el vault, o editada en la web
        # desde la última sincronización → conflicto.
        web_edited = page["source"] == "web" or bool(page.get("web_edited"))

        if page["conflict"] or web_edited:
            conflicts.append(slug)
            if not args.dry_run:
                db.request("PATCH", f"/rest/v1/pages?id=eq.{page['id']}", {
                    "conflict": True,
                    "obsidian_pending_content": note["content"],
                    "obsidian_pending_meta": note_meta(note),
                    "obsidian_pending_hash": note["hash"],
                }, headers={"Prefer": "return=minimal"})
            continue

        updated.append(slug)
        fields = keep_revealed(page, fields)
        if not args.dry_run:
            db.request("PATCH", f"/rest/v1/pages?id=eq.{page['id']}", {
                **fields, "source": "obsidian", "obsidian_hash": note["hash"],
                "synced_at": stamp, "updated_at": stamp, "conflict": False, "web_edited": False,
                "obsidian_pending_content": None, "obsidian_pending_meta": None, "obsidian_pending_hash": None,
            }, headers={"Prefer": "return=minimal"})

    if to_insert and not args.dry_run:
        for i in range(0, len(to_insert), 50):
            db.request("POST", "/rest/v1/pages", to_insert[i:i + 50], headers={"Prefer": "return=minimal"})
            print(f"   … páginas nuevas guardadas: {min(i + 50, len(to_insert))}/{len(to_insert)}")

    # Páginas de Obsidian que ya no están en el vault
    pruned = []
    for slug, page in existing.items():
        if slug in notes or page["source"] != "obsidian":
            continue
        web_edited = bool(page.get("web_edited"))
        if args.prune and not web_edited:
            pruned.append(slug)
            if not args.dry_run:
                db.request("DELETE", f"/rest/v1/pages?id=eq.{page['id']}")
        else:
            missing.append(slug + ("  (editada en la web, no se borra)" if args.prune and web_edited else ""))

    # Imágenes
    referenced = {}
    for note in notes.values():
        for name in image_refs(note["content"]):
            referenced.setdefault(storage_key(name), name)
    print(f"🖼️  Comprobando {len(referenced)} imágenes en Storage…")
    already = set() if args.reupload_images else db.list_objects(campaign_id)
    pending = [k for k in referenced if k not in already]
    if pending and not args.dry_run:
        print(f"   Hay que subir {len(pending)} (puede tardar unos minutos)")
    uploaded, not_found = [], []
    for key, name in sorted(referenced.items()):
        if key in already:
            continue
        path = images_index.get(name.lower())
        if not path:
            not_found.append(name)
            continue
        uploaded.append(name)
        if not args.dry_run:
            content_type = mimetypes.guess_type(path.name)[0] or "application/octet-stream"
            print(f"   [{len(uploaded)}/{len(pending)}] {name}")
            db.upload(f"{campaign_id}/{key}", path.read_bytes(), content_type, upsert=args.reupload_images)

    # Resumen
    def show(label, items, icon):
        print(f"{icon} {label}: {len(items)}")
        for s in items[:30]:
            print(f"     · {s}")
        if len(items) > 30:
            print(f"     … y {len(items) - 30} más")

    print()
    show("Nuevas", created, "✨")
    show("Actualizadas", updated, "📝")
    print(f"✓  Sin cambios: {len(unchanged)}")
    if conflicts:
        show("CONFLICTOS (resuélvelos en la web, desde la página o la barra lateral)", conflicts, "⚠️ ")
    if pruned:
        show("Borradas (ya no están en el vault)", pruned, "🗑️ ")
    if missing:
        show("En la web pero ya no en el vault (usa --prune para borrarlas)", missing, "👻")
    show("Imágenes subidas", uploaded, "🖼️ ")
    if not_found:
        show("Imágenes que no encuentro en Multimedia", not_found, "❓")
    return True


def main():
    parser = argparse.ArgumentParser(description="Sincroniza Obsidian con la wiki")
    parser.add_argument("--dry-run", action="store_true", help="muestra qué haría sin escribir nada")
    parser.add_argument("--campaign", help="solo esta campaña (id de la web, p. ej. archivo)")
    parser.add_argument("--prune", action="store_true", help="borra páginas que ya no están en el vault")
    parser.add_argument("--reupload-images", action="store_true", help="vuelve a subir todas las imágenes")
    args = parser.parse_args()

    env = {**load_env(ENV_FILE), **os.environ}
    url = env.get("NEXT_PUBLIC_SUPABASE_URL")
    key = env.get("SUPABASE_SERVICE_ROLE_KEY")
    if not url or not key:
        print("❌ Faltan NEXT_PUBLIC_SUPABASE_URL o SUPABASE_SERVICE_ROLE_KEY en .env.local")
        sys.exit(1)

    print("\n" + "=" * 60)
    print("🌟 SINCRONIZACIÓN OBSIDIAN → WIKI" + ("   (simulación, no se escribe nada)" if args.dry_run else ""))
    print("=" * 60)

    db = Supabase(url, key)
    images_index = index_images(IMAGES_DIR, REPO_DIR)

    ok = True
    for folder, campaign_id in CAMPAIGNS.items():
        if args.campaign and args.campaign != campaign_id:
            continue
        try:
            ok = sync_campaign(db, folder, campaign_id, args, images_index) and ok
        except RuntimeError as err:
            print(f"❌ {err}")
            ok = False

    print("\n" + "=" * 60)
    print("✅ SINCRONIZACIÓN COMPLETADA" if ok else "⚠️  HUBO ERRORES")
    print("=" * 60 + "\n")
    sys.exit(0 if ok else 1)


if __name__ == "__main__":
    main()
