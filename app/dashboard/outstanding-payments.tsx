'use client';

import { DateText, Text, useLanguage, useUiText } from '@/components/language';
import { useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, ArrowDownUp } from 'lucide-react';
import { supabase } from '@/lib/supabaseClient';
import { useNeonMidReads } from '@/lib/mid-data-source';
import { fetchMidReport } from './fetch-mid-report';

type Outstanding = {
  outstanding_row_id: string; customer: string | null; job_number: string | null;
  outstanding_amount: number | null; due_date: string | null;
  overdue_by: number | null; status: string | null; source: string | null;
};
export type OutstandingSortColumn = 'customer' | 'job_number';
export type OutstandingSort = { column: OutstandingSortColumn; direction: 'ascending' | 'descending' } | null;
const rupiah = new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 2 });

export function useOutstandingPayments(limit?: number, neonSession = false) {
  const [rows, setRows] = useState<Outstanding[]>([]);
  const [total, setTotal] = useState(0);
  const [tableLoading, setTableLoading] = useState(true);
  const [tableError, setTableError] = useState('');
  const [reload, setReload] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      setTableLoading(true); setTableError(''); setRows([]); setTotal(0);
      try {
        if (neonSession || useNeonMidReads) {
          const reports = await fetchMidReport<Outstanding[]>('/api/sales-trend-preview?report=outstanding', controller.signal, neonSession);
          if (!controller.signal.aborted) {
            setRows(limit === undefined ? reports : reports.slice(0, limit));
            setTotal(reports.length);
          }
          return;
        }

        const result: Outstanding[] = [];
        const pageSize = limit ?? 500;
        let totalCount = 0;
        for (let offset = 0; ; offset += pageSize) {
          const { data, error, count } = await supabase.from('b1_outstanding')
            .select('outstanding_row_id, customer, job_number, outstanding_amount, due_date, overdue_by, status, source', { count: offset === 0 ? 'exact' : undefined })
            .order('due_date').order('outstanding_row_id')
            .range(offset, offset + pageSize - 1).abortSignal(controller.signal);
          if (controller.signal.aborted) return;
          if (error) throw error;
          if (offset === 0) totalCount = count ?? 0;
          result.push(...(data ?? []));
          if (limit !== undefined || !data || data.length < pageSize) break;
        }
        if (!controller.signal.aborted) { setRows(result); setTotal(totalCount); }
      } catch (error) {
        if (!controller.signal.aborted) {
          const message = error && typeof error === 'object' && 'message' in error ? String(error.message) : 'Koneksi database gagal.';
          setTableError('Gagal memuat outstanding: ' + message);
        }
      } finally { if (!controller.signal.aborted) setTableLoading(false); }
    }
    void load();
    return () => controller.abort();
  }, [limit, neonSession, reload]);

  return { rows, total, tableLoading, tableError, retry: () => setReload((value) => value + 1) };
}

