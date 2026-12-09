'use client';

import { useEffect, useRef, useState } from 'react';
import { CalendarDays, ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react';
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
  const [monthOpen, setMonthOpen] = useState(false);
  const monthButton = useRef<HTMLButtonElement>(null);
  const monthList = useRef<HTMLDivElement>(null);
  const monthRoot = useRef<HTMLDivElement>(null);
  const monthName = (index: number) => new Intl.DateTimeFormat(english ? 'en' : 'id', { month: 'short' }).format(new Date(2026, index, 1));
  const [year, monthNumber] = month.split('-').map(Number);
  const first = new Date(year, monthNumber - 1, 1).getDay();
  const days = new Date(year, monthNumber, 0).getDate();
  const select = (next: string) => { onChange(next); setOpen(false); trigger.current?.focus(); };
  function moveMonth(delta: number) {
    const next = new Date(year, monthNumber - 1 + delta, 1);
    setMonth(`${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, '0')}`);
  }
  useEffect(() => {
    if (!monthOpen) return;
    monthList.current?.querySelector<HTMLButtonElement>('[aria-selected="true"]')?.focus({ preventScroll: false });
    function outsideMonth(event: PointerEvent) {
      if (!monthRoot.current?.contains(event.target as Node)) setMonthOpen(false);
    }
    document.addEventListener('pointerdown', outsideMonth);
    return () => document.removeEventListener('pointerdown', outsideMonth);
  }, [monthOpen]);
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
  }} onBlur={event => {
    // Close only when focus moves to another element outside. A null relatedTarget means the browser window lost focus
    // (common while Katalon drives it) or a non-focusable spot was clicked; outside clicks are handled by pointerdown.
    if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) setOpen(false);
  }}>
    <button ref={trigger} id={id} data-testid={id} type="button" aria-label={label} aria-haspopup="dialog" aria-expanded={open} aria-controls={open ? `${id}-calendar` : undefined} aria-invalid={invalid} aria-describedby={describedBy}
      onClick={() => { if (!open && value) setMonth(value.slice(0, 7)); setMonthOpen(false); setOpen(!open); }}
      className={`flex cursor-pointer items-center rounded-xl border border-slate-200 bg-white font-medium text-slate-700 shadow-2xs focus-visible:outline-2 focus-visible:outline-slate-400 ${compact ? 'h-7 text-[9px]' : 'h-10 text-xs'} ${value ? compact ? 'w-28 justify-between px-2' : 'w-40 justify-between px-3.5' : compact ? 'w-7 justify-center' : 'w-10 justify-center'}`}>
      {value && <span>{value.split('-').reverse().join('/')}</span>}<CalendarDays aria-hidden="true" className="h-4 w-4 shrink-0" />
    </button>
    {open && <div id={`${id}-calendar`} role="dialog" aria-label={label} className="absolute right-0 top-full z-50 mt-2 w-72 rounded-xl border border-slate-200 bg-white p-3 text-sm text-slate-700 shadow-lg">
      <div className="mb-3 flex items-center justify-between gap-2">
        <button id={`${id}-previous-month`} type="button" aria-label={english ? 'Previous month' : 'Bulan sebelumnya'} onClick={() => moveMonth(-1)} className="rounded-lg p-2 hover:bg-slate-100"><ChevronLeft className="h-4 w-4" /></button>
        <div className="flex min-w-0 gap-1">
          {/* Custom listbox instead of a native select, so the open list uses the app's gray highlight, not the OS blue. */}
          <div ref={monthRoot} className="relative" onBlur={event => { if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) setMonthOpen(false); }} onKeyDown={event => {
            if (!monthOpen) return;
            if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); setMonthOpen(false); monthButton.current?.focus(); return; }
            if (['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) {
              event.preventDefault();
              const items = Array.from(monthList.current?.querySelectorAll<HTMLButtonElement>('[role="option"]') ?? []);
              const current = items.findIndex(item => item === document.activeElement);
              const next = event.key === 'Home' ? 0 : event.key === 'End' ? items.length - 1 : (current + (event.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length;
              items[next]?.focus();
            }
          }}>
            <button ref={monthButton} id={`${id}-month`} type="button" aria-label={english ? 'Month' : 'Bulan'} aria-haspopup="listbox" aria-expanded={monthOpen} aria-controls={monthOpen ? `${id}-month-list` : undefined} onClick={() => setMonthOpen(!monthOpen)}
              className="flex w-24 cursor-pointer items-center justify-between gap-1 rounded border border-slate-200 p-1 text-left text-xs transition-colors hover:bg-[#D9E2EC] focus-visible:outline-2 focus-visible:outline-slate-400" style={monthOpen ? { backgroundColor: '#D9E2EC' } : undefined}>
              <span>{monthName(monthNumber - 1)}</span><ChevronDown aria-hidden="true" className={`h-3 w-3 shrink-0 transition-transform ${monthOpen ? 'rotate-180' : ''}`} />
            </button>
            {monthOpen && <div ref={monthList} id={`${id}-month-list`} role="listbox" aria-label={english ? 'Month' : 'Bulan'} className="absolute left-0 top-full z-10 mt-1 max-h-56 w-24 overflow-y-auto rounded-lg border border-slate-200 bg-white py-1 shadow-lg">
              {Array.from({ length: 12 }, (_, index) => <button key={index} id={`${id}-month-${index + 1}`} type="button" role="option" aria-selected={monthNumber === index + 1}
                onClick={() => { setMonth(`${year}-${String(index + 1).padStart(2, '0')}`); setMonthOpen(false); monthButton.current?.focus(); }}
                className={`block w-full cursor-pointer px-2 py-1.5 text-left text-xs outline-none transition-colors hover:bg-[#D9E2EC] focus:bg-[#D9E2EC] ${monthNumber === index + 1 ? 'bg-[#D9E2EC] font-bold text-slate-900' : 'text-slate-700'}`}>{monthName(index)}</button>)}
            </div>}
          </div>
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
