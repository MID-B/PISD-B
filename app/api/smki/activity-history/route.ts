import { gzipSync } from 'node:zlib';
import { createClient } from '@supabase/supabase-js';
import { useNeonActivityEvents, useNeonActivityReads, useNeonActivityHybrid, useNeonLoginHistory } from '@/lib/mid-data-source';
import { checkReportAccess } from '@/lib/report-access';
import { getNeonAuthPreview, getNeonAuthProfile } from '@/lib/neon-auth';
import { readNeon } from '@/lib/neon';
import type { StoredActivity, StoredLogin } from '@/app/smki/log-activity/model';
import type { Prisma } from '@/lib/generated/prisma/client';

export const runtime = 'nodejs';

function historyResponse(request: Request, history: unknown, headers: Record<string, string>) {
  const responseHeaders = { ...headers, Vary: 'Accept-Encoding' };
  const acceptsGzip = request.headers.get('accept-encoding')?.split(',').some(
    (value) => /^\s*gzip(?:\s*;\s*q=(?!0(?:\.0*)?\s*$)[\d.]+)?\s*$/i.test(value),
  );
  if (!acceptsGzip) return Response.json(history, { headers: responseHeaders });
  return new Response(Uint8Array.from(gzipSync(JSON.stringify(history))), {
    headers: {
      ...responseHeaders,
      'Content-Type': 'application/json',
      'Content-Encoding': 'gzip',
    },
  });
}

export async function GET(request: Request) {
  const headers = { 'Cache-Control': 'private, no-store' };
  const token = request.headers.get('authorization')?.match(/^Bearer\s+(\S+)$/i)?.[1];
  const auth = token ? null : getNeonAuthPreview();
  if (!auth && !useNeonActivityReads && !useNeonActivityEvents && !useNeonActivityHybrid) return new Response(null, { status: 404, headers });

  try {
    if (auth) {
      const profile = await getNeonAuthProfile(auth);
      if (profile.status === 'signed-out') return new Response(null, { status: 401, headers });
      if (profile.status !== 'allowed' || !profile.canAccessSmki) return new Response(null, { status: 403, headers });
    } else {
      if (!token) return new Response(null, { status: 401, headers });
      const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
      const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
      if (!url || !key) return new Response(null, { status: 503, headers });
      const client = createClient(url, key, {
        auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
        global: { headers: { Authorization: `Bearer ${token}` } },
      });
      const status = await checkReportAccess(client, token, 'SMKI');
      if (status !== 200) {
        if (process.env.NODE_ENV === 'development') {
          console.warn('[SMKI activity-history] Supabase access check rejected request:', status);
        }
        return new Response(null, { status, headers });
      }
      // Tanpa ACTIVITY_READS, sesi Supabase tetap memakai visibilitas baris Supabase.
      // Dengan ACTIVITY_READS, akses sudah diperiksa di atas lalu semua data dibaca dari PostgreSQL.
      if (!useNeonActivityReads && (useNeonActivityEvents || useNeonActivityHybrid)) {
        const [profiles, legacyLogins, legacyActivities, neonActivities, neonLogins] = await Promise.all([
          readAll((start, end) => client.from('b2_register')
            .select('id, full_name, email, is_active, departement_id, position:d3_positions!position_id(title), department:d3_departments!departement_id(name)')
            .order('id').range(start, end)),
          readAll((start, end) => client.from('b3_log_login')
            .select('id, register_id, nama, email, position, departement, tanggal_login, waktu_login, tanggal_logout, waktu_logout, last_seen_at')
            .order('tanggal_login', { ascending: false }).order('waktu_login', { ascending: false })
            .order('id', { ascending: false }).range(start, end)),
          readAll<ActivityRow>((start, end) => client.from('b1_activity')
            .select('id, register_id, user_id, description, ip_address, user_agent, created_at')
            .order('created_at', { ascending: false }).order('id', { ascending: false }).range(start, end)),
          readNeon((tx) => tx.$queryRaw<ActivityRow[]>`
            SELECT id, register_id, user_id, description, host(ip_address) AS ip_address, user_agent, created_at
            FROM public.b1_activity
            ORDER BY created_at DESC, id DESC
          `),
          (useNeonLoginHistory || useNeonActivityHybrid) ? readNeon(readNeonLogins) : [],
        ]);
        const allowedProfiles = new Set(profiles.map((profile) => profile.id));
        const activities = mergeActivities(legacyActivities, neonActivities, allowedProfiles);
        const permittedNeonLogins = neonLogins.filter((row) => row.register_id && allowedProfiles.has(row.register_id));
        const logins = useNeonLoginHistory ? mergeDailyLogins(legacyLogins, permittedNeonLogins)
          : useNeonActivityHybrid ? mergeById(legacyLogins, permittedNeonLogins) : legacyLogins;
        return historyResponse(request, { profiles, activities, logins }, headers);
      }
    }

    const history = await readNeon(async (tx) => {
      const profiles = await tx.$queryRaw`
        SELECT r.id, r.full_name, r.email, r.is_active, r.departement_id,
          CASE WHEN p.id IS NOT NULL THEN jsonb_build_object('title', p.title) END AS position,
          CASE WHEN d.id IS NOT NULL THEN jsonb_build_object('name', d.name) END AS department
        FROM public.b2_register r
        LEFT JOIN public.d3_positions p ON p.id = r.position_id
        LEFT JOIN public.d3_departments d ON d.id = r.departement_id
        ORDER BY r.id
      `;
      const activities = await tx.$queryRaw`
        SELECT id, register_id, user_id, description, host(ip_address) AS ip_address, user_agent, created_at
        FROM public.b1_activity
        ORDER BY created_at DESC, id DESC
      `;
      const logins = await readNeonLogins(tx);
      return { profiles, activities, logins };
    }, { maxWait: 10_000, timeout: 60_000 });
    return historyResponse(request, history, headers);
  } catch (error) {
    if (process.env.NODE_ENV === 'development') {
      console.error('[SMKI activity-history] Failed to load history:', error);
    }
    return Response.json({ error: 'Riwayat aktivitas belum bisa dimuat.' }, { status: 503, headers });
  }
}

