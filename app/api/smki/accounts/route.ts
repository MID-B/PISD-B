import { createClient } from '@supabase/supabase-js';
import { useNeonAccountsShadow, useNeonActivityEvents } from '@/lib/mid-data-source';
import { readNeon } from '@/lib/neon';
import { checkReportAccess } from '@/lib/report-access';

const columns = 'id, employee_id, full_name, email, phone, departement_id, position_id, employment_status, is_active, created_at';
const headers = { 'Cache-Control': 'private, no-store' };

type AccountRow = {
  id: string;
  employee_id: string | null;
  full_name: string | null;
  email: string | null;
  phone: string | null;
  departement_id: string | null;
  position_id: string | null;
  employment_status: string | null;
  is_active: boolean | null;
  created_at: string;
};

function accountValues(account: AccountRow) {
  const { id, employee_id, full_name, email, phone, departement_id, position_id,
    employment_status, is_active, created_at } = account;
  return JSON.stringify([id, employee_id, full_name, email, phone, departement_id,
    position_id, employment_status, is_active, Date.parse(created_at)]);
}

export async function GET(request: Request) {
  if (!useNeonActivityEvents && !useNeonAccountsShadow) return new Response(null, { status: 404, headers });
  const token = request.headers.get('authorization')?.match(/^Bearer\s+(\S+)$/i)?.[1];
  if (!token) return new Response(null, { status: 401, headers });
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return new Response(null, { status: 503, headers });

  try {
    const client = createClient(url, key, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
      global: { headers: { Authorization: `Bearer ${token}` } },
    });
    const status = await checkReportAccess(client, token, 'SMKI');
    if (status !== 200) return new Response(null, { status, headers });

    const current: AccountRow[] = [];
    const pageSize = 500;
    for (let start = 0; ; start += pageSize) {
      const result = await client.from('b2_register').select(columns)
        .order('created_at', { ascending: false }).order('id', { ascending: false })
        .range(start, start + pageSize - 1);
      if (result.error || !result.data) return new Response(null, { status: 503, headers });
      current.push(...result.data);
      if (result.data.length < pageSize) break;
    }
    const ids = JSON.stringify(current.map((row) => row.id));
    const mirrored = await readNeon((tx) => tx.$queryRaw<AccountRow[]>`
        SELECT id, employee_id, full_name, email, phone, departement_id, position_id,
          employment_status::text, is_active, created_at::text
        FROM public.b2_register
        WHERE id IN (SELECT value::uuid FROM jsonb_array_elements_text(${ids}::jsonb))
      `).catch(() => []);
    const byId = new Map(mirrored.map((row) => [row.id, row]));
    let neonRows = 0;
    // Match only rows visible under the caller's Supabase policies and prefer newer source values.
    const rows = current.map((row) => {
      const copy = byId.get(row.id);
      if (!copy || !Number.isFinite(Date.parse(copy.created_at)) || !Number.isFinite(Date.parse(row.created_at)) || accountValues(copy) !== accountValues(row)) return row;
      neonRows++;
      return copy;
    });
    return Response.json(rows, { headers: { ...headers, 'X-Neon-Account-Rows': String(neonRows) } });
  } catch {
    return new Response(null, { status: 503, headers });
  }
}
