"use client";

import { Text, LanguageInput, useUiText, getUiText } from '@/components/language';
import { LanguageSwitcher } from '@/components/language';
import ProfileContent from '@/components/profile/ProfileContent';
import React, { Suspense, useState, useEffect, useRef } from "react";
import LogActivity from '@/app/smki/log-activity';
import HistoryPagination from '@/components/history-pagination';
import { useRouter, useSearchParams } from "next/navigation";
import { supabase } from "@/lib/supabaseClient";
import { getLoginDestination } from "@/lib/loginDestination";
import { IT_DEPARTMENT_ID } from '@/lib/activity';
import { logoutWithActivity, trackActivity, trackActivityAndWait, } 
from '@/query/activity';

/* FONT HELPERS */
const FONT_HEADING = "'Poppins', sans-serif";
const FONT_BODY = "'Inter', sans-serif";

/* MASTER DATA OPTIONS */
const DEPARTMENT_OPTIONS = [
  "Human Capital & Culture",
  "Information Technology",
  "Finance, Accounting & Tax",
  "Commercial & Customer Success",
];

const POSITION_OPTIONS = [
  "Director",
  "HR Manager",
  "Associate Officer",
  "Information Technology",
  "Accounting Associate",
  "Manager of Accounting",
  "Cash Manager",
  "Tax Manager",
  "Tax Associate",
  "Cash Associate",
  "Billing",
  "Sales Administration Associate",
  "Sales Executive",
  "Manager of Customer Success",
  "Field Agent",
];

/* PEMETAAN NAMA DEPARTEMEN KE UUID SUPABASE */
const DEPARTMENT_UUID_MAP: Record<string, string> = {
  "Human Capital & Culture": "6e116b24-22fe-4b8f-be7e-2159b99022bd",
  "Information Technology": "8113ab6f-d5cc-4c94-bbf6-e08047931fab",
  "Finance, Accounting & Tax": "1653db5f-2b64-418f-b28b-68cb7b9dae8e",
  "Commercial & Customer Success": "97ac5d35-5da2-4f5d-9d36-78500f403cc7",
};

/* PEMETAAN UUID DEPARTEMEN KE NAMA TAMPILAN */
const UUID_DEPARTMENT_MAP: Record<string, string> = {
  "6e116b24-22fe-4b8f-be7e-2159b99022bd": "Human Capital & Culture",
  "8113ab6f-d5cc-4c94-bbf6-e08047931fab": "Information Technology",
  "1653db5f-2b64-418f-b28b-68cb7b9dae8e": "Finance, Accounting & Tax",
  "97ac5d35-5da2-4f5d-9d36-78500f403cc7": "Commercial & Customer Success",
};

/* PEMETAAN NAMA JABATAN KE UUID SUPABASE */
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
  "Billing": "7539f5e1-5729-423e-bd87-e15a51fae54c",
  "Sales Administration Associate": "ba43f1eb-7e99-4a85-8471-9d3e54e526b9",
  "Sales Executive": "bc015ef6-0515-4875-a15d-0f38dbf3d2c3",
  "Manager of Customer Success": "48e90a83-86bd-4bd9-8b34-0fe7da11cc18",
  "Field Agent": "2f1901c6-0617-45ba-852f-9556ed957f21",
};

/* PEMETAAN UUID JABATAN KE NAMA TAMPILAN */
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
  "Billing": "Finance, Accounting & Tax",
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

const PER_PAGE_OPTIONS = [10, 20, 50, 100, 150] as const;

function isValidPositionForDepartment(position: string, department: string): boolean {
  if (!department || department === "All") return true;
  if (position === "Director") {
    return DIRECTOR_DEPARTMENTS.includes(department);
  }
  return VALID_POSITION_DEPARTMENTS[position] === department;
}

/* HELPER PAGINATION: < 1 2 ... halaman terakhir > */
function getPaginationRange(currentPage: number, totalPages: number): (number | "...")[] {
  if (totalPages <= 3) {
    return Array.from({ length: totalPages }, (_, i) => i + 1);
  }

  if (currentPage <= 2) {
    return [1, 2, "...", totalPages];
  }

  if (currentPage >= totalPages - 1) {
    return [1, "...", totalPages - 1, totalPages];
  }

  return [1, "...", currentPage, "...", totalPages];
}

/* TYPES */
type Employee = {
  id: string;
  employeeId: string;
  initial: string;
  name: string;
  email: string;
  phone: string;
  department: string;
  position: string;
  employmentStatus: "Probation" | "Permanent";
  isActive: boolean;
};

/* SVG ICONS */
function AccountIcon() {
  return (
    <svg viewBox="0 0 24 24" style={{ width: "20px", height: "20px", flexShrink: 0, fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round" }}>
      <rect x="3" y="3" width="18" height="18" rx="2" />
      <circle cx="12" cy="9" r="3" />
      <path d="M7 19c.7-3 2.4-4.5 5-4.5s4.3 1.5 5 4.5" />
    </svg>
  );
}

function ActivityIcon() {
  return (
    <svg viewBox="0 0 24 24" style={{ width: "20px", height: "20px", flexShrink: 0, fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round" }}>
      <circle cx="7" cy="8" r="3" />
      <circle cx="17" cy="8" r="3" />
      <path d="M2.5 19c.5-3 2-4.5 4.5-4.5S11 16 11.5 19" />
      <path d="M12.5 19c.5-3 2-4.5 4.5-4.5s4 1.5 4.5 4.5" />
    </svg>
  );
}

function EditIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" style={{ width: "18px", height: "18px", display: "block", color: "#475569", fill: "currentColor" }}>
      <path d="M4.5 16.9V20h3.1L18.7 8.9l-3.1-3.1L4.5 16.9Z" fill="currentColor" />
      <path d="M14.5 7.7l3.1 3.1" fill="none" stroke="currentColor" strokeWidth="1.5" />
    </svg>
  );
}

function DisableIcon({ active }: { active: boolean }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true"
      style={{
        width: "18px", height: "18px", display: "block", color: active ? "#64748b" : "#ef4444",
        fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round"
      }}
    >
      <circle cx="12" cy="12" r="10" />
      <path d="m4.9 4.9 14.2 14.2" />
    </svg>
  );
}

function DeleteIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" style={{ width: "18px", height: "18px", display: "block", color: "#ef4444", fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round" }}>
      <polyline points="3 6 5 6 21 6" />
      <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
      <line x1="10" y1="11" x2="10" y2="17" />
      <line x1="14" y1="11" x2="14" y2="17" />
    </svg>
  );
}

function ChevronDownIcon({ isOpen }: { isOpen?: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      style={{
        width: "14px",
        height: "14px",
        fill: "none",
        stroke: "currentColor",
        strokeWidth: 2,
        strokeLinecap: "round",
        strokeLinejoin: "round",
        transform: isOpen ? "rotate(180deg)" : "rotate(0deg)",
        transition: "transform 0.2s ease"
      }}
    >
      <path d="M6 9l6 6 6-6" />
    </svg>
  );
}

function HamburgerIcon() {
  return (
    <svg viewBox="0 0 24 24"
      style={{width: '20px', height: '20px', flexShrink: 0, fill: 'none', stroke: 'currentColor', strokeWidth: 2.3, strokeLinecap: 'round', strokeLinejoin: 'round',
      }}
    >
      <line x1="4" y1="6" x2="20" y2="6" />
      <line x1="4" y1="12" x2="20" y2="12" />
      <line x1="4" y1="18" x2="20" y2="18" />
    </svg>
  );
}

function GridIcon() {
  return (
    <svg viewBox="0 0 24 24"
      style={{width: '18px', height: '18px', flexShrink: 0, fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round',
      }}
    >
      <rect x="3" y="3" width="7" height="7" rx="1.5" />
      <rect x="14" y="3" width="7" height="7" rx="1.5" />
      <rect x="3" y="14" width="7" height="7" rx="1.5" />
      <rect x="14" y="14" width="7" height="7" rx="1.5" />
    </svg>
  );
}   

