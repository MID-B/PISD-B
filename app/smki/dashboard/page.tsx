"use client";

import React, { Suspense, useState, useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Text, LanguageSwitcher, useUiText, getUiText } from "@/components/language";
import ProfileContent from "@/components/profile/ProfileContent";
import LogActivity from "@/app/smki/log-activity";
import SmkiSidebar from "@/components/smki-sidebar";
import { supabase } from "@/lib/supabaseClient";
import { IT_DEPARTMENT_ID } from "@/lib/activity";
import { useNeonActivityEvents } from "@/lib/mid-data-source";
import { logoutWithActivity, trackActivity, trackActivityAndWait } from "@/query/activity";
import SmkiDashboardSkeleton from './skeleton';


const FONT_HEADING = "var(--font-poppins), 'Poppins', sans-serif";
const FONT_BODY = "var(--font-inter), 'Inter', sans-serif";

const DEPARTMENT_OPTIONS = [
  "Human Capital & Culture",
  "Information Technology",
  "Finance, Accounting & Tax",
  "Commercial & Customer Success",
];

const DEPARTMENT_UUID_MAP: Record<string, string> = {
  "Human Capital & Culture": "6e116b24-22fe-4b8f-be7e-2159b99022bd",
  "Information Technology": "8113ab6f-d5cc-4c94-bbf6-e08047931fab",
  "Finance, Accounting & Tax": "1653db5f-2b64-418f-b28b-68cb7b9dae8e",
  "Commercial & Customer Success": "97ac5d35-5da2-4f5d-9d36-78500f403cc7",
};

const UUID_DEPARTMENT_MAP: Record<string, string> = Object.fromEntries(
  Object.entries(DEPARTMENT_UUID_MAP).map(([k, v]) => [v, k])
);

const POSITION_UUID_MAP: Record<string, string> = {
  "Director": "4acac2d4-8441-4cd8-bcd3-cf3ce4ca0ee0",
  "HR Manager": "446c8f5a-e923-4668-924d-75e28002fa03",
  "Associate Officer": "7f6c629b-2300-4229-8c24-9df137c3cff2",
  "Information Technology": "265c9357-105c-437c-a244-6897122f17c1",
  "Accounting Associate": "8669bd7b-bad6-497e-8bbd-39039949224a",
  "Manager of Accounting": "8b14d133-0c6c-4867-a807-373cf462e5fe",
  "Cash Manager": "4b7c8e36-f133-4e2b-9b98-c1a1554d1545",
  "Tax Manager": "67a8e1ba-daa7-4230-9c82-8dfef7e8fd15",
  "Tax Associate": "44f4f4b2-edb9-46c8-933d-9c0dc0fd3646",
  "Cash Associate": "a8be934a-5d25-46cc-94c7-3be79e3ba035",
  "Sales Administration Associate": "ba43f1eb-7e99-4a85-8471-9d3e54e526b9",
  "Sales Executive": "bc015ef6-0515-4875-a15d-0f38dbf3d2c3",
  "Manager of Customer Success": "48e90a83-86bd-4bd9-8b34-0fe7da11cc18",
  "Field Agent": "2f1901c6-0617-45ba-852f-9556ed957f21",
  "Director of Finance, Accounting & Digital": "69530b28-b35f-4559-afe5-72c0dde0110d",
};

const UUID_POSITION_MAP: Record<string, string> = Object.fromEntries(
  Object.entries(POSITION_UUID_MAP).map(([name, uuid]) => [uuid, name])
);

const VALID_POSITION_DEPARTMENTS: Record<string, string> = {
  "HR Manager": "Human Capital & Culture",
  "Associate Officer": "Human Capital & Culture",
  "Information Technology": "Information Technology",
  "Accounting Associate": "Finance, Accounting & Tax",
  "Manager of Accounting": "Finance, Accounting & Tax",
  "Cash Manager": "Finance, Accounting & Tax",
  "Tax Manager": "Finance, Accounting & Tax",
  "Tax Associate": "Finance, Accounting & Tax",
  "Cash Associate": "Finance, Accounting & Tax",
  "Director of Finance, Accounting & Digital": "Finance, Accounting & Tax",
  "Sales Administration Associate": "Finance, Accounting & Tax",
  "Sales Executive": "Commercial & Customer Success",
  "Manager of Customer Success": "Commercial & Customer Success",
  "Field Agent": "Commercial & Customer Success",
};

const DIRECTOR_DEPARTMENTS = [
  "Human Capital & Culture",
  "Finance, Accounting & Tax",
  "Commercial & Customer Success",
];

const DEPARTMENT_CARD_CONFIG: Record<
  string,
  { shortCode: string; dotColor: string; badgeBg: string; badgeText: string }
> = {
  "Human Capital & Culture": {
    shortCode: "HRMS",
    dotColor: "#8057E8",
    badgeBg: "#F3E8FF",
    badgeText: "#6B21A8",
  },
  "Commercial & Customer Success": {
    shortCode: "CRM",
    dotColor: "#3B6FF5",
    badgeBg: "#DBEAFE",
    badgeText: "#1D4ED8",
  },
  "Finance, Accounting & Tax": {
    shortCode: "CCR",
    dotColor: "#18C7C0",
    badgeBg: "#CCFBF1",
    badgeText: "#0F766E",
  },
  "Information Technology": {
    shortCode: "IT",
    dotColor: "#7C3AED",
    badgeBg: "#EDE9FE",
    badgeText: "#6D28D9",
  },
};

function resolveDepartment(positionTitle: string, rawDept?: string | null): string {
  const trimmedPos = (positionTitle || "").trim();
  const matchedPos = Object.keys(VALID_POSITION_DEPARTMENTS).find(
    (k) => k.toLowerCase() === trimmedPos.toLowerCase()
  );
  if (matchedPos) return VALID_POSITION_DEPARTMENTS[matchedPos];

  if (rawDept) {
    if (UUID_DEPARTMENT_MAP[rawDept]) return UUID_DEPARTMENT_MAP[rawDept];
    const matchedDept = DEPARTMENT_OPTIONS.find(
      (d) => d.toLowerCase() === rawDept.trim().toLowerCase()
    );
    if (matchedDept) return matchedDept;
  }

  if (trimmedPos.toLowerCase() === "director") return DIRECTOR_DEPARTMENTS[0];
  return "Human Capital & Culture";
}

type AcceptedEmployee = {
  id: string;
  employeeCode: string;
  fullName: string;
  personalEmail: string;
  phoneNumber: string;
  positionTitle: string;
  department: string;
  employmentStatus: "Probation" | "Permanent";
};

type AccountHistoryItem = {
  id: string;
  employeeId: string;
  name: string;
  email: string;
  department: string;
  position: string;
  isActive: boolean;
  createdAt?: string;
};

