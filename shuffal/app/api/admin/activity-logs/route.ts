import { createClient } from '@supabase/supabase-js';
import { getSessionActor, hasVerifiedRole } from '@/lib/server-auth';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY || '';

export async function GET(request: Request) {
  if (!supabaseUrl || !serviceRoleKey) {
    return Response.json({ error: 'Supabase is not configured' }, { status: 503 });
  }

  const supabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  try {
    const actor = await getSessionActor(supabase, request);
    if (!hasVerifiedRole(actor, ['admin'])) return Response.json({ error: 'Admin access required' }, { status: 403 });

    const { data, error } = await supabase
      .from('activity_logs')
      .select('id, user_id, action, description, entity_type, entity_id, created_at')
      .order('created_at', { ascending: false })
      .limit(10);
    if (error) throw error;

    return Response.json({ activityLogs: data || [] }, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (error) {
    console.error('Activity log request failed:', error);
    return Response.json({ error: 'Could not load activity logs' }, { status: 500 });
  }
}
