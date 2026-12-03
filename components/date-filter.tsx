'use client';

import { useEffect, useRef, useState } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react';
import { useLanguage } from '@/components/language';

// Calendar cells are ordinary DOM buttons, so keyboard users and Katalon can select them.
export default function DateFilter({ id, value, label, onChange, invalid = false, describedBy, compact = false }: {
  id: string; value: string; label: string; onChange: (value: string) => void;
  invalid?: boolean; describedBy?: string; compact?: boolean;
}) {
  const language = useLanguage();
  const english = language === 'en';
  const [open, setOpen] = useState(false);
  const [month, setMonth] = useState(() => (value || new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date())).slice(0, 7));
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const [year, monthNumber] = month.split('-').map(Number);
  const first = new Date(year, monthNumber - 1, 1).getDay();
  const days = new Date(year, monthNumber, 0).getDate();
  const select = (next: string) => { onChange(next); setOpen(false); trigger.current?.focus(); };
  function moveMonth(delta: number) {
    const next = new Date(year, monthNumber - 1 + delta, 1);
    setMonth(`${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, '0')}`);
  }
  useEffect(() => {
    if (!open) return;
    function outside(event: PointerEvent) {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    }
    document.addEventListener('pointerdown', outside);
    root.current?.querySelector<HTMLButtonElement>('[aria-pressed="true"]')?.focus();
    return () => document.removeEventListener('pointerdown', outside);
  }, [open]);
  return <div ref={root} className="relative shrink-0" onKeyDown={event => {
    if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); setOpen(false); trigger.current?.focus(); }
  }} onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false); }}>
    <button ref={trigger} id={id} data-testid={id} type="button" aria-label={label} aria-haspopup="dialog" aria-expanded={open} aria-controls={open ? `${id}-calendar` : undefined} aria-invalid={invalid} aria-describedby={describedBy}
      onClick={() => { if (!open && value) setMonth(value.slice(0, 7)); setOpen(!open); }}
      className={`flex cursor-pointer items-center rounded-xl border border-slate-200 bg-white font-medium text-slate-700 shadow-2xs focus-visible:outline-2 focus-visible:outline-slate-400 ${compact ? 'h-7 text-[9px]' : 'h-10 text-xs'} ${value ? compact ? 'w-28 justify-between px-2' : 'w-40 justify-between px-3.5' : compact ? 'w-7 justify-center' : 'w-10 justify-center'}`}>
      {value && <span>{value.split('-').reverse().join('/')}</span>}<CalendarDays aria-hidden="true" className="h-4 w-4 shrink-0" />
    </button>
    {open && <div id={`${id}-calendar`} role="dialog" aria-label={label} className="absolute right-0 top-full z-50 mt-2 w-72 rounded-xl border border-slate-200 bg-white p-3 text-sm text-slate-700 shadow-lg">
      <div className="mb-3 flex items-center justify-between gap-2">
        <button id={`${id}-previous-month`} type="button" aria-label={english ? 'Previous month' : 'Bulan sebelumnya'} onClick={() => moveMonth(-1)} className="rounded-lg p-2 hover:bg-slate-100"><ChevronLeft className="h-4 w-4" /></button>
        <div className="flex min-w-0 gap-1">
          <select id={`${id}-month`} aria-label={english ? 'Month' : 'Bulan'} value={monthNumber} onChange={event => setMonth(`${year}-${event.target.value.padStart(2, '0')}`)} className="w-24 rounded border border-slate-200 p-1 text-xs">
            {Array.from({ length: 12 }, (_, index) => <option key={index} value={index + 1}>{new Intl.DateTimeFormat(english ? 'en' : 'id', { month: 'short' }).format(new Date(2026, index, 1))}</option>)}
          </select>
          <input id={`${id}-year`} type="number" min="1" max="9999" aria-label={english ? 'Year' : 'Tahun'} value={year} onChange={event => { const next = Number(event.target.value); if (next >= 100 && next <= 9999) setMonth(`${next}-${String(monthNumber).padStart(2, '0')}`); }} className="w-16 rounded border border-slate-200 p-1 text-xs" />
        </div>
        <button id={`${id}-next-month`} type="button" aria-label={english ? 'Next month' : 'Bulan berikutnya'} onClick={() => moveMonth(1)} className="rounded-lg p-2 hover:bg-slate-100"><ChevronRight className="h-4 w-4" /></button>
      </div>
      <div className="grid grid-cols-7 gap-1 text-center">
        {(english ? ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'] : ['Mi', 'Se', 'Sl', 'Ra', 'Ka', 'Ju', 'Sa']).map((day, index) => <span key={index} className="py-1 text-xs text-slate-500">{day}</span>)}
        {Array.from({ length: first }, (_, index) => <span key={`blank-${index}`} />)}
        {Array.from({ length: days }, (_, index) => {
          const day = `${month}-${String(index + 1).padStart(2, '0')}`;
          return <button key={day} id={`${id}-day-${day}`} data-date={day} type="button" aria-label={day} aria-pressed={value === day} onClick={() => select(day)} className={`h-8 rounded-lg focus-visible:outline-2 focus-visible:outline-slate-500 ${value === day ? 'bg-[#386bff] text-white' : 'hover:bg-slate-100'}`}>{index + 1}</button>;
        })}
      </div>
      <button id={`${id}-clear`} type="button" onClick={() => select('')} className="mt-2 rounded px-2 py-1 text-xs hover:bg-slate-100">{english ? 'Clear date' : 'Hapus tanggal'}</button>
    </div>}
  </div>;
}
