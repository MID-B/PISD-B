import { createClient } from '@supabase/supabase-js';
import { useNeonMidReads } from '@/lib/mid-data-source';
import { readNeon } from '@/lib/neon';
import { checkNeonMidSession, getNeonAuthPreview } from '@/lib/neon-auth';
import { checkReportAccess } from '@/lib/report-access';

export const runtime = 'nodejs';

async function readNeonReport() {
  const data = await readNeon((tx) => tx.$queryRaw`
    SELECT reference_code, issue, description, note, date, status, priority, due_date, pic_id, pic_name, source
    FROM public.b1_vw_universal_issue
    ORDER BY date DESC NULLS FIRST
  `);
  return Response.json({ data }, { headers: { 'Cache-Control': 'private, no-store' } });
}

export async function GET(request: Request) {
  const token = request.headers.get('authorization')?.match(/^Bearer\s+(\S+)$/i)?.[1];
  if (!token) {
    try {
      const neonAuth = getNeonAuthPreview();
      const status = neonAuth ? await checkNeonMidSession(neonAuth) : 401;
      if (status === 200) return await readNeonReport();
      return Response.json({ error: 'Akses laporan MID ditolak.' }, { status });
    } catch {
      return Response.json({ error: 'Laporan MID gagal dimuat.' }, { status: 500 });
    }
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) {
    return Response.json({ error: 'Konfigurasi Supabase belum tersedia.' }, { status: 500 });
  }

  try {
    const supabase = createClient(url, anonKey, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
      global: { headers: { Authorization: `Bearer ${token}` } },
    });
    if (useNeonMidReads) {
      const status = await checkReportAccess(supabase, token, 'MID');
      if (status !== 200) return Response.json({ error: 'Akses laporan MID ditolak.' }, { status });
      return await readNeonReport();
    }
    const { data: { user }, error: authError } = await supabase.auth.getUser(token);
    if (authError || !user) {
      return Response.json({ error: 'Tidak terautentikasi.' }, { status: 401 });
    }

    const { data, error } = await supabase
      .from('b1_vw_universal_issue')
      .select('reference_code, issue, description, note, date, status, priority, due_date, pic_id, pic_name, source')
      .order('date', { ascending: false });

    if (error) {
      console.error('Gagal membaca b1_vw_universal_issue untuk dashboard MID.', { code: error.code });
      return Response.json({ error: 'Data Issue Board gagal dimuat.' }, { status: 500 });
    }

    return Response.json({ data: data ?? [] }, { headers: { 'Cache-Control': 'no-store' } });
  } catch {
    return Response.json({ error: 'Data Issue Board gagal dimuat.' }, { status: 500 });
  }
}
