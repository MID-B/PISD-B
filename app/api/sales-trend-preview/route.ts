import { createClient } from '@supabase/supabase-js';
import { useNeonMidReads } from '@/lib/mid-data-source';
import { readNeon } from '@/lib/neon';
import { checkNeonMidSession, getNeonAuthPreview } from '@/lib/neon-auth';
import type { MidDashboardSummary } from '@/app/dashboard/fetch-mid-report';
import { checkReportAccess } from '@/lib/report-access';

export const runtime = 'nodejs';

export async function GET(request: Request) {
  const headers = { 'Cache-Control': 'private, no-store' };
  const localPreview = process.env.NODE_ENV === 'development' && process.env.NEXT_PUBLIC_NEON_SALES_PREVIEW === '1';
  if (!useNeonMidReads && !localPreview && process.env.NEON_AUTH_PREVIEW !== '1') {
    return Response.json({ error: 'Mode uji Neon tidak aktif.' }, { status: 404, headers });
  }

  const report = new URL(request.url).searchParams.get('report') ?? 'trend';
  const token = request.headers.get('authorization')?.match(/^Bearer\s+(\S+)$/i)?.[1];

  try {
    const neonAuth = token ? null : getNeonAuthPreview();
    if (report !== 'trend'
      && (!(useNeonMidReads || neonAuth) || !['outstanding', 'totals', 'dashboard'].includes(report))) {
      return Response.json({ error: 'Laporan tidak ditemukan.' }, { status: 404, headers });
    }
    if (neonAuth) {
      const status = await checkNeonMidSession(neonAuth);
      if (status !== 200) return Response.json({ error: 'Akses laporan MID ditolak.' }, { status, headers });
    } else {
      if (!useNeonMidReads && !localPreview) return new Response(null, { status: 404, headers });
      if (!token) return Response.json({ error: 'Sesi login tidak ditemukan.' }, { status: 401, headers });
      const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
      const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
      if (!process.env.NEON_DATABASE_URL || !supabaseUrl || !supabaseKey) {
        return Response.json({ error: 'Konfigurasi mode uji belum lengkap.' }, { status: 503, headers });
      }
      const supabase = createClient(supabaseUrl, supabaseKey, {
        auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
        global: { headers: { Authorization: `Bearer ${token}` } },
      });
      const status = await checkReportAccess(supabase, token, 'MID');
      if (status !== 200) return Response.json({ error: 'Akses laporan MID ditolak.' }, { status, headers });
    }

    if (report === 'outstanding') {
      const rows = await readNeon((tx) => tx.$queryRaw`
        SELECT outstanding_row_id, customer, job_number, outstanding_amount::double precision AS outstanding_amount,
               to_char(due_date, 'YYYY-MM-DD') AS due_date, overdue_by, status, source
        FROM public.b1_outstanding
        ORDER BY due_date ASC NULLS LAST, outstanding_row_id
      `);
      return Response.json({ data: rows }, { headers });
    }

    if (report === 'dashboard') {
      const [summary] = await readNeon((tx) => tx.$queryRaw<MidDashboardSummary[]>`
        SELECT
          (SELECT count(*)::int FROM public.b2_register) AS employees,
          (SELECT count(*)::int FROM public.d1_job_positions WHERE status_posisi::text ILIKE 'active') AS vacancies,
          (SELECT count(DISTINCT btrim(kpi_name))::int FROM public.d1_kpi_definitions WHERE btrim(kpi_name) <> '') AS kpis,
          (SELECT count(*)::int FROM public.a1_customers) AS customers,
          (SELECT count(*)::int FROM public.a3_tasks WHERE status::text ILIKE 'completed') AS "completedTasks",
          (SELECT coalesce(sum(total_profit), 0)::double precision FROM public.b1_linechart) AS profit,
          (SELECT coalesce(sum(outstanding_amount), 0)::double precision FROM public.b1_outstanding) AS outstanding,
          (SELECT count(*)::int FROM public.c1_overdue_alert WHERE alert_status::text ILIKE 'high risk') AS "highRisk"
      `);
      return Response.json({ data: summary }, { headers });
    }

    if (report === 'totals') {
      const [totals] = await readNeon((tx) => tx.$queryRaw<{ profit: number; outstanding: number }[]>`
        SELECT (SELECT coalesce(sum(total_profit), 0)::double precision FROM public.b1_linechart) AS profit,
               (SELECT coalesce(sum(outstanding_amount), 0)::double precision FROM public.b1_outstanding) AS outstanding
      `);
      return Response.json({ data: totals }, { headers });
    }

    const rows = await readNeon((tx) => tx.$queryRaw`
        SELECT to_char(period_month, 'YYYY-MM-DD') AS period_month,
               total_revenue::double precision AS total_revenue,
               total_profit::double precision AS total_profit
        FROM public.b1_linechart
        ORDER BY period_month
    `);
    return Response.json({ data: rows }, { headers });
  } catch {
    return Response.json({ error: 'Data laporan Neon gagal dimuat.' }, { status: 502, headers });
  }
}
