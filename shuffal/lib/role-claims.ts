import type { SupabaseClient } from '@supabase/supabase-js';

export async function getTrustedUserRole(supabase: SupabaseClient, userId: string): Promise<string> {
  const { data, error } = await supabase
    .from('user_role_assignments')
    .select('role')
    .eq('user_id', userId)
    .maybeSingle();

  if (error) {
    throw new Error(`Could not validate user role: ${error.message}`);
  }

  const role = data?.role?.trim().toLowerCase();
  return role === 'yearrep' ? 'year_representative' : role || 'member';
}
