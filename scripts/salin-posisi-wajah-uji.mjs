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
const columns = ['id', 'code', 'title', 'department_id', 'created_at', 'is_global'];

export function positionIsSafe(position, sourceDepartments, neonDepartments, existingPositions) {
  if (!position || !position.id || !position.code || !position.title || position.created_at == null || typeof position.is_global !== 'boolean') return false;
  if (existingPositions.some((row) => row.id === position.id || row.code === position.code || row.title === position.title)) return false;
  if (!position.department_id) return true;
  const source = sourceDepartments.get(position.department_id), target = neonDepartments.get(position.department_id);
  return Boolean(source && target && source.name === target.name);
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

export async function copyPositions() {
  const target = process.env.MIGRATION_NEON_DATABASE_URL;
  if (!target || !isTestBranch(target)) throw new Error('Target harus branch Neon uji yang ditentukan.');
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) throw new Error('Konfigurasi sumber belum lengkap.');
  const source = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
  const [templates, employees, positions, departments] = await Promise.all([
    readAll(source, 'd3_face_biometric_templates', 'id,employee_id'),
    readAll(source, 'd3_employee', 'id,position_id'),
    readAll(source, 'd3_positions', columns.join(',')),
    readAll(source, 'd3_departments', 'id,name'),
  ]);
  const pool = new Pool({ connectionString: target });
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const [neonEmployees, neonPositions, neonDepartments] = await Promise.all([
      client.query('SELECT id FROM public.d3_employee'),
      client.query('SELECT id,code,title FROM public.d3_positions'),
      client.query('SELECT id,name FROM public.d3_departments'),
    ]);
    const existingEmployees = new Set(neonEmployees.rows.map((row) => row.id));
    const employeeById = new Map(employees.map((row) => [row.id, row]));
    const positionById = new Map(positions.map((row) => [row.id, row]));
    const sourceDepartments = new Map(departments.map((row) => [row.id, row]));
    const targetDepartments = new Map(neonDepartments.rows.map((row) => [row.id, row]));
    const neededPositions = new Set(templates.filter((row) => !existingEmployees.has(row.employee_id)).map((row) => employeeById.get(row.employee_id)?.position_id));
    let added = 0, alreadyPresent = 0, blocked = 0;
    for (const id of neededPositions) {
      if (!id) { blocked++; continue; }
      if (neonPositions.rows.some((row) => row.id === id)) { alreadyPresent++; continue; }
      const position = positionById.get(id);
      if (!positionIsSafe(position, sourceDepartments, targetDepartments, neonPositions.rows)) { blocked++; continue; }
      const params = columns.map((_, index) => `$${index + 1}`);
      const result = await client.query(`INSERT INTO public.d3_positions (${columns.map((column) => `"${column}"`).join(',')}) VALUES (${params.join(',')}) ON CONFLICT DO NOTHING RETURNING id`, columns.map((column) => position[column] ?? null));
      if (result.rowCount) { added++; neonPositions.rows.push(position); } else blocked++;
    }
    await client.query('COMMIT');
    console.log(JSON.stringify({ ditambahkan: added, sudahAda: alreadyPresent, tidakDisalin: blocked }));
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
    await pool.end();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  copyPositions().catch(() => { console.error('Salinan posisi ke branch uji gagal; transaksi dibatalkan.'); process.exitCode = 1; });
}
