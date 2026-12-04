import { canResetNeonPassword, getLinkedNeonProfile, getNeonAuthPreview, getNeonAuthProfile } from '@/lib/neon-auth';
import { recordNeonAuthActivity } from '@/lib/neon-activity';

export async function POST(request: Request, context: RouteContext<'/api/auth/[...path]'>) {
  const auth = getNeonAuthPreview();
  const { path } = await context.params;
  const operation = path.join('/');
  if (!auth) {
    return new Response(null, { status: 404 });
  }
  if (operation === 'sign-out') {
    const profile = await getNeonAuthProfile(auth).catch(() => null);
    const response = await auth.handler().POST(request, context);
    if (response.ok && profile?.status === 'allowed') {
      await recordNeonAuthActivity('Logout', profile, request.headers);
    }
    return response;
  }
  if (operation === 'sign-in/email') {
    const response = await auth.handler().POST(request, context);
    if (!response.ok) return response;
    const data = await response.clone().json().catch(() => null);
    const user = data?.user;
    const profile = typeof user?.id === 'string' && typeof user?.email === 'string'
      ? await getLinkedNeonProfile(user).catch(() => null)
      : null;
    if (!profile) {
      return Response.json({ message: 'Profil belum dapat diperiksa.' }, { status: 503 });
    }
    if (profile.status !== 'allowed') {
      return Response.json({ message: 'Akun tidak aktif atau profil belum terhubung.' }, { status: 403 });
    }
    await recordNeonAuthActivity('Login', profile, request.headers);
    return response;
  }

  const sendingCode = operation === 'email-otp/request-password-reset';
  if (!sendingCode && operation !== 'email-otp/reset-password') {
    return new Response(null, { status: 404 });
  }

  const body = await request.clone().json().catch(() => null);
  const email = typeof body?.email === 'string' ? body.email : '';
  const headers = { 'Cache-Control': 'no-store' };
  if (email.length > 254 || email !== email.trim().toLowerCase() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return Response.json({ message: 'Email tidak valid.' }, { status: 400, headers });
  }

  try {
    if (await canResetNeonPassword(email)) {
      return await auth.handler().POST(request, context);
    }
  } catch {
    return Response.json({ message: 'Layanan kata sandi belum dapat dihubungi.' }, { status: 503, headers });
  }

  if (sendingCode) return Response.json({ success: true }, { headers });
  return Response.json({ message: 'Kode atau akun aktivasi tidak valid.' }, { status: 400, headers });
}
