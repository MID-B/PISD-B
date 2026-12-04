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
import { Text, useUiText } from '@/components/language';
import MidDashboardSkeleton from './skeleton';

function formatRupiah(num: number) {
  if (num >= 1_000_000_000) {
    return `Rp ${(num / 1_000_000_000).toFixed(2)} M`;
  } else if (num >= 1_000_000) {
    return `Rp ${(num / 1_000_000).toFixed(1)} jt`;
  }
  return `Rp ${num.toLocaleString('id-ID')}`;
}

/* UKURAN FLUID: font ikut ukuran layar, teks panjang (bahasa Indonesia) tetap muat di kotak */
const CARD_BASE = 'w-full flex-1 min-w-0 min-h-[84px] lg:min-h-0 overflow-hidden px-3 py-1.5 rounded-xl flex flex-col justify-between gap-1';
const LABEL_TEXT = 'text-[clamp(10.5px,0.62rem+0.3vh,13px)] font-semibold leading-tight';
const BIG_NUMBER = 'text-[clamp(1.15rem,0.8rem+1.1vh,1.6rem)] font-extrabold leading-none';
const UNIT_TEXT = 'text-[clamp(11px,0.62rem+0.25vh,15px)] font-bold';
const HINT_TEXT = 'text-[clamp(9.5px,0.55rem+0.2vh,11px)] leading-tight line-clamp-2';

export default function SalesPerformance() {
  const router = useRouter();
  const neonSession = useContext(NeonMidPreview);
  const trend = useSalesPerformanceTrend(false, neonSession);
  const issueBoard = useDashboardIssues(neonSession);
  const t = useUiText();
  const isIndonesian = t('Active Customers') !== 'Active Customers';

  const [totalEmployees, setTotalEmployees] = useState<number>(0);
  const [requireEmployeeCount, setRequireEmployeeCount] = useState<number>(0);
  const [totalKpiCount, setTotalKpiCount] = useState<number>(0);
  const [activeCustomers, setActiveCustomers] = useState<number>(0);
  const [completedTasksCount, setCompletedTasksCount] = useState<number>(0);
  const [totalProfitVal, setTotalProfitVal] = useState<number | null>(useNeonMidReads ? null : 0);
  const [totalOutstandingVal, setTotalOutstandingVal] = useState<number | null>(useNeonMidReads ? null : 0);
  const [highRiskAlertCount, setHighRiskAlertCount] = useState<number>(0);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [dashboardError, setDashboardError] = useState(false);

  const totalIssuesCount = issueBoard.issues.length;
  const urgentCount = issueBoard.issues.filter((item: any) => {
    const priority = String(item.priority || '').trim().toLowerCase();
    const status = String(item.status || '').trim().toLowerCase();
    return priority === 'urgent' || priority === 'high' || status === 'urgent';
  }).length;

  useEffect(() => {
    const controller = new AbortController();
    async function fetchDashboardData() {
      try {
        if (neonSession || useNeonMidReads) {
          const summary = await fetchMidReport<MidDashboardSummary>('/api/sales-trend-preview?report=dashboard', controller.signal, neonSession);
          if (controller.signal.aborted) return;
          setTotalEmployees(summary.employees);
          setRequireEmployeeCount(summary.vacancies);
          setTotalKpiCount(summary.kpis);
          setActiveCustomers(summary.customers);
          setCompletedTasksCount(summary.completedTasks);
          setTotalProfitVal(summary.profit);
          setTotalOutstandingVal(summary.outstanding);
          setHighRiskAlertCount(summary.highRisk);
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
              .map((row: any) => String(row.kpi_name || '').trim())
              .filter((name: string) => name.length > 0)
          );
          setTotalKpiCount(uniqueKpiNames.size);
        }

        const { count: custCount } = await supabase
          .from('a1_customers')
          .select('*', { count: 'exact', head: true });
        if (custCount !== null) setActiveCustomers(custCount);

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
        if (!profitError && profitData) {
          const sumProfit = profitData.reduce((acc, row) => acc + Number(row.total_profit || 0), 0);
          setTotalProfitVal(sumProfit);
        }

        const { data: outData, error: outError } = await supabase
          .from('b1_outstanding')
          .select('outstanding_amount');
        if (!outError && outData) {
          const sumOut = outData.reduce((acc, row) => acc + Number(row.outstanding_amount || 0), 0);
          setTotalOutstandingVal(sumOut);
        }

        const { count: highRiskCount, error: highRiskErr } = await supabase
          .from('c1_overdue_alert')
          .select('*', { count: 'exact', head: true })
          .ilike('alert_status', 'high risk');

        if (highRiskErr) {
          console.error('Error Fetch c1_overdue_alert:', highRiskErr.message);
        } else if (highRiskCount !== null) {
          setHighRiskAlertCount(highRiskCount);
        }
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
  if (dashboardError) return <p role="alert" className="rounded-lg bg-rose-50 p-4 text-rose-700"><Text>Data belum dapat ditampilkan.</Text></p>;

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
              lg:[&_.recharts-responsive-container]:!h-[clamp(110px,calc(100dvh_-_490px),300px)]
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

          {/* 2. CCR (#18C7C0) */}
          <div className="lg:col-span-3 bg-white p-2 rounded-xl border border-[#18C7C0]/40 shadow-2xs flex flex-col gap-1.5 min-w-0">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-700 leading-tight">
              <Text>Departemen CCR</Text>
            </span>

            <div className="flex flex-col gap-1.5 flex-1 min-h-0">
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

              <div className={`${CARD_BASE} bg-[#18C7C0]/10 border border-[#18C7C0]/30`}>
                <span className={`${LABEL_TEXT} text-[#18C7C0]`}>
                  <Text>Status Overdue Payment</Text>
                </span>
                <span className={`${BIG_NUMBER} text-[#18C7C0]`}>
                  {highRiskAlertCount}{' '}
                  <span className={UNIT_TEXT}>
                    {isIndonesian ? 'Risiko Tinggi' : 'High Risk'}
                  </span>
                </span>
                <span className={`${HINT_TEXT} text-[#18C7C0]/80`}>
                  <Text>Jumlah pembayaran terlambat dan berisiko tinggi</Text>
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
                  <Text>Require Employee</Text>
                </span>
                <span className={`${BIG_NUMBER} text-[#8057E8]`}>
                  {requireEmployeeCount}{' '}
                  <span className={UNIT_TEXT}>
                    <Text>Posisi</Text>
                  </span>
                </span>
                <span className={`${HINT_TEXT} text-[#8057E8]/80`}>
                  <Text>Posisi berstatus active</Text>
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
