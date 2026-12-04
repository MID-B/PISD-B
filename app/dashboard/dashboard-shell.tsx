'use client';

import { Text, LanguageSwitcher as BaseLanguageSwitcher, useUiText } from '@/components/language';
import { useContext, useEffect, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabaseClient';
import { trackActivityAndWait } from '@/query/activity';
import { Bell, ChevronDown, LayoutGrid, Menu } from 'lucide-react';
import { NeonMidPreview } from './neon-preview-context';

type DashboardShellProps = {
  activePage: 'dashboard' | 'sales-performance' | 'issue-board' | 'profile';
  headerActions?: ReactNode;
  fitViewport?: boolean;
  children: ReactNode;
};

type MidMenuKey = 'dashboard' | 'salesPerformance' | 'issueBoard';

interface SubMenuItem {
  key: MidMenuKey;
  name: string;
  href: string;
}

const defaultMidMenus: SubMenuItem[] = [
  { key: 'dashboard', name: 'Dashboard', href: '/dashboard' },
  { key: 'salesPerformance', name: 'Sales Performance', href: '/dashboard/sales-performance' },
  { key: 'issueBoard', name: 'Issue Board', href: '/dashboard/issue-board' },
];

/* PEMETAAN UUID JABATAN KE NAMA TAMPILAN */
const positionLabels: Record<string, string> = {
  '40a8e1f1-0713-4e5d-a7af-061b6e5f495c': 'Freight Forwarding Specialist',
  '96c66ea1-44b6-474f-9410-ad992dd14b93': 'HR Administrator',
  '265c9357-105c-437c-a244-6897122f17c1': 'Information Technology',
  '0ec333af-8737-413f-adab-841a3067e485': 'Director',
  '10da1bac-a6a8-472e-a171-e4984ab768d9': 'Accounting Associate',
  '58706b7f-950b-4e71-b066-792fbd91424d': 'Sales Executive',
};

type HeaderProfile = { name: string; position: string };
const guestProfile: HeaderProfile = { name: 'Guest', position: 'Belum login' };
let lastHeaderProfile: { userId: string; profile: HeaderProfile } | null = null;

function getJakartaDateString(): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return `${values.year}-${values.month}-${values.day}`;
}

const breadcrumbLabels: Record<DashboardShellProps['activePage'], string> = {
  dashboard: 'Dashboard',
  'sales-performance': 'Sales Performance',
  'issue-board': 'Issue Board',
  profile: 'Profil pengguna',
};

function MidHeaderBell({ count = 0 }: { count?: number }) {
  return (
    <div
      className="relative flex size-[34px] shrink-0 items-center justify-center rounded-full text-slate-600"
      aria-hidden="true"
    >
      <Bell className="h-[18px] w-[18px] text-slate-600" strokeWidth={2} />
      {count > 0 && (
        <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#e11d48] px-1 text-[10px] font-bold leading-none text-white shadow-2xs">
          {count > 99 ? '99+' : count}
        </span>
      )}
    </div>
  );
}