function HamburgerIcon() {
  return (
    <svg viewBox="0 0 24 24"
      style={{ width: '20px', height: '20px', flexShrink: 0, fill: 'none', stroke: 'currentColor', strokeWidth: 2.3, strokeLinecap: 'round', strokeLinejoin: 'round' }}
    >
      <line x1="4" y1="6" x2="20" y2="6" />
      <line x1="4" y1="12" x2="20" y2="12" />
      <line x1="4" y1="18" x2="20" y2="18" />
    </svg>
  );
}

function SmkiPillLanguageSwitcher() {
  const [activeLang, setActiveLang] = useState<"EN" | "ID">("EN");
  const [wrapperEl, setWrapperEl] = useState<HTMLDivElement | null>(null);

  const detectLangFromElement = (el: HTMLElement): "EN" | "ID" | null => {
    const attrs = [
      el.textContent || "",
      el.getAttribute("aria-label") || "",
      el.getAttribute("title") || "",
      el.getAttribute("data-lang") || "",
      el.getAttribute("data-locale") || "",
      el.getAttribute("value") || "",
    ]
      .join(" ")
      .trim()
      .toUpperCase();

    if (!attrs) return null;
    if (
      attrs === "ID" ||
      attrs.includes("INDONESIA") ||
      /\bID\b/.test(attrs) ||
      /\bINDO\b/.test(attrs)
    ) {
      return "ID";
    }
    if (
      attrs === "EN" ||
      attrs.includes("ENGLISH") ||
      /\bEN\b/.test(attrs)
    ) {
      return "EN";
    }
    return null;
  };

  const syncLanguageFromDom = () => {
    if (!wrapperEl) return;

    const interactiveEls = Array.from(
      wrapperEl.querySelectorAll<HTMLElement>(
        'button, [role="button"], [aria-pressed], [data-active]'
      )
    );

    const activeCandidate = interactiveEls.find(
      (el) =>
        el.getAttribute("aria-pressed") === "true" ||
        el.getAttribute("aria-current") === "true" ||
        el.getAttribute("data-active") === "true" ||
        el.className.includes("active")
    );

    if (activeCandidate) {
      const detected = detectLangFromElement(activeCandidate);
      if (detected) {
        setActiveLang(detected);
        return;
      }
    }

    const text = (wrapperEl.textContent || "").trim().toUpperCase();
    if (text === "ID" || text.includes("INDONESIA")) {
      setActiveLang("ID");
    } else if (text === "EN" || text.includes("ENGLISH")) {
      setActiveLang("EN");
    }
  };

  useEffect(() => {
    const timer = window.setTimeout(syncLanguageFromDom, 0);
    if (!wrapperEl) return () => window.clearTimeout(timer);

    const observer = new MutationObserver(() => {
      syncLanguageFromDom();
    });

    observer.observe(wrapperEl, {
      attributes: true,
      childList: true,
      subtree: true,
      characterData: true,
    });

    return () => { window.clearTimeout(timer); observer.disconnect(); };
  }, [wrapperEl]);

  const triggerLanguage = (target: "EN" | "ID") => {
    setActiveLang(target);
    if (!wrapperEl) return;

    const candidates = Array.from(
      wrapperEl.querySelectorAll<HTMLElement>('button, [role="button"], a, span, div')
    );

    const matched = candidates.find((el) => detectLangFromElement(el) === target);
    if (matched) {
      const clickable =
        matched.closest<HTMLElement>('button, [role="button"], a') || matched;
      clickable.click();
      return;
    }

    const fallbackBtn = wrapperEl.querySelector<HTMLElement>('button, [role="button"]');
    if (fallbackBtn) {
      fallbackBtn.click();
    }
  };

  return (
    <div className="relative flex items-center">
      <div
        ref={setWrapperEl}
        aria-hidden="true"
        className="pointer-events-none fixed -left-[9999px] top-0 h-0 w-0 overflow-hidden opacity-0"
      >
        <LanguageSwitcher />
      </div>

      <div
        role="group"
        aria-label="Language switcher"
        className="inline-flex h-[32px] items-center rounded-full border border-slate-200/90 bg-slate-100 p-0.5 text-[11px] font-bold tracking-wide select-none shadow-2xs"
      >
        <button
          type="button"
          onClick={() => triggerLanguage("EN")}
          aria-pressed={activeLang === "EN"}
          className={`flex h-full items-center justify-center rounded-full px-2.5 transition-all cursor-pointer ${
            activeLang === "EN"
              ? "!bg-white !text-slate-900 shadow-2xs"
              : "!bg-transparent !text-slate-400 hover:!text-slate-600"
          }`}
        >
          EN
        </button>
        <button
          type="button"
          onClick={() => triggerLanguage("ID")}
          aria-pressed={activeLang === "ID"}
          className={`flex h-full items-center justify-center rounded-full px-2.5 transition-all cursor-pointer ${
            activeLang === "ID"
              ? "!bg-white !text-slate-900 shadow-2xs"
              : "!bg-transparent !text-slate-400 hover:!text-slate-600"
          }`}
        >
          ID
        </button>
      </div>
    </div>
  );
}

