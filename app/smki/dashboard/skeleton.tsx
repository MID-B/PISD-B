export default function SmkiDashboardSkeleton() {
  return (
    <div className="flex h-dvh w-screen overflow-hidden bg-[#f8fafc]">
      {/* Fake Sidebar Desktop */}
      <div className="hidden lg:flex w-[260px] shrink-0 bg-[#07111f] p-4 flex-col justify-between animate-pulse">
        <div className="space-y-4">
          <div className="h-10 w-36 rounded-lg bg-white/15" />
          <div className="space-y-2 pt-2">
            <div className="h-9 w-full rounded-lg bg-blue-500/30" />
            <div className="h-9 w-full rounded-lg bg-white/10" />
          </div>
        </div>
        <div className="h-10 w-full rounded-full bg-white/10" />
      </div>

      {/* Main Area */}
      <div className="flex-1 flex flex-col min-w-0">
        <div className="h-[56px] bg-white border-b border-slate-200 px-4 flex items-center justify-between animate-pulse">
          <div className="h-5 w-40 rounded bg-slate-200" />
          <div className="flex items-center gap-3">
            <div className="h-7 w-16 rounded-full bg-slate-100" />
            <div className="h-7 w-7 rounded-full bg-slate-200" />
          </div>
        </div>

        <div className="flex-1 p-4 flex flex-col gap-4 animate-pulse overflow-hidden">
          <div className="flex justify-between items-center">
            <div className="space-y-2">
              <div className="h-5 w-72 rounded bg-slate-200" />
              <div className="h-3.5 w-96 max-w-full rounded bg-slate-100" />
            </div>
            <div className="h-9 w-40 rounded-xl bg-slate-200" />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {[1, 2, 3].map((col) => (
              <div key={col} className="bg-white rounded-2xl border border-slate-200 p-3.5 space-y-3">
                <div className="flex justify-between pb-2 border-b border-slate-100">
                  <div className="h-4 w-32 rounded bg-slate-200" />
                  <div className="h-6 w-6 rounded-full bg-slate-200" />
                </div>
                <div className="h-24 rounded-xl bg-slate-100" />
              </div>
            ))}
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3 flex-1">
            <div className="h-4 w-44 rounded bg-slate-200" />
            {[1, 2, 3, 4].map((row) => (
              <div key={row} className="h-7 w-full rounded bg-slate-100" />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}