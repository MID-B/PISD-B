import 'server-only';
import { getNeonDatabase } from '@/lib/neon';

export async function logNeonLogin(registerId: string) {
  const [row] = await getNeonDatabase().$queryRaw<{ id: string }[]>`
    INSERT INTO public.b3_log_login
      (id, created_at, register_id, nama, email, position, departement, tanggal_login, waktu_login, last_seen_at)
    SELECT gen_random_uuid(), now(), r.id, r.full_name, r.email, p.title, d.name,
      (now() AT TIME ZONE 'Asia/Jakarta')::date,
      (now() AT TIME ZONE 'Asia/Jakarta')::time, now()
    FROM public.b2_register r
    LEFT JOIN public.d3_positions p ON p.id = r.position_id
    LEFT JOIN public.d3_departments d ON d.id = r.departement_id
    WHERE r.id = ${registerId}::uuid
    ON CONFLICT (register_id, tanggal_login) DO UPDATE SET
      nama = excluded.nama, email = excluded.email, position = excluded.position,
      departement = excluded.departement, waktu_login = excluded.waktu_login,
      tanggal_logout = NULL, waktu_logout = NULL, last_seen_at = excluded.last_seen_at
    RETURNING id
  `;
  return row?.id ?? null;
}

export async function heartbeatNeonLogin(registerId: string, resume: boolean) {
  const affected = await getNeonDatabase().$executeRaw`
    UPDATE public.b3_log_login AS log
    SET last_seen_at = now(), tanggal_logout = NULL, waktu_logout = NULL
    WHERE log.register_id = ${registerId}::uuid
      AND log.tanggal_login = (now() AT TIME ZONE 'Asia/Jakarta')::date
      AND (${resume} OR (log.waktu_logout IS NULL AND log.tanggal_logout IS NULL))
  `;
  return affected > 0;
}

export async function closeNeonLogin(userId: string) {
  const affected = await getNeonDatabase().$executeRaw`
    UPDATE public.b3_log_login AS log
    SET tanggal_logout = (now() AT TIME ZONE 'Asia/Jakarta')::date,
      waktu_logout = (now() AT TIME ZONE 'Asia/Jakarta')::time,
      last_seen_at = now()
    FROM public.b2_register AS r
    WHERE log.register_id = r.id
      AND (r.auth_user_id = ${userId}::uuid OR (r.auth_user_id IS NULL AND r.id = ${userId}::uuid))
      AND log.tanggal_login = (now() AT TIME ZONE 'Asia/Jakarta')::date
  `;
  return affected > 0;
}
