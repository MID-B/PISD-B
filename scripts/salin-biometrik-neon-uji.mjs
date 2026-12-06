import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import nextEnv from '@next/env';
import { createClient } from '@supabase/supabase-js';
import { isTestBranch } from './salin-log-neon-uji.mjs';

nextEnv.loadEnvConfig(process.cwd());
const require = createRequire(import.meta.url);
const adapterRequire = createRequire(require.resolve('@prisma/adapter-neon'));
const { Pool, neonConfig } = adapterRequire('@neondatabase/serverless');
neonConfig.webSocketConstructor = globalThis.WebSocket;
const fields = ['id', 'employee_id', 'auth_user_id', 'embedding_model', 'embedding_version', 'descriptors', 'enrollment_quality', 'enrolled_at', 'updated_at', 'sample_paths'];
const jsonFields = new Set(['descriptors', 'enrollment_quality', 'sample_paths']);

export function matchingEmployee(source, target) {
  return Boolean(source && target && source.id === target.id && ['employee_id', 'full_name', 'email'].every((field) => (source[field] ?? null) === (target[field] ?? null)));
}

function canonical(value) {
  if (Array.isArray(value)) return value.map(canonical);
  if (value && typeof value === 'object') return Object.fromEntries(Object.keys(value).sort().map((key) => [key, canonical(value[key])]));
  return value;
}

export function matchingTemplate(source, target) {
  return Boolean(target && fields.filter((field) => field !== 'id' && field !== 'enrolled_at' && field !== 'updated_at')
    .every((field) => JSON.stringify(canonical(source[field] ?? null)) === JSON.stringify(canonical(target[field] ?? null))));
}

async function readAll(client, table, columns, orderColumn) {
  const rows = [];
  for (let offset = 0; ; offset += 1000) {
    const result = await client.from(table).select(columns).order(orderColumn).range(offset, offset + 999);
    if (result.error || !result.data) throw new Error('Pembacaan data sumber gagal.');
    rows.push(...result.data);
    if (result.data.length < 1000) return rows;
  }
}

export async function copyBiometrics() {
  const target = process.env.MIGRATION_NEON_DATABASE_URL;
  if (!target || !isTestBranch(target)) throw new Error('Target harus branch Neon uji yang ditentukan.');
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) throw new Error('Konfigurasi sumber belum lengkap.');
  const source = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
  const [templates, employees] = await Promise.all([
    readAll(source, 'd3_face_biometric_templates', fields.join(','), 'id'),
    readAll(source, 'd3_employee', 'id,employee_id,full_name,email', 'id'),
  ]);
  const sourceEmployees = new Map(employees.map((employee) => [employee.id, employee]));
  const pool = new Pool({ connectionString: target });
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const [employeesResult, templatesResult] = await Promise.all([
      client.query('SELECT id,employee_id,full_name,email FROM public.d3_employee'),
      client.query('SELECT id,employee_id,auth_user_id,embedding_model,embedding_version,descriptors,enrollment_quality,enrolled_at,updated_at,sample_paths FROM public.d3_face_biometric_templates'),
    ]);
    const neonEmployees = new Map(employeesResult.rows.map((employee) => [employee.id, employee]));
    const existingIds = new Map(templatesResult.rows.map((row) => [row.id, row]));
    const existingAuth = new Map(templatesResult.rows.map((row) => [row.auth_user_id, row]));
    let added = 0, alreadyPresent = 0, unmatched = 0, conflict = 0;
    for (const row of templates) {
      const existing = existingAuth.get(row.auth_user_id) ?? existingIds.get(row.id);
      if (existing) {
        if (matchingTemplate(row, existing)) alreadyPresent++; else conflict++;
        continue;
      }
      if (!matchingEmployee(sourceEmployees.get(row.employee_id), neonEmployees.get(row.employee_id))) { unmatched++; continue; }
      const values = fields.map((field) => jsonFields.has(field) ? JSON.stringify(row[field]) : row[field]);
      const params = fields.map((field, i) => `$${i + 1}${jsonFields.has(field) ? '::jsonb' : ''}`);
      const result = await client.query(`INSERT INTO public.d3_face_biometric_templates (${fields.map((field) => `"${field}"`).join(',')}) VALUES (${params.join(',')}) ON CONFLICT DO NOTHING RETURNING id`, values);
      if (result.rowCount) added++; else conflict++;
    }
    await client.query('COMMIT');
    console.log(JSON.stringify({ sumber: templates.length, sudahAda: alreadyPresent, ditambahkan: added, referensiTidakCocok: unmatched, konflikTidakDitimpa: conflict }));
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
    await pool.end();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  copyBiometrics().catch(() => { console.error('Salinan ke branch uji gagal; transaksi dibatalkan.'); process.exitCode = 1; });
}
