import { createClient } from '@supabase/supabase-js';
import { readNeon } from '@/lib/neon';

export const runtime = 'nodejs';
const headers = { 'Cache-Control': 'private, no-store' };
type Profile = { full_name: string | null; email: string | null; phone: string | null; position_id: string | null; departement_id: string | null };

export async function GET(request: Request) {
  const token = request.headers.get('authorization')?.match(/^Bearer\s+(\S+)$/i)?.[1];
  if (!token) return new Response(null, { status: 401, headers });
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return new Response(null, { status: 503, headers });
  try {
    const client = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }, global: { headers: { Authorization: `Bearer ${token}` } } });
    const { data: { user }, error: authError } = await client.auth.getUser(token);
    if (authError || !user) return new Response(null, { status: 401, headers });
    const { data, error } = await client.from('b2_register').select('full_name,email,phone,position_id,departement_id').eq('id', user.id).maybeSingle();
    if (error) return new Response(null, { status: 503, headers });
    if (!data) return new Response(null, { status: 404, headers });
    const supabaseProfile = data as Profile;
    let profile = supabaseProfile;
    let source = 'supabase';
    try {
      const rows = await readNeon((tx) => tx.$queryRaw<Profile[]>`
        SELECT full_name,email,phone,position_id,departement_id FROM public.b2_register
        WHERE id = ${user.id}::uuid AND (auth_user_id = ${user.id}::uuid OR auth_user_id IS NULL)
      `);
      const candidate = rows[0];
      if (candidate && (['full_name', 'email', 'phone', 'position_id', 'departement_id'] as const)
        .every((field) => (candidate[field] ?? null) === (supabaseProfile[field] ?? null))) {
        profile = candidate;
        source = 'neon';
      }
    } catch {
      // A missing copy or temporary Neon failure keeps the verified Supabase profile available.
    }
    return Response.json({ data: profile }, { headers: { ...headers, 'X-Profile-Source': source } });
  } catch {
    return new Response(null, { status: 503, headers });
  }
}
