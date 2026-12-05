import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { randomUUID } from 'node:crypto';
import nextEnv from '@next/env';
import { createClient } from '@supabase/supabase-js';

nextEnv.loadEnvConfig(process.cwd());
const require = createRequire(import.meta.url);
const adapterRequire = createRequire(require.resolve('@prisma/adapter-neon'));
const { Pool, neonConfig } = adapterRequire('@neondatabase/serverless');
neonConfig.webSocketConstructor = globalThis.WebSocket;

// This script is intentionally limited to the isolated test branch, never production.
const TEST_HOST = 'ep-lingering-brook-bib504cm-pooler.c-5.ap-southeast-1.aws.neon.tech';
const TABLES = [
  { name: 'b1_activity', columns: ['id', 'user_id', 'register_id', 'action', 'description', 'ip_address', 'user_agent', 'created_at'] },
  { name: 'b3_log_login', columns: ['id', 'register_id', 'nama', 'email', 'position', 'departement', 'waktu_login', 'waktu_logout', 'created_at', 'tanggal_login', 'tanggal_logout', 'last_seen_at'] },
];

export function isTestBranch(url) {
  try { return new URL(url).hostname === TEST_HOST; } catch { return false; }
}

async function getSourceRows(source, name, columns) {
  const rows = [];
  for (let start = 0; ; start += 1000) {
    const result = await source.from(name).select(columns.join(',')).order('id').range(start, start + 999);
    if (result.error || !result.data) throw new Error(`Gagal membaca ${name} dari Supabase.`);
    rows.push(...result.data);
    if (result.data.length < 1000) return rows;
  }
}

export async function copyLogs() {
  const target = process.env.MIGRATION_NEON_DATABASE_URL;
  if (!target || !isTestBranch(target)) throw new Error('Target harus branch Neon uji migrasi yang telah disiapkan.');
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error('Konfigurasi sumber Supabase belum lengkap.');
  const source = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const sourceRows = await Promise.all(TABLES.map((table) => getSourceRows(source, table.name, table.columns)));
  const pool = new Pool({ connectionString: target });
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const profiles = await client.query('SELECT id::text FROM public.b2_register');
    const profileIds = new Set(profiles.rows.map((row) => row.id));
    const report = [];
    for (let i = 0; i < TABLES.length; i++) {
      const { name, columns } = TABLES[i];
      const existing = await client.query(`SELECT id::text FROM public."${name}"`);
      const existingIds = new Set(existing.rows.map((row) => row.id));
      const missing = sourceRows[i].filter((row) => !existingIds.has(String(row.id)));
      const eligible = missing.filter((row) => !row.register_id || profileIds.has(String(row.register_id)));
      let inserted = 0;
      for (let start = 0; start < eligible.length; start += 100) {
        const batch = eligible.slice(start, start + 100);
        const params = [];
        const values = batch.map((row) => `(${columns.map((column) => { params.push(row[column] ?? null); return `$${params.length}`; }).join(',')})`).join(',');
        const result = await client.query(`INSERT INTO public."${name}" (${columns.map((column) => `"${column}"`).join(',')}) VALUES ${values} ON CONFLICT DO NOTHING RETURNING id`, params);
        inserted += result.rowCount;
      }
      report.push({ tabel: name, sumber: sourceRows[i].length, sudahAda: sourceRows[i].length - missing.length, ditambahkan: inserted, tanpaProfil: missing.length - eligible.length, konflikTidakDitimpa: eligible.length - inserted });
    }
    await client.query('COMMIT');
    for (const result of report) console.log(JSON.stringify(result));
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
    await pool.end();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  copyLogs().catch(() => { console.error(`Salinan riwayat ke branch uji gagal (referensi ${randomUUID()}); transaksi dibatalkan.`); process.exitCode = 1; });
}
