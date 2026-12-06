import { NextRequest, NextResponse } from 'next/server';
import { readNeon } from '@/lib/neon';
import { createClient } from '@supabase/supabase-js';
import { checkReportAccess } from '@/lib/report-access';
import { checkNeonMidSession, getNeonAuthPreview } from '@/lib/neon-auth';

export const runtime = 'nodejs';

const PERIOD_REGEX = /^\d{4}-(0[1-9]|1[0-2])$/;

type TrendRow = {
  period_month: string;
  total_revenue: number;
  total_profit: number;
};

type C1SalesSummaryRow = {
  revenue?: number | string | null;
  total_revenue?: number | string | null;
  cost?: number | string | null;
  total_cost?: number | string | null;
  profit?: number | string | null;
  total_profit?: number | string | null;
  net_profit?: number | string | null;
  row_count?: number | string | null;
};

type OutstandingRow = {
  outstanding: number;
};

type AvgKpiRow = {
  avg_kpi_score: number;
};

function toFiniteNumber(val: unknown, fallback = 0): number {
  const num = Number(val);
  return Number.isFinite(num) ? num : fallback;
}

export async function GET(request: NextRequest) {
  const headers = { 'Cache-Control': 'no-store, max-age=0' };
  const token = request.headers.get('authorization')?.match(/^Bearer\s+(\S+)$/i)?.[1];
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  let supabase: ReturnType<typeof createClient> | null = null;
  try {
    if (token) {
      if (!url || !key) return NextResponse.json({ error: 'Konfigurasi belum tersedia.' }, { status: 503, headers });
      supabase = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }, global: { headers: { Authorization: `Bearer ${token}` } } });
      const status = await checkReportAccess(supabase, token, 'MID');
      if (status !== 200) return NextResponse.json({ error: 'Akses laporan MID ditolak.' }, { status, headers });
    } else {
      const auth = getNeonAuthPreview();
      const status = auth ? await checkNeonMidSession(auth) : 401;
      if (status !== 200) return NextResponse.json({ error: 'Akses laporan MID ditolak.' }, { status, headers });
    }
  } catch {
    return NextResponse.json({ error: 'Pemeriksaan akses belum tersedia.' }, { status: 503, headers });
  }
  const { searchParams } = new URL(request.url);
  const startPeriod = searchParams.get('start_period') ?? '2026-01';
  const endPeriod = searchParams.get('end_period') ?? '2026-12';

  if (
    !PERIOD_REGEX.test(startPeriod) ||
    !PERIOD_REGEX.test(endPeriod) ||
    startPeriod > endPeriod
  ) {
    return NextResponse.json(
      {
        error: {
          code: 'INVALID_PERIOD',
          message: 'Format periode harus YYYY-MM dengan start_period <= end_period.',
        },
      },
      { status: 400, headers }
    );
  }

  try {
    // 1. Prioritas pertama: endpoint macro eksternal jika dikonfigurasi di .env
    const ccrBaseUrl = process.env.CCR_API_BASE_URL;
    if (ccrBaseUrl) {
      const targetUrl = new URL(
        `${ccrBaseUrl.replace(/\/$/, '')}/api/v1/mid/sales-overview/macro`
      );
      targetUrl.searchParams.set('start_period', startPeriod);
      targetUrl.searchParams.set('end_period', endPeriod);

      const ccrRes = await fetch(targetUrl.toString(), {
        method: 'GET',
        cache: 'no-store',
      });

      if (ccrRes.ok) {
        const ccrData = await ccrRes.json();
        return NextResponse.json(ccrData, { status: 200, headers });
      }
    }

    let revenue = 0;
    let cost = 0;
    let profit = 0;
    let source = 'neon_c1_routine';

    // 2a. Coba panggil routine analitik C1 terlebih dahulu
    let loadedFromC1 = false;
    try {
      const routineRows = await readNeon((tx) => tx.$queryRaw<C1SalesSummaryRow[]>`
        SELECT *
        FROM public.c1_get_sales_overview_analytics(${startPeriod}, ${endPeriod})
      `);

      if (Array.isArray(routineRows) && routineRows.length > 0) {
        const revSum = routineRows.reduce(
          (acc, r) => acc + toFiniteNumber(r.revenue ?? r.total_revenue, 0),
          0
        );
        const costSum = routineRows.reduce(
          (acc, r) => acc + toFiniteNumber(r.cost ?? r.total_cost, 0),
          0
        );
        const profitSum = routineRows.reduce(
          (acc, r) =>
            acc +
            toFiniteNumber(
              r.profit ?? r.total_profit ?? r.net_profit,
              toFiniteNumber(r.revenue ?? r.total_revenue, 0) -
                toFiniteNumber(r.cost ?? r.total_cost, 0)
            ),
          0
        );

        if (revSum !== 0 || costSum !== 0 || profitSum !== 0) {
          revenue = revSum;
          cost = costSum > 0 ? costSum : Math.max(0, revenue - profitSum);
          profit = profitSum;
          loadedFromC1 = true;
        }
      }
    } catch {
      loadedFromC1 = false;
    }

    // 2b. Jika routine belum tersedia/kosong, coba tabel staging C1
    if (!loadedFromC1) {
      source = 'neon_c1_staging';
      try {
        const [c1Sales] = await readNeon((tx) => tx.$queryRaw<C1SalesSummaryRow[]>`
          SELECT
            coalesce(sum(revenue), 0)::double precision AS revenue,
            coalesce(sum(total_cost), 0)::double precision AS cost,
            coalesce(sum(revenue - coalesce(total_cost, 0)), 0)::double precision AS profit,
            count(*)::int AS row_count
          FROM public.c1_company_sales_staging_rows
        `);

        if (c1Sales && Number(c1Sales.row_count ?? 0) > 0) {
          revenue = toFiniteNumber(c1Sales.revenue, 0);
          cost = toFiniteNumber(c1Sales.cost, 0);
          profit = toFiniteNumber(c1Sales.profit, revenue - cost);
          loadedFromC1 = true;
        }
      } catch {
        loadedFromC1 = false;
      }
    }

    // 2c. Fallback ke b1_linechart jika sumber C1 belum tersedia/kosong
    if (!loadedFromC1) {
      source = 'neon_b1_linechart_outstanding';
      const trendRows = await readNeon((tx) => tx.$queryRaw<TrendRow[]>`
        SELECT
          to_char(period_month, 'YYYY-MM-DD') AS period_month,
          total_revenue::double precision AS total_revenue,
          total_profit::double precision AS total_profit
        FROM public.b1_linechart
        ORDER BY period_month
      `);

      const filteredRows = (Array.isArray(trendRows) ? trendRows : []).filter((row) => {
        const ym = String(row?.period_month ?? '').slice(0, 7);
        if (!PERIOD_REGEX.test(ym)) return true;
        return ym >= startPeriod && ym <= endPeriod;
      });

      revenue = filteredRows.reduce((acc, r) => acc + toFiniteNumber(r.total_revenue, 0), 0);
      profit = filteredRows.reduce((acc, r) => acc + toFiniteNumber(r.total_profit, 0), 0);
      cost = revenue > 0 ? Math.max(0, revenue - profit) : 0;
    }

    // 3. Ambil Outstanding dari C1, lalu fallback ke b1_outstanding jika error
    let outstanding = 0;
    try {
      const [c1OutRow] = await readNeon((tx) => tx.$queryRaw<OutstandingRow[]>`
        SELECT coalesce(sum(outstanding_amount), 0)::double precision AS outstanding
        FROM public.c1_outstanding_staging_rows
      `);
      outstanding = toFiniteNumber(c1OutRow?.outstanding, 0);
    } catch {
      const [b1OutRow] = await readNeon((tx) => tx.$queryRaw<OutstandingRow[]>`
        SELECT coalesce(sum(outstanding_amount), 0)::double precision AS outstanding
        FROM public.b1_outstanding
      `);
      outstanding = toFiniteNumber(b1OutRow?.outstanding, 0);
    }

    // 4. Ambil rata-rata skor KPI HRMS
    let avgKpiScore: number | null = null;
    try {
      const [avgKpiRow] = await readNeon((tx) => tx.$queryRaw<AvgKpiRow[]>`
        SELECT coalesce(round(avg(overall_score)::numeric, 1), 0)::double precision AS avg_kpi_score
        FROM public.d4_kpi_assessments
      `);
      avgKpiScore = toFiniteNumber(avgKpiRow?.avg_kpi_score, 0);
    } catch {
      if (supabase) {
        let sum = 0;
        let count = 0;
        for (let start = 0; ; start += 500) {
          const result = await supabase.from('d4_kpi_assessments').select('overall_score').order('id').range(start, start + 499);
          if (result.error || !result.data) { count = 0; break; }
          for (const row of result.data as unknown as { overall_score: number | string | null }[]) {
            if (row.overall_score != null && Number.isFinite(Number(row.overall_score))) { sum += Number(row.overall_score); count++; }
          }
          if (result.data.length < 500) break;
        }
        if (count) avgKpiScore = Number((sum / count).toFixed(1));
      }
    }

    return NextResponse.json(
      {
        data: {
          period: {
            start_period: startPeriod,
            end_period: endPeriod,
          },
          summary: {
            revenue,
            cost,
            profit,
            outstanding,
          },
          hrms: {
            avg_kpi_score: avgKpiScore,
          },
          avg_kpi_score: avgKpiScore,
          meta: {
            source,
            validation_status: 'validated',
          },
        },
      },
      { status: 200, headers }
    );
  } catch {
    console.error('Gagal membaca data dashboard MID.');
    return NextResponse.json(
      {
        error: {
          code: 'DATABASE_ERROR',
          message: 'Gagal mengambil data dashboard terbaru.',
        },
      },
      { status: 503, headers }
    );
  }
}
