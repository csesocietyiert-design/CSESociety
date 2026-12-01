import type { SupabaseClient } from '@supabase/supabase-js';
import { getSessionUserId } from '@/lib/session';
import { getTrustedUserRole } from '@/lib/role-claims';

export interface SessionActor {
  id: string;
  role: string;
  isVerified: boolean;
}

export async function getSessionActor(supabase: SupabaseClient, request: Request): Promise<SessionActor | null> {
  const userId = getSessionUserId(request);
  if (!userId) return null;

  const { data: user, error } = await supabase
    .from('users')
    .select('id, is_verified')
    .eq('id', userId)
    .maybeSingle();

  if (error) {
    throw new Error(`Could not validate session user: ${error.message}`);
  }
  if (!user) return null;

  return {
    id: user.id,
    role: (await getTrustedUserRole(supabase, user.id)).trim().toLowerCase(),
    isVerified: user.is_verified === true,
  };
}

export function hasVerifiedRole(actor: SessionActor | null, roles: readonly string[]): actor is SessionActor {
  return Boolean(actor?.isVerified && roles.includes(actor.role));
}
