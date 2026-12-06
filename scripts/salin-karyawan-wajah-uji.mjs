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
const columns = ['id','employee_id','full_name','email','phone','identity_type','identity_number','join_date','employment_status','position_id','department_id','work_location','avatar_url','created_at','updated_at'];
const allowedStatus = new Set(['PERMANENT','CONTRACT','PROBATION','INTERN','RESIGNED','TERMINATED']);

export function referencesMatch(employee, sourcePositions, neonPositions, sourceDepartments, neonDepartments) {
  const sourcePosition = sourcePositions.get(employee.position_id);
  const neonPosition = neonPositions.get(employee.position_id);
  const sourceDepartment = sourceDepartments.get(employee.department_id);
  const neonDepartment = neonDepartments.get(employee.department_id);
  return Boolean(sourcePosition && neonPosition && sourceDepartment && neonDepartment &&
    sourcePosition.title === neonPosition.title && sourceDepartment.name === neonDepartment.name);
}

async function readAll(client, table, fields) {
  const rows = [];
  for (let start = 0; ; start += 500) {
    const result = await client.from(table).select(fields).order('id').range(start, start + 499);
    if (result.error || !result.data) throw new Error('Data sumber tidak dapat dibaca.');
    rows.push(...result.data);
    if (result.data.length < 500) return rows;
  }
}

export async function copyEmployees() {
  const target = process.env.MIGRATION_NEON_DATABASE_URL;
  if (!target || !isTestBranch(target)) throw new Error('Target harus branch Neon uji yang ditentukan.');
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error('Konfigurasi sumber belum lengkap.');
  const source = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const [templates, employees, positions, departments] = await Promise.all([
    readAll(source, 'd3_face_biometric_templates', 'id,employee_id'),
    readAll(source, 'd3_employee', [...columns,'contact_email'].join(',')),
    readAll(source, 'd3_positions', 'id,title'),
    readAll(source, 'd3_departments', 'id,name'),
  ]);
  const pool = new Pool({ connectionString: target });
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const [targetEmployees, targetPositions, targetDepartments] = await Promise.all([
      client.query('SELECT id,employee_id,email FROM public.d3_employee'),
      client.query('SELECT id,title FROM public.d3_positions'),
      client.query('SELECT id,name FROM public.d3_departments'),
    ]);
    const map = (rows) => new Map(rows.map((row) => [row.id, row]));
    const candidates = new Set(templates.map((row) => row.employee_id));
    const existing = new Set(targetEmployees.rows.map((row) => row.id));
    const sourcePositions = map(positions), neonPositions = map(targetPositions.rows), sourceDepartments = map(departments), neonDepartments = map(targetDepartments.rows);
    let added = 0, present = 0, incomplete = 0, collision = 0;
    for (const employee of employees) {
      if (!candidates.has(employee.id)) continue;
      if (existing.has(employee.id)) { present++; continue; }
      if (employee.contact_email || !allowedStatus.has(employee.employment_status) || !referencesMatch(employee, sourcePositions, neonPositions, sourceDepartments, neonDepartments)) { incomplete++; continue; }
      const params = columns.map((_, i) => `$${i + 1}`);
      const result = await client.query(`INSERT INTO public.d3_employee (${columns.map((column) => `"${column}"`).join(',')}) VALUES (${params.join(',')}) ON CONFLICT DO NOTHING RETURNING id`, columns.map((column) => employee[column] ?? null));
      if (result.rowCount) { added++; existing.add(employee.id); } else collision++;
    }
    await client.query('COMMIT');
    console.log(JSON.stringify({ sudahAda: present, ditambahkan: added, referensiTidakLengkap: incomplete, konflikTidakDitimpa: collision }));
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
    await pool.end();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  copyEmployees().catch(() => { console.error('Salinan karyawan ke branch uji gagal; transaksi dibatalkan.'); process.exitCode = 1; });
}