/* SMKI PAGE MAIN COMPONENT */
function SmkiDashboard() {
  const t = useUiText();
  const router = useRouter();
  const searchParams = useSearchParams();
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [selectedDepartment, setSelectedDepartment] = useState<string>("All");
  const [selectedPosition, setSelectedPosition] = useState<string>("All");
  const [selectedStatus, setSelectedStatus] = useState<string>("All");
  const [isFilterOpen, setIsFilterOpen] = useState<boolean>(false);
  const [openFilterDropdown, setOpenFilterDropdown] = useState<"department" | "position" | "status" | null>(null);
  const filterDropdownsRef = useRef<HTMLDivElement>(null);
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [requestedPageNum, setCurrentPageNum] = useState<number>(1);
  const [itemsPerPage, setItemsPerPage] = useState<number | "all">(10);
  const [isPerPageOpen, setIsPerPageOpen] = useState<boolean>(false);
  const perPageDropdownRef = useRef<HTMLDivElement>(null);
  const [signingOut, setSigningOut] = useState(false);
  const [logoutError, setLogoutError] = useState('');

  const [isSmkiOpen, setIsSmkiOpen] = useState<boolean>(true);
  const [isSidebarOpen, setIsSidebarOpen] = useState<boolean>(false);
  const requestedTab = searchParams.get("tab");
  const activeTab = requestedTab === "profile" ? "profile" : requestedTab === "log-activity" || requestedTab === "log-login"
    ? "log-activity" : "account-maintains";
  const [currentUserFullName, setCurrentUserFullName] = useState<string>("Loading...");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  // State untuk Notifikasi / Pesan Sukses
  const [successMessage, setSuccessMessage] = useState<string>("");

  // State untuk Modal Edit
  const [editingEmployee, setEditingEmployee] = useState<Employee | null>(null);
  const [openEditDropdown, setOpenEditDropdown] = useState<"employmentStatus" | "department" | "position" | null>(null);
  const editDropdownsRef = useRef<HTMLDivElement>(null);
  const [editForm, setEditForm] = useState<{
    name: string;
    email: string;
    phone: string;
    department: string;
    position: string;
    employmentStatus: "Probation" | "Permanent";
    newPassword?: string;
  }>({
    name: "",
    email: "",
    phone: "",
    department: DEPARTMENT_OPTIONS[0],
    position: POSITION_OPTIONS[0],
    employmentStatus: "Permanent",
    newPassword: "",
  });

  // State untuk Modal Konfirmasi Status & Delete
  const [statusConfirmEmployee, setStatusConfirmEmployee] = useState<Employee | null>(null);
  const [deleteConfirmEmployee, setDeleteConfirmEmployee] = useState<Employee | null>(null);
  const [errorMessage, setErrorMessage] = useState<string>("");

  /* Buka sidebar otomatis di layar desktop (≥ 768px), dan tetap tertutup di HP (< 768px) */
  useEffect(() => {
    if (typeof window !== "undefined" && window.innerWidth >= 768) {
      setIsSidebarOpen(true);
    }
  }, []);

  /* Tutup dropdown per halaman saat klik di luar area */
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      const target = event.target as Node;
      if (perPageDropdownRef.current && !perPageDropdownRef.current.contains(target)) {
        setIsPerPageOpen(false);
      }
      if (filterDropdownsRef.current && !filterDropdownsRef.current.contains(target)) {
        setOpenFilterDropdown(null);
      }
      if (editDropdownsRef.current && !editDropdownsRef.current.contains(target)) {
        setOpenEditDropdown(null);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  /* 1. FETCH DATA KARYAWAN DARI TABEL SUPABASE b2_register */
  const fetchEmployeesFromSupabase = async () => {
    try {
      const { data, error } = await supabase
        .from("b2_register")
        .select("id, employee_id, full_name, email, phone, departement_id, position_id, employment_status, is_active")
        .order("created_at", { ascending: false });

      if (error) {
        console.error("Gagal mengambil data karyawan:", error.message);
        return;
      }

      if (data) {
        const mappedData: Employee[] = data.map((item: any) => {
          const name = item.full_name || "Karyawan";
          const firstChar = name.trim().charAt(0).toUpperCase();

          return {
            id: item.id || item.employee_id,
            employeeId: item.employee_id || "EMP-000",
            initial: firstChar || "A",
            name: item.full_name || "Karyawan",
            email: item.email || "",
            phone: item.phone || "-",
            department: UUID_DEPARTMENT_MAP[item.departement_id] || "Information Technology",
            position: UUID_POSITION_MAP[item.position_id] || "Information Technology",
            employmentStatus: item.employment_status || "Permanent",
            isActive: item.is_active !== false,
          };
        });

        setEmployees(mappedData);
      }
    } catch (err) {
      console.error("Error Fetching Data:", err);
    } finally {
      setIsLoading(false);
    }
  };

  /* 2. CHECK THE IT DEPARTMENT BEFORE OPENING SMKI */
  useEffect(() => {
    const checkITUserAndFetchData = async () => {
      const { data: { session } } = await supabase.auth.getSession();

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

      const isITDepartment = userData.departement_id === IT_DEPARTMENT_ID;
      const isITPosition = userData.position_id === "265c9357-105c-437c-a244-6897122f17c1";

      if (!isITDepartment && !isITPosition) {
        router.replace('/landing-page');
        return;
      }

      if (userData.full_name) {
        const firstName = userData.full_name.trim().split(" ")[0];
        setCurrentUserFullName(firstName);
      }

      await fetchEmployeesFromSupabase();
      setIsLoading(false);
    };

    checkITUserAndFetchData();
  }, [router]);


  useEffect(() => {
    const getLocalDateString = () => {
      const now = new Date();
      const year = now.getFullYear();
      const month = String(now.getMonth() + 1).padStart(2, "0");
      const day = String(now.getDate()).padStart(2, "0");
      return `${year}-${month}-${day}`;
    };

    const initialDate = getLocalDateString();

    const interval = setInterval(async () => {
      const currentDate = getLocalDateString();

      if (currentDate !== initialDate) {
        clearInterval(interval);
        const { error } = await logoutWithActivity('Sesi berakhir karena hari berganti.');
        if (error) { console.error('Gagal logout saat hari berganti.'); return; }
        router.push('/landing-page?reason=day_changed');
      }
    }, 5000);

    return () => clearInterval(interval);
  }, [router]);

  async function handleLogout() {
    if (signingOut) return;

    setSigningOut(true);
    setLogoutError('');

    //mencatat waktu logout untuk SMKI usahakan tolong jangan diganggu
    try {
      const {
        data: { session },
        error,
      } = await supabase.auth.getSession();

      if (error) {
        console.error('Gagal mengambil sesi untuk mencatat waktu logout.');
      } else if (session) {
        const response = await fetch('/api/login-log/logout', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${session.access_token}`,
          },
          cache: 'no-store',
          signal: AbortSignal.timeout(4000),
        });

        const result = (await response.json().catch(() => null)) as {
          logged?: boolean;
        } | null;

        if (!response.ok || result?.logged !== true) {
          console.error('Waktu logout gagal dicatat di Log Login.');
        }
      }
    } catch (error) {
      console.error('Gagal mencatat waktu logout di Log Login:', error);
    }
    //mencatat waktu logout untuk SMKI usahakan tolong jangan diganggu

    try {
      await trackActivityAndWait(
        'Register',
        'Kembali ke Landing Page dari dashboard SMKI.'
      );
      router.push('/landing-page');
    } catch (error) {
      console.error('Gagal kembali ke Landing Page:', error);
      setLogoutError('Gagal kembali ke Landing Page. Silakan coba lagi.');
      router.push('/landing-page');
    }
  }

  const filteredEmployees = employees.filter((emp) => {
    const matchesDept = selectedDepartment === "All" || emp.department.toLowerCase() === selectedDepartment.toLowerCase();
    const query = searchQuery.toLowerCase().trim();
    const matchesPos = selectedPosition === "All" || emp.position.toLowerCase() === selectedPosition.toLowerCase();

    // Pencarian mendeteksi nama lengkap ataupun email karyawan
    const matchesSearch = !query ||
      emp.name.toLowerCase().includes(query) ||
      emp.email.toLowerCase().includes(query);

    const matchesStatus =
      selectedStatus === "All" ||
      (selectedStatus === "Active" && emp.isActive) ||
      (selectedStatus === "Inactive" && !emp.isActive);
    return matchesSearch && matchesDept && matchesPos && matchesStatus;
  }).sort((a, b) => {
    return (b.isActive === a.isActive) ? 0 : b.isActive ? 1 : -1;
  });

  /* LOGIKA PAGINATION */
  const isShowAll = itemsPerPage === "all";
  const effectiveItemsPerPage = isShowAll
    ? Math.max(1, filteredEmployees.length)
    : itemsPerPage;

  const totalPages = isShowAll
    ? 1
    : Math.ceil(filteredEmployees.length / effectiveItemsPerPage) || 1;
  const currentPageNum = Math.max(1, Math.min(requestedPageNum, totalPages));
  const indexOfLastItem = isShowAll
    ? filteredEmployees.length
    : currentPageNum * effectiveItemsPerPage;
  const indexOfFirstItem = isShowAll
    ? 0
    : indexOfLastItem - effectiveItemsPerPage;
  const currentEmployees = isShowAll
    ? filteredEmployees
    : filteredEmployees.slice(indexOfFirstItem, indexOfLastItem);

  const paginationItems = getPaginationRange(currentPageNum, totalPages);


  const handleOpenStatusConfirm = (emp: Employee) => {
    setStatusConfirmEmployee(emp);
  };

  const handleOpenDeleteConfirm = (emp: Employee) => {
    setDeleteConfirmEmployee(emp);
  };

  const handleConfirmToggleStatus = async () => {
    if (!statusConfirmEmployee) return;

    const targetId = statusConfirmEmployee.id;
    const willBeActive = !statusConfirmEmployee.isActive;

    try {
      const { data, error } = await supabase
        .from("b2_register")
        .update({ is_active: willBeActive })
        .eq("id", targetId)
        .select('id');

      if (error) {
        alert(getUiText("Gagal memperbarui status keaktifan di database: ") + error.message);
        return;
      }

      if (!data?.length) {
        alert(getUiText("Gagal memperbarui status: Akun tidak ditemukan atau dibatasi oleh policy database."));
        return;
      }

      trackActivity(willBeActive ? 'Activate' : 'Deactivate', `${willBeActive ? 'Mengaktifkan' : 'Menonaktifkan'} akun ${statusConfirmEmployee.name} (${statusConfirmEmployee.email}).`);

      setEmployees((prev) =>
        prev.map((emp) => {
          if (emp.id === targetId) {
            return { ...emp, isActive: willBeActive };
          }
          return emp;
        })
      );

      // Pesan Sukses Aktivasi/Deaktivasi
      setSuccessMessage(
        willBeActive
          ? `Account ${statusConfirmEmployee.name} has been successfully activated.`
          : `Account ${statusConfirmEmployee.name} has been successfully deactivated.`
      );
      setTimeout(() => setSuccessMessage(""), 5000);

    } catch (err) {
      alert(getUiText("Terjadi kesalahan sistem saat memperbarui status."));
    } finally {
      setStatusConfirmEmployee(null);
    }
  };

  /* 3. HANDLE DELETE KARYAWAN */
  const handleConfirmDelete = async () => {
    if (!deleteConfirmEmployee) return;

    const targetId = deleteConfirmEmployee.id;

    try {
      const { data, error } = await supabase
        .from("b2_register")
        .delete()
        .eq("id", targetId)
        .select("id");

      if (error) {
        if (error.code === "23503" || error.code === "23001") {
          alert(getUiText("Akun belum dapat dihapus karena masih digunakan oleh data lain, misalnya KPI, absensi, atau transaksi. Gunakan fitur nonaktifkan akun dan koordinasikan dengan pemilik data terkait."));
        } else if (error.code === "42501") {
          alert(getUiText("Akses hapus akun ditolak oleh aturan database. Hubungi pengelola akses SMKI."));
        } else {
          alert(getUiText("Gagal menghapus karyawan dari database: ") + error.message);
        }
        return;
      }

      if (data?.length !== 1 || data[0].id !== targetId) {
        alert(getUiText("Penghapusan belum terkonfirmasi. Akun mungkin tidak ditemukan atau akses hapus dibatasi oleh policy database. Daftar akun tidak diubah."));
        return;
      }

      trackActivity('Delete', `Menghapus karyawan ${deleteConfirmEmployee.name} (${deleteConfirmEmployee.email}).`);

      setEmployees((prev) => prev.filter((emp) => emp.id !== targetId));

      setSuccessMessage(`Employee ${deleteConfirmEmployee.name} has been permanently deleted.`);
      setTimeout(() => setSuccessMessage(""), 5000);

    } catch (err) {
      alert(getUiText("Terjadi kesalahan sistem saat menghapus data."));
    } finally {
      setDeleteConfirmEmployee(null);
    }
  };

  const handleOpenEdit = (emp: Employee) => {
    setEditingEmployee(emp);
    setEditForm({
      name: emp.name,
      email: emp.email,
      phone: emp.phone,
      department: emp.department,
      position: emp.position,
      employmentStatus: emp.employmentStatus,
      newPassword: "",
    });
    setErrorMessage("");
  };

  const handleResetFilters = () => {
    setSearchQuery("");
    setSelectedPosition("All");
    setSelectedDepartment("All");
    setSelectedStatus("All");
    setCurrentPageNum(1);
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage("");

    if (!editForm.name.trim()) {
      setErrorMessage("Full name is required.");
      return;
    }

    if (!editForm.email.trim() || !editForm.email.includes("@")) {
      setErrorMessage("Invalid e-mail format.");
      return;
    }

    if (editForm.email.length > 30) {
      setErrorMessage("Email address cannot exceed 30 characters.");
      return;
    }

    if (!editForm.phone.trim()) {
      setErrorMessage("Phone number is required.");
      return;
    }

    if (editForm.newPassword && editForm.newPassword.trim() !== "") {
      const newPass = editForm.newPassword.trim();

      if (newPass.length < 8) {
        setErrorMessage("The password must be at least 8 characters long.");
        return;
      }
      if (newPass.length > 15) {
        setErrorMessage("Password cannot exceed 15 characters.");
        return;
      }

      const passwordRegex = /^(?=.*[a-zA-Z])(?=.*\d)(?=.*[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]).+$/;
      if (!passwordRegex.test(newPass)) {
        setErrorMessage("The password must contain a combination of letters, numbers, and special characters.");
        return;
      }
    }

    try {
      const selectedDeptUuid = DEPARTMENT_UUID_MAP[editForm.department];
      const selectedPosUuid = POSITION_UUID_MAP[editForm.position];

      const updateData: Record<string, any> = {
        full_name: editForm.name.trim(),
        email: editForm.email.trim(),
        phone: editForm.phone.trim(),
        departement_id: selectedDeptUuid,
        position_id: selectedPosUuid,
        employment_status: editForm.employmentStatus,
      };

      if (editForm.newPassword && editForm.newPassword.trim() !== "") {
        updateData.password = editForm.newPassword.trim();
      }

      let query = supabase
        .from("b2_register")
        .update(updateData);

      if (editingEmployee?.id) {
        query = query.eq("id", editingEmployee.id);
      } else {
        query = query.ilike("email", editingEmployee?.email.trim() || "");
      }

      const { data, error } = await query.select("id");

      if (error) {
        setErrorMessage("Gagal memperbarui data di Supabase: " + error.message);
        return;
      }

      if (!data || data.length === 0) {
        setErrorMessage("Data tidak ditemukan di Supabase.");
        return;
      }

      trackActivity('Update', `Mengubah data akun ${editForm.name.trim()} (${editForm.email.trim()}).`);
      await fetchEmployeesFromSupabase();
      setEditingEmployee(null);

      // Notifikasi Pesan Sukses Edit Karyawan
      setSuccessMessage(`Account ${editForm.name.trim()} has been successfully updated.`);
      setTimeout(() => setSuccessMessage(""), 5000);

    } catch (err) {
      setErrorMessage("Terjadi kesalahan sistem saat menyimpan data.");
    }
  };

  if (isLoading) {
    return (
      <div style={{ background: "#07111f", color: "#fff", height: "100vh", display: "flex", alignItems: "center", justifyContent: "center", fontFamily: FONT_HEADING }}>
        <Text>Loading Dashboard IT...
      </Text></div>
    );
  }

  return (
    <main style={{ width: "100vw", height: "100vh", display: "flex", background: "#000", overflow: "hidden", fontFamily: FONT_BODY, margin: 0, padding: 0, boxSizing: "border-box", position: "relative" }}>

      {/* BACKDROP BLUR MOBILE: KLIK DI LUAR SIDEBAR UNTUK MENUTUP */}
      {isSidebarOpen && (
        <div
          onClick={() => setIsSidebarOpen(false)}
          className="fixed inset-0 z-30 bg-slate-900/50 backdrop-blur-[2px] md:hidden"
          aria-hidden="true"
        />
      )}

      {/* SIDEBAR RESPONSIVE */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 md:static md:z-auto h-screen shrink-0 bg-[#0f2038] text-white flex flex-col box-border overflow-hidden transition-all duration-300 ease-in-out ${
          isSidebarOpen
            ? "w-[250px] px-4 py-6 translate-x-0"
            : "w-0 p-0 -translate-x-full md:translate-x-0"
        }`}
      >

        {isSidebarOpen && (
          <div style={{ display: "flex", flexDirection: "column", height: "100%", width: "100%", overflow: "hidden" }}>

            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", paddingBottom: "18px", borderBottom: "1px solid rgba(255,255,255,0.1)", whiteSpace: "nowrap" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                <div style={{ width: "36px", height: "36px", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0, background: "transparent" }}>
                  <img
                    src="https://hebbkx1anhila5yf.public.blob.vercel-storage.com/Logo-ANDIMA-wzx4gpZx20EFE5IYcH3jqabixELIo3.png"
                    alt="Logo ANDIMA"
                    style={{ width: "100%", height: "100%", objectFit: "contain" }}
                  />
                </div>
                <div>
                  <div style={{ color: "#ffffff", fontSize: "15px", fontWeight: 800, letterSpacing: "0.4px", lineHeight: "1.1", fontFamily: FONT_HEADING }}>ANDIMA</div>
                  <div style={{ color: "#94a3b8", fontSize: "11px", marginTop: "2px", fontFamily: FONT_BODY }}><Text>Logistics Suite</Text></div>
                </div>
              </div>
            </div>

            <nav style={{ display: "flex", flexDirection: "column", gap: "8px", flex: 1, marginTop: "20px" }}>
              <div>
                <button
                  type="button"
                  onClick={() => setIsSmkiOpen(!isSmkiOpen)}
                  style={{
                    width: "100%",
                    height: "42px",
                    padding: "0 14px",
                    border: 0,
                    borderRadius: "10px",
                    background: "#0550D7",
                    color: "#ffffff",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    fontSize: "14px",
                    fontWeight: 700,
                    fontFamily: FONT_HEADING,
                    cursor: "pointer",
                    textAlign: "left",
                  }}
                >
                <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                    <GridIcon />
                    <span>SMKI</span>
                  </div>
                  <ChevronDownIcon isOpen={isSmkiOpen} />
                </button>

                  {isSmkiOpen && (
                  <div style={{ position: "relative", marginTop: "12px", paddingLeft: "16px" }}>
                    <div
                      style={{
                        position: "absolute",
                        left: "6px",
                        top: "4px",
                        bottom: "4px",
                        width: "1px",
                        backgroundColor: "rgba(255, 255, 255, 0.2)",
                      }}
                    />

                    <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
                      <button
                        type="button"
                        onClick={() => {
                          router.push('/smki/dashboard');
                          if (window.innerWidth < 768) setIsSidebarOpen(false);
                        }}
                        style={{
                          width: "100%",
                          padding: "8px 14px",
                          paddingLeft: activeTab === "account-maintains" ? "14px" : "28px",
                          border: 0,
                          borderRadius: "12px",
                          backgroundColor: activeTab === "account-maintains" ? "#B0C6D4" : "transparent",
                          color: activeTab === "account-maintains" ? "#334155" : "#ffffff",
                          display: "flex",
                          alignItems: "center",
                          gap: "10px",
                          fontSize: "13px",
                          fontWeight: activeTab === "account-maintains" ? 600 : 500,
                          fontFamily: FONT_BODY,
                          cursor: "pointer",
                          textAlign: "left",
                        }}
                      >
                        {activeTab === "account-maintains" && (
                          <span style={{ width: "8px", height: "8px", borderRadius: "50%", backgroundColor: "#0D9488", flexShrink: 0 }} />
                        )}
                        <span><Text>Account Maintains</Text></span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          router.push('/smki/dashboard?tab=log-activity');
                          if (window.innerWidth < 768) setIsSidebarOpen(false);
                        }}
                        style={{
                          width: "100%",
                          padding: "8px 14px",
                          paddingLeft: activeTab === "log-activity" ? "14px" : "28px",
                          border: 0,
                          borderRadius: "12px",
                          backgroundColor: activeTab === "log-activity" ? "#B0C6D4" : "transparent",
                          color: activeTab === "log-activity" ? "#334155" : "#ffffff",
                          display: "flex",
                          alignItems: "center",
                          gap: "10px",
                          fontSize: "13px",
                          fontWeight: activeTab === "log-activity" ? 600 : 500,
                          fontFamily: FONT_BODY,
                          cursor: "pointer",
                          textAlign: "left",
                        }}
                      >
                        {activeTab === "log-activity" && (
                          <span style={{ width: "8px", height: "8px", borderRadius: "50%", backgroundColor: "#0D9488", flexShrink: 0 }} />
                        )}
                        <span><Text>Log Activity</Text></span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </nav>

            <button
              onClick={handleLogout}
              style={{
                width: "100%", height: "44px", borderRadius: "22px", border: "2px solid #f43f5e", background: "transparent", color: "#f43f5e", display: "flex",
                alignItems: "center", justifyContent: "center", cursor: "pointer", fontSize: "15px", fontWeight: 700, fontFamily: FONT_HEADING, marginTop: "auto", transition: "all 0.2s ease",
              }}
            >
              <Text>Logout
            </Text></button>
          </div>
        )}
      </aside>

      {/* MAIN CONTENT AREA */}
      <section style={{ flex: 1, minWidth: 0, height: "100vh", background: "#ffffff", display: "flex", flexDirection: "column", overflow: "hidden", boxSizing: "border-box" }}>

        {/* RESPONSIVE HEADER */}
        <header className="w-full min-h-[56px] px-3 sm:px-6 py-2 sm:py-0 bg-white border-b border-slate-200 text-slate-900 flex items-center justify-between shrink-0 box-border gap-2 sm:gap-3">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setIsSidebarOpen((prev) => !prev)}
              aria-label={isSidebarOpen ? t("Tutup Sidebar") : t("Buka Sidebar")}
              title={isSidebarOpen ? t("Tutup Sidebar") : t("Buka Sidebar")}
              style={{width: "34px", height: "34px", borderRadius: "8px", border: "none", background: "#3B6FF5", color: "#ffffff", display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer", flexShrink: 0,
              }}
            >
              <HamburgerIcon />
            </button>

            <span
              style={{ fontFamily: FONT_HEADING }}
              className="text-xs sm:text-[13px] font-extrabold text-slate-900 whitespace-nowrap truncate"
            >
              ANDIMA SMKI
            </span>

            <span className="hidden sm:inline text-slate-200 text-base font-light">|</span>

            <nav aria-label={t("Breadcrumb")} className="hidden sm:flex items-center gap-1.5 text-xs whitespace-nowrap">
              <span style={{ fontWeight: 600, color: "#334155", fontFamily: FONT_HEADING }}>
                SMKI
              </span>
              <span style={{ color: "#94a3b8", fontWeight: 600 }}>/</span>
              <span style={{ fontWeight: 600, color: "#334155", fontFamily: FONT_HEADING }}>
                <Text dynamic>{activeTab === "profile" ? "Profil pengguna" : activeTab === "log-activity" ? "Log Activity" : "Account Maintains"}</Text>
              </span>
            </nav>
          </div>

          <div className="flex items-center gap-2 sm:gap-4 shrink-0">
            <LanguageSwitcher />
            <button type="button" onClick={() => router.push('/smki/dashboard?tab=profile')} className="flex items-center gap-2 rounded-lg text-left focus-visible:outline-2 focus-visible:outline-blue-500" aria-label="Buka profil pengguna">
              <div
                style={{ fontFamily: FONT_HEADING }}
                className="w-7 h-7 rounded-full bg-green-200 text-green-800 flex items-center justify-center text-xs font-extrabold shrink-0"
              >
                IT
              </div>
              <div className="hidden xs:block sm:block">
                <div style={{ fontFamily: FONT_HEADING }} className="text-[11px] font-bold text-slate-900 leading-tight max-w-[90px] sm:max-w-none truncate">
                  {currentUserFullName}
                </div>
                <div className="hidden md:block text-[9px] text-slate-500"><Text>Information Technology</Text></div>
              </div>
            </button>
          </div>
        </header>

        {activeTab === 'profile' ? <ProfileContent /> : <LogActivity active={activeTab === 'log-activity'} />}
        {activeTab === "account-maintains" && (
          <div className="flex-1 overflow-y-auto box-border p-3 sm:p-4 lg:px-6 lg:py-5">

            {/* Banner Sukses Kanan Atas di Bawah Header (5 Detik) */}
            {successMessage && (
              <div
                role="status"
                className="fixed right-3 sm:right-6 top-[68px] z-50 w-[calc(100vw-24px)] max-w-[380px] rounded-2xl border border-[#86efac] bg-[#ecfdf5] px-5 py-4 shadow-lg"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div
                      style={{ fontFamily: FONT_HEADING }}
                      className="text-[13px] font-extrabold uppercase tracking-wide text-[#064e3b]"
                    >
                      <Text>Success</Text>
                    </div>
                    <p className="mt-1 mb-0 text-[13px] font-medium leading-snug text-[#047857]">
                      <Text dynamic>{successMessage}</Text>
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSuccessMessage("")}
                    className="text-xs font-bold text-[#047857] hover:text-[#064e3b] cursor-pointer"
                  >
                    ✕
                  </button>
                </div>
              </div>
            )}

            {/* CONTAINER FILTER */}
            <div className="bg-white p-3 rounded-2xl border border-slate-200/80 shadow-xs mb-5 flex flex-col gap-2 xl:flex-row xl:items-center xl:justify-between xl:gap-1.5 w-full min-w-0">
              {/* Search + Dropdown Filters + Button Reset */}
              <div className="flex flex-wrap items-center gap-1.5 xl:flex-nowrap flex-1 shrink min-w-0">
                
                {/* 1. Input Search */}
                <div className="relative w-full xl:w-auto xl:flex-1 min-w-0">
                  <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                    <svg viewBox="0 0 24 24" className="w-4 h-4 fill-none stroke-current stroke-2 stroke-linecap-round stroke-linejoin-round">
                      <circle cx="11" cy="11" r="8" />
                      <line x1="21" y1="21" x2="16.65" y2="16.65" />
                    </svg>
                  </div>
                  <LanguageInput
                    type="text"
                    placeholder="Search by Employee's Name"
                    value={searchQuery}
                    onChange={(e) => { setSearchQuery(e.target.value); setCurrentPageNum(1); }}
                    className="w-full h-9 pl-10 pr-7 bg-[#f1f3fe] text-[11px] font-medium text-slate-700 placeholder-slate-400 rounded-xl border border-transparent focus:border-purple-300 focus:bg-white focus:outline-none transition-all truncate"
                  />
                  {searchQuery && (
                    <button
                      onClick={() => { setSearchQuery(""); setCurrentPageNum(1); }}
                      className="absolute inset-y-0 right-0 pr-3 flex items-center text-slate-400 hover:text-slate-600 text-xs font-bold cursor-pointer"
                    >
                      ✕
                    </button>
                  )}
                </div>

                <div ref={filterDropdownsRef} className="contents">
                  {(
                    [
                      {
                        key: "department",
                        value: selectedDepartment,
                        allLabel: <Text>All Departement</Text>,
                        options: DEPARTMENT_OPTIONS,
                        isDynamic: true,
                        menuClass: "min-w-full w-max max-w-[230px]",
                        onSelect: (val: string) => {
                          setSelectedDepartment(val);
                          setCurrentPageNum(1);
                          if (!isValidPositionForDepartment(selectedPosition, val)) {
                            setSelectedPosition("All");
                          }
                        },
                      },
                      {
                        key: "position",
                        value: selectedPosition,
                        allLabel: <Text>All Position</Text>,
                        options: POSITION_OPTIONS.filter((pos) =>
                          isValidPositionForDepartment(pos, selectedDepartment)
                        ),
                        isDynamic: true,
                        menuClass: "max-h-60 min-w-full w-max max-w-[230px] overflow-y-auto",
                        onSelect: (val: string) => {
                          setSelectedPosition(val);
                          setCurrentPageNum(1);
                        },
                      },
                      {
                        key: "status",
                        value: selectedStatus,
                        allLabel: <Text>All Status</Text>,
                        options: ["Active", "Inactive"],
                        isDynamic: false,
                        menuClass: "min-w-full w-max max-w-[180px]",
                        onSelect: (val: string) => {
                          setSelectedStatus(val);
                          setCurrentPageNum(1);
                        },
                      },
                    ] as const
                  ).map((filter) => {
                    const isOpen = openFilterDropdown === filter.key;
                    const renderLabel = (opt: string) =>
                      opt === "All" ? (
                        filter.allLabel
                      ) : filter.isDynamic ? (
                        <Text dynamic>{opt}</Text>
                      ) : (
                        <Text>{opt}</Text>
                      );

                    return (
                      <div
                        key={filter.key}
                        className="relative shrink flex-1 basis-[calc(50%-0.375rem)] sm:basis-0 min-w-0"
                      >
                        <button
                          type="button"
                          aria-haspopup="listbox"
                          aria-expanded={isOpen}
                          onClick={() => setOpenFilterDropdown(isOpen ? null : filter.key)}
                          className={`flex h-9 w-full items-center justify-between gap-1.5 rounded-xl border px-2.5 text-[11px] font-medium text-slate-700 outline-none transition-colors cursor-pointer shadow-2xs ${
                            isOpen
                              ? "border-slate-300 bg-[#D9E2EC]"
                              : "border-slate-200 bg-white hover:border-slate-300 hover:bg-[#D9E2EC]"
                          }`}
                        >
                          <span className="truncate">{renderLabel(filter.value)}</span>
                          <span className="shrink-0 text-slate-500">
                            <ChevronDownIcon isOpen={isOpen} />
                          </span>
                        </button>

                        {isOpen && (
                          <div
                            role="listbox"
                            className={`absolute left-0 top-full z-30 mt-1.5 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-lg ${filter.menuClass}`}
                          >
                            {["All", ...filter.options].map((opt) => {
                              const isSelected = filter.value === opt;
                              return (
                                <button
                                  key={opt}
                                  type="button"
                                  role="option"
                                  aria-selected={isSelected}
                                  onClick={() => {
                                    filter.onSelect(opt);
                                    setOpenFilterDropdown(null);
                                  }}
                                  className={`flex w-full items-center px-3.5 py-2 text-left text-[11px] transition-colors cursor-pointer border-b border-slate-100 last:border-b-0 ${
                                    isSelected
                                      ? "bg-[#D9E2EC] font-bold text-slate-900"
                                      : "bg-white font-medium text-slate-700 hover:bg-[#D9E2EC] active:bg-[#D9E2EC]"
                                  }`}
                                >
                                  {renderLabel(opt)}
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                {/* 5. Button Reset */}
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="h-9 px-2.5 flex items-center justify-center gap-1 text-[11px] font-semibold text-slate-500 hover:text-purple-600 bg-slate-50 hover:bg-slate-100 rounded-xl transition-colors cursor-pointer border border-slate-200 flex-1 basis-[calc(50%-0.375rem)] sm:flex-none sm:basis-auto shrink-0"
                >
                  <svg viewBox="0 0 24 24" className="w-3.5 h-3.5 fill-none stroke-current stroke-2 stroke-linecap-round stroke-linejoin-round">
                    <path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
                    <path d="M3 3v5h5" />
                  </svg>
                  <span><Text>Reset</Text></span>
                </button>
              </div>

              {/* Button + Add Employee */}
              <button
                type="button"
                onClick={() => router.push('/register')}
                style={{ fontFamily: FONT_HEADING }}
                className="h-9 px-3 flex items-center justify-center gap-1.5 text-[11px] font-bold text-white bg-[#055be5] hover:bg-[#0344b0] active:scale-95 rounded-xl transition-all shadow-md shrink-0 cursor-pointer whitespace-nowrap w-full xl:w-auto xl:ml-1"
              >
                <svg viewBox="0 0 24 24" style={{ width: "16px", height: "16px", fill: "none", stroke: "currentColor", strokeWidth: 2.5, strokeLinecap: "round", strokeLinejoin: "round" }}>
                  <path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
                  <circle cx="8.5" cy="7" r="4" />
                </svg>
                <span><Text>+ Add Employee</Text></span>
              </button>
            </div>

            {/* FRAME UTAMA: TABEL DATA KARYAWAN + FOOTER PAGINATION DI DALAMNYA */}
            <div className="w-full rounded-[6px] border border-slate-200 bg-white">
              
              {/* AREA SCROLL HORIZONTAL KHUSUS ISI TABEL */}
              <div className="w-full overflow-x-auto rounded-t-[6px]">
                <div style={{ minWidth: "760px" }}>
                  <div style={{ display: "grid", gridTemplateColumns: "1.3fr 1.3fr 1.1fr 1.1fr 0.8fr", alignItems: "center", padding: "10px 16px", background: "#f8fafc", color: "#64748b", fontSize: "11px", fontWeight: 700, fontFamily: FONT_HEADING, letterSpacing: "0.5px", borderBottom: "1px solid #e2e8f0" }}>
                    <div><Text>EMPLOYEE'S NAME</Text></div>
                    <div><Text>E-MAIL</Text></div>
                    <div><Text>DEPARTMENT</Text></div>
                    <div><Text>POSITION</Text></div>
                    <div style={{ textAlign: "center" }}><Text>ACTION</Text></div>
                  </div>

                  {currentEmployees.length > 0 ? (
                    currentEmployees.map((employee) => (
                      <div key={employee.id} style={{ display: "grid", gridTemplateColumns: "1.3fr 1.3fr 1.1fr 1.1fr 0.8fr", alignItems: "center", padding: "12px 16px", borderBottom: "1px solid #f1f5f9", fontSize: "12px", fontFamily: FONT_BODY, color: !employee.isActive ? "#94a3b8" : "#1e293b", background: "#ffffff" }}>

                        <div style={{ display: "flex", alignItems: "center", gap: "10px", fontWeight: 600 }}>
                          <span style={{ width: "26px", height: "26px", borderRadius: "50%", background: "#cbd5e1", color: "#334155", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "11px", fontWeight: 700, fontFamily: FONT_HEADING, flexShrink: 0 }}>
                            {employee.initial}
                          </span>
                          <span>{employee.name}</span>
                        </div>

                        <div style={{ color: "#64748b", wordBreak: "break-all", paddingRight: "8px" }}>{employee.email}</div>

                        <div style={{ fontWeight: 500, color: "#334155" }}>
                          <Text dynamic>{employee.department}</Text>
                        </div>

                        <div style={{ fontWeight: 500, color: "#334155" }}>
                          <Text dynamic>{employee.position}</Text>
                        </div>

                        <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: "12px" }}>
                          <button onClick={() => handleOpenEdit(employee)} style={{ border: 0, background: "transparent", cursor: "pointer", padding: 0 }} title={t("Edit")}>
                            <EditIcon />
                          </button>
                          <button onClick={() => handleOpenStatusConfirm(employee)} style={{ border: 0, background: "transparent", cursor: "pointer", padding: 0 }} title={employee.isActive ? t("Deactivate") : t("Activate")}>
                            <DisableIcon active={employee.isActive} />
                          </button>
                          <button onClick={() => handleOpenDeleteConfirm(employee)} style={{ border: 0, background: "transparent", cursor: "pointer", padding: 0 }} title={t("Delete Employee")}>
                            <DeleteIcon />
                          </button>
                        </div>

                      </div>
                    ))
                  ) : (
                    <div style={{ padding: "24px", textAlign: "center", color: "#94a3b8", fontSize: "12px" }}>
                      <Text>No employees found.
                      </Text></div>
                  )}
                </div>
              </div>

              {/* FOOTER PAGINATION MENYATU DI DALAM FRAME TABEL */}
              <footer className="flex shrink-0 flex-col items-center justify-between gap-3 rounded-b-[6px] border-t border-slate-200 bg-white px-3 py-3 sm:flex-row sm:flex-wrap sm:px-4">
                {/* KIRI: Page X of Y | per halaman [Custom Dropdown Rounded #D9E2EC] */}
                <div className="flex flex-wrap items-center justify-center gap-2.5 text-[12px] text-slate-500 sm:justify-start">
                  <p role="status" className="m-0">
                    <Text>Page</Text>{" "}
                    <span className="font-bold text-slate-800">{currentPageNum}</span>{" "}<Text>of</Text>{" "}
                    <span className="font-bold text-slate-800">{totalPages}</span>
                  </p>

                  <span aria-hidden="true" className="h-3.5 w-[1px] bg-slate-200" />

                  <span className="font-medium text-slate-500"><Text>per halaman</Text></span>

                  {/* CUSTOM DROPDOWN ROUNDED #D9E2EC */}
                  <div ref={perPageDropdownRef} className="relative">
                    <button
                      type="button"
                      aria-haspopup="listbox"
                      aria-expanded={isPerPageOpen}
                      aria-label={t("Jumlah baris per halaman")}
                      onClick={() => setIsPerPageOpen((prev) => !prev)}
                      className={`flex h-8 sm:h-9 min-w-[68px] items-center justify-between gap-2 rounded-lg border px-3 text-[12px] font-semibold text-slate-700 outline-none transition-colors cursor-pointer ${
                        isPerPageOpen
                          ? "border-slate-300 bg-[#D9E2EC]"
                          : "border-slate-200 bg-white hover:border-slate-300 hover:bg-[#D9E2EC]"
                      }`}
                    >
                      <span>{itemsPerPage === "all" ? "All" : itemsPerPage}</span>
                      <ChevronDownIcon isOpen={isPerPageOpen} />
                    </button>

                    {isPerPageOpen && (
                      <div
                        role="listbox"
                        className="absolute bottom-full left-0 z-30 mb-1.5 w-24 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-lg"
                      >
                        {PER_PAGE_OPTIONS.map((option) => {
                          const isSelected = itemsPerPage === option;
                          return (
                            <button
                              key={option}
                              type="button"
                              role="option"
                              aria-selected={isSelected}
                              onClick={() => {
                                setItemsPerPage(option);
                                setCurrentPageNum(1);
                                setIsPerPageOpen(false);
                              }}
                              className={`flex w-full items-center px-3.5 py-2 text-left text-[12px] transition-colors cursor-pointer border-b border-slate-100 last:border-b-0 ${
                                isSelected
                                  ? "bg-[#D9E2EC] font-bold text-slate-900"
                                  : "bg-white font-medium text-slate-700 hover:bg-[#D9E2EC] active:bg-[#D9E2EC]"
                              }`}
                            >
                              {option}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>

                {/* KANAN: Kapsul Navigasi Halaman (< 1 2 ... halaman terakhir >) */}
                <nav aria-label={t("Pagination Account Maintains")} className="inline-flex max-w-full flex-wrap items-center justify-center gap-1 rounded-2xl sm:rounded-full border border-slate-200 bg-white px-2 py-1 sm:px-2.5">
                  <button
                    type="button"
                    aria-label={t("Halaman sebelumnya")}
                    disabled={currentPageNum <= 1}
                    onClick={() => setCurrentPageNum((prev) => Math.max(1, prev - 1))}
                    className="flex h-7 w-7 items-center justify-center rounded-full text-slate-700 transition-colors hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
                  >
                    <svg
                      viewBox="0 0 24 24"
                      className="h-3.5 w-3.5 fill-none stroke-current stroke-[2.2]"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <path d="m15 18-6-6 6-6" />
                    </svg>
                  </button>

                  {paginationItems.map((item, idx) => {
                    if (item === "...") {
                      return (
                        <span
                          key={`ellipsis-${idx}`}
                          className="flex h-7 w-6 items-center justify-center text-[12px] font-medium text-slate-400 select-none"
                        >
                          ...
                        </span>
                      );
                    }

                    const isActive = item === currentPageNum;
                    return (
                      <button
                        key={item}
                        type="button"
                        aria-current={isActive ? "page" : undefined}
                        onClick={() => setCurrentPageNum(item)}
                        className={`flex h-7 min-w-[28px] px-1.5 items-center justify-center rounded-full text-[12px] transition-colors cursor-pointer ${
                          isActive
                            ? "bg-[#3B6FF5] font-bold text-white"
                            : "font-medium text-slate-600 hover:bg-slate-100"
                        }`}
                      >
                        {item}
                      </button>
                    );
                  })}

                  <button
                    type="button"
                    aria-label={t("Halaman berikutnya")}
                    disabled={currentPageNum >= totalPages}
                    onClick={() => setCurrentPageNum((prev) => Math.min(totalPages, prev + 1))}
                    className="flex h-7 w-7 items-center justify-center rounded-full text-slate-700 transition-colors hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
                  >
                    <svg
                      viewBox="0 0 24 24"
                      className="h-3.5 w-3.5 fill-none stroke-current stroke-[2.2]"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <path d="m9 18 6-6-6-6" />
                    </svg>
                  </button>
                </nav>
              </footer>

            </div>
          </div>
        )}
      </section>

      {/* EDIT KARYAWAN */}
      {editingEmployee && (
        <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.6)", backdropFilter: "blur(4px)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 50, padding: "20px" }}>
          <div
            className="[scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
            style={{ width: "100%", maxWidth: "520px", maxHeight: "90vh", overflowY: "auto", background: "#ffffff", borderRadius: "16px", padding: "28px", boxShadow: "0 20px 25px -5px rgba(0,0,0,0.1)", boxSizing: "border-box" }}
          >

            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "20px" }}>
              <h3 style={{ margin: 0, fontSize: "18px", fontWeight: 700, fontFamily: FONT_HEADING, color: "#0f172a" }}>
                <Text>Edit Account (</Text>{editingEmployee.employeeId})
              </h3>
              <button
                onClick={() => {
                  setEditingEmployee(null);
                  setFieldErrors({});
                }}
                style={{ border: 0, background: "transparent", fontSize: "20px", cursor: "pointer", color: "#64748b" }}
              >
                ✕
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                const errors: Record<string, string> = {};

                if (!editForm.name?.trim()) {
                  errors.name = "Full Name is required.";
                } else if (editForm.name.length > 50) {
                  errors.name = "Full name cannot exceed 50 characters.";
                }

                if (!editForm.email?.trim()) {
                  errors.email = "Email address is required.";
                } else if (editForm.email.length > 30) {
                  errors.email = "Email Address must not exceed 30 characters.";
                } else {
                  const emailRegex = /^[^\s@]+@andima\.co\.id$/;
                  if (!emailRegex.test(editForm.email.trim())) {
                    errors.email = "Email must use the @andima.co.id domain.";
                  }
                }

                // Validasi Password Reset dengan batasan maksimal 15 karakter
                if (editForm.newPassword && editForm.newPassword.trim() !== "") {
                  const newPass = editForm.newPassword.trim();
                  const passwordRegex = /^(?=.*[a-zA-Z])(?=.*\d)(?=.*[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]).+$/;

                  if (newPass.length < 8) {
                    errors.newPassword = "The password must be at least 8 characters long.";
                  } else if (newPass.length > 15) {
                    errors.newPassword = "Password cannot exceed 15 characters.";
                  } else if (!passwordRegex.test(newPass)) {
                    errors.newPassword = "The password must contain letters, numbers, and special characters.";
                  }
                }

                if (!editForm.phone?.trim()) {
                  errors.phone = "Phone number is required.";
                } else if (!/^\d*$/.test(editForm.phone.trim())) {
                  errors.phone = "Phone Number must contain numbers only.";
                } else if (editForm.phone.trim().length < 10 || editForm.phone.trim().length > 12) {
                  errors.phone = "Phone Number must be between 10 and 12 digits.";
                }

                if (!editForm.department) {
                  errors.department = "Please select a department.";
                }
                if (!editForm.position) {
                  errors.position = "Please select a position.";
                }

                if (Object.keys(errors).length > 0) {
                  setFieldErrors(errors);
                  return;
                }

                setFieldErrors({});
                handleSaveEdit(e);
              }}
              style={{ display: "flex", flexDirection: "column", gap: "14px" }}
            >
              <div>
                <label style={{ display: "block", fontSize: "11px", fontWeight: 600, fontFamily: FONT_HEADING, color: "#475569", textTransform: "uppercase", marginBottom: "4px" }}><Text>Full Name</Text></label>
                <LanguageInput
                  type="text"
                  value={editForm.name}
                  onChange={(e) => {
                    const value = e.target.value;
                    setEditForm({ ...editForm, name: value });
                  }}
                  style={{ width: "100%", padding: "10px 12px", borderRadius: "8px", border: fieldErrors.name ? "1px solid #ef4444" : "1px solid #cbd5e1", fontSize: "13px", boxSizing: "border-box" }}
                />
                {fieldErrors.name && <span style={{ color: "#ef4444", fontSize: "11px", fontWeight: 600, marginTop: "4px", display: "block" }}><Text dynamic>{fieldErrors.name}</Text></span>}
              </div>

              <div>
                <label style={{ display: "block", fontSize: "11px", fontWeight: 600, fontFamily: FONT_HEADING, color: "#475569", textTransform: "uppercase", marginBottom: "4px" }}><Text>Email Address</Text></label>
                <LanguageInput
                  type="text"
                  value={editForm.email}
                  onChange={(e) => {
                    const value = e.target.value;
                    setEditForm({ ...editForm, email: value });
                  }}
                  style={{ width: "100%", padding: "10px 12px", borderRadius: "8px", border: fieldErrors.email ? "1px solid #ef4444" : "1px solid #cbd5e1", fontSize: "13px", boxSizing: "border-box" }}
                />
                {fieldErrors.email && <span style={{ color: "#ef4444", fontSize: "11px", fontWeight: 600, marginTop: "4px", display: "block" }}><Text dynamic>{fieldErrors.email}</Text></span>}
              </div>

              <div>
                <label style={{ display: "block", fontSize: "11px", fontWeight: 600, fontFamily: FONT_HEADING, color: "#475569", textTransform: "uppercase", marginBottom: "4px" }}><Text>Phone Number</Text></label>
                <LanguageInput
                  type="text"
                  placeholder="Max. 12 digits (e.g. 08123456789)"
                  value={editForm.phone}
                  onChange={(e) => {
                    setEditForm({ ...editForm, phone: e.target.value });
                    setFieldErrors((prev) => ({ ...prev, phone: "" }));
                  }}
                  style={{ width: "100%", padding: "10px 12px", borderRadius: "8px", border: fieldErrors.phone ? "1px solid #ef4444" : "1px solid #cbd5e1", fontSize: "13px", boxSizing: "border-box" }}
                />
                {fieldErrors.phone && <span style={{ color: "#ef4444", fontSize: "11px", fontWeight: 600, marginTop: "4px", display: "block" }}><Text dynamic>{fieldErrors.phone}</Text></span>}
              </div>

              <div ref={editDropdownsRef} className="flex flex-col gap-[14px]">
                {/* CUSTOM DROPDOWN EMPLOYMENT STATUS */}
                <div>
                  <label style={{ display: "block", fontSize: "11px", fontWeight: 600, fontFamily: FONT_HEADING, color: "#475569", textTransform: "uppercase", marginBottom: "4px" }}>
                    <Text>Employment Status</Text>
                  </label>
                  <div className="relative">
                    <button
                      type="button"
                      aria-haspopup="listbox"
                      aria-expanded={openEditDropdown === "employmentStatus"}
                      onClick={() =>
                        setOpenEditDropdown((prev) =>
                          prev === "employmentStatus" ? null : "employmentStatus"
                        )
                      }
                      className={`flex w-full items-center justify-between rounded-lg border px-3 py-2.5 text-left text-[13px] text-slate-800 outline-none transition-colors cursor-pointer ${
                        fieldErrors.employmentStatus
                          ? "border-red-500 bg-white"
                          : openEditDropdown === "employmentStatus"
                          ? "border-slate-400 bg-[#D9E2EC]"
                          : "border-slate-300 bg-white hover:bg-[#D9E2EC]"
                      }`}
                    >
                      <span><Text>{editForm.employmentStatus}</Text></span>
                      <ChevronDownIcon isOpen={openEditDropdown === "employmentStatus"} />
                    </button>

                    {openEditDropdown === "employmentStatus" && (
                      <div
                        role="listbox"
                        className="absolute left-0 top-full z-30 mt-1 w-full overflow-hidden rounded-xl border border-slate-200 bg-white shadow-lg"
                      >
                        {(["Probation", "Permanent"] as const).map((statusOpt) => {
                          const isSelected = editForm.employmentStatus === statusOpt;
                          return (
                            <button
                              key={statusOpt}
                              type="button"
                              role="option"
                              aria-selected={isSelected}
                              onClick={() => {
                                setEditForm({ ...editForm, employmentStatus: statusOpt });
                                setFieldErrors((prev) => ({ ...prev, employmentStatus: "" }));
                                setOpenEditDropdown(null);
                              }}
                              className={`flex w-full items-center px-3.5 py-2.5 text-left text-[13px] transition-colors cursor-pointer border-b border-slate-100 last:border-b-0 ${
                                isSelected
                                  ? "bg-[#D9E2EC] font-bold text-slate-900"
                                  : "bg-white font-medium text-slate-700 hover:bg-[#D9E2EC] active:bg-[#D9E2EC]"
                              }`}
                            >
                              <Text>{statusOpt}</Text>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                  {fieldErrors.employmentStatus && (
                    <span style={{ color: "#ef4444", fontSize: "11px", fontWeight: 600, marginTop: "4px", display: "block" }}>
                      <Text dynamic>{fieldErrors.employmentStatus}</Text>
                    </span>
                  )}
                </div>

                {/* CUSTOM DROPDOWN DEPARTMENT & POSITION */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-start">
                  <div>
                    <label style={{ display: "block", fontSize: "11px", fontWeight: 600, fontFamily: FONT_HEADING, color: "#475569", textTransform: "uppercase", marginBottom: "4px" }}>
                      <Text>Department</Text>
                    </label>
                    <div className="relative">
                      <button
                        type="button"
                        aria-haspopup="listbox"
                        aria-expanded={openEditDropdown === "department"}
                        onClick={() =>
                          setOpenEditDropdown((prev) =>
                            prev === "department" ? null : "department"
                          )
                        }
                        className={`flex w-full items-center justify-between gap-2 rounded-lg border px-3 py-2.5 text-left text-[13px] outline-none transition-colors cursor-pointer ${
                          fieldErrors.department
                            ? "border-red-500 bg-white"
                            : openEditDropdown === "department"
                            ? "border-slate-400 bg-[#D9E2EC]"
                            : "border-slate-300 bg-white hover:bg-[#D9E2EC]"
                        }`}
                      >
                        <span className={`truncate ${editForm.department ? "text-slate-800" : "text-slate-400"}`}>
                          {editForm.department ? (
                            <Text dynamic>{editForm.department}</Text>
                          ) : (
                            <Text>Select Department</Text>
                          )}
                        </span>
                        <span className="shrink-0">
                          <ChevronDownIcon isOpen={openEditDropdown === "department"} />
                        </span>
                      </button>

                      {openEditDropdown === "department" && (
                        <div
                          role="listbox"
                          className="absolute left-0 top-full z-30 mt-1 max-h-52 w-full overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-lg"
                        >
                          {DEPARTMENT_OPTIONS.map((dept) => {
                            const isSelected = editForm.department === dept;
                            return (
                              <button
                                key={dept}
                                type="button"
                                role="option"
                                aria-selected={isSelected}
                                onClick={() => {
                                  const availablePositions = POSITION_OPTIONS.filter((pos) =>
                                    isValidPositionForDepartment(pos, dept)
                                  );
                                  const newPos = availablePositions.includes(editForm.position)
                                    ? editForm.position
                                    : "";

                                  setEditForm({ ...editForm, department: dept, position: newPos });
                                  setFieldErrors((prev) => ({ ...prev, department: "", position: "" }));
                                  setOpenEditDropdown(null);
                                }}
                                className={`flex w-full items-center px-3.5 py-2.5 text-left text-[13px] transition-colors cursor-pointer border-b border-slate-100 last:border-b-0 ${
                                  isSelected
                                    ? "bg-[#D9E2EC] font-bold text-slate-900"
                                    : "bg-white font-medium text-slate-700 hover:bg-[#D9E2EC] active:bg-[#D9E2EC]"
                                }`}
                              >
                                <Text dynamic>{dept}</Text>
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                    {fieldErrors.department && (
                      <span style={{ color: "#ef4444", fontSize: "11px", fontWeight: 600, marginTop: "4px", display: "block" }}>
                        <Text dynamic>{fieldErrors.department}</Text>
                      </span>
                    )}
                  </div>

                  <div>
                    <label style={{ display: "block", fontSize: "11px", fontWeight: 600, fontFamily: FONT_HEADING, color: "#475569", textTransform: "uppercase", marginBottom: "4px" }}>
                      <Text>Position</Text>
                    </label>
                    <div className="relative">
                      <button
                        type="button"
                        aria-haspopup="listbox"
                        aria-expanded={openEditDropdown === "position"}
                        onClick={() =>
                          setOpenEditDropdown((prev) =>
                            prev === "position" ? null : "position"
                          )
                        }
                        className={`flex w-full items-center justify-between gap-2 rounded-lg border px-3 py-2.5 text-left text-[13px] outline-none transition-colors cursor-pointer ${
                          fieldErrors.position
                            ? "border-red-500 bg-white"
                            : openEditDropdown === "position"
                            ? "border-slate-400 bg-[#D9E2EC]"
                            : "border-slate-300 bg-white hover:bg-[#D9E2EC]"
                        }`}
                      >
                        <span className={`truncate ${editForm.position ? "text-slate-800" : "text-slate-400"}`}>
                          {editForm.position ? (
                            <Text dynamic>{editForm.position}</Text>
                          ) : (
                            <Text>Select Position</Text>
                          )}
                        </span>
                        <span className="shrink-0">
                          <ChevronDownIcon isOpen={openEditDropdown === "position"} />
                        </span>
                      </button>

                      {openEditDropdown === "position" && (
                        <div
                          role="listbox"
                          className="absolute left-0 top-full z-30 mt-1 max-h-52 w-full overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-lg"
                        >
                          {POSITION_OPTIONS.filter((pos) =>
                            isValidPositionForDepartment(pos, editForm.department)
                          ).map((pos) => {
                            const isSelected = editForm.position === pos;
                            return (
                              <button
                                key={pos}
                                type="button"
                                role="option"
                                aria-selected={isSelected}
                                onClick={() => {
                                  setEditForm({ ...editForm, position: pos });
                                  setFieldErrors((prev) => ({ ...prev, position: "" }));
                                  setOpenEditDropdown(null);
                                }}
                                className={`flex w-full items-center px-3.5 py-2.5 text-left text-[13px] transition-colors cursor-pointer border-b border-slate-100 last:border-b-0 ${
                                  isSelected
                                    ? "bg-[#D9E2EC] font-bold text-slate-900"
                                    : "bg-white font-medium text-slate-700 hover:bg-[#D9E2EC] active:bg-[#D9E2EC]"
                                }`}
                              >
                                <Text dynamic>{pos}</Text>
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                    {fieldErrors.position && (
                      <span style={{ color: "#ef4444", fontSize: "11px", fontWeight: 600, marginTop: "4px", display: "block" }}>
                        <Text dynamic>{fieldErrors.position}</Text>
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <div>
                <label style={{ display: "block", fontSize: "11px", fontWeight: 600, fontFamily: FONT_HEADING, color: "#475569", textTransform: "uppercase", marginBottom: "4px" }}>
                  <Text>Reset Password (Optional)
                </Text></label>
                <LanguageInput
                  type="password"
                  placeholder="Min. 8 chars (letters, numbers, symbols)"
                  value={editForm.newPassword || ""}
                  onChange={(e) => {
                    const value = e.target.value;
                    setEditForm({ ...editForm, newPassword: value });
                  }}
                  style={{ width: "100%", padding: "10px 12px", borderRadius: "8px", border: fieldErrors.newPassword ? "1px solid #ef4444" : "1px solid #cbd5e1", fontSize: "13px", boxSizing: "border-box" }}
                />
                {fieldErrors.newPassword && <span style={{ color: "#ef4444", fontSize: "11px", fontWeight: 600, marginTop: "4px", display: "block" }}><Text dynamic>{fieldErrors.newPassword}</Text></span>}
              </div>

              {Object.values(fieldErrors).some((error) => Boolean(error)) && (
                <div
                  role="alert"
                  style={{
                    padding: "12px",
                    borderRadius: "12px",
                    border: "1px solid #f87171",
                    background: "#fee2e2",
                    color: "#ef4444",
                    fontSize: "12px",
                    fontWeight: 600,
                  }}
                >
                  <Text>Please fix the errors below before submitting.
                </Text></div>
              )}

              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px", marginTop: "12px" }}>
                <button
                  type="button"
                  onClick={() => {
                    setEditingEmployee(null);
                    setFieldErrors({});
                  }}
                  style={{ padding: "12px 20px", borderRadius: "12px", border: 0, background: "#1e293b", color: "#ffffff", fontSize: "14px", fontWeight: 600, fontFamily: FONT_HEADING, cursor: "pointer" }}
                >
                  <Text>Cancel
                </Text></button>
                <button
                  type="submit"
                  style={{ padding: "12px 20px", borderRadius: "12px", border: 0, background: "#3B6FF5", color: "#ffffff", fontSize: "14px", fontWeight: 600, fontFamily: FONT_HEADING, cursor: "pointer" }}
                >
                  <Text>Edit User
                </Text></button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* CONFIRMATION STATUS */}
      {statusConfirmEmployee && (
        <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.45)", backdropFilter: "blur(3px)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 60, padding: "16px" }}>
          <div style={{ width: "100%", maxWidth: "400px", background: "#ffffff", border: "2.5px solid #D9364F", borderRadius: "20px", padding: "32px 28px", boxShadow: "0 20px 25px -5px rgba(0,0,0,0.12)", textAlign: "center", boxSizing: "border-box" }}>
            <div style={{ width: "54px", height: "54px", borderRadius: "50%", background: statusConfirmEmployee.isActive ? "#fee2e2" : "#dbeafe", color: statusConfirmEmployee.isActive ? "#D9364F" : "#155DFC", display: "flex", alignItems: "center", justifyContent: "center", margin: "0 auto 16px auto" }}>
              <DisableIcon active={!statusConfirmEmployee.isActive} />
            </div>

            <h3 style={{ margin: "0 0 8px 0", fontSize: "20px", fontWeight: 700, fontFamily: FONT_HEADING, color: "#0f172a" }}>
              <Text dynamic>
                {statusConfirmEmployee.isActive
                  ? "Confirm To Deactivate?"
                  : "Confirm To Activate?"}
              </Text>
            </h3>

            <p style={{ fontSize: "13px", color: "#64748b", lineHeight: "1.5", margin: "0 0 24px 0" }}>
              <Text>Are you sure you want to </Text>
              <Text dynamic>{statusConfirmEmployee.isActive ? "deactivate" : "activate"}</Text>{" "}
              <b>{statusConfirmEmployee.name}</b> ({statusConfirmEmployee.employeeId})?
            </p>

            <div style={{ display: "flex", justifyContent: "center", gap: "14px" }}>
              <button
                type="button"
                onClick={handleConfirmToggleStatus}
                style={{ minWidth: "112px", padding: "10px 24px", borderRadius: "10px", border: 0, background: "#155DFC", color: "#ffffff", fontSize: "14px", fontWeight: 600, fontFamily: FONT_HEADING, cursor: "pointer" }}
              >
                <Text>Yes</Text>
              </button>
              <button
                type="button"
                onClick={() => setStatusConfirmEmployee(null)}
                style={{ minWidth: "112px", padding: "10px 24px", borderRadius: "10px", border: 0, background: "#D9364F", color: "#ffffff", fontSize: "14px", fontWeight: 600, fontFamily: FONT_HEADING, cursor: "pointer" }}
              >
                <Text>No</Text>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* CONFIRMATION DELETE */}
      {deleteConfirmEmployee && (
        <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.45)", backdropFilter: "blur(3px)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 60, padding: "16px" }}>
          <div style={{ width: "100%", maxWidth: "400px", background: "#ffffff", border: "2.5px solid #D9364F", borderRadius: "20px", padding: "32px 28px", boxShadow: "0 20px 25px -5px rgba(0,0,0,0.12)", textAlign: "center", boxSizing: "border-box" }}>
            <div style={{ width: "54px", height: "54px", borderRadius: "50%", background: "#fee2e2", color: "#D9364F", display: "flex", alignItems: "center", justifyContent: "center", margin: "0 auto 16px auto" }}>
              <DeleteIcon />
            </div>

            <h3 style={{ margin: "0 0 8px 0", fontSize: "20px", fontWeight: 700, fontFamily: FONT_HEADING, color: "#0f172a" }}>
              <Text dynamic>Confirm To Delete?</Text>
            </h3>

            <p style={{ fontSize: "13px", color: "#64748b", lineHeight: "1.5", margin: "0 0 24px 0" }}>
              <Text dynamic>Are you sure you want to permanently delete</Text>{" "}
              <b>{deleteConfirmEmployee.name}</b> ({deleteConfirmEmployee.employeeId})?
            </p>

            <div style={{ display: "flex", justifyContent: "center", gap: "14px" }}>
              <button
                type="button"
                onClick={handleConfirmDelete}
                style={{ minWidth: "112px", padding: "10px 24px", borderRadius: "10px", border: 0, background: "#155DFC", color: "#ffffff", fontSize: "14px", fontWeight: 600, fontFamily: FONT_HEADING, cursor: "pointer" }}
              >
                <Text>Yes</Text>
              </button>
              <button
                type="button"
                onClick={() => setDeleteConfirmEmployee(null)}
                style={{ minWidth: "112px", padding: "10px 24px", borderRadius: "10px", border: 0, background: "#D9364F", color: "#ffffff", fontSize: "14px", fontWeight: 600, fontFamily: FONT_HEADING, cursor: "pointer" }}
              >
                <Text>No</Text>
              </button>
            </div>
          </div>
        </div>
      )}

    </main>
  );
}

export default function SmkiPage() {
  return (
    <Suspense fallback={<main className="flex h-screen items-center justify-center bg-[#07111f] text-white" style={{ fontFamily: FONT_HEADING }}><Text>Loading Dashboard IT...</Text></main>}>
      <SmkiDashboard />
    </Suspense>
  );
}