function SmkiDashboardInner() {
  const t = useUiText();
  const isId = t("All Status") !== "All Status";
  const tr = (en: string, id: string) => (isId ? id : en);
  const router = useRouter();
  const searchParams = useSearchParams();

  const [isLoading, setIsLoading] = useState(true);
  const [dashboardError, setDashboardError] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isSidebarOpen, setIsSidebarOpen] = useState(() =>
    typeof window !== "undefined" ? window.innerWidth >= 768 : true
  );
  const [currentUserFullName, setCurrentUserFullName] = useState("Loading...");
  const [successMessage, setSuccessMessage] = useState("");
  const [signingOut, setSigningOut] = useState(false);

  const [acceptedEmployees, setAcceptedEmployees] = useState<AcceptedEmployee[]>([]);
  const [historyAccounts, setHistoryAccounts] = useState<AccountHistoryItem[]>([]);
  const [historyDeptFilter, setHistoryDeptFilter] = useState("All");
  const [historySearch, setHistorySearch] = useState("");
  const [isDeptDropdownOpen, setIsDeptDropdownOpen] = useState(false);
  const deptDropdownRef = React.useRef<HTMLDivElement>(null);
  const historyBodyRef = React.useRef<HTMLDivElement>(null);
  const [maxVisibleRows, setMaxVisibleRows] = useState(4);
  const [showPassword, setShowPassword] = useState(false);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (deptDropdownRef.current && !deptDropdownRef.current.contains(event.target as Node)) {
        setIsDeptDropdownOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // Modal buat akun
  const [selectedCandidate, setSelectedCandidate] = useState<AcceptedEmployee | null>(null);
  const [accountEmail, setAccountEmail] = useState("");
  const [accountPassword, setAccountPassword] = useState("");
  const [formErrors, setFormErrors] = useState<{
    email?: string;
    password?: string;
    general?: string;
  }>({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  const tabParam = searchParams.get("tab");
  const subView =
    tabParam === "profile"
      ? "profile"
      : tabParam === "log-activity" || tabParam === "log-login"
      ? "log-activity"
      : "dashboard";
  const currentBreadcrumbLabel = subView === "profile"
    ? "Profil pengguna"
    : subView === "log-activity"
      ? "Log Activity"
      : "Dashboard";

  useEffect(() => {
    const el = historyBodyRef.current;
    if (!el) return;

    const calculateFitRows = () => {
      if (window.innerWidth < 640) {
        setMaxVisibleRows(5);
        return;
      }
      const containerHeight = el.clientHeight;
      const headerHeight = 36;
      const rowHeight = 37;
      const available = containerHeight - headerHeight;
      const fitCount = Math.max(1, Math.floor(available / rowHeight));
      setMaxVisibleRows(fitCount);
    };

    calculateFitRows();
    const observer = new ResizeObserver(calculateFitRows);
    observer.observe(el);
    window.addEventListener("resize", calculateFitRows);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", calculateFitRows);
    };
  }, [subView, isLoading]);

  const notify = (msg: string) => {
    setSuccessMessage(msg);
    setTimeout(() => setSuccessMessage(""), 5000);
  };

  const getAuthHeaders = async () => {
    const {
      data: { session },
    } = await supabase.auth.getSession();

    return {
      "Content-Type": "application/json",
      ...(session?.access_token ? { Authorization: `Bearer ${session.access_token}` } : {}),
    };
  };

  const fetchDashboardData = async () => {
    const headers = await getAuthHeaders();
    const res = await fetch("/api/smki/dashboard", {
      method: "GET",
      headers,
      cache: "no-store",
    });

    if (!res.ok) {
      throw new Error("Gagal memuat data dari Neon.");
    }

    const payload = await res.json();
    type RegisteredRow = { id: string; employee_id: string | null; full_name: string | null; email: string | null; departement_id: string | null; position_id: string | null; is_active: boolean | null; created_at: string };
    type CandidateRow = { application_id?: string; id?: string; employee_id?: string; employee_code?: string; full_name?: string; email?: string; phone_number?: string; phone?: string; position_title?: string; position?: string; department?: string; departement?: string; departement_id?: string; employment_status?: string };
    const regData: RegisteredRow[] = Array.isArray(payload.registered)
      ? payload.registered
      : [];
    const accData: CandidateRow[] = Array.isArray(payload.accepted)
      ? payload.accepted
      : [];

    const mappedHistory: AccountHistoryItem[] = regData.map((item) => ({
      id: item.id || item.employee_id || "",
      employeeId: item.employee_id || "EMP-000",
      name: item.full_name || "Karyawan",
      email: item.email || "",
      department: UUID_DEPARTMENT_MAP[item.departement_id || ""] || "Information Technology",
      position: UUID_POSITION_MAP[item.position_id || ""] || "Information Technology",
      isActive: item.is_active !== false,
      createdAt: item.created_at,
    }));

    setHistoryAccounts(mappedHistory);

    const registeredNames = new Set(mappedHistory.map((e) => e.name.trim().toLowerCase()));
    const registeredCodes = new Set(mappedHistory.map((e) => e.employeeId.trim().toLowerCase()));

    const mappedAccepted: AcceptedEmployee[] = accData
      .filter((item) => {
        const nameKey = (item.full_name || "").trim().toLowerCase();
        const codeKey = (item.employee_id || item.employee_code || "").trim().toLowerCase();
        if (codeKey && registeredCodes.has(codeKey)) return false;
        if (nameKey && registeredNames.has(nameKey)) return false;
        return true;
      })
      .map((item, idx: number) => {
        const rawPos = item.position_title || item.position || "Associate Officer";
        return {
          id: String(item.application_id ?? item.id ?? idx),
          employeeCode:
            item.employee_id ||
            item.employee_code ||
            `EMP-${new Date().getFullYear()}-${String(idx + 1).padStart(3, "0")}`,
          fullName: item.full_name || "Kandidat Baru",
          personalEmail: item.email || "-",
          phoneNumber: item.phone_number || item.phone || "-",
          positionTitle: rawPos,
          department: resolveDepartment(
            rawPos,
            item.department || item.departement || item.departement_id
          ),
          employmentStatus: item.employment_status === "Permanent" ? "Permanent" : "Probation",
        };
      });

    setAcceptedEmployees(mappedAccepted);
  };

  useEffect(() => {
    const checkAccess = async () => {
      const {
        data: { session },
      } = await supabase.auth.getSession();

      if (!session) {
        router.push("/login");
        return;
      }

      const { data: userData, error } = await supabase
        .from("b2_register")
        .select("position_id, departement_id, full_name, is_active")
        .eq("id", session.user.id)
        .maybeSingle();

      if (error || !userData || userData.is_active === false) {
        alert(getUiText("Akses ditolak. Halaman ini khusus untuk Tim IT / Security Admin."));
        router.push("/login");
        return;
      }

      const isITDept = userData.departement_id === IT_DEPARTMENT_ID;
      const isITPos = userData.position_id === "265c9357-105c-437c-a244-6897122f17c1";
      if (!isITDept && !isITPos) {
        router.replace("/landing-page");
        return;
      }

      if (userData.full_name) {
        setCurrentUserFullName(userData.full_name.trim().split(" ")[0]);
      }

      try {
        if (subView === "dashboard") await fetchDashboardData();
        setDashboardError(false);
      } catch {
        setDashboardError(true);
      } finally {
        setIsLoading(false);
      }
    };

    checkAccess();
  }, [router, subView]);

  useEffect(() => {
    const getLocalDateString = () => {
      const now = new Date();
      return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(
        now.getDate()
      ).padStart(2, "0")}`;
    };
    const initialDate = getLocalDateString();
    const interval = setInterval(async () => {
      if (getLocalDateString() !== initialDate) {
        clearInterval(interval);
        await logoutWithActivity("Sesi berakhir karena hari berganti.");
        router.push("/landing-page?reason=day_changed");
      }
    }, 5000);
    return () => clearInterval(interval);
  }, [router]);

  async function handleLogout() {
    if (signingOut) return;
    setSigningOut(true);

    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (session) {
        await fetch("/api/login-log/logout", {
          method: "POST",
          headers: { Authorization: `Bearer ${session.access_token}` },
          cache: "no-store",
          signal: AbortSignal.timeout(4000),
        }).catch(() => null);
      }
      await trackActivityAndWait("Register", "Kembali ke Landing Page dari dashboard SMKI.");
    } finally {
      router.push("/landing-page");
    }
  }

  const handleRefresh = async () => {
    setIsRefreshing(true);
    try {
      await fetchDashboardData();
      setDashboardError(false);
      notify("Data karyawan baru dari HRMS berhasil diperbarui.");
    } catch {
      setDashboardError(true);
    } finally {
      setIsRefreshing(false);
    }
  };

  const handleOpenBuatAkun = (cand: AcceptedEmployee) => {
    setSelectedCandidate(cand);
    const suggested = cand.fullName
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, "")
      .split(/\s+/)
      .slice(0, 2)
      .join(".");
    setAccountEmail(suggested ? `${suggested}@andima.co.id` : "");
    setAccountPassword("");
    setShowPassword(false);
    setFormErrors({});
  };

  const handleCreateAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCandidate || isSubmitting) return;

    const errors: { email?: string; password?: string; general?: string } = {};
    const trimmedEmail = accountEmail.trim().toLowerCase();
    const trimmedPass = accountPassword.trim();

    if (!trimmedEmail) {
      errors.email = tr("Company email is required.", "Email perusahaan wajib diisi.");
    } else if (!trimmedEmail.includes("@andima.co.id") || !/^[^\s@]+@andima\.co\.id$/.test(trimmedEmail)) {
      errors.email = tr("Email must use the @andima.co.id domain.", "Email harus menggunakan domain @andima.co.id.");
    } else if (trimmedEmail.length > 30) {
      errors.email = tr("Email address must not exceed 30 characters.", "Email maksimal 30 karakter.");
    }

    if (!trimmedPass) {
      errors.password = tr("Password is required.", "Password wajib diisi.");
    } else if (trimmedPass.length <= 8 || trimmedPass.length >= 15) {
      errors.password = tr(
        "Password must be more than 8 and less than 15 characters.",
        "Password harus lebih dari 8 karakter dan kurang dari 15 karakter."
      );
    } else {
      const passwordRegex = /^(?=.*[a-zA-Z])(?=.*\d)(?=.*[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]).+$/;
      if (!passwordRegex.test(trimmedPass)) {
        errors.password = tr(
          "Password must contain letters, numbers, and special characters.",
          "Password harus mengombinasikan huruf, angka, dan karakter spesial."
        );
      }
    }

    if (Object.keys(errors).length > 0) {
      setFormErrors(errors);
      return;
    }

    setIsSubmitting(true);
    setFormErrors({});

    try {
      const deptUuid =
        DEPARTMENT_UUID_MAP[selectedCandidate.department] ||
        DEPARTMENT_UUID_MAP["Human Capital & Culture"];
      const matchedPos = Object.keys(POSITION_UUID_MAP).find(
        (k) => k.toLowerCase() === selectedCandidate.positionTitle.trim().toLowerCase()
      );
      const posUuid = matchedPos
        ? POSITION_UUID_MAP[matchedPos]
        : POSITION_UUID_MAP["Associate Officer"];

      const newAccountId = crypto.randomUUID();

      const { error } = await supabase.from("b2_register").insert({
        id: newAccountId,
        employee_id: selectedCandidate.employeeCode,
        full_name: selectedCandidate.fullName.trim(),
        email: trimmedEmail,
        phone: selectedCandidate.phoneNumber.replace(/[^\d]/g, "") || selectedCandidate.phoneNumber,
        departement_id: deptUuid,
        position_id: posUuid,
        employment_status: selectedCandidate.employmentStatus,
        password: trimmedPass,
        is_active: true,
      });

      if (error) {
        setFormErrors({ general: "Failed to create account in database: " + error.message });
        setIsSubmitting(false);
        return;
      }

      if (useNeonActivityEvents) {
        const { data: { session } } = await supabase.auth.getSession();
        const synced = session
          ? await fetch("/api/smki/accounts/sync", {
              method: "POST",
              headers: { Authorization: `Bearer ${session.access_token}`, "Content-Type": "application/json" },
              body: JSON.stringify({ id: newAccountId }),
            }).then((response) => response.ok).catch(() => false)
          : false;
        if (!synced) {
          alert(getUiText("Data tersimpan di Supabase, tetapi belum tersalin ke database Aiven."));
        }
      }

      await trackActivity(
        "Create",
        `Creating new employee account ${selectedCandidate.fullName} (${trimmedEmail}).`
      );

      await fetchDashboardData();
      notify(`Account ${selectedCandidate.fullName} (${trimmedEmail}) has been successfully created.`);
      setSelectedCandidate(null);
    } catch {
      setFormErrors({ general: "A system error occurred while creating the account." });
    } finally {
      setIsSubmitting(false);
    }
  };

  if (isLoading && subView === "dashboard") {
    return <SmkiDashboardSkeleton />;
  }

  const deptColumns = [
    "Human Capital & Culture",
    "Finance, Accounting & Tax",
    "Commercial & Customer Success",
    ...(acceptedEmployees.some((e) => e.department === "Information Technology")
      ? ["Information Technology"]
      : []),
  ];

  const filteredHistory = historyAccounts.filter((item) => {
    const matchDept =
      historyDeptFilter === "All" ||
      item.department.toLowerCase() === historyDeptFilter.toLowerCase();
    const q = historySearch.trim().toLowerCase();
    const matchQuery =
      !q ||
      item.name.toLowerCase().includes(q) ||
      item.employeeId.toLowerCase().includes(q) ||
      item.email.toLowerCase().includes(q) ||
      item.position.toLowerCase().includes(q);
    return matchDept && matchQuery;
  });

  const compactHistory = filteredHistory.slice(0, maxVisibleRows);

  return (
    <main
        className="relative flex w-full h-dvh overflow-hidden bg-black m-0 p-0 box-border"
        style={{ fontFamily: FONT_BODY }}
      >
      <SmkiSidebar
        activeMenu={subView === "log-activity" ? "log-activity" : "dashboard"}
        isSidebarOpen={isSidebarOpen}
        setIsSidebarOpen={setIsSidebarOpen}
        onLogout={handleLogout}
      />

      <section className="flex-1 min-w-0 h-dvh bg-[#f8fafc] flex flex-col overflow-hidden">
        <header className="sticky top-0 z-30 flex min-h-[56px] w-full shrink-0 items-center justify-between gap-2 sm:gap-3 border-b border-slate-200 bg-white px-3 sm:px-6 py-2 text-slate-900 shadow-2xs box-border">
          {/* Left: Hamburger + ANDIMA SMKI + Divider + Breadcrumbs */}
          <div className="flex min-w-0 flex-1 items-center gap-2 sm:gap-3">
            <button
              type="button"
              onClick={() => setIsSidebarOpen((prev) => !prev)}
              aria-label={isSidebarOpen ? t("Tutup Sidebar") : t("Buka Sidebar")}
              title={isSidebarOpen ? t("Tutup Sidebar") : t("Buka Sidebar")}
              className="flex size-[36px] shrink-0 items-center justify-center rounded-[8px] !bg-[#1565d8] !text-white shadow-xs transition-colors hover:!bg-[#0f52b8] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1565d8]/40 cursor-pointer"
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

            {/* Mobile compact breadcrumb: current page only */}
            <span className="sm:hidden truncate text-[13px] font-semibold text-[#1565d8]">
              <Text dynamic>{currentBreadcrumbLabel}</Text>
            </span>

            {/* Desktop/Tablet full breadcrumb path */}
            <nav
              aria-label={t("Breadcrumb")}
              className="hidden sm:flex min-w-0 flex-wrap items-center text-[13px] font-medium leading-none"
            >
              <span className="truncate max-w-[160px] md:max-w-none text-slate-600">
                SMKI
              </span>
              <span className="text-slate-400 mx-1.5 text-xs select-none">/</span>
              <span className="truncate max-w-[160px] md:max-w-none text-slate-600">IT</span>
              <span className="text-slate-400 mx-1.5 text-xs select-none">/</span>
              <span className="truncate max-w-[160px] md:max-w-none font-semibold text-[#1565d8]">
                <Text dynamic>{currentBreadcrumbLabel}</Text>
              </span>
            </nav>
          </div>

          {/* Right: Language Switcher + Divider + User Profile */}
          <div className="flex shrink-0 items-center gap-2 sm:gap-3.5">
            <SmkiPillLanguageSwitcher />

            <div className="hidden sm:block h-5 w-px bg-slate-200" aria-hidden="true" />

            <button
              type="button"
              onClick={() => router.push('/smki/dashboard?tab=profile')}
              className="group flex items-center gap-2 sm:gap-2.5 rounded-lg px-2 py-1.5 text-left focus-visible:outline-2 focus-visible:outline-[#1565d8] cursor-pointer"
              aria-label="Buka profil pengguna"
            >
              <div
                style={{ fontFamily: FONT_HEADING }}
                className="flex size-[34px] shrink-0 items-center justify-center rounded-full bg-[#1565d8] text-[13px] font-bold text-white shadow-xs transition-colors group-hover:bg-[#0f52b8]"
              >
                IT
              </div>
              <div className="hidden sm:flex flex-col text-left leading-tight">
                <span
                  style={{ fontFamily: FONT_HEADING }}
                  className="max-w-[180px] truncate text-[13px] font-semibold text-slate-900 leading-tight transition-colors group-hover:text-[#1565d8]"
                  title={currentUserFullName}
                >
                  {currentUserFullName}
                </span>
                <span className="text-[11px] font-normal text-slate-400 transition-colors group-hover:text-slate-600">
                  <Text>Information Technology</Text>
                </span>
              </div>
            </button>
          </div>
        </header>

        {successMessage && (
          <div
            role="status"
            className="fixed right-3 sm:right-6 top-[68px] z-50 w-[calc(100vw-24px)] max-w-[380px] rounded-2xl border border-[#86efac] bg-[#ecfdf5] px-5 py-4 shadow-lg"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="text-[13px] font-extrabold uppercase tracking-wide text-[#064e3b]" style={{ fontFamily: FONT_HEADING }}>
                  <Text>Success</Text>
                </div>
                <p className="mt-1 mb-0 text-[13px] font-medium leading-snug text-[#047857]">
                  <Text dynamic>{successMessage}</Text>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSuccessMessage("")}
                className="text-xs font-bold text-[#047857] cursor-pointer"
              >
                ✕
              </button>
            </div>
          </div>
        )}

        {subView === "profile" && <ProfileContent />}
        {subView === "log-activity" && <LogActivity active={true} />}

        {subView === "dashboard" && (
          <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden box-border p-3 sm:p-4 flex flex-col gap-3 sm:gap-4 bg-[#f8fafc]">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div>
                <h1
                  style={{ fontFamily: FONT_HEADING }}
                  className="text-[clamp(1.05rem,0.85rem+0.7vh,1.4rem)] font-extrabold text-slate-900 m-0 tracking-tight leading-tight"
                >
                  <Text>Dashboard SMKI — Aktivasi Akun Karyawan</Text>
                </h1>
                <p className="text-xs sm:text-[13px] text-slate-500 mt-1 mb-0">
                  <Text>
                    Pilih karyawan baru pada masing-masing kartu departemen untuk melengkapi profil dan mengaktifkan akun.
                  </Text>
                </p>
              </div>

              <button
                type="button"
                onClick={handleRefresh}
                disabled={isRefreshing}
                style={{ fontFamily: FONT_HEADING }}
                className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold shadow-2xs transition-all cursor-pointer shrink-0 disabled:opacity-60"
              >
                <span className={isRefreshing ? "animate-spin" : ""}>↻</span>
                <span><Text>Tarik Data Baru HRMS</Text></span>
              </button>
            </div>

            {dashboardError && <p role="alert" className="text-red-700"><Text>Data belum dapat ditampilkan.</Text></p>}

            <div>
              <div className="flex items-center justify-between mb-2.5">
                <span
                  style={{ fontFamily: FONT_HEADING }}
                  className="text-[11px] font-bold uppercase tracking-wider text-slate-500"
                >
                  <Text>ANTREAN KARYAWAN BARU DARI HRMS</Text>
                </span>
                <span className="text-xs font-semibold text-slate-500">
                  <Text>Total:</Text>{" "}
                  <span className="font-bold text-slate-800">{acceptedEmployees.length}</span>{" "}
                  <Text>menunggu</Text>
                </span>
              </div>

              <div
                className={`grid grid-cols-1 sm:grid-cols-2 gap-3 ${
                  deptColumns.length >= 4 ? "lg:grid-cols-2 xl:grid-cols-4" : "lg:grid-cols-3"
                }`}
              >
                {deptColumns.map((deptName) => {
                  const deptCandidates = acceptedEmployees.filter((c) => c.department === deptName);
                  const visual = DEPARTMENT_CARD_CONFIG[deptName] || {
                    shortCode: "DEPT",
                    dotColor: "#8057E8",
                    badgeBg: "#F3E8FF",
                    badgeText: "#6B21A8",
                  };

                  return (
                    <div
                      key={deptName}
                      className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs flex flex-col overflow-hidden"
                    >
                      <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span
                            style={{ backgroundColor: visual.dotColor }}
                            className="w-2.5 h-2.5 rounded-full shrink-0"
                          />
                          <div className="min-w-0">
                            <div
                              style={{ fontFamily: FONT_HEADING }}
                              className="text-[13px] font-bold text-slate-900 truncate"
                            >
                              Departemen {visual.shortCode}
                            </div>
                            <div className="text-[11px] text-slate-500 truncate">
                              <Text dynamic>{deptName}</Text>
                            </div>
                          </div>
                        </div>

                        <span
                          style={{
                            backgroundColor: visual.badgeBg,
                            color: visual.badgeText,
                            fontFamily: FONT_HEADING,
                          }}
                          className="w-6 h-6 rounded-full flex items-center justify-center text-xs font-extrabold shrink-0"
                        >
                          {deptCandidates.length}
                        </span>
                      </div>

                      <div className="p-2.5 space-y-2 min-h-[72px] max-h-[clamp(96px,18vh,240px)] overflow-y-auto flex-1">
                        {deptCandidates.length > 0 ? (
                          deptCandidates.map((cand) => (
                            <div
                              key={cand.id}
                              className="rounded-xl border border-slate-200/90 bg-white p-2.5 hover:border-blue-300 transition-colors"
                            >
                              <div className="flex items-center justify-between gap-2 mb-1">
                                <span
                                  style={{ fontFamily: FONT_HEADING }}
                                  className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 text-[9.5px] font-bold tracking-wide"
                                >
                                  {cand.employeeCode}
                                </span>
                                <span
                                  style={{
                                    backgroundColor: visual.badgeBg,
                                    color: visual.badgeText,
                                    fontFamily: FONT_HEADING,
                                  }}
                                  className="px-1.5 py-0.5 rounded text-[9.5px] font-bold uppercase"
                                >
                                  {visual.shortCode}
                                </span>
                              </div>

                              <div
                                style={{ fontFamily: FONT_HEADING }}
                                className="text-[12.5px] font-bold text-slate-900 leading-tight truncate"
                              >
                                {cand.fullName}
                              </div>
                              <div className="text-[10.5px] text-slate-500 mt-0.5 truncate">
                                <Text dynamic>{cand.positionTitle}</Text>
                              </div>

                              <div className="mt-2 pt-1.5 border-t border-slate-100 flex items-center justify-between gap-2">
                                <span className="text-[10.5px] text-slate-600 font-medium truncate">
                                  {cand.phoneNumber}
                                </span>

                                <button
                                  type="button"
                                  onClick={() => handleOpenBuatAkun(cand)}
                                  style={{ fontFamily: FONT_HEADING }}
                                  className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-[#155DFC] hover:bg-[#0f48c7] active:scale-95 text-white text-[10.5px] font-bold transition-all cursor-pointer shrink-0"
                                >
                                  <span>+</span>
                                  <span>{tr("Create Account", "Buat Akun")}</span>
                                </button>
                              </div>
                            </div>
                          ))
                        ) : (
                          <div className="py-5 text-center text-xs text-slate-400">
                            <Text>Tidak ada antrean karyawan baru di departemen ini.</Text>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* RINGKASAN RIWAYAT PEMBUATAN AKUN (COMPACT HELICOPTER VIEW) */}
            <div className="shrink-0 sm:shrink sm:flex-1 min-h-[300px] sm:min-h-[160px] bg-white rounded-2xl border border-slate-200/90 shadow-2xs overflow-hidden flex flex-col">
              <div className="px-4 py-3 border-b border-slate-200/80 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2.5">
                <div className="flex items-center gap-2.5 flex-wrap">
                  <h2
                    style={{ fontFamily: FONT_HEADING }}
                    className="text-sm sm:text-base font-extrabold text-slate-900 m-0"
                  >
                    <Text>Riwayat Pembuatan Akun</Text>
                  </h2>
                  <span
                    style={{ fontFamily: FONT_HEADING }}
                    className="px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-700 text-[11px] font-bold"
                  >
                    {historySearch || historyDeptFilter !== "All"
                      ? `${filteredHistory.length} Hasil`
                      : `${historyAccounts.length} Total Akun`}
                  </span>
                </div>

                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                  <div ref={deptDropdownRef} className="relative w-full sm:w-auto">
                    <button
                      type="button"
                      onClick={() => setIsDeptDropdownOpen((prev) => !prev)}
                      style={{ fontFamily: FONT_BODY }}
                      className="h-8 w-full sm:min-w-[215px] px-3 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-[11.5px] font-medium text-slate-700 flex items-center justify-between gap-2 outline-none transition-colors cursor-pointer"
                    >
                      <span className="truncate">
                        {historyDeptFilter === "All" ? (
                          <Text>Semua Departemen</Text>
                        ) : (
                          <Text dynamic>{historyDeptFilter}</Text>
                        )}
                      </span>
                      <svg
                        className={`w-3.5 h-3.5 text-slate-500 shrink-0 transition-transform duration-150 ${
                          isDeptDropdownOpen ? "rotate-180" : ""
                        }`}
                        fill="none"
                        viewBox="0 0 24 24"
                        stroke="currentColor"
                        strokeWidth={2}
                      >
                        <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
                      </svg>
                    </button>

                    {isDeptDropdownOpen && (
                      <div className="absolute right-0 left-0 sm:left-auto sm:w-[235px] mt-1 z-40 rounded-xl border border-slate-200 bg-white py-1 shadow-md">
                        {["All", ...DEPARTMENT_OPTIONS].map((dept) => {
                          const isSelected = historyDeptFilter === dept;
                          return (
                            <button
                              key={dept}
                              type="button"
                              onClick={() => {
                                setHistoryDeptFilter(dept);
                                setIsDeptDropdownOpen(false);
                              }}
                              style={{ fontFamily: FONT_BODY }}
                              className={`w-full px-3 py-1.5 text-left text-[11.5px] block truncate transition-colors cursor-pointer border-0 ${
                                isSelected
                                  ? "bg-slate-100 text-slate-900 font-semibold"
                                  : "bg-white text-slate-700 font-normal hover:bg-slate-50"
                              }`}
                            >
                              {dept === "All" ? (
                                <Text>Semua Departemen</Text>
                              ) : (
                                <Text dynamic>{dept}</Text>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  <input
                    type="text"
                    value={historySearch}
                    onChange={(e) => setHistorySearch(e.target.value)}
                    placeholder={tr("Search by Name, ID, or Email", "Cari berdasarkan Nama, ID, atau Email")}
                    className="h-8 w-full sm:w-auto px-3 rounded-xl border border-slate-200 bg-white text-[11.5px] text-slate-700 placeholder-slate-400 outline-none focus:border-blue-400 sm:min-w-[190px]"
                  />
                </div>
              </div>

              <div
                ref={historyBodyRef}
                className="flex-1 min-h-0 w-full max-w-full overflow-x-auto overflow-y-hidden bg-[#FFFFFF]"
              >
                <table
                  className="w-full min-w-[760px] table-fixed border-collapse text-left bg-[#FFFFFF]"
                  style={{ backgroundColor: "#FFFFFF" }}
                >
                  <thead className="bg-[#FFFFFF]" style={{ backgroundColor: "#FFFFFF" }}>
                    <tr
                      style={{ fontFamily: FONT_HEADING, backgroundColor: "#FFFFFF" }}
                      className="bg-[#FFFFFF] border-b border-slate-200 text-[10px] font-bold uppercase tracking-wider text-slate-500"
                    >
                      <th className="sticky top-0 py-2 px-3.5 w-[135px] bg-[#FFFFFF]" style={{ backgroundColor: "#FFFFFF" }}>
                        <Text>ID KARYAWAN</Text>
                      </th>
                      <th className="sticky top-0 py-2 px-3.5 w-[180px] bg-[#FFFFFF]" style={{ backgroundColor: "#FFFFFF" }}>
                        <Text>NAMA LENGKAP</Text>
                      </th>
                      <th className="sticky top-0 py-2 px-3.5 w-[115px] bg-[#FFFFFF]" style={{ backgroundColor: "#FFFFFF" }}>
                        <Text>DEPARTEMEN</Text>
                      </th>
                      <th className="sticky top-0 py-2 px-3.5 w-[185px] bg-[#FFFFFF]" style={{ backgroundColor: "#FFFFFF" }}>
                        <Text>POSITION</Text>
                      </th>
                      <th className="sticky top-0 py-2 px-3.5 w-[195px] bg-[#FFFFFF]" style={{ backgroundColor: "#FFFFFF" }}>
                        <Text>EMAIL</Text>
                      </th>
                      <th className="sticky top-0 py-2 px-3.5 w-[90px] bg-[#FFFFFF]" style={{ backgroundColor: "#FFFFFF" }}>
                        <Text>STATUS</Text>
                      </th>
                      <th className="sticky top-0 py-2 px-3.5 w-[135px] bg-[#FFFFFF]" style={{ backgroundColor: "#FFFFFF" }}>
                        <Text>DIBUAT</Text>
                      </th>
                    </tr>
                  </thead>
                  <tbody
                    className="divide-y divide-slate-100 text-[11.5px] bg-[#FFFFFF]"
                    style={{ backgroundColor: "#FFFFFF" }}
                  >
                    {compactHistory.length > 0 ? (
                      compactHistory.map((emp) => {
                        const visual = DEPARTMENT_CARD_CONFIG[emp.department] || {
                          shortCode: "DEPT",
                          dotColor: "#8057E8",
                          badgeBg: "#F3E8FF",
                          badgeText: "#6B21A8",
                        };
                        const formattedDate = emp.createdAt
                          ? new Date(emp.createdAt).toLocaleString("id-ID", {
                              day: "2-digit",
                              month: "short",
                              year: "numeric",
                              hour: "2-digit",
                              minute: "2-digit",
                            })
                          : "-";

                        return (
                          <tr
                            key={emp.id}
                            className="bg-[#FFFFFF]"
                            style={{ backgroundColor: "#FFFFFF" }}
                          >
                            <td className="py-[clamp(5px,0.9vh,8px)] px-3.5 font-medium text-slate-700 whitespace-nowrap truncate bg-[#FFFFFF]">
                              {emp.employeeId}
                            </td>
                            <td className="py-2 px-3.5 font-semibold text-slate-900 truncate bg-[#FFFFFF]">
                              {emp.name}
                            </td>
                            <td className="py-2 px-3.5 bg-[#FFFFFF]">
                              <span
                                style={{
                                  backgroundColor: visual.badgeBg,
                                  color: visual.badgeText,
                                  fontFamily: FONT_HEADING,
                                }}
                                className="px-2 py-0.5 rounded-md text-[10px] font-bold inline-block"
                              >
                                {visual.shortCode}
                              </span>
                            </td>
                            <td className="py-2 px-3.5 text-slate-600 font-medium truncate bg-[#FFFFFF]">
                              <Text dynamic>{emp.position}</Text>
                            </td>
                            <td className="py-2 px-3.5 text-slate-700 font-medium truncate bg-[#FFFFFF]">
                              {emp.email}
                            </td>
                            <td className="py-2 px-3.5 bg-[#FFFFFF]">
                              <span
                                className={`px-2 py-0.5 rounded-md text-[10.5px] font-semibold inline-block ${
                                  emp.isActive
                                    ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                                    : "bg-slate-100 text-slate-600 border border-slate-200"
                                }`}
                              >
                                <Text>{emp.isActive ? "Aktif" : "Nonaktif"}</Text>
                              </span>
                            </td>
                            <td className="py-2 px-3.5 text-slate-600 whitespace-nowrap truncate bg-[#FFFFFF]">
                              {formattedDate}
                            </td>
                          </tr>
                        );
                      })
                    ) : (
                      <tr className="bg-[#FFFFFF]" style={{ backgroundColor: "#FFFFFF" }}>
                        <td colSpan={7} className="py-5 text-center text-slate-400 text-xs bg-[#FFFFFF]">
                          <Text>Belum ada riwayat pembuatan akun yang sesuai filter.</Text>
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* MODAL POPUP BUAT AKUN */}
      {selectedCandidate && (
        <div className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-hidden">
          <div className="w-full max-w-[520px] max-h-[94dvh] overflow-y-auto bg-white rounded-2xl p-4 sm:p-5 shadow-2xl">
            <div className="flex items-start justify-between gap-3 pb-3 mb-3.5 border-b border-slate-100">
              <div>
                <span
                  style={{ fontFamily: FONT_HEADING }}
                  className="inline-block px-2.5 py-0.5 rounded-md bg-blue-50 text-blue-700 text-[11px] font-bold mb-1"
                >
                  {selectedCandidate.employeeCode}
                </span>
                <h3
                  style={{ fontFamily: FONT_HEADING }}
                  className="text-lg font-extrabold text-slate-900 m-0"
                >
                  <Text>{tr("Activate & Create Employee Account", "Aktivasi & Buat Akun Karyawan")}</Text>
                </h3>
                <p className="text-xs text-slate-500 mt-0.5 mb-0">
                  <Text>
                    {tr(
                      "Personal data is read-only. Fill in email (@andima.co.id) and password (8-15 characters).",
                      "Data pribadi read-only. Isi email (@andima.co.id) & password (8-15 karakter)."
                    )}
                  </Text>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedCandidate(null)}
                className="text-slate-400 hover:text-slate-600 text-lg font-bold cursor-pointer bg-transparent border-0"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleCreateAccount} className="space-y-3">
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 space-y-2.5">
                <div
                  style={{ fontFamily: FONT_HEADING }}
                  className="text-[10.5px] font-bold uppercase tracking-wider text-slate-400"
                >
                  <Text>{tr("Employee Personal Data", "Data Pribadi Karyawan")}</Text>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 uppercase mb-1">
                    <Text>{tr("Full Name", "Nama Lengkap")}</Text>
                  </label>
                  <input
                    type="text"
                    value={selectedCandidate.fullName}
                    readOnly
                    disabled
                    className="w-full px-3 py-1.5 rounded-lg border border-slate-200 bg-slate-100 text-slate-700 text-[13px] font-medium cursor-not-allowed"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-500 uppercase mb-1">
                      <Text>{tr("Email", "Email")}</Text>
                    </label>
                    <input
                      type="text"
                      value={selectedCandidate.personalEmail}
                      readOnly
                      disabled
                      className="w-full px-3 py-1.5 rounded-lg border border-slate-200 bg-slate-100 text-slate-700 text-[13px] font-medium cursor-not-allowed"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-500 uppercase mb-1">
                      <Text>{tr("Phone Number", "Nomor Telepon")}</Text>
                    </label>
                    <input
                      type="text"
                      value={selectedCandidate.phoneNumber}
                      readOnly
                      disabled
                      className="w-full px-3 py-1.5 rounded-lg border border-slate-200 bg-slate-100 text-slate-700 text-[13px] font-medium cursor-not-allowed"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-500 uppercase mb-1">
                      <Text>{tr("Position Title", "Jabatan")}</Text>
                    </label>
                    <input
                      type="text"
                      value={selectedCandidate.positionTitle}
                      readOnly
                      disabled
                      className="w-full px-3 py-1.5 rounded-lg border border-slate-200 bg-slate-100 text-slate-700 text-[13px] font-medium cursor-not-allowed"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-500 uppercase mb-1">
                      <Text>{tr("Department", "Departemen")}</Text>
                    </label>
                    <input
                      type="text"
                      value={selectedCandidate.department}
                      readOnly
                      disabled
                      className="w-full px-3 py-1.5 rounded-lg border border-slate-200 bg-slate-100 text-slate-700 text-[13px] font-medium cursor-not-allowed"
                    />
                  </div>
                </div>
              </div>

              <div className="space-y-2.5">
                <div>
                  <label
                    style={{ fontFamily: FONT_HEADING }}
                    className="block text-[11px] font-bold text-slate-700 uppercase mb-1"
                  >
                    <Text>{tr("Company Email", "Email Perusahaan")}</Text> (@andima.co.id)
                  </label>
                  <input
                    type="text"
                    placeholder="employee.name@andima.co.id"
                    value={accountEmail}
                    onChange={(e) => {
                      setAccountEmail(e.target.value);
                      if (formErrors.email) setFormErrors((prev) => ({ ...prev, email: undefined }));
                    }}
                    className={`w-full px-3 py-2 rounded-lg border text-[13px] outline-none ${
                      formErrors.email ? "border-red-500 bg-red-50/30" : "border-slate-300 focus:border-blue-500"
                    }`}
                  />
                  {formErrors.email && (
                    <span className="text-red-500 text-[11px] font-semibold mt-1 block">
                      <Text dynamic>{formErrors.email}</Text>
                    </span>
                  )}
                </div>

                <div>
                  <label
                    style={{ fontFamily: FONT_HEADING }}
                    className="block text-[11px] font-bold text-slate-700 uppercase mb-1"
                  >
                    <Text>{tr("Password", "Kata Sandi")}</Text>
                  </label>
                  <div className="relative">
                    <input
                      type={showPassword ? "text" : "password"}
                      placeholder={tr("8-15 characters (letters, numbers, symbols)", "8-15 karakter (huruf, angka, simbol)")}
                      value={accountPassword}
                      onChange={(e) => {
                        setAccountPassword(e.target.value);
                        if (formErrors.password) setFormErrors((prev) => ({ ...prev, password: undefined }));
                      }}
                      className={`w-full pr-10 px-3 py-2 rounded-lg border text-[13px] outline-none ${
                        formErrors.password ? "border-red-500 bg-red-50/30" : "border-slate-300 focus:border-blue-500"
                      }`}
                    />
                    <button
                      type="button"
                      onPointerDown={(e) => {
                        e.preventDefault();
                        setShowPassword(true);
                      }}
                      onPointerUp={() => setShowPassword(false)}
                      onPointerLeave={() => setShowPassword(false)}
                      onPointerCancel={() => setShowPassword(false)}
                      onBlur={() => setShowPassword(false)}
                      aria-label={tr("Hold to show password", "Tahan untuk melihat kata sandi")}
                      title={tr("Hold to show password", "Tahan untuk melihat kata sandi")}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-1 rounded-md cursor-pointer bg-transparent border-0 flex items-center justify-center select-none touch-none"
                    >
                      <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          d="M17.94 17.94A10.07 10.07 0 0112 20c-7 0-11-8-11-8a18.45 18.45 0 015.06-5.94M9.9 4.24A9.12 9.12 0 0112 4c7 0 11 8 11 8a18.5 18.5 0 01-2.16 3.19m-6.72-1.07a3 3 0 11-4.24-4.24"
                        />
                        <line x1="1" y1="1" x2="23" y2="23" strokeLinecap="round" strokeLinejoin="round" />
                      </svg>
                    </button>
                  </div>
                  {formErrors.password ? (
                    <span className="text-red-500 text-[11px] font-semibold mt-1 block">
                      <Text dynamic>{formErrors.password}</Text>
                    </span>
                  ) : (
                    <span className="text-slate-400 text-[11px] mt-1 block">
                      <Text>
                        {tr(
                          "Must be between 8 and 15 characters, containing letters, numbers, and symbols.",
                          "8–15 karakter (kombinasi huruf, angka, dan simbol)."
                        )}
                      </Text>
                    </span>
                  )}
                </div>
              </div>

              {formErrors.general && (
                <div className="p-2.5 rounded-xl border border-red-300 bg-red-50 text-red-600 text-xs font-semibold">
                  <Text dynamic>{formErrors.general}</Text>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => setSelectedCandidate(null)}
                  style={{ fontFamily: FONT_HEADING }}
                  className="py-2 px-4 rounded-xl bg-slate-800 hover:bg-slate-900 text-white text-sm font-semibold cursor-pointer"
                >
                  <Text>{tr("Cancel", "Batal")}</Text>
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  style={{ fontFamily: FONT_HEADING }}
                  className="py-2 px-4 rounded-xl bg-[#155DFC] hover:bg-[#0f48c7] text-white text-sm font-semibold cursor-pointer disabled:opacity-60"
                >
                  {isSubmitting ? <Text>{tr("Saving...", "Menyimpan...")}</Text> : <Text>{tr("Activate Account", "Aktifkan Akun")}</Text>}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </main>
  );
}

export default function SmkiDashboardPage() {
  return (
    <Suspense fallback={<SmkiDashboardSkeleton />}>
      <SmkiDashboardInner />
    </Suspense>
  );
}
