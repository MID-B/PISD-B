"use client";

import { DateText, Text, LanguageInput, useLanguage, useUiText } from '@/components/language';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, CalendarDays, Clock3, Search, RotateCcw, Table2, X } from 'lucide-react';
import HistoryPagination from '@/components/history-pagination';
import PageSizeSelect from '@/components/page-size-select';
import FilterSelect from '@/components/filter-select';
import DashboardShell from '../dashboard-shell';
import styles from './scrollbar.module.css';
import { fetchUniversalIssues } from './issue-data';
import { AgingChart, DepartmentChart, DueDateChart, PriorityCharts } from './board-charts';
import {
  STATUSES, PRIORITIES, boardDateError, currentIssueDay, filterBoard, searchBoard, sortBoard,
  sourceKey, sourceColor, normalizeStatus, priorityKey, priorityStyle, issueDay,
  statusStyle as getStatusStyle, summarizeBoard,
  type ViewIssue, type BoardFilters, type BoardSort, type SortColumn,
} from './board-model';

const initialFilters: BoardFilters = { source: '', status: '', priority: '', start: '', end: '' };
const initialSort: BoardSort = { column: 'date', ascending: false };
const panelClass = 'flex min-w-0 flex-col rounded-2xl border border-slate-200/80 bg-white p-3 shadow-xs';
const inputClass = 'h-10 cursor-pointer rounded-lg border border-slate-200 bg-white px-3 font-sans text-sm font-medium text-slate-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-400';
const columns: { key: SortColumn; label: string }[] = [
  { key: 'reference_code', label: 'Reference Code' }, { key: 'source', label: 'Department / Source' },
  { key: 'issue', label: 'Issue' }, { key: 'pic_name', label: 'PIC' },
  { key: 'date', label: 'Date & Time Received' }, { key: 'priority', label: 'Priority' },
  { key: 'due_date', label: 'Due Date' }, { key: 'status', label: 'Status' },
];

function IssueDateInput({ value, label, error, onChange }: { value: string; label: string; error: string; onChange: (value: string) => void }) {
  const t = useUiText();
  return <div title={t(label)} className={`relative flex h-10 shrink-0 items-center rounded-xl border border-slate-200 bg-white text-xs font-medium text-slate-700 shadow-2xs focus-within:border-purple-400 focus-within:ring-2 focus-within:ring-purple-100 ${value ? 'w-40 justify-between px-3.5' : 'w-10 justify-center'}`}>
    {value && <span aria-hidden="true">{value.split('-').reverse().join('/')}</span>}
    <CalendarDays aria-hidden="true" className="h-4 w-4 shrink-0" />
    <LanguageInput type="date" aria-label={label} aria-invalid={Boolean(error)} aria-describedby={error ? 'issue-date-error' : undefined} value={value} onClick={(event) => {
      try { event.currentTarget.showPicker?.(); } catch { /* Retain native date input support in browsers without a picker. */ }
    }} onChange={(event) => onChange(event.target.value)} className="absolute inset-0 h-full w-full cursor-pointer opacity-0 [color-scheme:light]" />
  </div>;
}

