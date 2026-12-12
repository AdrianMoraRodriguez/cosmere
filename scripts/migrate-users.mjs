#!/usr/bin/env node
// ════════════════════════════════════════════════════════════════════════════
// Migración de usuarios a Supabase
// ════════════════════════════════════════════════════════════════════════════
// Lee scripts/users.config.json, genera una contraseña NUEVA para cada usuario,
// guarda solo su hash bcrypt en la tabla `users`, y da de alta las campañas y
// los miembros con su rol.
//
// Las contraseñas en claro se escriben en scripts/out/passwords-<fecha>.csv
// (carpeta en .gitignore) y se muestran por pantalla. Repártelas y borra el CSV.
//
// Uso (desde la raíz del proyecto):
//   node --env-file=.env.local scripts/migrate-users.mjs              → escribe en Supabase
//   node --env-file=.env.local scripts/migrate-users.mjs --only=Salva → solo esos usuarios
//   node scripts/migrate-users.mjs --dry-run                          → no toca Supabase;
//        genera scripts/out/seed-<fecha>.sql para pegarlo en el SQL Editor
//
// --only acepta varios nombres separados por comas y sirve para resetear la
// contraseña de alguien: a los demás no se les toca.
// ════════════════════════════════════════════════════════════════════════════

import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { randomInt } from 'node:crypto';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import bcrypt from 'bcryptjs';
import { createClient } from '@supabase/supabase-js';

const SCRIPT_DIR = dirname(fileURLToPath(import.meta.url));
const CONFIG_PATH = join(SCRIPT_DIR, 'users.config.json');
const OUT_DIR = join(SCRIPT_DIR, 'out');
const BCRYPT_ROUNDS = 10;

// Sin caracteres que se confunden al dictarlos (0/O, 1/l/I).
const ALPHABET = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789';

// ─── Argumentos ─────────────────────────────────────────────────────────────
const args = process.argv.slice(2);
const dryRun = args.includes('--dry-run');
const onlyArg = args.find(a => a.startsWith('--only='));
const only = onlyArg
  ? new Set(onlyArg.slice('--only='.length).split(',').map(s => s.trim()).filter(Boolean))
  : null;

// ─── Utilidades ─────────────────────────────────────────────────────────────
function fail(message) {
  console.error(`\n❌ ${message}\n`);
  process.exit(1);
}

// 3 bloques de 4 caracteres: ~70 bits de entropía, fácil de copiar.
function generatePassword() {
  const block = () =>
    Array.from({ length: 4 }, () => ALPHABET[randomInt(ALPHABET.length)]).join('');
  return `${block()}-${block()}-${block()}`;
}

function sqlString(value) {
  return value === null || value === undefined
    ? 'null'
    : `'${String(value).replace(/'/g, "''")}'`;
}

function csvField(value) {
  return `"${String(value).replace(/"/g, '""')}"`;
}

function timestamp() {
  return new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
}

// ─── Configuración ──────────────────────────────────────────────────────────
function loadConfig() {
  let raw;
  try {
    raw = readFileSync(CONFIG_PATH, 'utf8');
  } catch {
    fail(
      `No encuentro ${CONFIG_PATH}.\n` +
      '   Copia scripts/users.config.example.json como scripts/users.config.json y ajústalo.'
    );
  }

  let config;
  try {
    config = JSON.parse(raw);
  } catch (e) {
    fail(`users.config.json no es JSON válido: ${e.message}`);
  }

  const campaigns = Array.isArray(config.campaigns) ? config.campaigns : [];
  const users = Array.isArray(config.users) ? config.users : [];
  if (users.length === 0) fail('users.config.json no tiene usuarios');

  const campaignIds = new Set();
  for (const c of campaigns) {
    if (!c.id || !/^[a-z0-9][a-z0-9-]{1,47}$/.test(c.id)) {
      fail(`Id de campaña inválido: "${c.id}" (minúsculas, números y guiones, 2-48 caracteres)`);
    }
    if (!c.name) fail(`La campaña "${c.id}" no tiene nombre`);
    campaignIds.add(c.id);
  }

  const usernames = new Set();
  for (const u of users) {
    if (!u.username || typeof u.username !== 'string') fail('Hay un usuario sin username');
    if (usernames.has(u.username)) fail(`Usuario repetido: ${u.username}`);
    usernames.add(u.username);

    for (const [campaignId, role] of Object.entries(u.memberships || {})) {
      if (!campaignIds.has(campaignId)) {
        fail(`${u.username} es miembro de "${campaignId}", que no está en "campaigns"`);
      }
      if (role !== 'dm' && role !== 'player') {
        fail(`Rol inválido para ${u.username} en ${campaignId}: "${role}" (usa "dm" o "player")`);
      }
    }
  }

  for (const c of campaigns) {
    if (c.created_by && !usernames.has(c.created_by)) {
      fail(`La campaña "${c.id}" la crea "${c.created_by}", que no está en "users"`);
    }
  }

  if (only) {
    for (const name of only) {
      if (!usernames.has(name)) fail(`--only incluye "${name}", que no está en users.config.json`);
    }
  }

  return { campaigns, users };
}

