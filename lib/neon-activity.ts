import 'server-only';
import { getClientIp } from '@/lib/get-client-ip';
import { getNeonDatabase } from '@/lib/neon';
import type { getNeonAuthProfile } from '@/lib/neon-auth';

type Profile = Extract<Awaited<ReturnType<typeof getNeonAuthProfile>>, { status: 'allowed' }>;
const descriptions = {
  Login: 'Berhasil login ke aplikasi.',
  Logout: 'Logout dari aplikasi.',
  Register: 'Berhasil mendaftarkan akun karyawan baru.',
};

export function recordNeonAuthActivity(action: keyof typeof descriptions, profile: Profile, headers: Headers) {
  return recordActivity(action, descriptions[action], profile, headers);
}

export function recordNeonPageOpen(path: string, profile: Profile, headers: Headers) {
  return recordActivity('Open', `Membuka halaman ${path}`, profile, headers);
}

export function recordNeonDemoPasswordUpdate(email: string, profile: Profile, headers: Headers) {
  return recordActivity('Update', `Menetapkan kata sandi akun demo ${email}.`, profile, headers);
}

export async function refreshNeonLoginHeartbeat(profile: Profile) {
  await getNeonDatabase().$executeRaw`
    UPDATE public.b3_log_login
    SET last_seen_at = now()
    WHERE register_id = ${profile.id}::uuid
      AND tanggal_login = (now() AT TIME ZONE 'Asia/Jakarta')::date
      AND tanggal_logout IS NULL
      AND waktu_logout IS NULL
  `;
}

async function recordActivity(action: keyof typeof descriptions | 'Open' | 'Update', description: string, profile: Profile, headers: Headers) {
  try {
    await getNeonDatabase().$transaction(async (db) => {
      if (action === 'Login') {
        await db.$executeRaw`
          INSERT INTO public.b3_log_login
            (id, created_at, register_id, nama, email, position, departement, tanggal_login, waktu_login, last_seen_at)
          VALUES (gen_random_uuid(), now(), ${profile.id}::uuid, ${profile.name}, ${profile.email}, ${profile.position}, ${profile.department},
            (now() AT TIME ZONE 'Asia/Jakarta')::date, (now() AT TIME ZONE 'Asia/Jakarta')::time, now())
          ON CONFLICT (register_id, tanggal_login) DO UPDATE
          SET nama = excluded.nama, email = excluded.email, position = excluded.position,
            departement = excluded.departement, waktu_login = excluded.waktu_login,
            waktu_logout = NULL, tanggal_logout = NULL, last_seen_at = excluded.last_seen_at
        `;
      }
      if (action === 'Logout') {
        await db.$executeRaw`
          UPDATE public.b3_log_login
          SET tanggal_logout = (now() AT TIME ZONE 'Asia/Jakarta')::date,
            waktu_logout = (now() AT TIME ZONE 'Asia/Jakarta')::time, last_seen_at = now()
          WHERE waktu_logout IS NULL AND id = (
            SELECT id FROM public.b3_log_login
            WHERE register_id = ${profile.id}::uuid AND waktu_logout IS NULL
            ORDER BY tanggal_login DESC NULLS LAST, created_at DESC LIMIT 1
          )
        `;
      }
      await db.$executeRaw`
        INSERT INTO public.b1_activity (id, created_at, user_id, register_id, action, description, ip_address, user_agent)
        VALUES (gen_random_uuid(), now(), ${profile.activityUserId}::uuid, ${profile.id}::uuid, ${action},
          ${description}, ${getClientIp(headers)}::inet, ${headers.get('user-agent')?.slice(0, 512) ?? null})
      `;
    });
    return true;
  } catch {
    console.error('Gagal mencatat aktivitas Neon.', { action });
    return false;
  }
}
