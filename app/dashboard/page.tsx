'use client';

import { Text } from '@/components/language';
import Link from 'next/link';
import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import DashboardShell from './dashboard-shell';
import SalesPerformanceTrend, { useSalesPerformanceTrend } from './sales-performance-trend';
import { useDashboardIssues } from './dashboard-issue-table';
import { supabase } from '@/lib/supabaseClient';

function formatRupiah(num: number) {
  if (num >= 1_000_000_000) {
    return `Rp ${(num / 1_000_000_000).toFixed(2)} M`;
  } else if (num >= 1_000_000) {
    return `Rp ${(num / 1_000_000).toFixed(1)} jt`;
  }
  return `Rp ${num.toLocaleString('id-ID')}`;
}

export default function SalesPerformance() {
  const router = useRouter();
  const trend = useSalesPerformanceTrend();
  const issueBoard = useDashboardIssues();

  const [totalEmployees, setTotalEmployees] = useState<number>(0);
  const [requireEmployeeCount, setRequireEmployeeCount] = useState<number>(0);
  const [totalKpiCount, setTotalKpiCount] = useState<number>(0);
  const [activeCustomers, setActiveCustomers] = useState<number>(0);
  const [completedTasksCount, setCompletedTasksCount] = useState<number>(0);
  const [totalProfitVal, setTotalProfitVal] = useState<number>(0);
  const [totalOutstandingVal, setTotalOutstandingVal] = useState<number>(0);
  const [highRiskAlertCount, setHighRiskAlertCount] = useState<number>(0);

  const totalIssuesCount = issueBoard.issues.length;
  const urgentCount = issueBoard.issues.filter((item: any) => {
    const priority = String(item.priority || '').trim().toLowerCase();
    const status = String(item.status || '').trim().toLowerCase();
    return priority === 'urgent' || priority === 'high' || status === 'urgent';
  }).length;

  useEffect(() => {
    async function fetchDashboardData() {
      try {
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
        console.error('Gagal mengambil data dashboard:', err);
      }
    }

    void fetchDashboardData();
  }, [router]);

  return (
    <DashboardShell activePage="dashboard">
      <div className="flex flex-col gap-2.5 p-3 pb-3 bg-slate-100/80 rounded-xl text-xs min-h-full">
        {/* 1. ATAS: SALES PERFORMANCE TREND */}
        <section className="bg-white px-3.5 pt-3 pb-3.5 rounded-xl shadow-2xs border border-[#D9E2EC] shrink-0">
          <div
            className="w-full min-h-[265px] sm:min-h-[280px] lg:min-h-[290px]
              [&_.p-6]:!p-0
              [&_h1,&_h2,&_h3]:!text-xs
              [&_p]:!text-[10px]
              [&_.recharts-wrapper]:!text-[9.5px]
              [&_.recharts-wrapper]:!overflow-visible
              [&_.recharts-wrapper]:!px-3 sm:[&_.recharts-wrapper]:!px-5
              [&_.recharts-wrapper]:!mt-1
              [&_.recharts-surface]:!overflow-visible
              [&_.recharts-cartesian-axis-tick-value]:!text-[9.5px]
              [&_.recharts-responsive-container]:!h-[185px] sm:[&_.recharts-responsive-container]:!h-[195px] lg:[&_.recharts-responsive-container]:!h-[205px]
              [&>div>*:last-child]:!mt-4 [&>div>*:last-child]:!pt-1"
          >
            <SalesPerformanceTrend model={trend} />
          </div>
        </section>

        {/* 2. BAWAH: CRM | CCR | HRMS (CARD KE BAWAH) & ISSUE BOARD | TOTAL EMPLOYEES */}
        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-2 flex-1 items-stretch">
          {/* 1. CRM (#3B6FF5) - CARD KE BAWAH */}
          <div className="lg:col-span-3 bg-white p-2.5 rounded-xl border border-[#3B6FF5]/40 shadow-2xs flex flex-col gap-1.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-700">
                <Text>Departemen CRM</Text>
              </span>
            </div>

            <div className="flex flex-col gap-1.5 flex-1">
              <div className="w-full flex-1 min-h-[76px] sm:min-h-[84px] bg-[#3B6FF5]/10 px-3.5 py-2 rounded-xl border border-[#3B6FF5]/30 flex flex-col justify-between">
                <span className="text-xs sm:text-[13px] font-semibold text-[#3B6FF5]">
                  <Text>Active Customers</Text>
                </span>
                <span className="text-2xl sm:text-[26px] font-extrabold text-[#3B6FF5] leading-tight">
                  {activeCustomers}{' '}
                  <span className="text-sm sm:text-base font-bold">
                    <Text>Klien</Text>
                  </span>
                </span>
                <span className="text-[11px] text-[#3B6FF5]/80">
                  <Text>Pelanggan aktif</Text>
                </span>
              </div>

              <div className="w-full flex-1 min-h-[76px] sm:min-h-[84px] bg-[#3B6FF5]/10 px-3.5 py-2 rounded-xl border border-[#3B6FF5]/30 flex flex-col justify-between">
                <span className="text-xs sm:text-[13px] font-semibold text-[#3B6FF5]">
                  <Text>Completed Tasks</Text>
                </span>
                <span className="text-2xl sm:text-[26px] font-extrabold text-[#3B6FF5] leading-tight">
                  {completedTasksCount}{' '}
                  <span className="text-sm sm:text-base font-bold">
                    <Text>Task</Text>
                  </span>
                </span>
                <span className="text-[11px] text-[#3B6FF5]/80">
                  <Text>Status tugas selesai</Text>
                </span>
              </div>
            </div>
          </div>

          {/* 2. CCR (#18C7C0) - CARD KE BAWAH */}
          <div className="lg:col-span-3 bg-white p-2.5 rounded-xl border border-[#18C7C0]/40 shadow-2xs flex flex-col gap-1.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-700">
                <Text>Departemen CCR</Text>
              </span>
            </div>

            <div className="flex flex-col gap-1.5 flex-1">
              <div className="w-full flex-1 bg-[#18C7C0]/10 px-3.5 py-1.5 rounded-xl border border-[#18C7C0]/30 flex flex-col justify-between">
                <span className="text-xs font-semibold text-[#18C7C0]">
                  <Text>Total Profit</Text>
                </span>
                <span className="text-lg sm:text-xl font-extrabold text-[#18C7C0] leading-tight">
                  {formatRupiah(totalProfitVal)}
                </span>
                <span className="text-[11px] text-[#18C7C0]/80">
                  <Text>Akumulasi laba</Text>
                </span>
              </div>

              <div className="w-full flex-1 bg-[#18C7C0]/10 px-3.5 py-1.5 rounded-xl border border-[#18C7C0]/30 flex flex-col justify-between">
                <span className="text-xs font-semibold text-[#18C7C0]">
                  <Text>Outstanding Pay</Text>
                </span>
                <span className="text-lg sm:text-xl font-extrabold text-[#18C7C0] leading-tight">
                  {formatRupiah(totalOutstandingVal)}
                </span>
                <span className="text-[11px] text-[#18C7C0]/80">
                  <Text>Tagihan belum terbayar</Text>
                </span>
              </div>

              <div className="w-full flex-1 bg-[#18C7C0]/10 px-3.5 py-1.5 rounded-xl border border-[#18C7C0]/30 flex flex-col justify-between">
                <span className="text-xs font-semibold text-[#18C7C0]">
                  <Text>Status Overdue Payment</Text>
                </span>
                <span className="text-xl sm:text-2xl font-extrabold text-[#18C7C0] leading-tight">
                  {highRiskAlertCount}{' '}
                  <span className="text-xs sm:text-sm font-bold">
                    <Text>High Risk</Text>
                  </span>
                </span>
                <span className="text-[11px] text-[#18C7C0]/80">
                  <Text>Jumlah pembayaran terlambat dan berisiko tinggi</Text>
                </span>
              </div>
            </div>
          </div>

          {/* 3. HRMS (#8057E8) - CARD KE BAWAH */}
          <div className="lg:col-span-3 bg-white p-2.5 rounded-xl border border-[#8057E8]/40 shadow-2xs flex flex-col gap-1.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-700">
                <Text>Departemen HRMS</Text>
              </span>
            </div>

            <div className="flex flex-col gap-1.5 flex-1">
              <div className="w-full flex-1 min-h-[76px] sm:min-h-[84px] bg-[#8057E8]/10 px-3.5 py-2 rounded-xl border border-[#8057E8]/30 flex flex-col justify-between">
                <span className="text-xs sm:text-[13px] font-semibold text-[#8057E8]">
                  <Text>Require Employee</Text>
                </span>
                <span className="text-2xl sm:text-[26px] font-extrabold text-[#8057E8] leading-tight">
                  {requireEmployeeCount}{' '}
                  <span className="text-sm sm:text-base font-bold">
                    <Text>Posisi</Text>
                  </span>
                </span>
                <span className="text-[11px] text-[#8057E8]/80">
                  <Text>Posisi berstatus active</Text>
                </span>
              </div>

              <div className="w-full flex-1 min-h-[76px] sm:min-h-[84px] bg-[#8057E8]/10 px-3.5 py-2 rounded-xl border border-[#8057E8]/30 flex flex-col justify-between">
                <span className="text-xs sm:text-[13px] font-semibold text-[#8057E8]">
                  <Text>Total KPI</Text>
                </span>
                <span className="text-2xl sm:text-[26px] font-extrabold text-[#8057E8] leading-tight">
                  {totalKpiCount}{' '}
                  <span className="text-sm sm:text-base font-bold">
                    <Text>KPI</Text>
                  </span>
                </span>
                <span className="text-[11px] text-[#8057E8]/80">
                  <Text>Definisi KPI terdaftar</Text>
                </span>
              </div>
            </div>
          </div>

          {/* 4. ISSUE BOARD & TOTAL EMPLOYEES - FULL DI CARDNYA */}
          <div className="lg:col-span-3 flex flex-col gap-1.5">
            <Link
              href="/dashboard/issue-board"
              className="w-full flex-1 min-h-[76px] sm:min-h-[84px] bg-white hover:bg-rose-50/30 text-slate-800 px-3.5 py-2 rounded-xl border border-rose-200 shadow-2xs flex flex-col justify-between transition-colors"
            >
              <div className="flex items-center justify-between gap-1.5">
                <span className="text-xs sm:text-[13px] font-semibold text-rose-600">
                  <Text>Issue Board</Text>
                </span>
                <span className="px-2 py-0.5 rounded bg-rose-50 text-rose-700 border border-rose-200 text-[10px] font-bold shrink-0">
                  {urgentCount} <Text>Urgent</Text>
                </span>
              </div>
              <span className="text-2xl sm:text-[26px] font-extrabold text-slate-900 leading-tight">
                {totalIssuesCount}{' '}
                <span className="text-sm sm:text-base font-bold">
                  <Text>Isu</Text>
                </span>
              </span>
              <span className="text-[11px] text-slate-500">
                <Text>All departments</Text>
              </span>
            </Link>

            <div className="w-full flex-1 min-h-[76px] sm:min-h-[84px] bg-white text-slate-800 px-3.5 py-2 rounded-xl border border-indigo-200 shadow-2xs flex flex-col justify-between">
              <div className="flex items-center justify-between gap-1.5">
                <span className="text-xs sm:text-[13px] font-semibold text-indigo-600">
                  <Text>Total Employees</Text>
                </span>
                <span className="px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-200 text-[10px] font-bold uppercase shrink-0">
                  <Text>All Dept</Text>
                </span>
              </div>
              <span className="text-2xl sm:text-[26px] font-extrabold text-slate-900 leading-tight">
                {totalEmployees}{' '}
                <span className="text-sm sm:text-base font-bold">
                  <Text>Orang</Text>
                </span>
              </span>
              <span className="text-[11px] text-slate-500">
                <Text>All departments</Text>
              </span>
            </div>
          </div>
        </section>
      </div>
    </DashboardShell>
  );
}