// ─── Preparar filas ─────────────────────────────────────────────────────────
async function buildRows(config) {
  const selectedUsers = only ? config.users.filter(u => only.has(u.username)) : config.users;

  const credentials = [];
  const userRows = [];
  for (const u of selectedUsers) {
    const password = generatePassword();
    credentials.push({ username: u.username, password });
    userRows.push({
      username: u.username,
      password_hash: await bcrypt.hash(password, BCRYPT_ROUNDS),
      is_active: true,
    });
  }

  // Con --only solo se resetean contraseñas: campañas y miembros no se tocan.
  const campaignRows = only
    ? []
    : config.campaigns.map(c => ({
        id: c.id,
        name: c.name,
        icon_url: c.icon_url || null,
        created_by: c.created_by || null,
      }));

  const memberRows = only
    ? []
    : config.users.flatMap(u =>
        Object.entries(u.memberships || {}).map(([campaign_id, role]) => ({
          campaign_id,
          username: u.username,
          role,
        }))
      );

  return { credentials, userRows, campaignRows, memberRows };
}

// ─── Salidas ────────────────────────────────────────────────────────────────
function writePasswords(credentials, stamp) {
  mkdirSync(OUT_DIR, { recursive: true });
  const path = join(OUT_DIR, `passwords-${stamp}.csv`);
  const lines = ['usuario,contraseña', ...credentials.map(c => `${csvField(c.username)},${csvField(c.password)}`)];
  writeFileSync(path, lines.join('\n') + '\n', { mode: 0o600 });
  return path;
}

function buildSql({ userRows, campaignRows, memberRows }) {
  const lines = ['-- Generado por scripts/migrate-users.mjs', 'begin;', ''];

  for (const u of userRows) {
    lines.push(
      `insert into users (username, password_hash, is_active) values (${sqlString(u.username)}, ${sqlString(u.password_hash)}, true)\n` +
      '  on conflict (username) do update set password_hash = excluded.password_hash, is_active = true;'
    );
  }
  if (campaignRows.length) lines.push('');
  for (const c of campaignRows) {
    lines.push(
      `insert into campaigns (id, name, icon_url, created_by) values (${sqlString(c.id)}, ${sqlString(c.name)}, ${sqlString(c.icon_url)}, ${sqlString(c.created_by)})\n` +
      '  on conflict (id) do update set name = excluded.name, icon_url = excluded.icon_url;'
    );
  }
  if (memberRows.length) lines.push('');
  for (const m of memberRows) {
    lines.push(
      `insert into campaign_members (campaign_id, username, role) values (${sqlString(m.campaign_id)}, ${sqlString(m.username)}, ${sqlString(m.role)})\n` +
      '  on conflict (campaign_id, username) do update set role = excluded.role;'
    );
  }

  lines.push('', 'commit;', '');
  return lines.join('\n');
}

async function writeToSupabase({ userRows, campaignRows, memberRows }) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) {
    fail(
      'Faltan NEXT_PUBLIC_SUPABASE_URL o SUPABASE_SERVICE_ROLE_KEY.\n' +
      '   Ejecuta con: node --env-file=.env.local scripts/migrate-users.mjs\n' +
      '   o usa --dry-run para generar el SQL.'
    );
  }

  const supabase = createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  // Orden obligatorio por las claves foráneas: usuarios → campañas → miembros.
  const steps = [
    ['users', userRows, 'username'],
    ['campaigns', campaignRows, 'id'],
    ['campaign_members', memberRows, 'campaign_id,username'],
  ];

  for (const [table, rows, onConflict] of steps) {
    if (rows.length === 0) continue;
    const { error } = await supabase.from(table).upsert(rows, { onConflict });
    if (error) {
      fail(
        `Error escribiendo en "${table}": ${error.message}\n` +
        '   ¿Ejecutaste antes supabase/migrations/001_rework_campanas.sql?'
      );
    }
    console.log(`   ✓ ${table}: ${rows.length}`);
  }
}

// ─── Main ───────────────────────────────────────────────────────────────────
async function main() {
  const config = loadConfig();
  const rows = await buildRows(config);
  const stamp = timestamp();

  console.log(dryRun ? '\n🧪 Modo --dry-run: no se toca Supabase\n' : '\n🚀 Escribiendo en Supabase\n');

  if (dryRun) {
    mkdirSync(OUT_DIR, { recursive: true });
    const sqlPath = join(OUT_DIR, `seed-${stamp}.sql`);
    writeFileSync(sqlPath, buildSql(rows), { mode: 0o600 });
    console.log(`   SQL generado en ${sqlPath}`);
    console.log('   Pégalo en Supabase → SQL Editor. Contiene hashes: bórralo después.');
  } else {
    await writeToSupabase(rows);
  }

  const passwordsPath = writePasswords(rows.credentials, stamp);

  console.log('\n🔑 Contraseñas nuevas:\n');
  const width = Math.max(...rows.credentials.map(c => c.username.length));
  for (const c of rows.credentials) {
    console.log(`   ${c.username.padEnd(width)}  ${c.password}`);
  }
  console.log(`\n   Guardadas en ${passwordsPath}`);
  console.log('   Repártelas por privado y borra el archivo.\n');
}

main().catch(err => fail(err.stack || String(err)));