export function OutstandingPaymentsTable({ rows: visibleRows, tableLoading, tableError, emptyMessage = 'Belum ada data outstanding.', sort = null, onSort }: {
  rows: Outstanding[]; tableLoading: boolean; tableError: string; emptyMessage?: string;
  sort?: OutstandingSort; onSort?: (column: OutstandingSortColumn) => void;
}) {
  const rows = visibleRows;
  const language = useLanguage();
  const t = useUiText();
  const amountFormatter = new Intl.NumberFormat(language === 'id' ? 'id-ID' : 'en-GB', { style: 'currency', currency: 'IDR', maximumFractionDigits: 2 });
  return (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1100px] table-fixed text-left border-collapse">
              <colgroup>
                <col className="w-[17%]" />
                <col className="w-[27%]" />
                <col className="w-[17%]" />
                <col className="w-[15%]" />
                <col className="w-[11%]" />
                <col className="w-[13%]" />
              </colgroup>
              <thead>
                <tr className="bg-violet-50/70 border-b border-slate-100 text-xs uppercase tracking-wide text-slate-500">
                  {['Issue', 'Customer', 'Job Number', 'Amount', 'Due Date', 'Status/Source'].map((heading) => {
                    const column = heading === 'Customer' ? 'customer' : heading === 'Job Number' ? 'job_number' : null;
                    const sortable = column !== null && onSort !== undefined;
                    const direction = sort?.column === column ? sort?.direction : undefined;
                    const Icon = direction === 'ascending' ? ArrowUp : direction === 'descending' ? ArrowDown : ArrowDownUp;
                    const nextOrder = direction === 'ascending' ? 'Z–A' : direction === 'descending' ? t('urutan awal') : 'A–Z';
                    return (
                      <th key={heading} scope="col" aria-sort={sortable ? direction ?? 'none' : undefined} className={`py-3.5 px-4 font-semibold ${heading === 'Amount' ? 'text-right' : ''}`}>
                        {sortable ? (
                          <button type="button" onClick={() => onSort(column)} aria-label={`${t(heading)}: ${t('Urutkan')} ${nextOrder}`} title={`${t('Urutkan')} ${nextOrder}`} className={`flex cursor-pointer items-center gap-1.5 rounded uppercase tracking-wider hover:text-slate-700 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-purple-500 ${direction ? 'text-slate-700' : ''}`}>
                            <Text dynamic>{heading}</Text><Icon aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
                          </button>
                        ) : <Text>{language === 'id' && heading === 'Issue' ? 'Kategori' : heading}</Text>}
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm leading-relaxed text-slate-700">
                {tableLoading ? <tr><td colSpan={6} className="p-4" role="status"><Text>Memuat outstanding...</Text></td></tr> : tableError ? <tr><td colSpan={6} className="p-4 text-red-600" role="alert"><Text dynamic>{tableError}</Text></td></tr> : rows.length === 0 ? <tr><td colSpan={6} className="p-4 text-slate-500" role="status"><Text dynamic>{emptyMessage}</Text></td></tr> : visibleRows.map((row) => (
                  <tr key={row.outstanding_row_id} className="hover:bg-slate-50/50 transition-colors">
                    <td className="py-4 px-4 align-middle"><Text>Outstanding Payment</Text></td><td className="break-words py-4 px-4 align-middle">{row.customer || '-'}</td><td className="break-words py-4 px-4 align-middle">{row.job_number || '-'}</td>
                    <td className="py-4 px-4 align-middle text-right whitespace-nowrap tabular-nums"><Text dynamic>{row.outstanding_amount == null ? '-' : amountFormatter.format(Number(row.outstanding_amount))}</Text></td>
                    <td className="py-4 px-4 align-middle whitespace-nowrap"><DateText value={row.due_date} /></td>
                    <td className={`break-words py-4 px-4 align-middle ${row.status?.toUpperCase() === 'OVERDUE' ? 'text-rose-500' : 'text-slate-600'}`}><Text dynamic>{row.status || '-'}</Text> / {row.source || '-'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
  );
}

export function DashboardOutstandingTable({ rows: visibleRows, tableLoading, tableError, emptyMessage = 'Belum ada data outstanding.' }: {
  rows: Outstanding[]; tableLoading: boolean; tableError: string; emptyMessage?: string;
}) {
  return (
    <div className="w-full overflow-hidden">
      <table className="w-full text-left border-collapse table-fixed">
        <colgroup>
          <col className="w-[34%]" />
          <col className="w-[22%]" />
          <col className="w-[18%]" />
          <col className="w-[14%]" />
          <col className="w-[12%]" />
        </colgroup>
        <thead>
          <tr className="bg-violet-50/70 border-b border-slate-100 text-[9px] uppercase tracking-wider text-slate-500">
            <th className="py-1 px-1 font-semibold truncate"><Text>Customer</Text></th>
            <th className="py-1 px-1 font-semibold truncate"><Text>Job Number</Text></th>
            <th className="py-1 px-1 font-semibold truncate"><Text>Amount</Text></th>
            <th className="py-1 px-1 font-semibold truncate"><Text>Due Date</Text></th>
            <th className="py-1 px-1 font-semibold truncate"><Text>Status</Text></th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 text-[9px] text-slate-700">
          {tableLoading ? (
            <tr><td colSpan={5} className="py-2 px-1 text-center" role="status"><Text>Memuat...</Text></td></tr>
          ) : tableError ? (
            <tr><td colSpan={5} className="py-2 px-1 text-red-600 text-center" role="alert"><Text dynamic>{tableError}</Text></td></tr>
          ) : visibleRows.length === 0 ? (
            <tr><td colSpan={5} className="py-2 px-1 text-slate-500 text-center" role="status"><Text dynamic>{emptyMessage}</Text></td></tr>
          ) : (
            visibleRows.map((row) => (
              <tr key={row.outstanding_row_id} className="hover:bg-slate-50/50 transition-colors">
                <td className="py-1 px-1 truncate" title={row.customer || ''}>{row.customer || '-'}</td>
                <td className="py-1 px-1 truncate" title={row.job_number || ''}>{row.job_number || '-'}</td>
                <td className="py-1 px-1 whitespace-nowrap tabular-nums truncate"><Text dynamic>{row.outstanding_amount == null ? '-' : rupiah.format(Number(row.outstanding_amount))}</Text></td>
                <td className="py-1 px-1 whitespace-nowrap truncate"><DateText value={row.due_date} /></td>
                <td className={`py-1 px-1 whitespace-nowrap font-semibold truncate ${row.status?.toUpperCase() === 'OVERDUE' ? 'text-rose-500' : 'text-slate-600'}`} title={row.status || '-'}>
                  <Text dynamic>{row.status || '-'}</Text>
                </td>
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}
