import { getNeonAuthPreview, getNeonAuthProfile } from '@/lib/neon-auth';
import { getNeonDatabase } from '@/lib/neon';
import { recordNeonDemoPasswordUpdate } from '@/lib/neon-activity';

const headers = { 'Cache-Control': 'private, no-store' };

export async function POST(request: Request) {
  const auth = getNeonAuthPreview();
  if (!auth) return new Response(null, { status: 404, headers });
  const origin = new URL(request.url).origin;
  if (request.headers.get('origin') !== origin) return new Response(null, { status: 403, headers });

  try {
    const admin = await getNeonAuthProfile(auth);
    if (admin.status === 'signed-out') return new Response(null, { status: 401, headers });
    if (admin.status !== 'allowed' || !admin.canRegister) return new Response(null, { status: 403, headers });

    const body = await request.json().catch(() => null);
    const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
    const password = typeof body?.password === 'string' ? body.password : '';
    if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || password.length < 12 || password.length > 128) {
      return Response.json({ message: 'Masukkan email akun demo dan kata sandi 12–128 karakter.' }, { status: 400, headers });
    }

    const handler = auth.handler();
    function callAdmin(operation: string, payload: object) {
      return handler.POST(new Request(new URL(`/api/auth/admin/${operation}`, request.url), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', origin, cookie: request.headers.get('cookie') ?? '' },
        body: JSON.stringify(payload),
      }), { params: Promise.resolve({ path: ['admin', operation] }) });
    }

    const updated = await getNeonDatabase().$transaction(async (db) => {
      await db.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${email}, 0))`;
      const matches = await db.$queryRaw<{ register_id: string; user_id: string }[]>`
        SELECT r.id AS register_id, u.id AS user_id
        FROM public.b2_register r
        JOIN neon_auth."user" u ON u.id = r.neon_auth_user_id
        WHERE lower(btrim(r.email)) = ${email}
          AND lower(btrim(u.email)) = ${email}
          AND r.is_active IS TRUE
          AND u."emailVerified" IS FALSE
          AND u.role = 'user'
        LIMIT 2
        FOR UPDATE OF r
      `;
      if (matches.length !== 1) return false;
      const { register_id: registerId, user_id: userId } = matches[0];

      const changed = await callAdmin('set-user-password', { userId, newPassword: password });
      if (!changed.ok) throw new Error('Password update rejected');
      const revoked = await callAdmin('revoke-user-sessions', { userId });
      if (!revoked.ok) throw new Error('Session revocation rejected');

      await db.$executeRaw`
        UPDATE public.b2_register SET neon_demo_password_enabled = true
        WHERE id = ${registerId}::uuid
      `;
      return true;
    }, { timeout: 15000 });

    if (!updated) {
      return Response.json({ message: 'Akun demo aktif yang terhubung ke Neon tidak ditemukan.' }, { status: 404, headers });
    }
    await recordNeonDemoPasswordUpdate(email, admin, request.headers);
    return new Response(null, { status: 204, headers });
  } catch {
    return Response.json({ message: 'Kata sandi akun demo belum dapat dikonfirmasi. Coba lagi.' }, { status: 503, headers });
  }
}
