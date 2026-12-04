import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import { IT_DEPARTMENT_ID } from '@/lib/activity';
import { getLoginDestination } from '@/lib/loginDestination';

export async function checkReportAccess(client: SupabaseClient, token: string, system: 'MID' | 'SMKI') {
  const { data: { user }, error } = await client.auth.getUser(token);
  if (error || !user) return 401;

  const { data: profile, error: profileError } = await client
    .from('b2_register')
    .select('position_id, departement_id, is_active')
    .eq('id', user.id)
    .maybeSingle();
  if (profileError) return 503;
  if (!profile || profile.is_active === false) return 403;

  const destination = getLoginDestination(profile.position_id);
  const allowed = system === 'MID'
    ? destination === '/dashboard'
    : destination === '/smki/dashboard' || profile.departement_id === IT_DEPARTMENT_ID;
  return allowed ? 200 : 403;
}
