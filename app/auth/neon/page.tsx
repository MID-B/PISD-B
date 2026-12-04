import { notFound } from 'next/navigation';
import Link from 'next/link';
import { getNeonAuthPreview, getNeonAuthProfile } from '@/lib/neon-auth';
import NeonSignIn from './sign-in';
import LogActivity from '@/app/smki/log-activity';
import SalesPerformance from '@/app/dashboard/sales-performance/page';
import MidDashboard from '@/app/dashboard/page';
import IssueBoardPage from '@/app/dashboard/issue-board/page';
import { NeonMidPreviewProvider } from '@/app/dashboard/neon-preview-context';
import NeonPageVisit from './page-visit';
import DemoPasswordForm from './demo-password-form';

export const dynamic = 'force-dynamic';

export default async function NeonAuthPreviewPage({ searchParams }: PageProps<'/auth/neon'>) {
  const auth = getNeonAuthPreview();
  if (!auth) notFound();

  const account = await getNeonAuthProfile(auth).catch(() => ({ status: 'unavailable' } as const));
  const { mode, view } = await searchParams;
  const midAccess = account.status === 'allowed' && account.system === 'MID';
  const smkiAccess = account.status === 'allowed' && account.canAccessSmki;
  const midPath = view === 'sales-performance' ? '/dashboard/sales-performance'
    : view === 'issue-board' ? '/dashboard/issue-board' : '/dashboard';

  return (
    <main className="mx-auto flex min-h-screen max-w-7xl flex-col justify-center px-6 py-10">
      <section className="mx-auto w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 text-slate-900 shadow-sm">
        <h1 className="text-xl font-semibold">Uji login Andima</h1>
        {account.status === 'allowed' && (
          <div className="mt-4 space-y-2">
            <p>{account.name}, sesi dan profil aktif terverifikasi{account.system ? ` untuk akses ${account.system}` : ''}.</p>
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
              <dt className="text-slate-600">Posisi</dt><dd>{account.position ?? '—'}</dd>
              <dt className="text-slate-600">Departemen</dt><dd>{account.department ?? '—'}</dd>
            </dl>
          </div>
        )}
        {account.status === 'denied' && (
          <p className="mt-4" role="alert">Sesi ini belum terhubung ke profil aktif yang terverifikasi.</p>
        )}
        {account.status === 'unavailable' && (
          <p className="mt-4" role="alert">Sesi belum bisa diperiksa. Muat ulang halaman untuk mencoba lagi.</p>
        )}
        {account.status !== 'unavailable' && <NeonSignIn signedIn={account.status !== 'signed-out'} reset={mode === 'reset'} />}
        {account.status === 'allowed' && account.canRegister && (
          <>
            <Link href="/register" className="mt-4 inline-block text-sm text-blue-700">Daftarkan karyawan</Link>
            <DemoPasswordForm />
          </>
        )}
      </section>
      {midAccess && (
        <NeonMidPreviewProvider>
          <nav aria-label="Laporan MID" className="my-4 flex flex-wrap gap-3">
            <Link href="/auth/neon" className="text-blue-700 underline">Dashboard</Link>
            <Link href="/auth/neon?view=sales-performance" className="text-blue-700 underline">Sales Performance</Link>
            <Link href="/auth/neon?view=issue-board" className="text-blue-700 underline">Issue Board</Link>
          </nav>
          <NeonPageVisit path={midPath} />
          {view === 'sales-performance' && <SalesPerformance />}
          {view === 'issue-board' && <IssueBoardPage />}
          {midPath === '/dashboard' && <MidDashboard />}
        </NeonMidPreviewProvider>
      )}
      {smkiAccess && (
        <>
          <NeonPageVisit path="/smki/dashboard" />
          <LogActivity active source="neon" />
        </>
      )}
    </main>
  );
}
