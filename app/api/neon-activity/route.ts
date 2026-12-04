import { recordNeonPageOpen, refreshNeonLoginHeartbeat } from '@/lib/neon-activity';
import { getNeonAuthPreview, getNeonAuthProfile } from '@/lib/neon-auth';

const headers = { 'Cache-Control': 'private, no-store' };

export async function POST(request: Request) {
  const auth = getNeonAuthPreview();
  if (!auth) return new Response(null, { status: 404, headers });
  if (request.headers.get('origin') !== new URL(request.url).origin) {
    return new Response(null, { status: 403, headers });
  }

  try {
    const profile = await getNeonAuthProfile(auth);
    if (profile.status === 'signed-out') return new Response(null, { status: 401, headers });
    if (profile.status !== 'allowed') return new Response(null, { status: 403, headers });

    const body = await request.json().catch(() => null);
    if (body?.heartbeat === true) {
      await refreshNeonLoginHeartbeat(profile);
      return new Response(null, { status: 204, headers });
    }

    const path: unknown = body?.path;
    switch (path) {
      case '/dashboard':
      case '/dashboard/sales-performance':
      case '/dashboard/issue-board':
        if (profile.system !== 'MID') return new Response(null, { status: 403, headers });
        break;
      case '/smki/dashboard':
        if (!profile.canAccessSmki) return new Response(null, { status: 403, headers });
        break;
      default:
        return new Response(null, { status: 400, headers });
    }

    const recorded = await recordNeonPageOpen(path, profile, request.headers);
    return new Response(null, { status: recorded ? 204 : 503, headers });
  } catch {
    return new Response(null, { status: 503, headers });
  }
}
