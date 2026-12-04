import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getNeonAuthPreview, getNeonAuthProfile } from '@/lib/neon-auth';
import { readNeon } from '@/lib/neon';
import RegistrationForm from './registration-form';

export const dynamic = 'force-dynamic';

export default async function NeonRegistrationPage() {
  const auth = getNeonAuthPreview();
  if (!auth) notFound();
  const profile = await getNeonAuthProfile(auth);
  const references = profile.status === 'allowed' && profile.canRegister
    ? await readNeon(async (db) => ({
      departments: await db.$queryRaw<{ id: string; name: string }[]>`
        SELECT id, name FROM public.d3_departments ORDER BY name
      `,
      positions: await db.$queryRaw<{ id: string; title: string; department_id: string | null; is_global: boolean }[]>`
        SELECT id, title, department_id, is_global FROM public.d3_positions ORDER BY title
      `,
    }))
    : null;
  return (
    <main className="mx-auto max-w-xl px-6 py-10">
      <Link href="/login" className="text-sm text-blue-700">Kembali ke login</Link>
      <h1 className="my-4 text-xl font-semibold">Daftarkan karyawan</h1>
      {references ? <RegistrationForm {...references} /> : <p>Masuk sebagai admin IT untuk mendaftarkan karyawan.</p>}
    </main>
  );
}