function MidPillLanguageSwitcher() {
  const [activeLang, setActiveLang] = useState<'EN' | 'ID'>('EN');
  const [wrapperEl, setWrapperEl] = useState<HTMLDivElement | null>(null);

  const detectLangFromElement = (el: HTMLElement): 'EN' | 'ID' | null => {
    const attrs = [
      el.textContent || '',
      el.getAttribute('aria-label') || '',
      el.getAttribute('title') || '',
      el.getAttribute('data-lang') || '',
      el.getAttribute('data-locale') || '',
      el.getAttribute('value') || '',
    ]
      .join(' ')
      .trim()
      .toUpperCase();

    if (!attrs) return null;
    if (
      attrs === 'ID' ||
      attrs.includes('INDONESIA') ||
      /\bID\b/.test(attrs) ||
      /\bINDO\b/.test(attrs)
    ) {
      return 'ID';
    }
    if (
      attrs === 'EN' ||
      attrs.includes('ENGLISH') ||
      /\bEN\b/.test(attrs)
    ) {
      return 'EN';
    }
    return null;
  };

  const syncLanguageFromDom = () => {
    if (!wrapperEl) return;

    const interactiveEls = Array.from(
      wrapperEl.querySelectorAll<HTMLElement>('button, [role="button"], [aria-pressed], [data-active]')
    );

    const activeCandidate = interactiveEls.find(
      (el) =>
        el.getAttribute('aria-pressed') === 'true' ||
        el.getAttribute('aria-current') === 'true' ||
        el.getAttribute('data-active') === 'true' ||
        el.className.includes('active')
    );

    if (activeCandidate) {
      const detected = detectLangFromElement(activeCandidate);
      if (detected) {
        setActiveLang(detected);
        return;
      }
    }

    const text = (wrapperEl.textContent || '').trim().toUpperCase();
    if (text === 'ID' || text.includes('INDONESIA')) {
      setActiveLang('ID');
    } else if (text === 'EN' || text.includes('ENGLISH')) {
      setActiveLang('EN');
    }
  };

  useEffect(() => {
    syncLanguageFromDom();
    if (!wrapperEl) return;

    const observer = new MutationObserver(() => {
      syncLanguageFromDom();
    });

    observer.observe(wrapperEl, {
      attributes: true,
      childList: true,
      subtree: true,
      characterData: true,
    });

    return () => observer.disconnect();
  }, [wrapperEl]);

  const triggerLanguage = (target: 'EN' | 'ID') => {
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
        <BaseLanguageSwitcher />
      </div>

      <div
        role="group"
        aria-label="Language switcher"
        className="inline-flex h-[32px] items-center rounded-full border border-slate-200/90 bg-slate-100 p-0.5 text-[11px] font-bold tracking-wide select-none shadow-2xs"
      >
        <button
          type="button"
          onClick={() => triggerLanguage('EN')}
          aria-pressed={activeLang === 'EN'}
          className={`flex h-full items-center justify-center rounded-full px-2.5 transition-all cursor-pointer ${
            activeLang === 'EN'
              ? '!bg-white !text-slate-900 shadow-2xs'
              : '!bg-transparent !text-slate-400 hover:!text-slate-600'
          }`}
        >
          EN
        </button>
        <button
          type="button"
          onClick={() => triggerLanguage('ID')}
          aria-pressed={activeLang === 'ID'}
          className={`flex h-full items-center justify-center rounded-full px-2.5 transition-all cursor-pointer ${
            activeLang === 'ID'
              ? '!bg-white !text-slate-900 shadow-2xs'
              : '!bg-transparent !text-slate-400 hover:!text-slate-600'
          }`}
        >
          ID
        </button>
      </div>
    </div>
  );
}

