'use client';

import { Text, LanguageInput, useLanguage, useUiText } from '@/components/language';
import { useContext, useEffect, useRef, useState } from 'react';
import { Table2, Search, X } from 'lucide-react';
import HistoryPagination from '@/components/history-pagination';
import DashboardShell from '../dashboard-shell';
import { NeonMidPreview } from '../neon-preview-context';
import PageContentSkeleton from '@/components/page-content-skeleton';
import { OutstandingPaymentsTable, useOutstandingPayments, type OutstandingSort, type OutstandingSortColumn } from '../outstanding-payments';
import SalesPerformanceTrend, { useSalesPerformanceTrend } from '../sales-performance-trend';
import { compactRupiah, matchesOutstandingSearch, summarizeSales } from './summary';

const panelClass = 'min-w-0 rounded-2xl border border-slate-200/80 bg-white p-3 shadow-xs';
const summaryCardClass = 'flex flex-col justify-between rounded-xl border p-2.5';
const previewNeon = process.env.NODE_ENV === 'development' && process.env.NEXT_PUBLIC_NEON_SALES_PREVIEW === '1';

export default function SalesPerformance() {
  const neonSession = useContext(NeonMidPreview);
  const trend = useSalesPerformanceTrend(previewNeon, neonSession);
  const language = useLanguage();
  const t = useUiText();
  const formatMoney = (value: number | null) => compactRupiah(value, language);
  const { rows, tableLoading, tableError, retry } = useOutstandingPayments(undefined, neonSession);
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState<OutstandingSort>(null);
  const [showTable, setShowTable] = useState(false);
  const tableRef = useRef<HTMLElement>(null);
  const openButtonRef = useRef<HTMLButtonElement>(null);
  const summary = summarizeSales(trend.selected, rows);

  useEffect(() => {
    if (showTable) tableRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [showTable]);

  const profitValue = (value: number | null) => trend.chartLoading ? t('Memuat...') : trend.chartError || !trend.selected.length ? '—' : formatMoney(value);
  const outstandingValue = (value: number | null) => tableLoading ? t('Memuat...') : tableError ? '—' : formatMoney(value);
  const maximumAging = Math.max(1, ...summary.aging.map((bucket) => Math.max(0, bucket.amount ?? 0)));
  const maximumCustomer = Math.max(1, ...summary.customers.map((customer) => Math.max(0, customer.amount)));

  function handleSort(column: OutstandingSortColumn) {
    setSort((previous) => previous?.column !== column
      ? { column, direction: 'ascending' }
      : previous.direction === 'ascending'
        ? { column, direction: 'descending' }
        : null);
    setCurrentPage(1);
  }

  const searchQuery = search.trim().toLowerCase();
  const filteredRows = rows.filter((row) => matchesOutstandingSearch(row, search));
  const sortedRows = sort ? [...filteredRows].sort((a, b) => {
    const comparison = (a[sort.column] ?? '').localeCompare(b[sort.column] ?? '', 'id', { sensitivity: 'base' });
    return sort.direction === 'ascending' ? comparison : -comparison;
  }) : filteredRows;
  const totalPages = Math.max(1, Math.ceil(filteredRows.length / pageSize));
  const page = Math.min(currentPage, totalPages);
  const pageStart = (page - 1) * pageSize;
  const visibleRows = sortedRows.slice(pageStart, pageStart + pageSize);

  if (trend.chartLoading || tableLoading) return <DashboardShell activePage="sales-performance" fitViewport><PageContentSkeleton variant="sales-performance" /></DashboardShell>;

  return (
    <DashboardShell activePage="sales-performance" fitViewport={!showTable}>
      <div className={showTable ? "space-y-3" : "mid-viewport-page space-y-3"}>
        <div aria-label="Sales Performance overview" className="mid-sales-overview space-y-3">
        <section aria-label="Ringkasan Sales Performance" className="mid-summary-cards grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className={`${summaryCardClass} bg-emerald-50 border-emerald-200/60`}>
            <p className="font-[family-name:var(--font-poppins)] text-sm font-semibold text-emerald-700"><Text>Total Profit</Text></p>
            <p className="my-1 font-[family-name:var(--font-poppins)] text-[28px] font-bold leading-tight tabular-nums text-emerald-900">{profitValue(summary.profit)}</p>
          </div>
          <div className={`${summaryCardClass} bg-amber-50 border-amber-200/60`}>
            <p className="font-[family-name:var(--font-poppins)] text-sm font-semibold text-amber-700"><Text>Total Outstanding</Text></p>
            <p className="my-1 font-[family-name:var(--font-poppins)] text-[28px] font-bold leading-tight tabular-nums text-amber-900">{outstandingValue(summary.outstanding)}</p>
          </div>
          <div className={`${summaryCardClass} bg-rose-50 border-rose-200/60`}>
            <p className="font-[family-name:var(--font-poppins)] text-sm font-semibold text-rose-700"><Text>Overdue / CCR</Text></p>
            <p className="my-1 font-[family-name:var(--font-poppins)] text-[28px] font-bold leading-tight tabular-nums text-rose-900">{outstandingValue(summary.overdue)}</p>
          </div>
        </section>

        <div className="mid-sales-charts grid min-h-0 items-stretch gap-3">
          <SalesPerformanceTrend model={trend} compact={false} fitHeight />
        </div>

        <div className="mid-sales-bottom grid items-stretch gap-3 lg:grid-cols-2">
          <section aria-labelledby="aging-title" className={panelClass}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 id="aging-title" className="text-base font-bold text-slate-800"><Text>Aging Outstanding Payment</Text></h2>
                <p className="mt-1 text-sm text-slate-500"><Text>Total </Text>{outstandingValue(summary.outstanding)}<Text dynamic>{!tableLoading && !tableError ? ` · ${summary.count.toLocaleString(language === 'id' ? 'id-ID' : 'en-GB')} data tagihan` : ''}</Text></p>
              </div>
              <button ref={openButtonRef} type="button" aria-expanded={showTable} aria-controls="outstanding-details" onClick={() => { if (showTable) tableRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }); else setShowTable(true); }} className="inline-flex h-10 shrink-0 cursor-pointer items-center gap-2 rounded-full bg-[#3B6FF5] px-4 text-sm font-normal text-white shadow-2xs transition-colors hover:bg-[#315be0] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500"><Table2 aria-hidden="true" className="h-4 w-4" /><Text>Lihat tabel outstanding</Text></button>
            </div>
            {tableLoading ? <p role="status" className="py-8 text-xs text-slate-500"><Text>Memuat outstanding...</Text></p> : tableError ? <p role="alert" className="py-6 text-xs text-red-600"><Text dynamic>{tableError}</Text> <button type="button" onClick={retry} className="cursor-pointer underline"><Text>Coba lagi</Text></button></p> : !rows.length ? <p className="py-8 text-xs text-slate-500"><Text>Belum ada data outstanding.</Text></p> : <ul className="mid-bottom-list mt-3 space-y-3">{summary.aging.map((bucket) => <li key={bucket.label} className="grid grid-cols-[100px_minmax(0,1fr)_90px] items-center gap-3 text-sm">
              <span title={t(bucket.label)} className="text-slate-600"><Text dynamic>{bucket.label}</Text></span><div className="h-6 overflow-hidden rounded bg-slate-100"><div className={`h-full rounded ${bucket.color}`} style={{ width: `${Math.max(0, bucket.amount ?? 0) / maximumAging * 100}%` }} /></div><span className="text-right font-normal text-slate-700">{formatMoney(bucket.amount)}</span>
            </li>)}</ul>}
          </section>
          <section aria-labelledby="customers-title" className={panelClass}>
            <h2 id="customers-title" className="text-base font-bold text-slate-800"><Text>Top 5 Customer — Outstanding</Text></h2>
            {tableLoading ? <p role="status" className="py-8 text-xs text-slate-500"><Text>Memuat customer...</Text></p> : tableError ? <p className="py-8 text-xs text-slate-500"><Text>Data customer belum dapat ditampilkan.</Text></p> : !summary.customers.length ? <p className="py-8 text-xs text-slate-500"><Text>Belum ada data customer.</Text></p> : <ol className="mid-bottom-list mt-3 space-y-3">{summary.customers.map((customer) => <li key={customer.name} className="flex flex-col justify-center gap-1.5 text-sm">
              <span className="flex items-center justify-between gap-3"><span title={customer.name} className="min-w-0 truncate text-slate-600">{customer.name}</span><span className="shrink-0 font-normal text-slate-700">{formatMoney(customer.amount)}</span></span><div className="h-2 w-full overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded bg-blue-600" style={{ width: `${Math.max(0, customer.amount) / maximumCustomer * 100}%` }} /></div>
            </li>)}</ol>}
          </section>
        </div>
        </div>

        {showTable && <section ref={tableRef} id="outstanding-details" aria-labelledby="sales-details" className="scroll-mt-4">
          <div className={panelClass}>
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <h3 id="sales-details" className="text-lg font-bold text-slate-800 uppercase tracking-wide"><Text>Outstanding Payment Information</Text></h3>
            <button type="button" aria-label={t('Tutup tabel')} title={t('Tutup tabel')} onClick={() => { setShowTable(false); openButtonRef.current?.focus({ preventScroll: true }); openButtonRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); }} className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg text-rose-600 hover:bg-rose-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500"><X aria-hidden="true" className="h-4 w-4" /></button>
          </div>
            <div className="relative mb-5 w-full max-w-[460px]">
              <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
              <LanguageInput
                type="search"
                aria-label="Cari outstanding payment berdasarkan job number atau due date"
                placeholder="Search Job Number / Due Date..."
                value={search}
                onChange={(event) => { setSearch(event.target.value); setCurrentPage(1); }}
                className="h-9 w-full rounded-lg bg-slate-100 pl-9 pr-3 text-sm text-slate-800 placeholder:text-slate-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-purple-500"
              />
            </div>
          <OutstandingPaymentsTable rows={visibleRows} tableLoading={tableLoading} tableError={tableError} emptyMessage={searchQuery ? 'Tidak ada outstanding payment yang cocok dengan pencarian.' : undefined} sort={sort} onSort={handleSort} />
          </div>
          {!tableLoading && !tableError && filteredRows.length > 0 && (
            <div className="mt-3 px-1">
              <HistoryPagination
                total={filteredRows.length}
                page={page}
                perPage={pageSize}
                itemLabel="records"
                onPageChange={setCurrentPage}
                onPerPageChange={(size) => { setPageSize(size); setCurrentPage(1); }}
                className="w-full"
              />
            </div>
          )}
        {tableError && <button type="button" onClick={() => { setCurrentPage(1); retry(); }} className="mt-4 text-sm text-blue-600 cursor-pointer"><Text>Coba lagi</Text></button>}
        </section>}
      </div>
    </DashboardShell>
  );
}
