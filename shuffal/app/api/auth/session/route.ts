import { createClient } from '@supabase/supabase-js';
import { getSessionActor } from '@/lib/server-auth';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY || '';

export async function GET(request: Request) {
  if (!supabaseUrl || !serviceRoleKey) {
    return Response.json({ error: 'Authentication is temporarily unavailable' }, { status: 503 });
  }

  const supabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  try {
    const actor = await getSessionActor(supabase, request);
    if (!actor) return Response.json({ error: 'Authentication required' }, { status: 401 });
    if (!actor.isVerified) return Response.json({ error: 'Account verification is required' }, { status: 403 });

    const { data: user, error } = await supabase
      .from('users')
      .select('id, cse_id, name, email, year, department, created_at, is_verified')
      .eq('id', actor.id)
      .single();
    if (error) throw error;

    return Response.json({
      user: {
        id: user.id,
        cseId: user.cse_id,
        name: user.name,
        email: user.email,
        role: actor.role,
        year: user.year,
        department: user.department,
        created_at: user.created_at,
        is_verified: user.is_verified,
      },
    }, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (error) {
    console.error('Session refresh failed:', error);
    return Response.json({ error: 'Could not verify your session' }, { status: 500 });
  }
}