export function Sidebar({
  onHide,
  onLogout,
  positionLabel = 'Pengguna',
  signingOut = false,
  logoutError = '',
}: {
  onHide?: () => void;
  onLogout?: () => void;
  positionLabel?: string;
  signingOut?: boolean;
  logoutError?: string;
} = {}) {
  const pathname = usePathname();
  const router = useRouter();
  const t = useUiText();

  const [midOpen, setMidOpen] = useState(true);
  const [localSigningOut, setLocalSigningOut] = useState(false);

  const currentPath = pathname.replace(/\/+$/, '');
  const isBusy = signingOut || localSigningOut;

  const handleNavClick = () => {
    if (onHide && typeof window !== 'undefined' && window.innerWidth < 1024) {
      onHide();
    }
  };

  const handleLogoutClick = async () => {
    if (onLogout) {
      onLogout();
      return;
    }

    if (localSigningOut) return;
    setLocalSigningOut(true);

    try {
      await supabase.auth.signOut({ scope: 'local' }).catch(() => undefined);
      try {
        localStorage.removeItem('andima_user');
      } catch (error) {
        console.error(error);
      }
      router.push('/login');
    } finally {
      setLocalSigningOut(false);
    }
  };

  return (
    <aside
      aria-label="Main Navigation"
      className="flex h-full w-[260px] max-w-[85vw] flex-col justify-between bg-[#0F2342] text-white select-none shadow-xl font-sans"
    >
      <div>
        {/* Brand Header */}
        <div className="flex items-center gap-3 px-4 pt-6 pb-5">
          <img
            src="https://hebbkx1anhila5yf.public.blob.vercel-storage.com/Logo-ANDIMA-wzx4gpZx20EFE5IYcH3jqabixELIo3.png"
            alt="Andima Logo"
            className="h-10 w-12 shrink-0 object-contain drop-shadow"
          />
          <div className="flex flex-col">
            <span className="text-[20px] font-bold tracking-[-0.5px] leading-[28px] text-white">
              ANDIMA
            </span>
            <span className="text-[12px] font-normal leading-[16px] text-[rgba(217,226,252,0.8)]">
              Logistics Suite
            </span>
          </div>
        </div>

        {/* Main Nav Container */}
        <nav className="min-h-0 overflow-y-auto overscroll-contain px-4 pb-4">
          {/* MID Dropdown Header Button */}
          <button
            type="button"
            onClick={() => setMidOpen((value) => !value)}
            className="flex h-[40px] w-full items-center justify-between rounded-[8px] !bg-[#0550d7] hover:!bg-[#0446b8] px-3 text-[14px] font-medium tracking-[0.07px] !text-white shadow-sm transition-colors cursor-pointer"
          >
            <div className="flex items-center gap-2.5">
              <LayoutGrid className="h-[18px] w-[18px] shrink-0 text-white" />
              <span className="truncate text-left text-white">MID</span>
            </div>
            <ChevronDown
              className={`h-4 w-4 shrink-0 text-white transition-transform duration-200 ${
                midOpen ? 'rotate-0' : '-rotate-90'
              }`}
            />
          </button>

          {midOpen && (
            <div className="mt-2.5">
              {/* Active Position / Role Subheading (non-clickable) */}
              <div className="flex h-[40px] w-full items-center rounded-[8px] !bg-[#b0c6d4] px-3 text-[14px] font-medium !text-[#45556c] select-none">
                <span className="truncate">
                  <Text dynamic>{positionLabel}</Text>
                </span>
              </div>

              {/* Submodule Tree */}
              <div className="ml-4 mt-2 border-l border-white/20 pl-2.5 space-y-1">
                {defaultMidMenus.map((item) => {
                  const normalizedHref = item.href.replace(/\/+$/, '');
                  const isActive =
                    item.key === 'dashboard'
                      ? currentPath === '/dashboard'
                      : currentPath === normalizedHref ||
                        currentPath.startsWith(`${normalizedHref}/`);

                  return (
                    <Link
                      key={item.key}
                      href={item.href}
                      onClick={handleNavClick}
                      aria-current={isActive ? 'page' : undefined}
                      className={`flex h-[36px] items-center rounded-[8px] px-3 text-[14px] transition-colors ${
                        isActive
                          ? '!bg-[#b0c6d4] font-medium !text-[#45556c]'
                          : '!bg-transparent font-normal !text-white hover:!bg-white/10'
                      }`}
                    >
                      {isActive && (
                        <span className="mr-2 size-[6px] shrink-0 rounded-full !bg-[#069494]" />
                      )}
                      <span className="truncate">
                        <Text>{item.name}</Text>
                      </span>
                    </Link>
                  );
                })}
              </div>
            </div>
          )}
        </nav>
      </div>

      {/* Logout Footer */}
      <div className="px-4 pb-8 pt-3">
        <button
          type="button"
          onClick={() => {
            void handleLogoutClick();
          }}
          disabled={isBusy}
          aria-label={t('Logout')}
          className="flex h-[40px] w-full items-center justify-center rounded-full border-2 border-[#d9364f] !bg-transparent hover:!bg-[#d9364f] text-[16px] font-medium !text-[#d9364f] hover:!text-white transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d9364f] cursor-pointer disabled:opacity-60"
        >
          <span>
            <Text dynamic>{isBusy ? 'Keluar…' : 'Logout'}</Text>
          </span>
        </button>
        {logoutError && (
          <p role="alert" className="mt-2 text-[10px] text-rose-200">
            <Text dynamic>{logoutError}</Text>
          </p>
        )}
      </div>
    </aside>
  );
}

export default function DashboardShell(props: DashboardShellProps) {
  const neonSession = useContext(NeonMidPreview);
  if (neonSession) return <div className="min-w-0">{props.children}</div>;
  return <SupabaseDashboardShell {...props} />;
}

