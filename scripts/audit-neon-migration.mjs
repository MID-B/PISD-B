import { createRequire } from 'node:module';
import nextEnv from '@next/env';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createClient } from '@supabase/supabase-js';

nextEnv.loadEnvConfig(process.cwd());
const require = createRequire(import.meta.url);
const adapterRequire = createRequire(require.resolve('@prisma/adapter-neon'));
const { neon } = adapterRequire('@neondatabase/serverless');

const tables = [
  { name: 'b2_register', key: 'id' },
  { name: 'b1_activity', key: 'id' },
  { name: 'b3_log_login', key: 'id' },
  { name: 'd2_accepted_employees', key: 'application_id' },
  { name: 'd3_face_biometric_templates', key: 'auth_user_id' },
  { name: 'd3_employee', key: 'id' },
  { name: 'd3_positions', key: 'id' },
  { name: 'd3_departments', key: 'id' },
  { name: 'd1_job_positions', key: 'id' },
  { name: 'd1_kpi_definitions', key: 'id' },
  { name: 'd4_kpi_assessments', key: 'id' },
  { name: 'a1_customers', key: 'id' },
  { name: 'a3_tasks', key: 'id' },
  { name: 'b1_linechart', key: null },
  { name: 'b1_outstanding', key: null },
  { name: 'b1_vw_universal_issue', key: null },
  { name: 'b2_vw_require_employee', key: null },
];

export function compareKeys(source, destination) {
  const a = new Set(source);
  const b = new Set(destination);
  let matched = 0;
  for (const id of a) if (b.has(id)) matched++;
  return { matched, onlySupabase: a.size - matched, onlyNeon: b.size - matched };
}

export function compareProfileFields(source, destination) {
  const fields = ['auth_user_id', 'position_id', 'departement_id', 'is_active', 'employee_id', 'full_name', 'email', 'phone'];
  const targets = new Map(destination.map((row) => [String(row.id), row]));
  const differences = Object.fromEntries(fields.map((field) => [field, 0]));
  for (const row of source) {
    const match = targets.get(String(row.id));
    if (!match) continue;
    for (const field of fields) if ((row[field] ?? null) !== (match[field] ?? null)) differences[field]++;
  }
  return differences;
}

async function readSupabaseIds(client, table, key) {
  const ids = [];
  for (let start = 0; ; start += 1000) {
    const result = await client.from(table).select(key).order(key).range(start, start + 999);
    if (result.error || !result.data) throw new Error('Supabase gagal membaca ID');
    for (const row of result.data) if (row[key] != null) ids.push(String(row[key]));
    if (result.data.length < 1000) return ids;
  }
}

export async function audit() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const target = process.env.MIGRATION_NEON_DATABASE_URL;
  if (!url || !serviceKey || !target) throw new Error('Isi NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, dan MIGRATION_NEON_DATABASE_URL.');
  const source = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const sql = neon(target);
  let complete = true;
  let different = false;
  for (const { name, key } of tables) {
    try {
      const [supabaseCount, neonCount] = await Promise.all([
        source.from(name).select('*', { count: 'exact', head: true }),
        sql.query(`SELECT count(*)::int AS total FROM public."${name}"`),
      ]);
      if (supabaseCount.error || supabaseCount.count == null) throw new Error('Supabase gagal menghitung');
      const result = { tabel: name, supabase: supabaseCount.count, neon: neonCount[0].total };
      if (result.supabase !== result.neon) different = true;
      if (key) {
        const [sourceIds, targetRows] = await Promise.all([
          readSupabaseIds(source, name, key),
          sql.query(`SELECT "${key}"::text AS id FROM public."${name}" WHERE "${key}" IS NOT NULL`),
        ]);
        const comparison = compareKeys(sourceIds, targetRows.map((row) => row.id));
        if (comparison.onlySupabase || comparison.onlyNeon) different = true;
        Object.assign(result, comparison);
      }
      if (name === 'b2_register') {
        const columns = 'id,auth_user_id,position_id,departement_id,is_active,employee_id,full_name,email,phone';
        const [profiles, neonProfiles] = await Promise.all([
          source.from(name).select(columns),
          sql.query(`SELECT ${columns} FROM public.b2_register`),
        ]);
        if (profiles.error || !profiles.data || profiles.data.length !== supabaseCount.count) {
          throw new Error('Profil tidak lengkap untuk dibandingkan.');
        }
        const fields = compareProfileFields(profiles.data, neonProfiles);
        if (Object.values(fields).some((count) => count > 0)) different = true;
        Object.assign(result, { profileFieldDifferences: fields });
      }
      console.log(JSON.stringify(result));
    } catch {
      complete = false;
      console.log(JSON.stringify({ tabel: name, error: 'Tidak dapat dibandingkan; periksa tabel, kolom, dan izin.' }));
    }
  }
  if (!complete) process.exitCode = 1;
  else if (different) process.exitCode = 2;
  console.log('Perbandingan jumlah dan ID tidak membuktikan kesamaan isi, akses, maupun sinkronisasi.');
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  audit().catch(() => { console.error('Audit gagal. Periksa konfigurasi dan koneksi.'); process.exitCode = 1; });
}
