import { Text } from '@/components/language';

const panel = 'min-w-0 rounded-2xl border border-slate-200/80 bg-white p-3 shadow-xs';

export default function PageContentSkeleton({ variant }: { variant: 'issue-board' | 'sales-performance' | 'log-activity' }) {
  const activity = variant === 'log-activity';
  return <div role="status" aria-busy="true" className="min-h-0 w-full">
    <span className="sr-only"><Text>Memuat...</Text></span>
    <div aria-hidden="true" className="space-y-3 motion-safe:animate-pulse">
      {!activity && <div className={`grid grid-cols-2 gap-3 ${variant === 'issue-board' ? 'sm:grid-cols-3 lg:grid-cols-7' : 'sm:grid-cols-3'}`}>
        {Array.from({ length: variant === 'issue-board' ? 7 : 3 }, (_, index) => <div key={index} className={`${panel} space-y-3`}>
          <div className="h-3 w-2/3 rounded bg-slate-200" /><div className="h-7 w-1/2 rounded bg-slate-200" /><div className="h-3 w-3/4 rounded bg-slate-100" />
        </div>)}
      </div>}
      {(activity || variant === 'issue-board') && <div className={`${panel} flex items-center gap-3 p-4`}>
        <div className="h-10 flex-1 rounded-xl bg-slate-100" /><div className="h-10 w-1/5 rounded-xl bg-slate-100" /><div className="h-10 w-10 rounded-xl bg-slate-100" />
      </div>}
      {activity ? <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="h-12 border-b border-slate-200 bg-slate-100" />
        {Array.from({ length: 8 }, (_, index) => <div key={index} className="flex items-center gap-5 border-b border-slate-100 p-4 last:border-0">
          <div className="h-9 w-9 shrink-0 rounded-full bg-slate-200" /><div className="h-3 w-1/5 rounded bg-slate-200" /><div className="h-3 w-1/5 rounded bg-slate-100" /><div className="h-3 flex-1 rounded bg-slate-100" />
        </div>)}
      </div> : <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
        {Array.from({ length: variant === 'sales-performance' ? 3 : 4 }, (_, index) => <div key={index} className={`${panel} space-y-3 ${variant === 'sales-performance' && index === 0 ? 'lg:col-span-2' : ''}`}>
          <div className="h-4 w-2/5 rounded bg-slate-200" /><div className="h-3 w-3/5 rounded bg-slate-100" /><div className="h-36 w-full rounded-xl bg-slate-100 sm:h-40" />
        </div>)}
      </div>}
    </div>
  </div>;
}
