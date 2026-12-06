import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { getNeonDatabase, readNeon } from '@/lib/neon';
import { checkReportAccess } from '@/lib/report-access';

const NO_STORE = { 'Cache-Control': 'private, no-store' };

async function verifySmkiCaller(request: Request) {
  const token = request.headers.get('authorization')?.match(/^Bearer\s+(\S+)$/i)?.[1];
  if (!token) return { ok: false as const, status: 401 };

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return { ok: false as const, status: 503 };

  const supabaseAuth = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });

  const status = await checkReportAccess(supabaseAuth, token, 'SMKI');
  if (status !== 200) return { ok: false as const, status };

  return { ok: true as const };
}

export async function GET(request: Request) {
  const auth = await verifySmkiCaller(request);
  if (!auth.ok) return new Response(null, { status: auth.status, headers: NO_STORE });

  try {
    const [registeredRows, acceptedRows] = await Promise.all([
      readNeon((tx) => tx.$queryRaw<Array<Record<string, unknown>>>`
        SELECT id, employee_id, full_name, email, departement_id, position_id, is_active, created_at::text
        FROM public.b2_register
        ORDER BY created_at DESC NULLS LAST
      `),
      readNeon((tx) => tx.$queryRaw<Array<Record<string, unknown>>>`
        SELECT *
        FROM public.d2_accepted_employees
      `),
    ]);

    return NextResponse.json(
      { registered: registeredRows, accepted: acceptedRows },
      { headers: NO_STORE }
    );
  } catch (err) {
    console.error('GET /api/smki/dashboard error:', err);
    return NextResponse.json(
      { error: 'Gagal mengambil data dashboard SMKI dari Neon.' },
      { status: 500, headers: NO_STORE }
    );
  }
}

export async function POST(request: Request) {
  const auth = await verifySmkiCaller(request);
  if (!auth.ok) return new Response(null, { status: auth.status, headers: NO_STORE });

  try {
    const body = await request.json();

    const id = String(body.id || '').trim();
    const employee_id = String(body.employee_id || '').trim();
    const full_name = String(body.full_name || '').trim();
    const email = String(body.email || '').trim().toLowerCase();
    const phone = String(body.phone || '').trim();
    const departement_id = String(body.departement_id || '').trim();
    const position_id = String(body.position_id || '').trim();
    const employment_status = body.employment_status === 'Permanent' ? 'Permanent' : 'Probation';
    const password = String(body.password || '').trim();
    const is_active = body.is_active !== false;

    if (!id || !full_name || !email || !password || !departement_id || !position_id) {
      return NextResponse.json(
        { error: 'Data akun belum lengkap.' },
        { status: 400, headers: NO_STORE }
      );
    }

    const neonDb = getNeonDatabase();
    await neonDb.$executeRaw`
      INSERT INTO public.b2_register (
        id, employee_id, full_name, email, phone,
        departement_id, position_id, employment_status, password, is_active
      )
      VALUES (
        ${id}::uuid, ${employee_id}, ${full_name}, ${email}, ${phone},
        ${departement_id}::uuid, ${position_id}::uuid, ${employment_status}, ${password}, ${is_active}
      )
    `;

    return NextResponse.json({ ok: true, id }, { status: 201, headers: NO_STORE });
  } catch (err) {
    console.error('POST /api/smki/dashboard error:', err);
    return NextResponse.json(
      { error: 'Gagal menyimpan akun baru ke Neon.' },
      { status: 500, headers: NO_STORE }
    );
  }
}