function SupabaseDashboardShell({
  activePage,
  headerActions,
  children,
  fitViewport = false,
}: DashboardShellProps) {
  const router = useRouter();
  const [signingOut, setSigningOut] = useState(false);
  const [logoutError, setLogoutError] = useState('');
  const [profile, setProfile] = useState<HeaderProfile>(() => lastHeaderProfile?.profile ?? { name: 'Memuat…', position: '' });
  const [isSidebarOpen, setIsSidebarOpen] = useState<boolean>(false);

  // FIX: sidebar kebuka default cuma di layar laptop (>=1024px). HP & tablet pakai overlay.
  useEffect(() => {
    if (typeof window !== 'undefined' && window.innerWidth >= 1024) {
      setIsSidebarOpen(true);
    }
  }, []);

  async function handleLogout() {
    if (signingOut) return;

    setSigningOut(true);
    setLogoutError('');

    // mencatat waktu logout untuk MID usahakan tolong jangan diganggu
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
    // mencatat waktu logout untuk MID usahakan tolong jangan diganggu

    try {
      await trackActivityAndWait('Register', 'Kembali ke Landing Page dari dashboard MID.');
      router.push('/landing-page');
    } catch (error) {
      console.error('Gagal kembali ke Landing Page:', error);
      setLogoutError('Gagal kembali ke Landing Page. Silakan coba lagi.');
      setSigningOut(false);
    }
  }

  useEffect(() => {
    let disposed = false;
    let revision = 0;
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_OUT' || (lastHeaderProfile && session?.user.id !== lastHeaderProfile.userId)) {
        ++revision;
        lastHeaderProfile = null;
        setProfile(guestProfile);
      }
    });

    if (typeof window !== 'undefined') {
      const today = getJakartaDateString();
      const lastLoginDate = localStorage.getItem('last_login_date');

      if (lastLoginDate && lastLoginDate !== today) {
        console.warn('Hari telah berganti. Sesi otomatis diakhiri.');
        localStorage.removeItem('last_login_date');
        sessionStorage.removeItem('tab-auth');
        void supabase.auth.signOut().finally(() => {
          window.location.replace('/login?reason=day_changed');
        });
        return () => { disposed = true; ++revision; subscription.unsubscribe(); };
      }

      if (!lastLoginDate) {
        localStorage.setItem('last_login_date', today);
      }
    }

    async function loadProfile(request: number) {
      const isCurrent = () => !disposed && request === revision;
      let fallback = guestProfile;
      try {
        const {
          data: { user },
          error,
        } = await supabase.auth.getUser();
        if (!isCurrent()) return;
        if (error || !user) {
          lastHeaderProfile = null;
          setProfile(guestProfile);
          return;
        }

        const metadataName = user.user_metadata?.full_name;
        fallback = {
          name:
            typeof metadataName === 'string' && metadataName.trim()
              ? metadataName.trim()
              : user.email || 'Pengguna',
          position: positionLabels[user.user_metadata?.position_id] || '',
        };
        if (lastHeaderProfile?.userId === user.id) fallback = lastHeaderProfile.profile;
        setProfile(fallback);

        const query = supabase.from('b2_register').select('full_name, position_id');
        const { data, error: profileError } = await (user.email
          ? query.eq('email', user.email)
          : query.eq('id', user.id)
        ).maybeSingle();
        if (!isCurrent()) return;
        if (!profileError && data) {
          const resolvedProfile = {
            name: data.full_name?.trim() || fallback.name,
            position: positionLabels[data.position_id] || fallback.position || 'Pengguna',
          };
          lastHeaderProfile = { userId: user.id, profile: resolvedProfile };
          setProfile(resolvedProfile);
        }
      } catch {
        if (isCurrent()) setProfile(fallback);
      }
    }

    const request = ++revision;
    void loadProfile(request);

    return () => {
      disposed = true;
      ++revision;
      subscription.unsubscribe();
    };
  }, []);

  const displayName = profile.name === 'Memuat…' ? 'Memuat…' : profile.name.trim() || 'Guest';
  const initial = displayName.charAt(0).toUpperCase() || 'G';
  const roleLabel = profile.position || '…';
  const currentBreadcrumb = breadcrumbLabels[activePage];
  const breadcrumbs =
    activePage === 'profile'
      ? ['MID', currentBreadcrumb]
      : ['MID', roleLabel, currentBreadcrumb];

  return (
    // FIX: w-screen -> w-full (w-screen ikut menghitung scrollbar, bikin geser horizontal di Windows)
    <main className="relative flex h-dvh w-full overflow-hidden bg-black m-0 p-0 box-border">
      {/* FIX: backdrop tampil sampai di bawah lg (1024px) */}
      {isSidebarOpen && (
        <div
          onClick={() => setIsSidebarOpen(false)}
          aria-hidden="true"
          className="fixed inset-0 z-30 bg-slate-900/45 backdrop-blur-[2px] lg:hidden"
        />
      )}

      {/* FIX: sidebar jadi overlay di HP & tablet, baru "nempel" di layar laptop (lg) */}
      {isSidebarOpen && (
        <div className="fixed inset-y-0 left-0 z-40 h-dvh shrink-0 lg:relative">
          <Sidebar
            onHide={() => setIsSidebarOpen(false)}
            onLogout={() => {
              void handleLogout();
            }}
            positionLabel={roleLabel}
            signingOut={signingOut}
            logoutError={logoutError}
          />
        </div>
      )}

      <section className="flex h-dvh min-w-0 flex-1 flex-col overflow-hidden bg-white box-border">
        {/* TOP BAR / HEADER */}
        <header className="sticky top-0 z-30 flex min-h-[56px] w-full shrink-0 items-center justify-between gap-2 sm:gap-3 border-b border-slate-200 bg-white px-3 sm:px-6 py-2 text-slate-900 shadow-2xs box-border">
          {/* Left: Hamburger + ANDIMA MID + Divider + Breadcrumbs */}
          <div className="flex min-w-0 flex-1 items-center gap-2 sm:gap-3">
            <button
              type="button"
              onClick={() => setIsSidebarOpen((prev) => !prev)}
              aria-label="Toggle navigation"
              className="flex size-[36px] shrink-0 items-center justify-center rounded-[8px] !bg-[#1565d8] !text-white shadow-xs transition-colors hover:!bg-[#0f52b8] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1565d8]/40 cursor-pointer"
            >
              <Menu className="h-[18px] w-[18px] text-white" strokeWidth={2.2} />
            </button>

            <span className="hidden md:inline font-bold text-slate-900 text-[15px] tracking-tight whitespace-nowrap">
              ANDIMA MID
            </span>

            <span
              className="hidden md:inline text-slate-300 font-light select-none text-sm mx-1"
              aria-hidden="true"
            >
              |
            </span>

            {/* Compact breadcrumb (HP & Tablet saat ruang sempit): tampilkan nama halaman aktif saja */}
            <span className="lg:hidden truncate text-[13px] font-semibold text-[#1565d8]">
              <Text dynamic>{breadcrumbs[breadcrumbs.length - 1]}</Text>
            </span>

            {/* Full breadcrumb path (Layar lebar ≥ 1024px): satu baris rapi tanpa wrap */}
            <nav
              aria-label="Breadcrumb"
              className="hidden lg:flex min-w-0 flex-nowrap items-center overflow-hidden text-[13px] font-medium whitespace-nowrap"
            >
              {breadcrumbs.map((label, index) => {
                const isLast = index === breadcrumbs.length - 1;
                const content =
                  index === 0 ? (
                    <Link
                      href="/dashboard"
                      className={`truncate no-underline transition-colors ${
                        isLast
                          ? 'font-semibold text-[#1565d8]'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {label}
                    </Link>
                  ) : (
                    <span
                      className={`truncate ${
                        isLast ? 'font-semibold text-[#1565d8]' : 'text-slate-600'
                      }`}
                    >
                      <Text dynamic>{label}</Text>
                    </span>
                  );

                return (
                  <span
                    key={`${label}-${index}`}
                    className={`flex items-center ${isLast ? 'min-w-0' : 'shrink-0'}`}
                  >
                    {index > 0 && (
                      <span className="text-slate-400 mx-1.5 text-xs select-none">/</span>
                    )}
                    {content}
                  </span>
                );
              })}
            </nav>
          </div>

          {/* Right: Language Switcher + Divider + Bell + Divider + User Profile */}
          <div className="flex shrink-0 items-center gap-2 sm:gap-3.5">
            {headerActions}

            <MidPillLanguageSwitcher />

            <div className="hidden sm:block h-5 w-px bg-slate-200" aria-hidden="true" />

            <MidHeaderBell count={0} />

            <div className="hidden sm:block h-5 w-px bg-slate-200" aria-hidden="true" />

            <Link
              href="/profile"
              aria-label={`Buka profil: ${profile.name}`}
              aria-live="polite"
              className="flex items-center gap-2 sm:gap-2.5 rounded-lg no-underline focus-visible:outline-2 focus-visible:outline-[#1565d8]"
            >
              <div
                aria-hidden="true"
                title={`${displayName} (${roleLabel})`}
                className="flex size-[34px] shrink-0 items-center justify-center rounded-full bg-[#1565d8] text-[13px] font-bold text-white shadow-xs"
              >
                {initial}
              </div>
              <div className="hidden sm:flex flex-col text-left leading-tight">
                <span
                  className="max-w-[180px] truncate text-[13px] font-semibold text-slate-900 leading-tight"
                  title={profile.name}
                >
                  {displayName}
                </span>
                <span className="text-[11px] font-normal text-slate-400">
                  <Text dynamic>{roleLabel}</Text>
                </span>
              </div>
            </Link>
          </div>
        </header>

        {/* KONTEN HALAMAN */}
        {/* FIX: <main> di dalam <main> diganti <div> (HTML invalid) */}
        <div
          className={`min-h-0 flex-1 bg-[#f1f3fc] box-border ${
            activePage === 'dashboard'
              ? 'overflow-y-auto overflow-x-hidden p-2'
              : fitViewport
                ? 'mid-viewport-main overflow-y-auto overflow-x-hidden p-3'
                : 'overflow-y-auto overflow-x-hidden p-3'
          }`}
        >
          {children}
        </div>
      </section>
    </main>
  );
}