import { randomBytes, randomUUID } from 'node:crypto';
import { recordNeonAuthActivity } from '@/lib/neon-activity';
import { getNeonAuthPreview, getNeonAuthProfile } from '@/lib/neon-auth';
import { getNeonDatabase } from '@/lib/neon';

const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const headers = { 'Cache-Control': 'private, no-store' };

export async function POST(request: Request) {
  const auth = getNeonAuthPreview();
  if (!auth) return new Response(null, { status: 404, headers });
  if (request.headers.get('origin') !== new URL(request.url).origin) {
    return new Response(null, { status: 403, headers });
  }
  const body = await request.json().catch(() => null);
  const fullName = typeof body?.fullName === 'string' ? body.fullName.trim() : '';
  const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
  const phone = typeof body?.phone === 'string' ? body.phone.trim() : '';
  const { employmentStatus, positionId, departmentId } = body ?? {};
  if (!fullName || fullName.length > 100 || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
    || !/^\+?[0-9]{8,16}$/.test(phone) || !['probation', 'permanent'].includes(employmentStatus)
    || typeof positionId !== 'string' || !uuid.test(positionId) || typeof departmentId !== 'string' || !uuid.test(departmentId)) {
    return Response.json({ message: 'Periksa kembali data karyawan.' }, { status: 400, headers });
  }

  try {
    const profile = await getNeonAuthProfile(auth);
    if (profile.status === 'signed-out') return new Response(null, { status: 401, headers });
    if (profile.status !== 'allowed' || !profile.canRegister) return new Response(null, { status: 403, headers });

    const result = await getNeonDatabase().$transaction(async (db) => {
      // Serialize registrations for the same email while provisioning a managed identity.
      await db.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${email}, 0))`;
      const [check] = await db.$queryRaw<{ existing: boolean; valid: boolean }[]>`
        SELECT EXISTS (SELECT 1 FROM public.b2_register WHERE lower(btrim(email)) = ${email}) AS existing,
          EXISTS (SELECT 1 FROM public.d3_positions p JOIN public.d3_departments d ON d.id = ${departmentId}::uuid
            WHERE p.id = ${positionId}::uuid AND (p.department_id = d.id OR p.is_global IS TRUE)) AS valid
      `;
      if (check.existing) return { message: 'Email sudah terdaftar.', status: 409 };
      if (!check.valid) return { message: 'Posisi dan departemen tidak cocok.', status: 400 };

      const registerId = randomUUID();
      const [row] = await db.$queryRaw<{ employee_id: string | null }[]>`
        INSERT INTO public.b2_register (id, full_name, email, phone, employment_status, position_id, departement_id)
        VALUES (${registerId}::uuid, ${fullName}, ${email}, ${phone}, ${employmentStatus},
          ${positionId}::uuid, ${departmentId}::uuid)
        RETURNING employee_id
      `;
      if (!row?.employee_id) throw new Error('Employee ID tidak terbentuk.');

      const response = await auth.handler().POST(new Request(new URL('/api/auth/admin/create-user', request.url), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          cookie: request.headers.get('cookie') ?? '',
          origin: new URL(request.url).origin,
        },
        body: JSON.stringify({ email, name: fullName, password: randomBytes(24).toString('base64url'), role: 'user' }),
      }), { params: Promise.resolve({ path: ['admin', 'create-user'] }) });
      const data = await response.json().catch(() => null);
      const userId = data?.user?.id;
      if (!response.ok || typeof userId !== 'string' || !uuid.test(userId)) throw new Error('Identitas Neon belum dapat dibuat.');
      await db.$executeRaw`
        UPDATE public.b2_register SET neon_auth_user_id = ${userId}::uuid WHERE id = ${registerId}::uuid
      `;
      return { employeeId: row.employee_id, status: 201 };
    }, { timeout: 15000 });

    if (result.status === 201) await recordNeonAuthActivity('Register', profile, request.headers);
    return Response.json(result, { status: result.status, headers });
  } catch {
    return Response.json({ message: 'Registrasi belum berhasil. Periksa status akun sebelum mencoba lagi.' }, { status: 503, headers });
  }
}
