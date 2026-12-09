import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import pg from 'pg';
import ts from 'typescript';

const connectionString = process.env.SMKI_TEST_DATABASE_URL;
test('login, heartbeat, logout and activity use the local PostgreSQL test database', { skip: !connectionString }, async () => {
  const url = new URL(connectionString);
  if (!['127.0.0.1', 'localhost', '::1'].includes(url.hostname) || url.pathname !== '/aiven_views_test') {
    throw new Error('SMKI_TEST_DATABASE_URL must point to the isolated local aiven_views_test database.');
  }
  const db = new pg.Client({ connectionString });
  await db.connect();
  await db.query('BEGIN');
  try {
    await db.query('CREATE UNIQUE INDEX smki_test_login_pair ON public.b3_log_login(register_id, tanggal_login)');
    const registerId = '00000000-0000-0000-0000-000000000001';
    const authId = '00000000-0000-0000-0000-000000000002';
    await db.query('INSERT INTO public.b2_register (id, auth_user_id, full_name, email) VALUES ($1, $2, $3, $4)', [registerId, authId, 'Akun Uji', 'test@example.invalid']);
    const query = async (strings, ...args) => {
      const statement = strings.reduce((result, part, i) => result + (i ? `$${i}` : '') + part, '');
      return db.query(statement, args);
    };
    const prisma = {
      $queryRaw: async (...args) => (await query(...args)).rows,
      $executeRaw: async (...args) => (await query(...args)).rowCount,
    };
    const source = readFileSync(new URL('../../lib/neon-login-log.ts', import.meta.url), 'utf8');
    const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;
    const api = {};
    runInNewContext(code, { exports: api, require: name => name === '@/lib/neon' ? { getNeonDatabase: () => prisma } : {} });
    const id = await api.logNeonLogin(registerId);
    assert.ok(id);
    assert.equal(await api.logNeonLogin(registerId), id);
    assert.equal(await api.heartbeatNeonLogin(registerId, false), true);
    assert.equal(await api.closeNeonLogin(authId), true);
    const row = await db.query('SELECT id, created_at, tanggal_logout FROM public.b3_log_login WHERE id=$1', [id]);
    assert.equal(row.rows.length, 1);
    assert.ok(row.rows[0].created_at);
    assert.ok(row.rows[0].tanggal_logout);
    await db.query('INSERT INTO public.b1_activity (id, created_at, user_id, register_id, action, description) VALUES (gen_random_uuid(), now(), $1, $2, $3, $4)', [authId, registerId, 'Login', 'Aktivitas uji']);
    const activity = await db.query('SELECT count(*)::integer AS count FROM public.b1_activity WHERE register_id=$1', [registerId]);
    assert.equal(activity.rows[0].count, 1);
  } finally {
    await db.query('ROLLBACK');
    await db.end();
  }
});
