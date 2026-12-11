import { createClient } from '@supabase/supabase-js';
import { readNeon } from '@/lib/neon';

export const runtime = 'nodejs';

type ProfileRow = {
  full_name: string | null;
  email: string | null;
  phone: string | null;
  position_id: string | null;
  position: string | null;
  department: string | null;
};

function fail(error: string, status: number, code?: string) {
  return Response.json({ error, ...(code ? { code } : {}) }, {
    status,
    headers: { 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' },
  });
}

export async function GET(request: Request) {
  const token = request.headers.get('authorization')?.match(/^Bearer\s+(\S+)$/i)?.[1];
  if (!token) return fail('Please log in to view your profile.', 401, 'AUTH_REQUIRED');

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) return fail('Profile service is unavailable.', 500, 'PROFILE_CONFIG_MISSING');

  try {
    const authClient = createClient(url, anonKey, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
      global: { headers: { Authorization: `Bearer ${token}` } },
    });
    const { data: { user }, error: authError } = await authClient.auth.getUser(token);
    if (authError || !user?.email) return fail('Please log in to view your profile.', 401, 'AUTH_REQUIRED');
    const email = user.email.trim().toLowerCase();

    const rows = await readNeon((transaction) => transaction.$queryRaw<ProfileRow[]>`
      SELECT
        r.full_name,
        r.email,
        r.phone,
        r.position_id::text AS position_id,
        p.title AS position,
        d.name AS department
      FROM public.b2_register AS r
      LEFT JOIN public.d3_positions AS p ON p.id::text = r.position_id::text
      LEFT JOIN public.d3_departments AS d ON d.id::text = r.departement_id::text
      WHERE r.auth_user_id = ${user.id}::uuid
        AND lower(r.email) = ${email}
      LIMIT 1
    `);
    const profile = rows[0];
    if (!profile) return fail('No matching PISD-B profile was found for this login.', 404, 'PROFILE_NOT_FOUND');

    return Response.json({ profile }, {
      headers: { 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' },
    });
  } catch (error) {
    console.error('Profile Aiven lookup failed.', {
      error: error instanceof Error ? error.name : 'unknown',
    });
    return fail('Profile data could not be loaded. Please try again.', 503, 'PROFILE_LOOKUP_FAILED');
  }
}
