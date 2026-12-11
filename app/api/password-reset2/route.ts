import { createClient } from '@supabase/supabase-js';
import { getSupabaseAdmin } from '@/lib/supabaseAdmin';
import { getNeonDatabase, readNeon } from '@/lib/neon';

export const runtime = 'nodejs';

const PASSWORD_STRONG_REGEX = /^(?=.*[a-zA-Z])(?=.*\d)(?=.*[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>/?]).+$/;
const PROFILE_PASSWORD_COOLDOWN_MS = 30 * 24 * 60 * 60 * 1000;

function fail(error: string, status: number, code?: string, details?: Record<string, unknown>) {
  return Response.json({ error, ...(code ? { code } : {}), ...details }, {
    status,
    headers: { 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' },
  });
}

export async function POST(request: Request) {
  const token = request.headers.get('authorization')?.match(/^Bearer\s+(\S+)$/i)?.[1];
  if (!token) return fail('Please log in to change your password.', 401, 'AUTH_REQUIRED');

  let body: { newPassword?: unknown; confirmPassword?: unknown };
  try {
    body = await request.json() as typeof body;
  } catch {
    return fail('Request body must be valid JSON.', 400, 'INVALID_BODY');
  }

  const password = typeof body.newPassword === 'string' ? body.newPassword : '';
  const confirmPassword = typeof body.confirmPassword === 'string' ? body.confirmPassword : '';
  if (!password) return fail('New password are required.', 400, 'NEW_PASSWORD_REQUIRED');
  const passwordForPolicy = password.trim();
  if (
    passwordForPolicy.length < 8
    || passwordForPolicy.length > 15
    || !PASSWORD_STRONG_REGEX.test(passwordForPolicy)
  ) {
    return fail('Password must be 8 to 15 characters long and include letters, numbers, and special characters.', 400, 'PASSWORD_POLICY_INVALID');
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) return fail('Password change service is unavailable. Please try again later.', 500);

  try {
    const authClient = createClient(url, anonKey, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
      global: { headers: { Authorization: `Bearer ${token}` } },
    });
    const { data: { user }, error: authError } = await authClient.auth.getUser(token);
    if (authError || !user || !user.email) return fail('Please log in to change your password.', 401, 'AUTH_REQUIRED');

    const admin = getSupabaseAdmin();
    const { data: register, error: registerError } = await admin
      .from('b2_register')
      .select('id, auth_user_id, email, password, is_active')
      .eq('id', user.id)
      .maybeSingle();
    if (registerError) {
      console.error('Profile password account lookup failed.', { code: registerError.code });
      return fail('Account could not be checked. Please try again.', 500, 'ACCOUNT_LOOKUP_FAILED');
    }
    if (
      !register
      || register.email?.trim().toLowerCase() !== user.email.trim().toLowerCase()
      || (register.auth_user_id && register.auth_user_id !== user.id)
    ) return fail('No matching PISD-B account was found for this login.', 404, 'REGISTER_NOT_FOUND');
    if (register.is_active === false) return fail('This account is inactive. Contact HR Admin.', 403, 'ACCOUNT_INACTIVE');
    if (register.password === password) {
      return fail('You used this password recently, Try a different password', 409, 'PASSWORD_REUSED');
    }
    if (!confirmPassword) return fail('Confirm password are required.', 400, 'CONFIRM_PASSWORD_REQUIRED');
    if (password !== confirmPassword) {
      return fail('The confirmed password does not match the new password.', 400, 'PASSWORD_MISMATCH');
    }

    const email = user.email.trim().toLowerCase();
    let aivenRegister: { id: string; password: string | null; is_active: boolean | null } | undefined;
    try {
      const rows = await readNeon((transaction) => transaction.$queryRaw<NonNullable<typeof aivenRegister>[]>`
        SELECT id::text AS id, password, is_active
        FROM public.b2_register
        WHERE auth_user_id = ${user.id}::uuid
          AND lower(email) = ${email}
        LIMIT 1
      `);
      aivenRegister = rows[0];
    } catch (aivenLookupError) {
      console.error('Profile password Aiven account lookup failed.', {
        error: aivenLookupError instanceof Error ? aivenLookupError.name : 'unknown',
      });
      return fail('Aiven account could not be checked. Please try again.', 503, 'AIVEN_LOOKUP_FAILED');
    }
    if (!aivenRegister) return fail('No matching Aiven account was found for this login.', 404, 'AIVEN_REGISTER_NOT_FOUND');
    if (aivenRegister.is_active === false) return fail('This account is inactive. Contact HR Admin.', 403, 'ACCOUNT_INACTIVE');
    if (aivenRegister.password === password) {
      return fail('You used this password recently, Try a different password', 409, 'PASSWORD_REUSED');
    }
    const database = getNeonDatabase();

    const lastChanged = user.app_metadata?.profile_password_changed_at;
    if (typeof lastChanged === 'string') {
      const lastChangedAt = Date.parse(lastChanged);
      const elapsedMs = Date.now() - lastChangedAt;
      if (Number.isFinite(lastChangedAt) && elapsedMs < PROFILE_PASSWORD_COOLDOWN_MS) {
        return fail('Password change limit reached.', 429, 'PROFILE_PASSWORD_MONTHLY_LIMIT', {
          remainingMs: PROFILE_PASSWORD_COOLDOWN_MS - elapsedMs,
        });
      }
    }

    // This marker applies only to this profile-change endpoint; the face-reset flow doesn't check it.
    const previousAppMetadata = user.app_metadata ?? {};
    const changedAt = new Date().toISOString();
    const { error: markerError } = await admin.auth.admin.updateUserById(user.id, {
      app_metadata: { ...previousAppMetadata, profile_password_changed_at: changedAt },
    });
    if (markerError) {
      console.error('Profile password monthly marker could not be saved.');
      return fail('Password could not be updated. Please try again.', 500, 'PASSWORD_LIMIT_MARKER_FAILED');
    }

    let updatedAivenRegister: { id: string } | undefined;
    try {
      const rows = await database.$queryRaw<{ id: string }[]>`
        UPDATE public.b2_register
        SET password = ${password}
        WHERE auth_user_id = ${user.id}::uuid
          AND lower(email) = ${email}
        RETURNING id::text AS id
      `;
      updatedAivenRegister = rows[0];
    } catch (aivenUpdateError) {
      try {
        const { error: markerRollbackError } = await admin.auth.admin.updateUserById(user.id, { app_metadata: previousAppMetadata });
        if (markerRollbackError) console.error('Profile password monthly marker rollback failed.');
      } catch {
        console.error('Profile password monthly marker rollback failed.');
      }
      console.error('Profile password Aiven B2 update failed.', {
        error: aivenUpdateError instanceof Error ? aivenUpdateError.name : 'unknown',
      });
      return fail('Password could not be updated. Please try again.', 500, 'PASSWORD_UPDATE_FAILED');
    }
    if (!updatedAivenRegister) {
      try {
        const { error: markerRollbackError } = await admin.auth.admin.updateUserById(user.id, { app_metadata: previousAppMetadata });
        if (markerRollbackError) console.error('Profile password monthly marker rollback failed.');
      } catch {
        console.error('Profile password monthly marker rollback failed.');
      }
      return fail('Password could not be updated. Please try again.', 500, 'PASSWORD_UPDATE_FAILED');
    }

    let updatedRegister: { id: string } | null = null;
    let updateFailureCode: string | undefined;
    try {
      const { data, error } = await admin
        .from('b2_register')
        .update({ password })
        .eq('id', user.id)
        .select('id')
        .maybeSingle();
      updatedRegister = data;
      updateFailureCode = error?.code;
    } catch (supabaseUpdateError) {
      updateFailureCode = supabaseUpdateError instanceof Error ? supabaseUpdateError.name : 'UNKNOWN';
    }
    if (updateFailureCode || !updatedRegister) {
      try {
        const rollbackRows = await database.$queryRaw<{ id: string }[]>`
          UPDATE public.b2_register
          SET password = ${aivenRegister.password}
          WHERE auth_user_id = ${user.id}::uuid
            AND lower(email) = ${email}
          RETURNING id::text AS id
        `;
        if (!rollbackRows[0]) console.error('Profile password Aiven rollback did not update the account.');
      } catch (rollbackError) {
        console.error('Profile password Aiven rollback failed.', {
          error: rollbackError instanceof Error ? rollbackError.name : 'unknown',
        });
      }
      try {
        const { error: markerRollbackError } = await admin.auth.admin.updateUserById(user.id, { app_metadata: previousAppMetadata });
        if (markerRollbackError) console.error('Profile password monthly marker rollback failed.');
      } catch {
        console.error('Profile password monthly marker rollback failed.');
      }
      console.error('Profile password Supabase B2 update failed.', { code: updateFailureCode });
      return fail('Password could not be updated. Please try again.', 500, 'PASSWORD_UPDATE_FAILED');
    }

    return Response.json({ ok: true }, {
      headers: { 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' },
    });
  } catch {
    console.error('Profile password change service failed.');
    return fail('Password change service is unavailable. Please try again later.', 500, 'SERVICE_UNAVAILABLE');
  }
}
