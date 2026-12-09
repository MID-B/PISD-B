import { createClient } from '@supabase/supabase-js';
import { useNeonActivityEvents } from '@/lib/mid-data-source';
import { getNeonDatabase } from '@/lib/neon';
import { checkReportAccess } from '@/lib/report-access';

const headers = { 'Cache-Control': 'private, no-store' };
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const columns = [
  'id', 'created_at', 'employee_id', 'full_name', 'email', 'phone', 'employment_status',
  'position_id', 'departement_id', 'password', 'is_active', 'auth_user_id',
  'registration_status', 'resolved_role', 'approved_at', 'app_role',
] as const;
// Kolom wajib isi yang punya nilai bawaan di Aiven; dilewati bila Supabase mengirim null.
const defaultedColumns = new Set(['registration_status', 'app_role']);

class SupabaseDeleteError extends Error {
  constructor(readonly code: string, message: string) {
    super(message);
  }
}

async function authorize(request: Request) {
  if (!useNeonActivityEvents) return { status: 404 } as const;
  const token = request.headers.get('authorization')?.match(/^Bearer\s+(\S+)$/i)?.[1];
  if (!token) return { status: 401 } as const;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return { status: 503 } as const;
  const client = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
  const status = await checkReportAccess(client, token, 'SMKI');
  if (status !== 200) return { status } as const;
  const body = await request.json().catch(() => null) as { id?: unknown } | null;
  const id = typeof body?.id === 'string' && uuidPattern.test(body.id) ? body.id : null;
  if (!id) return { status: 400 } as const;
  return { client, id };
}

function databaseErrorCode(error: unknown) {
  const seen = new Set<unknown>();
  let current = error as { code?: unknown; meta?: { code?: unknown }; cause?: unknown; message?: unknown } | undefined;
  while (current && typeof current === 'object' && !seen.has(current)) {
    seen.add(current);
    for (const value of [current.code, current.meta?.code]) {
      if (value === '23503' || value === '23001' || value === 'P2003') return '23503';
    }
    if (typeof current.message === 'string' && /23503|23001|foreign key/i.test(current.message)) return '23503';
    current = current.cause as typeof current;
  }
  return null;
}

// Menyalin satu akun dari Supabase ke Aiven setelah buat, ubah, atau aktif/nonaktif berhasil.
export async function POST(request: Request) {
  try {
    const access = await authorize(request);
    if ('status' in access) return new Response(null, { status: access.status, headers });
    const { data, error } = await access.client
      .from('b2_register')
      .select(columns.join(', '))
      .eq('id', access.id)
      .maybeSingle();
    if (error) return new Response(null, { status: 503, headers });
    if (!data) return new Response(null, { status: 404, headers });

    const row = data as unknown as Record<(typeof columns)[number], unknown>;
    const included = columns.filter((column) => !(defaultedColumns.has(column) && row[column] == null));
    const values = included.map((column) => row[column] ?? null);
    const placeholders = included.map((_, index) => `$${index + 1}`).join(', ');
    const updates = included.filter((column) => column !== 'id')
      .map((column) => `${column} = EXCLUDED.${column}`).join(', ');
    await getNeonDatabase().$executeRawUnsafe(
      `INSERT INTO public.b2_register (${included.join(', ')}) VALUES (${placeholders})
       ON CONFLICT (id) DO UPDATE SET ${updates}`,
      ...values,
    );
    return Response.json({ ok: true }, { headers });
  } catch {
    return new Response(null, { status: 503, headers });
  }
}

// Menghapus akun di Aiven dan Supabase bersamaan: bila salah satu gagal, keduanya batal.
export async function DELETE(request: Request) {
  try {
    const access = await authorize(request);
    if ('status' in access) return new Response(null, { status: access.status, headers });
    await getNeonDatabase().$transaction(async (transaction) => {
      await transaction.$executeRaw`DELETE FROM public.b2_register WHERE id = ${access.id}::uuid`;
      const { data, error } = await access.client
        .from('b2_register')
        .delete()
        .eq('id', access.id)
        .select('id');
      if (error) throw new SupabaseDeleteError(error.code ?? '', error.message);
      if (data?.length !== 1 || data[0].id !== access.id) {
        throw new SupabaseDeleteError('unconfirmed', 'Penghapusan belum terkonfirmasi.');
      }
    }, { maxWait: 10000, timeout: 20000 });
    return Response.json({ ok: true }, { headers });
  } catch (error) {
    if (error instanceof SupabaseDeleteError) {
      return Response.json({ code: error.code, message: error.message }, { status: 409, headers });
    }
    if (databaseErrorCode(error)) {
      return Response.json({ code: '23503', message: 'Akun masih digunakan oleh data lain.' }, { status: 409, headers });
    }
    return new Response(null, { status: 503, headers });
  }
}
