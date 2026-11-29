'use client';

import { useUiText } from '@/components/language';

export default function HistoryPagination({
  page,
  totalPages,
  onChange,
  label = 'Pagination riwayat akun',
}: {
  page: number;
  totalPages: number;
  onChange: (page: number) => void;
  label?: string;
}) {
  const t = useUiText();
  const safeTotalPages = Math.max(1, totalPages);
  const numbers: (number | '...')[] = safeTotalPages <= 3
    ? Array.from({ length: safeTotalPages }, (_, index) => index + 1)
    : page <= 2
      ? [1, 2, '...', safeTotalPages]
      : page >= safeTotalPages - 1
        ? [1, '...', safeTotalPages - 1, safeTotalPages]
        : [1, '...', page, '...', safeTotalPages];

  return (
    <nav
      aria-label={t(label)}
      className="inline-flex max-w-full flex-wrap items-center justify-center gap-1 rounded-2xl sm:rounded-full border border-slate-200 bg-white px-2 py-1 sm:px-2.5"
    >
      <button
        type="button"
        aria-label={t("Halaman sebelumnya")}
        disabled={page <= 1}
        onClick={() => onChange(Math.max(1, page - 1))}
        className="flex h-7 w-7 items-center justify-center rounded-full text-slate-700 transition-colors hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
      >
        <svg aria-hidden="true" viewBox="0 0 24 24" className="h-3.5 w-3.5 fill-none stroke-current stroke-[2.2]" strokeLinecap="round" strokeLinejoin="round"><path d="m15 18-6-6 6-6" /></svg>
      </button>

      {numbers.map((number, index) => {
        if (number === '...') {
          return <span key={`ellipsis-${index}`} className="flex h-7 w-6 items-center justify-center text-[12px] font-medium text-slate-400 select-none">...</span>;
        }
        const isCurrent = number === page;
        return (
          <button
            key={number}
            type="button"
            aria-label={`${t("Page")} ${number}`}
            aria-current={isCurrent ? 'page' : undefined}
            onClick={() => onChange(number)}
            className={
              isCurrent
                ? 'flex h-7 min-w-[28px] px-1.5 items-center justify-center rounded-full text-[12px] transition-colors cursor-pointer bg-[#3B6FF5] font-bold text-white'
                : 'flex h-7 min-w-[28px] px-1.5 items-center justify-center rounded-full text-[12px] transition-colors cursor-pointer font-medium text-slate-600 hover:bg-slate-100'
            }
          >
            {number}
          </button>
        );
      })}

      <button
        type="button"
        aria-label={t("Halaman berikutnya")}
        disabled={page >= safeTotalPages}
        onClick={() => onChange(Math.min(safeTotalPages, page + 1))}
        className="flex h-7 w-7 items-center justify-center rounded-full text-slate-700 transition-colors hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
      >
        <svg aria-hidden="true" viewBox="0 0 24 24" className="h-3.5 w-3.5 fill-none stroke-current stroke-[2.2]" strokeLinecap="round" strokeLinejoin="round"><path d="m9 18 6-6-6-6" /></svg>
      </button>
    </nav>
  );
}