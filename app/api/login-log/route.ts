import { getSupabaseAdmin } from '@/lib/supabaseAdmin';
import { logNeonLogin } from '@/lib/neon-login-log';
import { useNeonLoginHistory } from '@/lib/mid-data-source';
import { resolveRegister } from '@/lib/resolve-register';

export async function POST(request: Request) {
  const headers = { 'Cache-Control': 'private, no-store' };
  if (!useNeonLoginHistory) {
    return new Response(null, { status: 404, headers });
  }
  const token = request.headers.get('authorization')?.match(/^Bearer\s+(\S+)$/i)?.[1];
  if (!token) return new Response(null, { status: 401, headers });
  try {
    const admin = getSupabaseAdmin();
    const { data: { user }, error } = await admin.auth.getUser(token);
    if (error || !user) return new Response(null, { status: 401, headers });
    const { data: profile, error: profileError } = await resolveRegister(admin, user.id);
    if (profileError) return new Response(null, { status: 503, headers });
    if (!profile || profile.is_active === false) return new Response(null, { status: 403, headers });
    const id = await logNeonLogin(profile.id);
    if (!id) return new Response(null, { status: 409, headers });
    return Response.json({ id }, { status: 201, headers });
  } catch {
    console.error('Gagal mencatat login di Neon.');
    return new Response(null, { status: 503, headers });
  }
}
