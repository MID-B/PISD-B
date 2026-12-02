export default function MidDashboardSkeleton() {
  return (
    <div className="flex h-dvh w-screen overflow-hidden bg-slate-100">
      {/* Fake Sidebar Desktop */}
      <div className="hidden md:flex w-[260px] shrink-0 bg-[#0F2342] p-4 flex-col justify-between animate-pulse">
        <div className="space-y-4">
          <div className="h-10 w-36 rounded-lg bg-white/15" />
          <div className="h-10 w-full rounded-lg bg-blue-500/40" />
          <div className="space-y-2 pl-3">
            <div className="h-8 w-40 rounded bg-white/10" />
            <div className="h-8 w-44 rounded bg-white/10" />
            <div className="h-8 w-36 rounded bg-white/10" />
          </div>
        </div>
        <div className="h-10 w-full rounded-full bg-white/10" />
      </div>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0 bg-[#f1f3fc]">
        {/* Fake Topbar */}
        <div className="h-[56px] bg-white border-b border-slate-200 px-4 flex items-center justify-between animate-pulse">
          <div className="h-5 w-44 rounded bg-slate-200" />
          <div className="flex items-center gap-3">
            <div className="h-7 w-16 rounded-full bg-slate-100" />
            <div className="h-8 w-8 rounded-full bg-slate-200" />
          </div>
        </div>

        {/* Body Skeleton */}
        <div className="flex-1 p-3 flex flex-col gap-2.5 animate-pulse overflow-hidden">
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
      </div>
    </div>
  );
}