import { supabase } from '@/lib/supabaseClient';

export type MidDashboardSummary = {
  employees: number;
  vacancies: number;
  kpis: number;
  customers: number;
  completedTasks: number;
  profit: number;
  outstanding: number;
  highRisk: number;
};

export async function fetchMidReport<T>(path: string, signal?: AbortSignal, neonSession = false): Promise<T> {
  const headers = new Headers();
  if (!neonSession) {
    const { data: { session }, error } = await supabase.auth.getSession();
    signal?.throwIfAborted();
    if (error) throw error;
    if (!session) throw new Error('Sesi login tidak ditemukan.');
    headers.set('Authorization', `Bearer ${session.access_token}`);
  }

  const response = await fetch(path, {
    headers,
    cache: 'no-store',
    signal,
  });
  const result = await response.json() as { data?: T; error?: string };
  if (!response.ok || result.data === undefined) throw new Error(result.error || 'Data MID gagal dimuat.');
  return result.data;
}
