import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import pg from 'pg';
import ts from 'typescript';

const connectionString = process.env.SMKI_TEST_DATABASE_URL;

test('account sync and delete use the local PostgreSQL test database', { skip: !connectionString }, async () => {
  const url = new URL(connectionString);
  if (!['127.0.0.1', 'localhost', '::1'].includes(url.hostname) || url.pathname !== '/aiven_views_test') {
    throw new Error('SMKI_TEST_DATABASE_URL must point to the isolated local aiven_views_test database.');
  }
  const db = new pg.Client({ connectionString });
  await db.connect();
  await db.query('BEGIN');
  try {
    await db.query('ALTER TABLE public.b2_register ADD CONSTRAINT smki_test_register_pkey PRIMARY KEY (id)');
    await db.query('CREATE TABLE public.smki_test_account_ref (register_id uuid REFERENCES public.b2_register(id))');

    const tagged = async (strings, ...args) => {
      const statement = strings.reduce((result, part, i) => result + (i ? `$${i}` : '') + part, '');
      return (await db.query(statement, args)).rowCount;
    };
    let savepoint = 0;
    const prisma = {
      $executeRaw: tagged,
      $executeRawUnsafe: async (statement, ...args) => (await db.query(statement, args)).rowCount,
      $transaction: async (work) => {
        const name = `smki_test_tx_${++savepoint}`;
        await db.query(`SAVEPOINT ${name}`);
        try {
          const result = await work(prisma);
          await db.query(`RELEASE SAVEPOINT ${name}`);
          return result;
        } catch (error) {
          await db.query(`ROLLBACK TO SAVEPOINT ${name}`);
          throw error;
        }
      },
    };

    const supabaseRows = new Map();
    let supabaseDeleteResult = null;
    let supabaseDeletes = 0;
    let accessStatus = 200;
    const fakeClient = {
      from: () => ({
        select: () => ({ eq: (_column, id) => ({ maybeSingle: async () => ({ data: supabaseRows.get(id) ?? null, error: null }) }) }),
        delete: () => ({
          eq: (_column, id) => ({
            select: async () => {
              supabaseDeletes++;
              return supabaseDeleteResult ?? { data: [{ id }], error: null };
            },
          }),
        }),
      }),
    };

    process.env.NEXT_PUBLIC_SUPABASE_URL ??= 'http://supabase.test';
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ??= 'test-key';
    const source = readFileSync(new URL('../../app/api/smki/accounts/sync/route.ts', import.meta.url), 'utf8');
    const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
    const route = {};
    const modules = {
      '@supabase/supabase-js': { createClient: () => fakeClient },
      '@/lib/mid-data-source': { useNeonActivityEvents: true },
      '@/lib/neon': { getNeonDatabase: () => prisma },
      '@/lib/report-access': { checkReportAccess: async () => accessStatus },
    };
    runInNewContext(code, { exports: route, require: (name) => modules[name], process, Request, Response, JSON });

    const call = (method, id) => route[method](new Request('http://localhost/api/smki/accounts/sync', {
      method,
      headers: { Authorization: 'Bearer test-token', 'Content-Type': 'application/json' },
      body: JSON.stringify({ id }),
    }));
    const aivenRow = async (id) => (await db.query(
      'SELECT full_name, email, is_active, password, employment_status FROM public.b2_register WHERE id = $1', [id],
    )).rows[0];

    const id = '00000000-0000-0000-0000-0000000000a1';
    supabaseRows.set(id, {
      id, created_at: '2026-12-09T01:00:00Z', employee_id: 'EMP-T1', full_name: 'Akun Uji', email: 'uji@example.invalid',
      phone: '081200000000', employment_status: 'Permanent', position_id: null, departement_id: null,
      password: 'uji-lokal', is_active: true, auth_user_id: null, registration_status: null,
      resolved_role: null, approved_at: null, app_role: null,
    });

    // Buat akun: baris baru tersalin ke Aiven.
    assert.equal((await call('POST', id)).status, 200);
    assert.deepEqual(await aivenRow(id), {
      full_name: 'Akun Uji', email: 'uji@example.invalid', is_active: true, password: 'uji-lokal', employment_status: 'Permanent',
    });

    // Ubah dan nonaktifkan: baris yang sama diperbarui.
    supabaseRows.set(id, { ...supabaseRows.get(id), full_name: 'Akun Uji Ubah', is_active: false });
    assert.equal((await call('POST', id)).status, 200);
    assert.equal((await aivenRow(id)).full_name, 'Akun Uji Ubah');
    assert.equal((await aivenRow(id)).is_active, false);
    assert.equal((await db.query('SELECT count(*)::int AS n FROM public.b2_register WHERE id = $1', [id])).rows[0].n, 1);

    // Tanpa hak akses SMKI: ditolak dan tidak menyentuh database.
    accessStatus = 403;
    assert.equal((await call('POST', id)).status, 403);
    assert.equal((await call('DELETE', id)).status, 403);
    accessStatus = 200;
    assert.equal(supabaseDeletes, 0);

    // Hapus ditolak karena masih dipakai data lain: Supabase tidak disentuh, akun Aiven tetap ada.
    await db.query('INSERT INTO public.smki_test_account_ref (register_id) VALUES ($1)', [id]);
    let response = await call('DELETE', id);
    assert.equal(response.status, 409);
    assert.equal((await response.json()).code, '23503');
    assert.equal(supabaseDeletes, 0);
    assert.ok(await aivenRow(id));
    await db.query('DELETE FROM public.smki_test_account_ref');

    // Supabase menolak hapus: penghapusan di Aiven dibatalkan.
    supabaseDeleteResult = { data: null, error: { code: '42501', message: 'ditolak' } };
    response = await call('DELETE', id);
    assert.equal(response.status, 409);
    assert.equal((await response.json()).code, '42501');
    assert.equal(supabaseDeletes, 1);
    assert.ok(await aivenRow(id));

    // Hapus berhasil: akun hilang dari Aiven setelah Supabase berhasil.
    supabaseDeleteResult = null;
    assert.equal((await call('DELETE', id)).status, 200);
    assert.equal(supabaseDeletes, 2);
    assert.equal(await aivenRow(id), undefined);
  } finally {
    await db.query('ROLLBACK');
    await db.end();
  }
});
