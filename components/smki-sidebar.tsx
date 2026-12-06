"use client";

import React, { useState, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { Text } from "@/components/language";

const FONT_HEADING = "'Poppins', sans-serif";
const FONT_BODY = "'Inter', sans-serif";

interface SmkiSidebarProps {
  activeMenu: "dashboard" | "account-maintains" | "log-activity";
  isSidebarOpen: boolean;
  setIsSidebarOpen: React.Dispatch<React.SetStateAction<boolean>>;
  onLogout: () => void;
  roleLabel?: string;
}

function GridIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      className="h-[18px] w-[18px] shrink-0 fill-none stroke-current stroke-2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <rect x="3" y="3" width="7" height="7" rx="1.5" />
      <rect x="14" y="3" width="7" height="7" rx="1.5" />
      <rect x="3" y="14" width="7" height="7" rx="1.5" />
      <rect x="14" y="14" width="7" height="7" rx="1.5" />
    </svg>
  );
}

function ChevronDownIcon({ isOpen }: { isOpen?: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={`h-4 w-4 shrink-0 fill-none stroke-current stroke-2 transition-transform duration-200 ${
        isOpen ? "rotate-0" : "-rotate-90"
      }`}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M6 9l6 6 6-6" />
    </svg>
  );
}

export default function SmkiSidebar({
  activeMenu,
  isSidebarOpen,
  setIsSidebarOpen,
  onLogout,
  roleLabel = "IT",
}: SmkiSidebarProps) {
  const router = useRouter();
  const [isSmkiOpen, setIsSmkiOpen] = useState(true);
  // Matikan transisi CSS saat komponen baru pertama kali render agar tidak glitch / kebuka 2x
  const [enableTransition, setEnableTransition] = useState(false);
  const isFirstRender = useRef(true);

  useEffect(() => {
    // Aktifkan animasi hanya SETELAH render pertama selesai
    const timer = requestAnimationFrame(() => {
      setEnableTransition(true);
      isFirstRender.current = false;
    });
    return () => cancelAnimationFrame(timer);
  }, []);

  const goTo = (path: string) => {
    router.push(path);
    // Jangan panggil setIsSidebarOpen(false) di sini agar sidebar tetap terbuka saat pindah menu
  };

  const navItems: {
    key: "dashboard" | "account-maintains" | "log-activity";
    label: string;
    path: string;
  }[] = [
    { key: "dashboard", label: "Dashboard", path: "/smki/dashboard" },
    {
      key: "account-maintains",
      label: "Account Maintains",
      path: "/smki/account-maintain",
    },
    {
      key: "log-activity",
      label: "Log Activity",
      path: "/smki/dashboard?tab=log-activity",
    },
  ];

  return (
    <>
      {/* Backdrop Mobile */}
      <div
        onClick={() => setIsSidebarOpen(false)}
        className={`fixed inset-0 z-30 bg-slate-900/50 backdrop-blur-[2px] md:hidden ${
          enableTransition ? "transition-opacity duration-300" : ""
        } ${
          isSidebarOpen
            ? "opacity-100 pointer-events-auto"
            : "opacity-0 pointer-events-none"
        }`}
        aria-hidden="true"
      />

      <aside
        aria-label="Main Navigation"
        className={`fixed inset-y-0 left-0 z-40 h-screen shrink-0 overflow-hidden bg-[#0F2342] text-white select-none shadow-xl md:static md:z-auto ${
          enableTransition
            ? "transition-[width,transform] duration-300 ease-in-out"
            : ""
        } ${
          isSidebarOpen
            ? "w-[260px] translate-x-0"
            : "w-[260px] -translate-x-full md:w-0 md:translate-x-0"
        }`}
        style={{ fontFamily: FONT_BODY }}
      >
        <div className="flex h-full w-[260px] flex-col justify-between box-border">
          <div>
            {/* Brand Header */}
            <div className="flex items-center gap-3 px-4 pt-6 pb-5">
              <img
                src="https://hebbkx1anhila5yf.public.blob.vercel-storage.com/Logo-ANDIMA-wzx4gpZx20EFE5IYcH3jqabixELIo3.png"
                alt="Andima Logo"
                className="h-10 w-12 shrink-0 object-contain drop-shadow"
              />
              <div className="flex flex-col">
                <span
                  className="text-[20px] font-bold tracking-[-0.5px] leading-[28px] text-white"
                  style={{ fontFamily: FONT_HEADING }}
                >
                  ANDIMA
                </span>
                <span className="text-[12px] font-normal leading-[16px] text-[rgba(217,226,252,0.8)]">
                  <Text>Logistics Suite</Text>
                </span>
              </div>
            </div>

            {/* Main Nav Container */}
            <nav className="min-h-0 overflow-y-auto overscroll-contain px-4 pb-4">
              <button
                type="button"
                onClick={() => setIsSmkiOpen(!isSmkiOpen)}
                className="flex h-[40px] w-full items-center justify-between rounded-[8px] !bg-[#0550d7] hover:!bg-[#0446b8] px-3 text-[14px] font-medium tracking-[0.07px] !text-white shadow-sm transition-colors cursor-pointer"
                style={{ fontFamily: FONT_HEADING }}
              >
                <div className="flex items-center gap-2.5">
                  <GridIcon />
                  <span className="truncate text-left text-white">SMKI</span>
                </div>
                <ChevronDownIcon isOpen={isSmkiOpen} />
              </button>

              {isSmkiOpen && (
                <>
                  <div className="mt-2 flex h-[38px] w-full items-center rounded-[8px] bg-[#b0c6d4] px-3 text-[13px] font-medium text-[#45556c] shadow-2xs">
                    <span className="truncate">{roleLabel}</span>
                  </div>

                  <div className="ml-4 mt-2.5 border-l border-white/20 pl-2.5 space-y-1">
                    {navItems.map((item) => {
                      const isActive = activeMenu === item.key;
                      return (
                        <button
                          key={item.key}
                          type="button"
                          onClick={() => goTo(item.path)}
                          aria-current={isActive ? "page" : undefined}
                          className={`flex h-[36px] w-full items-center rounded-[8px] border-0 px-3 text-[14px] text-left transition-colors cursor-pointer ${
                            isActive
                              ? "!bg-[#b0c6d4] font-medium !text-[#45556c]"
                              : "!bg-transparent font-normal !text-white hover:!bg-white/10"
                          }`}
                        >
                          {isActive && (
                            <span className="mr-2 size-[6px] shrink-0 rounded-full !bg-[#069494]" />
                          )}
                          <span className="truncate">
                            <Text>{item.label}</Text>
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </>
              )}
            </nav>
          </div>

          {/* Logout Footer */}
          <div className="px-4 pb-8 pt-3">
            <button
              type="button"
              onClick={onLogout}
              className="flex h-[40px] w-full items-center justify-center rounded-full border-2 border-[#d9364f] !bg-transparent hover:!bg-[#d9364f] text-[16px] font-medium !text-[#d9364f] hover:!text-white transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d9364f] cursor-pointer"
              style={{ fontFamily: FONT_HEADING }}
            >
              <Text>Logout</Text>
            </button>
          </div>
        </div>
      </aside>
    </>
  );
}