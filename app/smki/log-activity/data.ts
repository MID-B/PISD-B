import { supabase } from '@/lib/supabaseClient';
import { useNeonActivityEvents, useNeonActivityReads, useNeonActivityHybrid } from '@/lib/mid-data-source';
import { formatUserAgent } from '@/query/activity';
import { buildAccountHistories, type AccountProfile, type StoredActivity, type StoredLogin } from './model';

const BATCH_SIZE = 500;
const PAGE_CONCURRENCY = 4;
type DatabaseError = { message: string } | null;
type HistoryData = {
  profiles: AccountProfile[];
  activities: (Omit<StoredActivity, 'browser'> & { user_agent: string | null })[];
  logins: StoredLogin[];
};

/** Fetch every page; Supabase's default response limit must not truncate account histories. */
async function readPages<T>(read: (start: number, end: number) => PromiseLike<{ data: unknown[] | null; error: DatabaseError }>, signal: AbortSignal): Promise<T[]> {
  const rows: T[] = [];
  async function page(start: number) {
    signal.throwIfAborted();
    const { data, error } = await read(start, start + BATCH_SIZE - 1);
    signal.throwIfAborted();
    if (error) throw new Error(error.message);
    return (data ?? []) as T[];
  }
  const first = await page(0);
  rows.push(...first);
  if (first.length < BATCH_SIZE) return rows;
  // Bound parallel requests, preserving database order and the complete history.
  for (let start = BATCH_SIZE; ; start += BATCH_SIZE * PAGE_CONCURRENCY) {
    const pages = await Promise.all(Array.from({ length: PAGE_CONCURRENCY }, (_, index) => page(start + index * BATCH_SIZE)));
    for (const data of pages) {
      rows.push(...data);
      if (data.length < BATCH_SIZE) return rows;
    }
  }
}

async function readSupabaseHistory(signal: AbortSignal): Promise<HistoryData> {
  const [profiles, activities, logins] = await Promise.all([
    readPages<AccountProfile>((start, end) => supabase.from('b2_register')
      .select('id, full_name, email, is_active, departement_id, position:d3_positions!position_id(title), department:d3_departments!departement_id(name)')
      .order('id').range(start, end).abortSignal(signal), signal),
    readPages<Omit<StoredActivity, 'browser'> & { user_agent: string | null }>((start, end) => supabase.from('b1_activity')
      .select('id, register_id, user_id, description, ip_address, user_agent, created_at')
      .order('created_at', { ascending: false }).order('id', { ascending: false }).range(start, end).abortSignal(signal), signal),
    readPages<StoredLogin>((start, end) => supabase.from('b3_log_login')
      .select('id, register_id, nama, email, position, departement, tanggal_login, waktu_login, tanggal_logout, waktu_logout')
      .order('tanggal_login', { ascending: false }).order('waktu_login', { ascending: false }).order('id', { ascending: false })
      .range(start, end).abortSignal(signal), signal),
  ]);
  return { profiles, activities, logins };
}

async function readNeonHistory(signal: AbortSignal, useSupabaseSession: boolean): Promise<HistoryData> {
  const headers = new Headers();
  if (useSupabaseSession) {
    const { data: { session }, error } = await supabase.auth.getSession();
    signal.throwIfAborted();
    if (error || !session) throw new Error('Sesi login tidak ditemukan.');
    headers.set('Authorization', `Bearer ${session.access_token}`);
  }
  const response = await fetch('/api/smki/activity-history', { headers, cache: 'no-store', signal });
  if (!response.ok) throw new Error('Riwayat aktivitas Neon gagal dimuat.');
  return response.json();
}

export async function loadAccountHistories(signal: AbortSignal, source: 'supabase' | 'neon' = 'supabase') {
  const { profiles, activities, logins } = await (source === 'neon' || useNeonActivityReads || useNeonActivityEvents || useNeonActivityHybrid
    ? readNeonHistory(signal, source === 'supabase')
    : readSupabaseHistory(signal));
  // Most records share a browser string; parse each distinct value only once per load.
  const browsers = new Map<string | null, string>();
  return buildAccountHistories(profiles, activities.map((row) => {
    if (!browsers.has(row.user_agent)) browsers.set(row.user_agent, formatUserAgent(row.user_agent));
    return { ...row, browser: browsers.get(row.user_agent)! };
  }), logins);
}
