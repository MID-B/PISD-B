'use client';

import Link from 'next/link';
import React, { useContext, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import DashboardShell from './dashboard-shell';
import { NeonMidPreview } from './neon-preview-context';
import SalesPerformanceTrend, { useSalesPerformanceTrend } from './sales-performance-trend';
import { useDashboardIssues } from './dashboard-issue-table';
import { supabase } from '@/lib/supabaseClient';
import { useNeonMidReads } from '@/lib/mid-data-source';
import { fetchMidReport, type MidDashboardSummary } from './fetch-mid-report';
import { Text } from '@/components/language';
import MidDashboardSkeleton from './skeleton';

function formatRupiah(num: number) {
  if (num >= 1_000_000_000) {
    return `Rp ${(num / 1_000_000_000).toFixed(2)} M`;
  } else if (num >= 1_000_000) {
    return `Rp ${(num / 1_000_000).toFixed(1)} jt`;
  }
  return `Rp ${num.toLocaleString('id-ID')}`;
}

type CcrSummaryPayload = MidDashboardSummary & {
  revenue?: number | string | null;
  totalRevenue?: number | string | null;
  cost?: number | string | null;
  totalCost?: number | string | null;
  profit?: number | string | null;
  totalProfit?: number | string | null;
  outstanding?: number | string | null;
  totalOutstanding?: number | string | null;
  avgKpiScore?: number | string | null;
  avgKpi?: number | string | null;
};

type KpiScoreRow = {
  overall_score?: number | string | null;
};

function calculateAvgKpiScore(rows: KpiScoreRow[] | null | undefined): number {
  if (!Array.isArray(rows) || rows.length === 0) return 0;

  const scores = rows
    .map((row) => Number(row?.overall_score))
    .filter((score) => Number.isFinite(score));

  if (scores.length === 0) return 0;

  const sum = scores.reduce((acc, score) => acc + score, 0);
  return Number((sum / scores.length).toFixed(1));
}

function resolveAvgKpiScore(summary: CcrSummaryPayload): number {
  const rawFromSummary = summary.avgKpiScore ?? summary.avgKpi;
  if (
    rawFromSummary !== undefined &&
    rawFromSummary !== null &&
    rawFromSummary !== '' &&
    Number.isFinite(Number(rawFromSummary))
  ) {
    return Number(Number(rawFromSummary).toFixed(1));
  }

  return 0;
}

/* UKURAN FLUID: font ikut ukuran layar, teks panjang (bahasa Indonesia) tetap muat di kotak */
const CARD_BASE = 'w-full flex-1 min-w-0 min-h-[64px] lg:min-h-0 overflow-hidden px-2.5 py-1 rounded-lg flex flex-col justify-between gap-0.5';
const LABEL_TEXT = 'text-[10.5px] font-semibold leading-tight';
const BIG_NUMBER = 'text-[clamp(1rem,0.75rem+0.8vh,1.3rem)] font-extrabold leading-none';
const UNIT_TEXT = 'text-[10.5px] font-bold';
const HINT_TEXT = 'text-[9px] leading-tight truncate';

export default function SalesPerformance() {
  const router = useRouter();
  const neonSession = useContext(NeonMidPreview);
  const trend = useSalesPerformanceTrend(false, neonSession);
  const issueBoard = useDashboardIssues(neonSession);

  const [totalEmployees, setTotalEmployees] = useState<number>(0);
  const [requireEmployeeCount, setRequireEmployeeCount] = useState<number>(0);
  const [totalKpiCount, setTotalKpiCount] = useState<number>(0);
  const [avgKpiScore, setAvgKpiScore] = useState<number>(0);
  const [activeCustomers, setActiveCustomers] = useState<number>(0);
  const [completedTasksCount, setCompletedTasksCount] = useState<number>(0);
  const [totalRevenueVal, setTotalRevenueVal] = useState<number | null>(useNeonMidReads ? null : 0);
  const [totalCostVal, setTotalCostVal] = useState<number | null>(useNeonMidReads ? null : 0);
  const [totalProfitVal, setTotalProfitVal] = useState<number | null>(useNeonMidReads ? null : 0);
  const [totalOutstandingVal, setTotalOutstandingVal] = useState<number | null>(useNeonMidReads ? null : 0);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [dashboardError, setDashboardError] = useState(false);

  const totalIssuesCount = issueBoard.issues.length;
  const urgentCount = issueBoard.issues.filter((item) => {
    const priority = String(item.priority || '').trim().toLowerCase();
    const status = String(item.status || '').trim().toLowerCase();
    return priority === 'urgent' || priority === 'high' || status === 'urgent';
  }).length;

  useEffect(() => {
    const controller = new AbortController();

    function applyCcrNumbers(payload: {
      revenue?: unknown;
      cost?: unknown;
      profit?: unknown;
      outstanding?: unknown;
    }) {
      if (payload.revenue !== undefined && payload.revenue !== null && Number.isFinite(Number(payload.revenue))) {
        setTotalRevenueVal(Number(payload.revenue));
      }
      if (payload.cost !== undefined && payload.cost !== null && Number.isFinite(Number(payload.cost))) {
        setTotalCostVal(Number(payload.cost));
      }
      if (payload.profit !== undefined && payload.profit !== null && Number.isFinite(Number(payload.profit))) {
        setTotalProfitVal(Number(payload.profit));
      }
      if (
        payload.outstanding !== undefined &&
        payload.outstanding !== null &&
        Number.isFinite(Number(payload.outstanding))
      ) {
        setTotalOutstandingVal(Number(payload.outstanding));
      }
    }

    async function fetchMacroSummary() {
      const headers = new Headers();
      if (!neonSession) {
        const { data: { session } } = await supabase.auth.getSession();
        if (!session) throw new Error('Sesi login tidak ditemukan.');
        headers.set('Authorization', `Bearer ${session.access_token}`);
      }
      const macroUrls = [
        '/api/dashboard',
        '/api/v1/mid/sales-overview/macro',
        '/api/v1/integrations/mid/sales-overview/macro',
      ];
      const trendUrls = [
        '/api/v1/mid/sales-overview/trend',
        '/api/v1/integrations/mid/sales-overview/trend',
      ];

      try {
        for (const url of macroUrls) {
          const res = await fetch(url, {
            method: 'GET',
            headers,
            cache: 'no-store',
            signal: controller.signal,
          });

          if (res.status === 404) continue;
          if (!res.ok) {
            console.error(`Macro API gagal di ${url} (HTTP ${res.status})`);
            break;
          }

          const json = await res.json();
          const macro = json?.data?.summary ?? json?.summary;
          if (controller.signal.aborted || !macro) return;

          applyCcrNumbers({
            revenue: macro.revenue,
            cost: macro.cost,
            profit: macro.profit,
            outstanding: macro.outstanding,
          });

          const rawAvgKpi =
            json?.data?.avg_kpi_score ??
            json?.data?.hrms?.avg_kpi_score ??
            json?.avg_kpi_score;
          if (
            rawAvgKpi !== undefined &&
            rawAvgKpi !== null &&
            rawAvgKpi !== '' &&
            Number.isFinite(Number(rawAvgKpi))
          ) {
            setAvgKpiScore(Number(Number(rawAvgKpi).toFixed(1)));
          }
          return;
        }

        for (const tUrl of trendUrls) {
          const tRes = await fetch(tUrl, {
            method: 'GET',
            headers,
            cache: 'no-store',
            signal: controller.signal,
          });

          if (tRes.status === 404) continue;
          if (!tRes.ok) continue;

          const tJson = await tRes.json();
          const series = Array.isArray(tJson?.data?.series) ? tJson.data.series : [];
          if (controller.signal.aborted || series.length === 0) return;

          const sumRev = series.reduce((acc: number, row: any) => acc + Number(row?.revenue || 0), 0);
          const sumCost = series.reduce((acc: number, row: any) => acc + Number(row?.cost || 0), 0);
          const sumProfit = series.reduce((acc: number, row: any) => acc + Number(row?.profit || 0), 0);
          const sumOut = series.reduce((acc: number, row: any) => acc + Number(row?.outstanding || 0), 0);

          applyCcrNumbers({
            revenue: sumRev,
            cost: sumCost,
            profit: sumProfit,
            outstanding: sumOut,
          });
          return;
        }
      } catch (macroErr) {
        if (!controller.signal.aborted) {
          console.error('Error fetchMacroSummary:', macroErr);
        }
      } finally {
        if (!controller.signal.aborted) {
          setTotalRevenueVal((prev) => (prev === null ? 0 : prev));
          setTotalCostVal((prev) => (prev === null ? 0 : prev));
        }
      }
    }

    async function fetchDashboardData() {
      try {
        if (neonSession || useNeonMidReads) {
          const summary = await fetchMidReport<CcrSummaryPayload>(
            '/api/sales-trend-preview?report=dashboard',
            controller.signal,
            neonSession
          );
          if (controller.signal.aborted) return;

          setTotalEmployees(Number(summary.employees ?? 0));
          setRequireEmployeeCount(Number(summary.vacancies ?? 0));
          setTotalKpiCount(Number(summary.kpis ?? 0));
          setActiveCustomers(Number(summary.customers ?? 0));
          setCompletedTasksCount(Number(summary.completedTasks ?? 0));
          setTotalProfitVal(summary.profit !== undefined && summary.profit !== null ? Number(summary.profit) : 0);
          setTotalOutstandingVal(
            summary.outstanding !== undefined && summary.outstanding !== null ? Number(summary.outstanding) : 0
          );

          const resolvedAvgKpi = resolveAvgKpiScore(summary);
          if (controller.signal.aborted) return;
          setAvgKpiScore(resolvedAvgKpi);

          applyCcrNumbers({
            revenue: summary.revenue ?? summary.totalRevenue,
            cost: summary.cost ?? summary.totalCost,
            profit: summary.profit ?? summary.totalProfit,
            outstanding: summary.outstanding ?? summary.totalOutstanding,
          });

          await fetchMacroSummary();
          return;
        }

        const { data: empData, error: empErr } = await supabase
          .from('b2_register')
          .select('id');
        if (empErr) {
          console.error('Error Fetch b2_register:', empErr.message);
        } else if (empData) {
          setTotalEmployees(empData.length);
        }

        const { count: reqEmpCount, error: reqEmpErr } = await supabase
          .from('d1_job_positions')
          .select('*', { count: 'exact', head: true })
          .ilike('status_posisi', 'active');
        if (reqEmpErr) {
          console.error('Error Fetch d1_job_positions:', reqEmpErr.message);
        } else if (reqEmpCount !== null) {
          setRequireEmployeeCount(reqEmpCount);
        }

        const { data: kpiData, error: kpiErr } = await supabase
          .from('d1_kpi_definitions')
          .select('kpi_name');
        if (kpiErr) {
          console.error('Error Fetch d1_kpi_definitions:', kpiErr.message);
        } else if (kpiData) {
          const uniqueKpiNames = new Set(
            kpiData
              .map((row) => String(row.kpi_name || '').trim())
              .filter((name: string) => name.length > 0)
          );
          setTotalKpiCount(uniqueKpiNames.size);
        }

        const { data: kpiScoreData, error: kpiScoreErr } = await supabase
          .from('d4_kpi_assessments')
          .select('overall_score');
        if (kpiScoreErr) {
          console.error('Error Fetch d4_kpi_assessments:', kpiScoreErr.message);
        } else if (kpiScoreData) {
          setAvgKpiScore(calculateAvgKpiScore(kpiScoreData));
        }

        const { count: custCount, error: custErr } = await supabase
          .from('a1_customers')
          .select('*', { count: 'exact', head: true });
        if (custErr) {
          console.error('Error Fetch a1_customers:', custErr.message);
        } else if (custCount !== null) {
          setActiveCustomers(custCount);
        }

        const { count: compTaskCount, error: compTaskErr } = await supabase
          .from('a3_tasks')
          .select('*', { count: 'exact', head: true })
          .ilike('status', 'completed');
        if (compTaskErr) {
          console.error('Error Fetch a3_tasks:', compTaskErr.message);
        } else if (compTaskCount !== null) {
          setCompletedTasksCount(compTaskCount);
        }

        const { data: profitData, error: profitError } = await supabase
          .from('b1_linechart')
          .select('total_profit');
        if (profitError) {
          console.error('Error Fetch b1_linechart:', profitError.message);
        } else if (profitData) {
          const sumProfit = profitData.reduce((acc, row) => acc + Number(row.total_profit || 0), 0);
          setTotalProfitVal(sumProfit);
        }

        const { data: outData, error: outError } = await supabase
          .from('b1_outstanding')
          .select('outstanding_amount');
        if (outError) {
          console.error('Error Fetch b1_outstanding:', outError.message);
        } else if (outData) {
          const sumOut = outData.reduce((acc, row) => acc + Number(row.outstanding_amount || 0), 0);
          setTotalOutstandingVal(sumOut);
        }

        await fetchMacroSummary();
      } catch (err) {
        if (controller.signal.aborted) return;
        if (neonSession || useNeonMidReads) setDashboardError(true);
        console.error('Gagal mengambil data dashboard:', err);
      } finally {
        if (!controller.signal.aborted) setIsLoading(false);
      }
    }

    void fetchDashboardData();
    return () => controller.abort();
  }, [router, neonSession]);

  if (isLoading) {
    return <MidDashboardSkeleton />;
  }
  if (dashboardError) {
    return (
      <p role="alert" className="rounded-lg bg-rose-50 p-4 text-rose-700">
        <Text>Data belum dapat ditampilkan.</Text>
      </p>
    );
  }

  return (
    <DashboardShell activePage="dashboard">
      <div className="flex flex-col gap-2 p-2 sm:p-3 bg-slate-100/80 rounded-xl text-xs min-h-full">
        {/* 1. ATAS: SALES PERFORMANCE TREND */}
        <section className="bg-white px-3 sm:px-3.5 pt-3 pb-3 rounded-xl shadow-2xs border border-[#D9E2EC] shrink-0">
          <div
            className="w-full
              [&_.p-6]:!p-0
              [&_h1,&_h2,&_h3]:!text-xs
              [&_p]:!text-[10px]
              [&_.recharts-wrapper]:!text-[9.5px]
              [&_.recharts-wrapper]:!overflow-visible
              [&_.recharts-wrapper]:!px-2 sm:[&_.recharts-wrapper]:!px-5
              [&_.recharts-wrapper]:!mt-1
              [&_.recharts-surface]:!overflow-visible
              [&_.recharts-cartesian-axis-tick-value]:!text-[9.5px]
              [&_.recharts-responsive-container]:!h-[clamp(150px,30vh,230px)]
              lg:[&_.recharts-responsive-container]:!h-[clamp(110px,calc(100dvh_-_430px),190px)]
              [&>div>*:last-child]:!mt-2 [&>div>*:last-child]:!pt-1"
          >
            <SalesPerformanceTrend model={trend} />
          </div>
        </section>

        {/* 2. BAWAH: CRM | CCR | HRMS & ISSUE BOARD | TOTAL EMPLOYEES */}
        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-2 flex-1 items-stretch">
          {/* 1. CRM (#3B6FF5) */}
          <div className="lg:col-span-3 bg-white p-2 rounded-xl border border-[#3B6FF5]/40 shadow-2xs flex flex-col gap-1.5 min-w-0">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-700 leading-tight">
              <Text>Departemen CRM</Text>
            </span>

            <div className="flex flex-col gap-1.5 flex-1 min-h-0">
              <div className={`${CARD_BASE} bg-[#3B6FF5]/10 border border-[#3B6FF5]/30`}>
                <span className={`${LABEL_TEXT} text-[#3B6FF5]`}>
                  <Text>Active Customers</Text>
                </span>
                <span className={`${BIG_NUMBER} text-[#3B6FF5]`}>
                  {activeCustomers}{' '}
                  <span className={UNIT_TEXT}>
                    <Text>Klien</Text>
                  </span>
                </span>
                <span className={`${HINT_TEXT} text-[#3B6FF5]/80`}>
                  <Text>Pelanggan aktif</Text>
                </span>
              </div>

              <div className={`${CARD_BASE} bg-[#3B6FF5]/10 border border-[#3B6FF5]/30`}>
                <span className={`${LABEL_TEXT} text-[#3B6FF5]`}>
                  <Text>Completed Tasks</Text>
                </span>
                <span className={`${BIG_NUMBER} text-[#3B6FF5]`}>
                  {completedTasksCount}{' '}
                  <span className={UNIT_TEXT}>
                    <Text>Task</Text>
                  </span>
                </span>
                <span className={`${HINT_TEXT} text-[#3B6FF5]/80`}>
                  <Text>Status tugas selesai</Text>
                </span>
              </div>
            </div>
          </div>

          {/* 2. CCR (#18C7C0) — 1 KOLOM BERTUMPUK: REVENUE, COST, PROFIT, OUTSTANDING */}
          <div className="lg:col-span-3 bg-white p-2 rounded-xl border border-[#18C7C0]/40 shadow-2xs flex flex-col gap-1.5 min-w-0">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-700 leading-tight">
              <Text>Departemen CCR</Text>
            </span>

            <div className="flex flex-col gap-1.5 flex-1 min-h-0">
              <div className={`${CARD_BASE} bg-[#18C7C0]/10 border border-[#18C7C0]/30`}>
                <span className={`${LABEL_TEXT} text-[#18C7C0]`}>
                  <Text>Total Revenue</Text>
                </span>
                <span className={`${BIG_NUMBER} text-[#18C7C0]`}>
                  {totalRevenueVal === null ? '—' : formatRupiah(totalRevenueVal)}
                </span>
                <span className={`${HINT_TEXT} text-[#18C7C0]/80`}>
                  <Text>Total pendapatan</Text>
                </span>
              </div>

              <div className={`${CARD_BASE} bg-[#18C7C0]/10 border border-[#18C7C0]/30`}>
                <span className={`${LABEL_TEXT} text-[#18C7C0]`}>
                  <Text>Total Cost</Text>
                </span>
                <span className={`${BIG_NUMBER} text-[#18C7C0]`}>
                  {totalCostVal === null ? '—' : formatRupiah(totalCostVal)}
                </span>
                <span className={`${HINT_TEXT} text-[#18C7C0]/80`}>
                  <Text>Total beban biaya</Text>
                </span>
              </div>

              <div className={`${CARD_BASE} bg-[#18C7C0]/10 border border-[#18C7C0]/30`}>
                <span className={`${LABEL_TEXT} text-[#18C7C0]`}>
                  <Text>Total Profit</Text>
                </span>
                <span className={`${BIG_NUMBER} text-[#18C7C0]`}>
                  {totalProfitVal === null ? '—' : formatRupiah(totalProfitVal)}
                </span>
                <span className={`${HINT_TEXT} text-[#18C7C0]/80`}>
                  <Text>Akumulasi laba</Text>
                </span>
              </div>

              <div className={`${CARD_BASE} bg-[#18C7C0]/10 border border-[#18C7C0]/30`}>
                <span className={`${LABEL_TEXT} text-[#18C7C0]`}>
                  <Text>Outstanding Pay</Text>
                </span>
                <span className={`${BIG_NUMBER} text-[#18C7C0]`}>
                  {totalOutstandingVal === null ? '—' : formatRupiah(totalOutstandingVal)}
                </span>
                <span className={`${HINT_TEXT} text-[#18C7C0]/80`}>
                  <Text>Tagihan belum terbayar</Text>
                </span>
              </div>
            </div>
          </div>

          {/* 3. HRMS (#8057E8) */}
          <div className="lg:col-span-3 bg-white p-2 rounded-xl border border-[#8057E8]/40 shadow-2xs flex flex-col gap-1.5 min-w-0">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-700 leading-tight">
              <Text>Departemen HRMS</Text>
            </span>

            <div className="flex flex-col gap-1.5 flex-1 min-h-0">
              <div className={`${CARD_BASE} bg-[#8057E8]/10 border border-[#8057E8]/30`}>
                <span className={`${LABEL_TEXT} text-[#8057E8]`}>
                  <Text>Posisi Dibutuhkan</Text>
                </span>
                <span className={`${BIG_NUMBER} text-[#8057E8]`}>
                  {requireEmployeeCount}{' '}
                  <span className={UNIT_TEXT}>
                    <Text>Posisi</Text>
                  </span>
                </span>
                <span className={`${HINT_TEXT} text-[#8057E8]/80`}>
                  <Text>Posisi yang dibutuhkan perusahaan</Text>
                </span>
              </div>

              <div className={`${CARD_BASE} bg-[#8057E8]/10 border border-[#8057E8]/30`}>
                <span className={`${LABEL_TEXT} text-[#8057E8]`}>
                  <Text>Total KPI</Text>
                </span>
                <span className={`${BIG_NUMBER} text-[#8057E8]`}>
                  {totalKpiCount}{' '}
                  <span className={UNIT_TEXT}>
                    <Text>KPI</Text>
                  </span>
                </span>
                <span className={`${HINT_TEXT} text-[#8057E8]/80`}>
                  <Text>Definisi KPI terdaftar</Text>
                </span>
              </div>

              <div className={`${CARD_BASE} bg-[#8057E8]/10 border border-[#8057E8]/30`}>
                <span className={`${LABEL_TEXT} text-[#8057E8]`}>
                  <Text>Rata-rata Skor KPI</Text>
                </span>
                <span className={`${BIG_NUMBER} text-[#8057E8]`}>
                  {avgKpiScore}{' '}
                  <span className={UNIT_TEXT}>
                    <Text>Poin</Text>
                  </span>
                </span>
                <span className={`${HINT_TEXT} text-[#8057E8]/80`}>
                  <Text>Rata-rata skor keseluruhan karyawan</Text>
                </span>
              </div>
            </div>
          </div>

          {/* 4. ISSUE BOARD & TOTAL EMPLOYEES */}
          <div className="lg:col-span-3 flex flex-col gap-1.5 min-w-0">
            <Link
              href={neonSession ? '/auth/neon?view=issue-board' : '/dashboard/issue-board'}
              className={`${CARD_BASE} bg-white hover:bg-rose-50/30 text-slate-800 border border-rose-200 shadow-2xs transition-colors`}
            >
              <div className="flex items-center justify-between gap-1.5">
                <span className={`${LABEL_TEXT} text-rose-600 truncate`}>
                  <Text>Issue Board</Text>
                </span>
                <span className="px-2 py-0.5 rounded bg-rose-50 text-rose-700 border border-rose-200 text-[10px] font-bold shrink-0">
                  {urgentCount} <Text>Urgent</Text>
                </span>
              </div>
              <span className={`${BIG_NUMBER} text-slate-900`}>
                {totalIssuesCount}{' '}
                {/* Sengaja tanpa <Text>: tulisannya tetap "Issue" di bahasa Indonesia & Inggris */}
                <span className={UNIT_TEXT}>Issue</span>
              </span>
              <span className={`${HINT_TEXT} text-slate-500`}>
                <Text>All departments</Text>
              </span>
            </Link>

            <div className={`${CARD_BASE} bg-white text-slate-800 border border-indigo-200 shadow-2xs`}>
              <div className="flex items-center justify-between gap-1.5">
                <span className={`${LABEL_TEXT} text-indigo-600 truncate`}>
                  <Text>Total Employees</Text>
                </span>
                <span className="px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-200 text-[10px] font-bold uppercase shrink-0">
                  <Text>All Dept</Text>
                </span>
              </div>
              <span className={`${BIG_NUMBER} text-slate-900`}>
                {totalEmployees}{' '}
                <span className={UNIT_TEXT}>
                  <Text>Orang</Text>
                </span>
              </span>
              <span className={`${HINT_TEXT} text-slate-500`}>
                <Text>All departments</Text>
              </span>
            </div>
          </div>
        </section>
      </div>
    </DashboardShell>
  );
}
