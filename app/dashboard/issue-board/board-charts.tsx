'use client';

import { Text, useUiText } from '@/components/language';
import { Bar, BarChart, CartesianGrid, Cell, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';

type Segment = { label: string; count: number; color: string };

export function DepartmentChart({ segments, total }: { segments: Segment[]; total: number }) {
  const t = useUiText();
  return <div className="mid-department-chart flex flex-1 flex-wrap items-center justify-center gap-4 py-2">
    <svg role="img" aria-label={`${t('Issues by Department')}: ${total} ${t('issues')}`} viewBox="0 0 180 180" className="h-48 w-48 shrink-0">
      <circle cx="90" cy="90" r="66" fill="none" stroke="#f1f5f9" strokeWidth="24" />
      {segments.map((segment, index) => {
        const share = total ? segment.count / total * 100 : 0;
        const start = total ? segments.slice(0, index).reduce((sum, previous) => sum + previous.count, 0) / total * 100 : 0;
        return share > 0 ? <circle key={segment.label} cx="90" cy="90" r="66" pathLength="100" fill="none" stroke={segment.color} strokeWidth="24" strokeDasharray={`${share} ${100 - share}`} strokeDashoffset={-start} transform="rotate(-90 90 90)" /> : null;
      })}
      <text x="90" y="88" textAnchor="middle" dominantBaseline="middle" fill="#0f172a" fontSize="30" fontWeight="700" fontFamily="var(--font-poppins), sans-serif">{total}</text>
      <text x="90" y="111" textAnchor="middle" fill="#64748b" fontSize="14" fontFamily="var(--font-inter), sans-serif"><Text>issues</Text></text>
    </svg>
    <ul className="space-y-3 text-sm">{segments.map((segment) => <li key={segment.label} className="grid grid-cols-[12px_minmax(44px,1fr)_auto_auto] items-center gap-2.5"><span aria-hidden="true" className="h-3 w-3 rounded-sm" style={{ background: segment.color }} /><span className="text-slate-600"><Text>{segment.label}</Text></span><strong className="text-base tabular-nums text-slate-800">{segment.count}</strong><span className="tabular-nums text-slate-500"><Text dynamic>{total ? Math.round(segment.count / total * 100) : 0}</Text>%</span></li>)}</ul>
  </div>;
}

export function PriorityCharts({ segments, total }: { segments: Segment[]; total: number }) {
  const t = useUiText();
  const maximum = Math.max(1, ...segments.map(segment => segment.count));
  return <div className="mid-priority-chart flex flex-1 flex-col justify-center py-2">
    <ul aria-label={`${t('Issues by Priority')}: ${total} ${t('issues')}`} className="space-y-3">{segments.map(segment => <li key={segment.label} className="grid grid-cols-[112px_minmax(0,1fr)_32px] items-center gap-3 text-sm">
      <span className="break-words text-slate-600"><Text dynamic>{segment.label}</Text></span>
      <div className="h-6 overflow-hidden rounded bg-slate-100"><div className="h-full rounded-sm" style={{ width: `${segment.count / maximum * 100}%`, background: segment.color }} /></div>
      <strong className="text-right text-base tabular-nums text-slate-800">{segment.count}</strong>
    </li>)}</ul>
    <div aria-hidden="true" className="mt-3 grid grid-cols-[112px_minmax(0,1fr)_32px] gap-3 text-xs tabular-nums text-slate-500"><span /><span className="flex justify-between"><span>0</span><span>{maximum}</span></span><span /></div>
  </div>;
}

export function AgingChart({ segments }: { segments: Segment[] }) {
  const t = useUiText();
  const maximum = Math.max(1, ...segments.map(segment => segment.count));
  const step = Math.max(1, Math.ceil(maximum / 4));
  const axisMaximum = step * 4;
  const data = segments.map(segment => ({
    ...segment,
    name: t(segment.label.replace('More than 30 Days', '> 30 days').replace('Days', 'days')),
  }));

  return <div role="group" aria-label={`${t('Issue Aging')}: ${segments.map(segment => `${t(segment.label)}: ${segment.count}`).join(', ')}`} className="mid-aging-chart relative h-56 min-w-0 flex-1 py-2">
    <ResponsiveContainer width="100%" height="100%" minWidth={0}>
      <BarChart data={data} margin={{ top: 24, right: 12, left: -8, bottom: 0 }} accessibilityLayer>
        <CartesianGrid strokeDasharray="3 4" stroke="#e2e8f0" vertical={false} />
        <XAxis dataKey="name" interval={0} tick={{ fontSize: 12, fill: '#64748b' }} tickMargin={8} tickLine={false} axisLine={{ stroke: '#e2e8f0' }} height={32} />
        <YAxis allowDecimals={false} domain={[0, axisMaximum]} ticks={Array.from({ length: 5 }, (_, index) => index * step)} width={40} tick={{ fontSize: 12, fill: '#64748b' }} tickLine={false} axisLine={false} />
        <Tooltip
          cursor={{ fill: '#f1f5f9', fillOpacity: 0.8 }}
          formatter={(value) => [String(value), t('Total Issues')]}
          contentStyle={{ borderRadius: 12, border: '1px solid #e2e8f0', fontSize: 14, boxShadow: '0 4px 12px rgb(15 23 42 / 8%)' }}
          labelStyle={{ color: '#334155', fontWeight: 600, marginBottom: 4 }}
          wrapperStyle={{ zIndex: 10 }}
        />
        {/* No animation: the page refreshes "today" every minute and on focus, and Recharts hides labels while a bar animation replays. */}
        <Bar dataKey="count" name={t('Total Issues')} maxBarSize={64} radius={[3, 3, 0, 0]} activeBar={{ stroke: '#334155', strokeWidth: 1 }} isAnimationActive={false}>
          {data.map(segment => <Cell key={segment.label} fill={segment.color} />)}
          <LabelList dataKey="count" position="top" offset={6} fontSize={14} fontWeight={600} fill="#334155" />
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  </div>;
}

export function DueDateChart({ onTrack, dueSoon, overdue }: { onTrack: number; dueSoon: number; overdue: number }) {
  const t = useUiText();
  const total = onTrack + dueSoon + overdue;
  const segments = [
    { label: 'On Track', count: onTrack, color: '#10b981' },
    { label: 'Due Soon', count: dueSoon, color: '#f59e0b' },
    { label: 'Overdue', count: overdue, color: '#ef4444' },
  ];
  return <div className="mid-due-chart flex flex-1 flex-col justify-center gap-3 py-2">
    <div role="img" aria-label={`${t('Due Date Monitoring')}: ${onTrack} ${t('On Track')}, ${dueSoon} ${t('Due Soon')}, ${overdue} ${t('Overdue')}`} className="flex h-10 w-full overflow-hidden rounded-lg bg-slate-100">
      {segments.filter(segment => segment.count > 0).map(segment => {
        const share = segment.count / total * 100;
        return <div key={segment.label} title={`${t(segment.label)}: ${segment.count} ${t('dari')} ${total}`} className="flex min-w-0 items-center justify-center overflow-hidden text-sm font-semibold text-white" style={{ width: `${share}%`, backgroundColor: segment.color }}><Text dynamic>{share >= 14 ? `${Math.round(share)}%` : null}</Text></div>;
      })}
    </div>
    <dl className="grid grid-cols-3 divide-x divide-slate-200">{segments.map(segment => <div key={segment.label} className="min-w-0 px-2 first:pl-0 last:pr-0">
      <dt className="flex flex-wrap items-center gap-1.5 font-sans text-sm text-slate-600"><span aria-hidden="true" className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: segment.color }} /><Text dynamic>{segment.label}</Text></dt>
      <dd className="mt-1 font-[family-name:var(--font-poppins)] text-[28px] font-bold leading-tight tabular-nums" style={{ color: segment.color }}>{segment.count}</dd>
    </div>)}</dl>
  </div>;
}
