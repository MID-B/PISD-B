import DashboardShell from './dashboard-shell';

export default function MidDashboardSkeleton() {
  return (
    <DashboardShell activePage="dashboard">
      <div className="flex flex-col gap-2.5 h-full animate-pulse">
        {/* Top Card / Chart Skeleton */}
        <div className="bg-white p-3.5 rounded-xl border border-slate-200 shrink-0">
          <div className="flex justify-between mb-3">
            <div className="space-y-1.5">
              <div className="h-4 w-44 rounded bg-slate-200" />
              <div className="h-3 w-60 rounded bg-slate-100" />
            </div>
            <div className="h-7 w-24 rounded-lg bg-slate-100" />
          </div>
          <div className="h-[175px] w-full rounded-lg bg-slate-100" />
        </div>

        {/* Bottom 4-Column Cards Skeleton */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-2 flex-1">
          {[1, 2, 3, 4].map((col) => (
            <div
              key={col}
              className="lg:col-span-3 bg-white p-2.5 rounded-xl border border-slate-200 flex flex-col gap-2"
            >
              <div className="h-3.5 w-28 rounded bg-slate-200" />
              <div className="flex-1 rounded-xl bg-slate-100" />
              <div className="flex-1 rounded-xl bg-slate-100" />
            </div>
          ))}
        </div>
      </div>
    </DashboardShell>
  );
}