type ActivityRow = Omit<StoredActivity, 'browser'> & { user_agent: string | null };

function mergeById<T extends { id: string }>(legacy: T[], neon: T[]) {
  const rows = new Map(neon.map((row) => [row.id, row]));
  for (const row of legacy) rows.set(row.id, row);
  return [...rows.values()];
}

function mergeActivities(legacy: ActivityRow[], neon: ActivityRow[], allowedProfiles: Set<string>) {
  const rows = new Map<string, ActivityRow>();
  for (const row of neon) {
    if ((row.register_id && allowedProfiles.has(row.register_id)) || (row.user_id && allowedProfiles.has(row.user_id))) rows.set(row.id, row);
  }
  for (const row of legacy) rows.set(row.id, row);
  return [...rows.values()].sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at) || b.id.localeCompare(a.id));
}

type LoginWithHeartbeat = Omit<StoredLogin, 'tanggal_login'> & {
  tanggal_login: string | null;
  last_seen_at: string | null;
};

function readNeonLogins(tx: Prisma.TransactionClient) {
  return tx.$queryRaw<LoginWithHeartbeat[]>`
        WITH login_history AS (
          SELECT id, register_id, nama, email, position, departement, tanggal_login, waktu_login,
            tanggal_logout, waktu_logout, last_seen_at, CASE
            WHEN tanggal_logout IS NULL AND waktu_logout IS NULL
              AND last_seen_at <= now() - interval '1 minute'
            THEN (last_seen_at + interval '1 minute') AT TIME ZONE 'Asia/Jakarta'
          END AS inferred_logout
          FROM public.b3_log_login
        )
        SELECT id, register_id, nama, email, position, departement,
          tanggal_login::text, waktu_login::text, last_seen_at::text,
          coalesce(tanggal_logout, inferred_logout::date)::text AS tanggal_logout,
          coalesce(waktu_logout, inferred_logout::time)::text AS waktu_logout
        FROM login_history
        ORDER BY tanggal_login DESC, waktu_login DESC, id DESC
      `;
}

function mergeDailyLogins(legacy: LoginWithHeartbeat[], neon: LoginWithHeartbeat[]) {
  const daily = new Map<string, LoginWithHeartbeat>();
  const loginInstant = (row: LoginWithHeartbeat) => Date.parse(
    `${row.tanggal_login}T${row.waktu_login}+07:00`,
  ) || 0;
  for (const row of [...legacy, ...neon]) {
    const key = row.register_id && row.tanggal_login ? `${row.register_id}:${row.tanggal_login}` : row.id;
    const existing = daily.get(key);
    const seen = Date.parse(row.last_seen_at ?? '') || loginInstant(row);
    const oldSeen = existing ? Date.parse(existing.last_seen_at ?? '') || loginInstant(existing) : 0;
    if (!existing || seen > oldSeen || (seen === oldSeen && row.tanggal_logout)) daily.set(key, row);
  }
  return [...daily.values()];
}

async function readAll<T>(readPage: (start: number, end: number) => PromiseLike<{ data: T[] | null; error: unknown }>) {
  const size = 500;
  async function page(start: number) {
    const { data, error } = await readPage(start, start + size - 1);
    if (error || !data) throw new Error('Gagal membaca profil atau sesi SMKI.');
    return data;
  }
  const first = await page(0);
  const rows = [...first];
  if (first.length < size) return rows;
  for (let start = size; ; start += size * 4) {
    const pages = await Promise.all(Array.from({ length: 4 }, (_, index) => page(start + index * size)));
    for (const data of pages) {
      rows.push(...data);
      if (data.length < size) return rows;
    }
  }
}
