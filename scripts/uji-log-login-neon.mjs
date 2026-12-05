import { createRequire } from 'node:module';
import { randomUUID } from 'node:crypto';
import nextEnv from '@next/env';
import { isTestBranch } from './salin-log-neon-uji.mjs';

nextEnv.loadEnvConfig(process.cwd());
const require = createRequire(import.meta.url);
const adapterRequire = createRequire(require.resolve('@prisma/adapter-neon'));
const { Pool, neonConfig } = adapterRequire('@neondatabase/serverless');
neonConfig.webSocketConstructor = globalThis.WebSocket;

async function testLoginLog() {
  const target = process.env.MIGRATION_NEON_DATABASE_URL;
  if (!target || !isTestBranch(target)) throw new Error('Target harus branch Neon uji yang ditentukan.');
  const pool = new Pool({ connectionString: target });
  const client = await pool.connect();
  const id = randomUUID();
  let transactionOpen = false;
  try {
    await client.query('BEGIN');
    transactionOpen = true;
    await client.query('INSERT INTO public.b2_register (id, auth_user_id, email, full_name, is_active) VALUES ($1,$1,$2,$3,true)', [id, `uji-${id}@example.invalid`, 'Akun Uji']);
    const login = await client.query(`
      INSERT INTO public.b3_log_login (register_id, nama, email, position, departement, tanggal_login, waktu_login, last_seen_at)
      SELECT r.id, r.full_name, r.email, p.title, d.name, (now() AT TIME ZONE 'Asia/Jakarta')::date,
        (now() AT TIME ZONE 'Asia/Jakarta')::time, now()
      FROM public.b2_register r
      LEFT JOIN public.d3_positions p ON p.id = r.position_id
      LEFT JOIN public.d3_departments d ON d.id = r.departement_id
      WHERE r.id = $1
      ON CONFLICT (register_id, tanggal_login) DO UPDATE SET
        nama = excluded.nama, email = excluded.email, position = excluded.position,
        departement = excluded.departement, waktu_login = excluded.waktu_login,
        tanggal_logout = NULL, waktu_logout = NULL, last_seen_at = excluded.last_seen_at
      RETURNING id`, [id]);
    if (login.rowCount !== 1) throw new Error('Pencatatan login gagal.');
    const heartbeat = await client.query(`
      UPDATE public.b3_log_login SET last_seen_at = now(), tanggal_logout = NULL, waktu_logout = NULL
      WHERE register_id = $1 AND tanggal_login = (now() AT TIME ZONE 'Asia/Jakarta')::date
        AND waktu_logout IS NULL AND tanggal_logout IS NULL`, [id]);
    if (heartbeat.rowCount !== 1) throw new Error('Heartbeat gagal.');
    const logout = await client.query(`
      UPDATE public.b3_log_login AS log SET tanggal_logout = (now() AT TIME ZONE 'Asia/Jakarta')::date,
        waktu_logout = (now() AT TIME ZONE 'Asia/Jakarta')::time, last_seen_at = now()
      FROM public.b2_register AS r WHERE log.register_id = r.id
        AND (r.auth_user_id = $1 OR (r.auth_user_id IS NULL AND r.id = $1))
        AND log.tanggal_login = (now() AT TIME ZONE 'Asia/Jakarta')::date`, [id]);
    if (logout.rowCount !== 1) throw new Error('Pencatatan logout gagal.');
    await client.query('ROLLBACK');
    transactionOpen = false;
    const check = await client.query('SELECT count(*)::int AS total FROM public.b2_register WHERE id = $1', [id]);
    if (check.rows[0].total !== 0) throw new Error('Rollback data uji gagal.');
    console.log('Login, heartbeat, logout berhasil; data uji telah di-rollback.');
  } finally {
    if (transactionOpen) await client.query('ROLLBACK').catch(() => {});
    client.release();
    await pool.end();
  }
}

testLoginLog().catch((error) => { console.error(`Uji log gagal: ${error.message}`); process.exitCode = 1; });
