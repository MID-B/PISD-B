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

type OutstandingRow = {
  outstanding: number;
};

type AvgKpiRow = {
  avg_kpi_score: number;
};

export async function GET(request: NextRequest) {
  const headers = { 'Cache-Control': 'no-store, max-age=0' };
  const token = request.headers.get('authorization')?.match(/^Bearer\s+(\S+)$/i)?.[1];
  try {
  if (token) {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (!url || !key) return NextResponse.json({ error: 'Konfigurasi belum tersedia.' }, { status: 503, headers });
    const client = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }, global: { headers: { Authorization: `Bearer ${token}` } } });
    const status = await checkReportAccess(client, token, 'MID');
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
  const year = new Date().getFullYear();
  const startPeriod = searchParams.get('start_period') ?? `${year}-01`;
  const endPeriod = searchParams.get('end_period') ?? `${year}-12`;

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
    // 1. Jika endpoint macro dari temanmu / server eksternal sudah di-set di .env, pakai prioritas pertama
    const ccrBaseUrl = process.env.CCR_API_BASE_URL;
    if (ccrBaseUrl) {
      const targetUrl = new URL(`${ccrBaseUrl.replace(/\/$/, '')}/api/v1/mid/sales-overview/macro`);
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

    // 2. Ambil data langsung dari Neon lewat readNeon (tanpa fetch internal yang kena cek auth)
    const trendRows = await readNeon((tx) => tx.$queryRaw<TrendRow[]>`
      SELECT
        to_char(period_month, 'YYYY-MM-DD') AS period_month,
        total_revenue::double precision AS total_revenue,
        total_profit::double precision AS total_profit
      FROM public.b1_linechart
      ORDER BY period_month
    `);

    const [outRow] = await readNeon((tx) => tx.$queryRaw<OutstandingRow[]>`
      SELECT coalesce(sum(outstanding_amount), 0)::double precision AS outstanding
      FROM public.b1_outstanding
    `);

    const [avgKpiRow] = await readNeon((tx) => tx.$queryRaw<AvgKpiRow[]>`
      SELECT coalesce(round(avg(overall_score)::numeric, 1), 0)::double precision AS avg_kpi_score
      FROM public.d4_kpi_assessments
    `);

    const filteredRows = (Array.isArray(trendRows) ? trendRows : []).filter((row) => {
      const ym = String(row?.period_month ?? '').slice(0, 7);
      if (!PERIOD_REGEX.test(ym)) return false;
      return ym >= startPeriod && ym <= endPeriod;
    });

    const revenue = filteredRows.reduce((acc, r) => acc + Number(r.total_revenue ?? 0), 0);
    const profit = filteredRows.reduce((acc, r) => acc + Number(r.total_profit ?? 0), 0);
    const cost = revenue - profit;
    const outstanding = Number(outRow?.outstanding ?? 0);
    const avgKpiScore = Number(avgKpiRow?.avg_kpi_score ?? 0);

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
            source: 'neon_b1_linechart_outstanding',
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
