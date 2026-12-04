"use client";

import { useEffect, useState } from "react";
import { Text, LanguageSwitcher, useUiText } from "@/components/language";
import SmkiSidebar from "@/components/smki-sidebar";

const FONT_HEADING = "'Poppins', sans-serif";
const FONT_BODY = "'Inter', sans-serif";

function HamburgerIcon() {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2.2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className="size-5 shrink-0"
    >
      <path d="M4 5h16" />
      <path d="M4 12h16" />
      <path d="M4 19h16" />
    </svg>
  );
}

export default function SmkiDashboardSkeleton() {
  const t = useUiText();
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);

  useEffect(() => {
    if (typeof window !== "undefined" && window.innerWidth >= 1024) {
      setIsSidebarOpen(true);
    }
  }, []);

  return (
    <main
      className="relative flex w-full h-dvh overflow-hidden bg-black m-0 p-0 box-border"
      style={{ fontFamily: FONT_BODY }}
    >
      {/* Sidebar Asli SMKI */}
      <SmkiSidebar
        activeMenu="dashboard"
        isSidebarOpen={isSidebarOpen}
        setIsSidebarOpen={setIsSidebarOpen}
        onLogout={() => {}}
      />

      {/* Main Area */}
      <section className="flex-1 min-w-0 h-dvh bg-[#f8fafc] flex flex-col overflow-hidden">
        {/* Navbar / Header Asli SMKI */}
        <header className="sticky top-0 z-30 flex min-h-[56px] w-full shrink-0 items-center justify-between gap-2 sm:gap-3 border-b border-slate-200 bg-white px-3 sm:px-6 py-2 text-slate-900 shadow-2xs box-border">
          <div className="flex min-w-0 flex-1 items-center gap-2 sm:gap-3">
            <button
              type="button"
              onClick={() => setIsSidebarOpen((prev) => !prev)}
              aria-label={isSidebarOpen ? t("Tutup Sidebar") : t("Buka Sidebar")}
              className="flex size-[36px] shrink-0 items-center justify-center rounded-[8px] !bg-[#1565d8] !text-white shadow-xs transition-colors hover:!bg-[#0f52b8] cursor-pointer"
            >
              <HamburgerIcon />
            </button>

            <span
              style={{ fontFamily: FONT_HEADING }}
              className="hidden md:inline font-bold text-slate-900 text-[15px] tracking-tight whitespace-nowrap"
            >
              ANDIMA SMKI
            </span>

            <span
              className="hidden md:inline text-slate-300 font-light select-none text-sm mx-1"
              aria-hidden="true"
            >
              |
            </span>

            <span className="sm:hidden truncate text-[13px] font-semibold text-[#1565d8]">
              <Text>Dashboard</Text>
            </span>

            <nav
              aria-label={t("Breadcrumb")}
              className="hidden sm:flex min-w-0 flex-wrap items-center text-[13px] font-medium leading-none"
            >
              <span className="truncate max-w-[160px] md:max-w-none text-slate-600">
                SMKI
              </span>
              <span className="text-slate-400 mx-1.5 text-xs select-none">/</span>
              <span className="truncate max-w-[160px] md:max-w-none font-semibold text-[#1565d8]">
                <Text>Dashboard</Text>
              </span>
            </nav>
          </div>

          <div className="flex shrink-0 items-center gap-2 sm:gap-3.5">
            <div className="inline-flex h-[32px] items-center rounded-full border border-slate-200/90 bg-slate-100 p-0.5 text-[11px] font-bold tracking-wide select-none shadow-2xs">
              <span className="flex h-full items-center justify-center rounded-full px-2.5 bg-white text-slate-900 shadow-2xs">
                EN
              </span>
              <span className="flex h-full items-center justify-center rounded-full px-2.5 text-slate-400">
                ID
              </span>
            </div>
            <div className="hidden">
              <LanguageSwitcher />
            </div>

            <div className="hidden sm:block h-5 w-px bg-slate-200" aria-hidden="true" />

            <div className="flex items-center gap-2 sm:gap-2.5 rounded-lg">
              <div
                style={{ fontFamily: FONT_HEADING }}
                className="flex size-[34px] shrink-0 items-center justify-center rounded-full bg-[#1565d8] text-[13px] font-bold text-white shadow-xs"
              >
                IT
              </div>
              <div className="hidden sm:flex flex-col text-left leading-tight">
                <span
                  style={{ fontFamily: FONT_HEADING }}
                  className="max-w-[180px] truncate text-[13px] font-semibold text-slate-900 leading-tight"
                >
                  Memuat…
                </span>
                <span className="text-[11px] font-normal text-slate-400">
                  <Text>Information Technology</Text>
                </span>
              </div>
            </div>
          </div>
        </header>

        {/* Body Skeleton */}
        <div className="flex-1 p-3 sm:p-4 flex flex-col gap-3 sm:gap-4 animate-pulse overflow-hidden bg-[#f8fafc]">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="space-y-2">
              <div className="h-5 w-72 rounded bg-slate-200" />
              <div className="h-3.5 w-96 max-w-full rounded bg-slate-100" />
            </div>
            <div className="h-9 w-40 rounded-xl bg-slate-200 shrink-0" />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {[1, 2, 3].map((col) => (
              <div
                key={col}
                className="bg-white rounded-2xl border border-slate-200 p-3.5 space-y-3"
              >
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
      </section>
    </main>
  );
}