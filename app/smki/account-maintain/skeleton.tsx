"use client";

import { useEffect, useState } from "react";
import { Text, LanguageSwitcher, useUiText } from "@/components/language";
import SmkiSidebar from "@/components/smki-sidebar";

const FONT_HEADING = "'Poppins', sans-serif";
const FONT_BODY = "'Inter', sans-serif";

function HamburgerIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      style={{
        width: "20px",
        height: "20px",
        flexShrink: 0,
        fill: "none",
        stroke: "currentColor",
        strokeWidth: 2.3,
        strokeLinecap: "round",
        strokeLinejoin: "round",
      }}
    >
      <line x1="4" y1="6" x2="20" y2="6" />
      <line x1="4" y1="12" x2="20" y2="12" />
      <line x1="4" y1="18" x2="20" y2="18" />
    </svg>
  );
}

export default function AccountMaintainSkeleton() {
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
        activeMenu="account-maintains"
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
              <Text>Account Maintains</Text>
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
                <Text>Account Maintains</Text>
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
          {/* Page Header & Summary Badge Skeleton */}
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="space-y-2">
              <div className="h-5 w-64 rounded bg-slate-200" />
              <div className="h-3.5 w-88 max-w-full rounded bg-slate-100" />
            </div>
            <div className="flex items-center gap-2">
              <div className="h-8 w-24 rounded-full bg-slate-200" />
              <div className="h-8 w-24 rounded-full bg-slate-100" />
            </div>
          </div>

          {/* Table Card Skeleton (Search, Filter & Rows) */}
          <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-col gap-3 flex-1 overflow-hidden">
            {/* Toolbar: Search + Dropdown Filters */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pb-3 border-b border-slate-100">
              <div className="h-9 w-full sm:w-64 rounded-xl bg-slate-100" />
              <div className="flex items-center gap-2">
                <div className="h-9 w-40 rounded-xl bg-slate-100" />
                <div className="h-9 w-32 rounded-xl bg-slate-100" />
              </div>
            </div>

            {/* Table Header */}
            <div className="grid grid-cols-6 gap-3 py-2 border-b border-slate-100">
              {[1, 2, 3, 4, 5, 6].map((col) => (
                <div key={col} className="h-3.5 rounded bg-slate-200" />
              ))}
            </div>

            {/* Table Rows */}
            <div className="space-y-2.5 flex-1 overflow-hidden">
              {[1, 2, 3, 4, 5, 6, 7].map((row) => (
                <div key={row} className="grid grid-cols-6 gap-3 py-2 items-center">
                  <div className="h-4 w-20 rounded bg-slate-100" />
                  <div className="h-4 w-32 rounded bg-slate-200/80" />
                  <div className="h-5 w-14 rounded-md bg-slate-100" />
                  <div className="h-4 w-28 rounded bg-slate-100" />
                  <div className="h-5 w-16 rounded-full bg-slate-100" />
                  <div className="flex gap-1.5 justify-end">
                    <div className="h-7 w-14 rounded-lg bg-slate-200/70" />
                    <div className="h-7 w-16 rounded-lg bg-slate-100" />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}