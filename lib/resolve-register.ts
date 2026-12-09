import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';

// Auth IDs are not always equal to employee record IDs. Never link by email.
export async function resolveRegister(client: SupabaseClient, authUserId: string) {
  const linked = await client.from('b2_register').select('id, is_active')
    .eq('auth_user_id', authUserId).maybeSingle();
  if (linked.error || linked.data) return linked;
  return client.from('b2_register').select('id, is_active')
    .eq('id', authUserId).is('auth_user_id', null).maybeSingle();
}
