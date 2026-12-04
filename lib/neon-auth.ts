import 'server-only';
import { createNeonAuth } from '@neon/auth/next/server';
import { getLoginDestination } from '@/lib/loginDestination';
import { readNeon } from '@/lib/neon';
import { IT_DEPARTMENT_ID } from '@/lib/activity';

export function getNeonAuthPreview() {
  if (process.env.NEON_AUTH_PREVIEW !== '1') return null;

  const baseUrl = process.env.NEON_AUTH_BASE_URL;
  const secret = process.env.NEON_AUTH_COOKIE_SECRET;
  if (!baseUrl || !secret) throw new Error('Konfigurasi Neon Auth belum lengkap.');

  return createNeonAuth({ baseUrl, cookies: { secret } });
}

export async function canResetNeonPassword(email: string) {
  const [result] = await readNeon((db) => db.$queryRaw<{ eligible: boolean }[]>`
    SELECT EXISTS (
      SELECT 1
      FROM public.b2_register r
      JOIN neon_auth."user" u ON u.id = r.neon_auth_user_id
      WHERE lower(btrim(r.email)) = ${email}
        AND lower(btrim(u.email)) = ${email}
        AND r.is_active IS TRUE
        AND NOT r.neon_demo_password_enabled
    ) AS eligible
  `);
  return result?.eligible === true;
}

export async function getNeonAuthProfile(auth: NonNullable<ReturnType<typeof getNeonAuthPreview>>) {
  // Validate against Neon so a revoked session cannot reuse a cached cookie.
  const { data: session, error } = await auth.getSession({ query: { disableCookieCache: 'true' } });
  if (error) throw new Error('Sesi Neon Auth tidak dapat diperiksa.');
  if (!session?.user) return { status: 'signed-out' } as const;
  return getLinkedNeonProfile(session.user);
}

export async function getLinkedNeonProfile(user: { id: string; email: string; emailVerified: boolean }) {
  const [profile] = await readNeon((db) => db.$queryRaw<{
    id: string;
    activity_user_id: string;
    email: string;
    auth_role: string | null;
    full_name: string;
    position_id: string | null;
    departement_id: string | null;
    position: string | null;
    department: string | null;
  }[]>`
    SELECT r.id, coalesce(r.auth_user_id, r.neon_auth_user_id) AS activity_user_id, r.email, u.role AS auth_role,
      r.full_name, r.position_id, r.departement_id, p.title AS position, d.name AS department
    FROM public.b2_register r
    JOIN neon_auth."user" u ON u.id = r.neon_auth_user_id
    LEFT JOIN public.d3_positions p ON p.id = r.position_id
    LEFT JOIN public.d3_departments d ON d.id = r.departement_id
    WHERE r.neon_auth_user_id = ${user.id}::uuid
      AND lower(btrim(r.email)) = lower(btrim(${user.email}))
      AND r.is_active IS TRUE
      AND (${user.emailVerified === true} OR r.neon_demo_password_enabled)
  `);
  const destination = getLoginDestination(profile?.position_id);
  if (!profile) return { status: 'denied' } as const;

  return {
    status: 'allowed',
    id: profile.id,
    activityUserId: profile.activity_user_id,
    email: profile.email,
    name: profile.full_name,
    position: profile.position,
    department: profile.department,
    system: destination === '/smki/dashboard' ? 'SMKI' : destination === '/dashboard' ? 'MID' : null,
    canAccessSmki: destination === '/smki/dashboard' || profile.departement_id === IT_DEPARTMENT_ID,
    canRegister: destination === '/smki/dashboard' && profile.auth_role?.split(',').includes('admin') === true,
  } as const;
}

export async function checkNeonMidSession(auth: NonNullable<ReturnType<typeof getNeonAuthPreview>>) {
  const profile = await getNeonAuthProfile(auth);
  if (profile.status === 'signed-out') return 401;
  return profile.status === 'allowed' && profile.system === 'MID' ? 200 : 403;
}