export default function IssueBoardPage() {
  const language = useLanguage();
  const t = useUiText();
  const [issues, setIssues] = useState<ViewIssue[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reload, setReload] = useState(0);
  const [filters, setFilters] = useState<BoardFilters>(initialFilters);
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState<BoardSort>(initialSort);
  const [requestedPage, setRequestedPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [showTable, setShowTable] = useState(false);
  const [today, setToday] = useState(currentIssueDay);
  const [selectedIssue, setSelectedIssue] = useState<ViewIssue | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const tableRef = useRef<HTMLElement>(null);
  const openTableRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const controller = new AbortController();
    async function loadIssues() {
      setLoading(true); setError('');
      try {
        const result = await fetchUniversalIssues(controller.signal);
        if (result.error) throw result.error;
        if (!controller.signal.aborted) {
          setIssues(result.data ?? []);
        }
      } catch (failure) {
        if (!controller.signal.aborted) {
          setIssues([]);
          setError(failure && typeof failure === 'object' && 'message' in failure ? String(failure.message) : 'Koneksi database gagal.');
        }
      } finally { if (!controller.signal.aborted) setLoading(false); }
    }
    void loadIssues();
    return () => controller.abort();
  }, [reload]);

  useEffect(() => {
    const interval = window.setInterval(() => setToday(currentIssueDay()), 60_000);
    const refreshDay = () => setToday(currentIssueDay());
    window.addEventListener('focus', refreshDay);
    return () => { window.clearInterval(interval); window.removeEventListener('focus', refreshDay); };
  }, []);
  useEffect(() => {
    if (selectedIssue && !dialogRef.current?.open) dialogRef.current?.showModal();
  }, [selectedIssue]);
  useEffect(() => {
    if (showTable) tableRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [showTable]);

  const dateError = boardDateError(filters);
  const scope = useMemo(() => filterBoard(issues, filters), [issues, filters]);
  const summary = useMemo(() => summarizeBoard(scope, today), [scope, today]);
  const tableRows = useMemo(() => sortBoard(searchBoard(scope, search), sort), [scope, search, sort]);
  const totalPages = Math.max(1, Math.ceil(tableRows.length / pageSize));
  const page = Math.min(requestedPage, totalPages);
  const offset = (page - 1) * pageSize;
  const visibleRows = tableRows.slice(offset, offset + pageSize);

  const sourceOptions = Array.from(new Set(['CCR', 'CRM', 'HRMS', ...issues.map((issue) => sourceKey(issue.source))]));
  const additionalStatuses = Array.from(new Set(issues.map((issue) => normalizeStatus(issue.status)).filter((status) => status && !['ALL', 'SEMUA', 'ALL STATUS', 'SEMUA STATUS'].includes(status) && !STATUSES.some((item) => item.name === status))));
  const additionalPriorities = Array.from(new Set(issues.map((issue) => priorityKey(issue.priority)).filter((priority) => !PRIORITIES.some((item) => item.key === priority))));
  const ready = !loading && !error && !dateError;
  const chartMessage = loading ? 'Memuat issue...' : error ? 'Data belum dapat ditampilkan.' : dateError;
  const count = (value: number) => loading ? '...' : !ready ? '-' : value.toLocaleString(language === 'id' ? 'id-ID' : 'en-GB');
  const share = (value: number) => summary.total ? Math.round(value / summary.total * 100) : 0;

  function changeFilter(key: keyof BoardFilters, value: string) {
    setFilters((previous) => ({ ...previous, [key]: value })); setRequestedPage(1);
  }
  function resetFilters() { setFilters(initialFilters); setSearch(''); setSort(initialSort); setRequestedPage(1); }
  function openTable() {
    if (showTable) tableRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    else setShowTable(true);
  }
  function handleSort(column: SortColumn) {
    setSort((previous) => ({ column, ascending: previous.column === column ? !previous.ascending : true }));
    setRequestedPage(1);
  }

  return <DashboardShell activePage="issue-board" fitViewport={!showTable}>
    <div className={showTable ? "space-y-3" : "mid-viewport-page space-y-3"}>
      {error && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700"><Text>Gagal memuat issue: </Text><Text dynamic>{error}</Text> <button type="button" onClick={() => setReload((value) => value + 1)} className="cursor-pointer underline"><Text>Coba lagi</Text></button></div>}
      <div aria-label="Issue Board overview" className="mid-issue-overview space-y-3">
        <section aria-label="Ringkasan status issue" className="mid-summary-cards grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-7">
          <div className="flex flex-col justify-between rounded-xl border border-blue-600 bg-blue-600 p-2.5 text-white">
            <span className="font-[family-name:var(--font-poppins)] text-sm font-semibold"><Text>Total Issues</Text></span>
            <strong className="my-1 text-[28px] font-bold leading-tight tabular-nums">{count(summary.total)}</strong>
            <p className="text-xs text-blue-100">{count(summary.unresolved)} <Text>belum Done</Text><Text dynamic>{ready && summary.unknownStatus ? ` (${summary.unknownStatus} status lain)` : ''}</Text></p>
          </div>
          {summary.statuses.map((status) => <div key={status.name} style={{ backgroundColor: status.background, borderColor: `${status.color}40`, color: status.cardText }} className="flex flex-col justify-between rounded-xl border p-2.5">
            <span className="flex items-center gap-2 text-sm font-semibold"><span aria-hidden="true" className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: status.color }} /><Text dynamic>{status.label}</Text></span>
            <strong className="my-1 font-[family-name:var(--font-poppins)] text-[28px] font-bold leading-tight tabular-nums">{count(status.count)}</strong>
            <p className="text-xs"><Text dynamic>{ready ? `${share(status.count)}% dari total` : '-'}</Text></p>
          </div>)}
        </section>

        <section aria-label="Filter Issue Board" className="mid-issue-filters flex flex-wrap items-end gap-3 rounded-2xl border border-slate-200/80 bg-white p-3 shadow-xs">
          <div className="min-w-0"><p className="mb-1.5 font-[family-name:var(--font-poppins)] text-xs font-semibold text-slate-500"><Text>Department / Source</Text></p><div role="group" aria-label="Filter department atau source" className="flex flex-wrap gap-1 rounded-lg bg-slate-100 p-1">
            {['', ...sourceOptions].map((source) => <button key={source} type="button" aria-pressed={filters.source === source} onClick={() => changeFilter('source', source)} className={`h-8 cursor-pointer rounded-md px-3 text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500 ${filters.source === source ? 'bg-blue-600 text-white' : 'text-slate-600 hover:bg-slate-200/60'}`}>{source || <Text>All</Text>}</button>)}
          </div></div>
          <div className="font-[family-name:var(--font-poppins)] text-xs font-semibold text-slate-500"><Text>Status</Text><FilterSelect label="Filter status issue" value={filters.status} onChange={(value) => changeFilter('status', value)} options={[{ value: '', label: <Text>All Status</Text> }, ...STATUSES.map((status) => ({ value: status.name, label: <Text dynamic>{status.label}</Text> })), ...additionalStatuses.map((status) => ({ value: status, label: <Text dynamic>{status}</Text> }))]} wrapperClassName="mt-1.5 w-36 font-[family-name:var(--font-inter)] text-sm" className={`${inputClass} w-full`} /></div>
          <div className="font-[family-name:var(--font-poppins)] text-xs font-semibold text-slate-500"><Text>Priority</Text><FilterSelect label="Filter priority issue" value={filters.priority} onChange={(value) => changeFilter('priority', value)} options={[{ value: '', label: <Text>All Priority</Text> }, ...PRIORITIES.map((priority) => ({ value: priority.key, label: <Text dynamic>{priority.label}</Text> })), ...additionalPriorities.map((priority) => ({ value: priority, label: <Text dynamic>{priority}</Text> }))]} wrapperClassName="mt-1.5 w-36 font-[family-name:var(--font-inter)] text-sm" className={`${inputClass} w-full`} /></div>
          <fieldset className="min-w-0"><legend className="mb-1.5 font-[family-name:var(--font-poppins)] text-xs font-semibold text-slate-500"><Text>Date range (received)</Text></legend><div className="flex flex-wrap items-center gap-2"><IssueDateInput label="Tanggal mulai issue diterima" value={filters.start} error={dateError} onChange={(value) => changeFilter('start', value)} /><span className="font-[family-name:var(--font-inter)] text-sm text-slate-400"><Text>to</Text></span><IssueDateInput label="Tanggal akhir issue diterima" value={filters.end} error={dateError} onChange={(value) => changeFilter('end', value)} /></div></fieldset>
          <button type="button" onClick={resetFilters} className="ml-auto inline-flex h-10 cursor-pointer items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 font-[family-name:var(--font-inter)] text-sm font-medium text-slate-600 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500"><RotateCcw aria-hidden="true" className="h-4 w-4" /><Text>Reset</Text></button>
          {dateError && <p id="issue-date-error" role="alert" className="w-full text-sm text-rose-600"><Text dynamic>{dateError}</Text></p>}
        </section>

        <div className="mid-issue-charts grid gap-3 lg:grid-cols-2">
          <section aria-labelledby="department-title" className={panelClass}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 id="department-title" className="font-[family-name:var(--font-poppins)] text-base font-bold text-slate-800"><Text>Issues by Department</Text></h2>
              <button ref={openTableRef} type="button" aria-expanded={showTable} aria-controls="issue-table" onClick={openTable} className="inline-flex h-10 shrink-0 cursor-pointer items-center gap-2 rounded-full bg-[#3B6FF5] px-4 text-sm font-bold text-white shadow-2xs transition-colors hover:bg-[#315be0] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500"><Table2 aria-hidden="true" className="h-4 w-4" /><Text>Lihat tabel</Text></button>
            </div>
            {chartMessage ? <p role="status" className="py-8 text-sm text-slate-500"><Text dynamic>{chartMessage}</Text></p> : <DepartmentChart segments={summary.sources} total={summary.total} />}
          </section>
          <section aria-labelledby="priority-title" className={panelClass}>
            <h2 id="priority-title" className="font-[family-name:var(--font-poppins)] text-base font-bold text-slate-800"><Text>Issues by Priority</Text></h2>
            {chartMessage ? <p role="status" className="py-8 text-sm text-slate-500"><Text dynamic>{chartMessage}</Text></p> : <PriorityCharts segments={summary.priorities} total={summary.total} />}
            {ready && summary.otherPriorities > 0 && <p className="text-sm text-slate-500">{summary.otherPriorities} <Text>issues have priorities outside the categories above.</Text></p>}
          </section>
          <section aria-labelledby="aging-title" className={panelClass}>
            <div className="flex flex-wrap items-baseline justify-between gap-2"><h2 id="aging-title" className="font-[family-name:var(--font-poppins)] text-base font-bold text-slate-800"><Text>Issue Aging</Text></h2><p className="font-[family-name:var(--font-inter)] text-sm text-slate-500">{count(summary.overdue)} <Text>overdue</Text></p></div>
            <p className="mt-1 text-sm text-slate-500"><Text>Jumlah hari sejak issue overdue diterima.</Text></p>
            {chartMessage ? <p role="status" className="py-8 text-sm text-slate-500"><Text dynamic>{chartMessage}</Text></p> : <AgingChart segments={summary.aging} />}
            {ready && (summary.unknownReceived > 0 || summary.futureReceived > 0) && <p className="text-sm text-slate-500">{summary.unknownReceived} <Text>overdue issues without valid received dates; </Text>{summary.futureReceived} <Text>overdue issues with future received dates.</Text></p>}
          </section>
          <section aria-labelledby="due-title" className={panelClass}>
            <h2 id="due-title" className="font-[family-name:var(--font-poppins)] text-base font-bold text-slate-800"><Text>Due Date Monitoring</Text></h2>
            <p className="mt-1 text-sm text-slate-500">{count(summary.unresolved)} <Text>not done. Due Soon: today through the next 2 days.</Text></p>
            {chartMessage ? <p role="status" className="py-8 text-sm text-slate-500"><Text dynamic>{chartMessage}</Text></p> : <DueDateChart onTrack={summary.onTrack} dueSoon={summary.dueSoon} overdue={summary.overdue} />}
            {ready && <p className="flex flex-wrap items-center gap-x-2 gap-y-1 border-t border-slate-100 pt-2 text-xs leading-relaxed text-slate-500">
              <span>{summary.datedCount} <Text>issue dengan due date valid</Text></span>
              <span aria-hidden="true" className="text-slate-300">·</span>
              <span>{summary.noDueDate} <Text>issue tanpa due date valid</Text></span>
            </p>}
          </section>
        </div>


      </div>

      {showTable && <section ref={tableRef} id="issue-table" aria-labelledby="issue-table-title" className="scroll-mt-4">
        <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs">
        <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-4 py-3"><h2 id="issue-table-title" className="text-lg font-bold uppercase tracking-wide text-slate-800"><Text>ISSUE BOARD</Text></h2><button type="button" aria-label={t('Tutup tabel issue')} title={t('Tutup tabel')} onClick={() => { setShowTable(false); openTableRef.current?.focus({ preventScroll: true }); openTableRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); }} className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg text-rose-600 hover:bg-rose-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500"><X aria-hidden="true" className="h-4 w-4" /></button></div>
        <div className="flex flex-wrap items-center gap-3 px-4 py-3"><div className="relative w-full max-w-[380px]"><Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" /><LanguageInput type="search" aria-label="Cari issue berdasarkan ticket code atau judul issue" placeholder="Search Ticket Code / Issue..." value={search} onChange={(event) => { setSearch(event.target.value); setRequestedPage(1); }} className="h-9 w-full rounded-lg border border-slate-200 bg-[#F5F5FA] pl-9 pr-3 text-sm text-slate-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500" /></div></div>
        <div className={`${styles.scrollbar} overflow-x-auto`}><table aria-label="Daftar issue" className="w-full min-w-[1400px] table-auto border-collapse text-left"><thead><tr className="border-y border-slate-100 bg-violet-50/70 text-xs uppercase tracking-wider text-slate-400">{columns.map((column) => {
          const sortable = column.key === 'date';
          const Icon = sort.ascending ? ArrowUp : ArrowDown;
          return <th key={column.key} scope="col" aria-sort={sortable ? sort.ascending ? 'ascending' : 'descending' : undefined} className="whitespace-nowrap px-3 py-3 font-semibold">{sortable ? <button type="button" onClick={() => handleSort('date')} className="flex cursor-pointer items-center gap-1.5 rounded text-left uppercase tracking-wider hover:text-slate-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500"><Text dynamic>{column.label}</Text><Icon aria-hidden="true" className="h-3 w-3 shrink-0" /></button> : <Text>{column.label}</Text>}</th>;
        })}</tr></thead><tbody className="divide-y divide-slate-100 text-sm text-slate-700">{loading || error || dateError || !visibleRows.length ? <tr><td colSpan={8} role="status" className="p-4 text-slate-500"><Text dynamic>{loading ? 'Memuat issue...' : error ? 'Data belum dapat ditampilkan.' : dateError || 'Tidak ada issue yang sesuai dengan pencarian dan filter.'}</Text></td></tr> : visibleRows.map((issue, index) => {
          const status = getStatusStyle(issue.status), priority = priorityStyle(issue.priority);
          const due = issueDay(issue.due_date);
          const overdue = normalizeStatus(issue.status) !== 'DONE' && due && due < today;
          return <tr key={`${issue.source}:${issue.reference_code}:${offset + index}`} onClick={() => setSelectedIssue(issue)} className="cursor-pointer hover:bg-slate-50/50 focus-within:bg-slate-50/50"><th scope="row" className="whitespace-nowrap px-3 py-3 font-semibold text-blue-700"><button type="button" aria-haspopup="dialog" aria-label={`Lihat detail ${issue.reference_code || 'issue'}`} onClick={(event) => { event.stopPropagation(); setSelectedIssue(issue); }} className="cursor-pointer rounded text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500">{issue.reference_code || '-'}</button></th><td className="whitespace-nowrap px-3 py-3"><span className="inline-flex items-center gap-1.5"><span aria-hidden="true" className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ backgroundColor: sourceColor(issue.source) }} />{issue.source || '-'}</span></td><td className="min-w-[240px] max-w-[360px] break-words px-3 py-3"><Text dynamic protect={[issue.pic_name ?? ""]}>{issue.issue || '-'}</Text></td><td className="whitespace-nowrap px-3 py-3">{issue.pic_name || issue.pic_id || '-'}</td><td className="whitespace-nowrap px-3 py-3"><DateText value={issue.date} time /></td><td className="whitespace-nowrap px-3 py-3"><span className="inline-flex items-center gap-1.5"><span aria-hidden="true" className="h-1.5 w-1.5 shrink-0 rounded-sm" style={{ backgroundColor: priority.color }} /><Text dynamic>{priority.label}</Text></span></td><td className="whitespace-nowrap px-3 py-3"><DateText value={issue.due_date} />{overdue && <span className="mt-1 block text-xs text-rose-500"><Text>Overdue</Text></span>}</td><td className="whitespace-nowrap px-3 py-3"><span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-2 py-1 text-xs font-semibold" style={{ color: status.color, backgroundColor: status.background, borderColor: `${status.color}40` }}><span aria-hidden="true" className="h-1 w-1 rounded-full bg-current" /><Text dynamic>{status.label}</Text></span></td></tr>;
        })}</tbody></table></div>
        </div>
        {ready && <footer className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3"><div className="flex flex-wrap items-center gap-2.5 text-[12px] text-slate-500"><p role="status" className="m-0"><Text>Page</Text>{' '}<span className="font-bold text-slate-800">{page}</span>{' '}<Text>of</Text>{' '}<span className="font-bold text-slate-800">{totalPages}</span></p><PageSizeSelect value={pageSize} onChange={(size) => { setPageSize(size); setRequestedPage(1); }} /></div><HistoryPagination label="Pagination Issue Board" page={page} totalPages={totalPages} onChange={setRequestedPage} /></footer>}
      </section>}
    </div>

      <dialog
        ref={dialogRef}
        aria-labelledby="issue-dialog-title"
        onClose={() => setSelectedIssue(null)}
        onClick={(event) => {
          if (event.target === event.currentTarget) dialogRef.current?.close();
        }}
        className="fixed inset-0 m-auto max-h-[calc(100dvh-2rem)] w-[540px] max-w-[calc(100vw-2rem)] overflow-y-auto rounded-2xl border border-slate-200 bg-white p-0 text-[#253044] shadow-2xl backdrop:bg-slate-950/40"
      >
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-100 bg-white px-5 py-3">
          <h2 id="issue-dialog-title" className="text-base font-bold text-slate-900"><Text>Issue Details</Text></h2>
          <button
            type="button"
            aria-label={t('Tutup detail issue')}
            onClick={() => dialogRef.current?.close()}
            className="flex h-7 w-7 cursor-pointer items-center justify-center rounded text-slate-400 hover:bg-slate-100 hover:text-slate-700 focus-visible:outline-2 focus-visible:outline-blue-500"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {selectedIssue && (
          <div className="px-5 pb-5 pt-4">
            <div className="border-b border-slate-100 pb-4">
              <p className="mb-1.5 text-xs font-medium uppercase tracking-wide text-slate-500"><Text>Issue</Text></p>
              <p className="text-base font-semibold leading-relaxed text-slate-900"><Text dynamic protect={[selectedIssue.pic_name ?? ""]}>{selectedIssue.issue || '-'}</Text></p>
              <p className="mt-2 flex items-center gap-2 text-sm text-slate-500"><Clock3 aria-hidden="true" className="h-4 w-4 shrink-0" /><Text>Diterima: </Text><DateText value={selectedIssue.date} time /></p>
            </div>

            <div className="grid grid-cols-2 gap-4 border-b border-slate-100 py-4">
              <div>
                <p className="mb-1.5 text-xs font-medium uppercase tracking-wide text-slate-500"><Text>Sumber</Text></p>
                <p className="text-sm font-semibold text-slate-700">{selectedIssue.source || '-'}</p>
              </div>
              <div>
                <p className="mb-1.5 text-xs font-medium uppercase tracking-wide text-slate-500"><Text>PIC</Text></p>
                <p className="flex items-center gap-2 text-sm font-semibold text-slate-700">
                  <span aria-hidden="true" className="flex h-5 w-5 items-center justify-center rounded-full bg-violet-500 text-xs text-white"><Text>E</Text></span>
                  {selectedIssue.pic_name || selectedIssue.pic_id || '-'}
                </p>
              </div>
            </div>

            <div className="border-b border-slate-100 py-4">
              <p className="mb-1.5 text-xs font-medium uppercase tracking-wide text-slate-500"><Text>Deskripsi</Text></p>
              <p className="text-sm leading-relaxed text-slate-600"><Text dynamic protect={[selectedIssue.pic_name ?? ""]}>{selectedIssue.description || '-'}</Text></p>
            </div>

            <div className="mt-4 rounded-xl border border-slate-100 bg-slate-50 p-4">
              <p className="mb-1.5 text-xs font-medium uppercase tracking-wide text-slate-500"><Text>Note</Text></p>
              <p className="text-sm font-medium leading-relaxed text-slate-700"><Text dynamic protect={[selectedIssue.pic_name ?? ""]}>{selectedIssue.note || '-'}</Text></p>
            </div>

            <div className="grid grid-cols-2 gap-4 border-b border-slate-100 py-4">
              <div>
                <p className="mb-1.5 text-xs font-medium uppercase tracking-wide text-slate-500"><Text>Priority</Text></p>
                <p className="text-sm font-semibold text-slate-700"><Text>{priorityStyle(selectedIssue.priority).label}</Text></p>
              </div>
              <div>
                <p className="mb-1.5 text-xs font-medium uppercase tracking-wide text-slate-500"><Text>Due Date</Text></p>
                <p className="text-sm font-semibold text-slate-700"><DateText value={selectedIssue.due_date} /></p>
              </div>
            </div>

            <div className="py-4">
              <p className="mb-1.5 text-xs font-medium uppercase tracking-wide text-slate-500"><Text>Status</Text></p>
              {(() => {
                const statusStyle = getStatusStyle(selectedIssue.status);
                return (
                  <span
                    className="inline-flex items-center gap-1 rounded-full border px-2 py-1 text-xs font-medium"
                    style={{ color: statusStyle.color, borderColor: statusStyle.color }}
                  >
                    <span aria-hidden="true" className="h-1 w-1 rounded-full bg-current" />
                    <Text dynamic>{statusStyle.label}</Text>
                  </span>
                );
              })()}
            </div>

            <button
              type="button"
              onClick={() => dialogRef.current?.close()}
              className="w-full cursor-pointer rounded-md bg-[#0752DF] py-2.5 text-sm font-semibold text-white hover:bg-blue-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500"
            >
              <Text>Tutup
            </Text></button>
          </div>
        )}
      </dialog>
    </DashboardShell>;
}
