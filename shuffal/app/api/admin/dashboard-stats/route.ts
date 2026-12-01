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

    const [users, activeEvents, pendingUsers, pendingEvents, certificates] = await Promise.all([
      supabase.from('users').select('id', { count: 'exact', head: true }),
      supabase.from('events').select('id', { count: 'exact', head: true }).eq('approval_status', 'approved'),
      supabase.from('users').select('id', { count: 'exact', head: true }).eq('is_verified', false),
      supabase.from('events').select('id', { count: 'exact', head: true }).eq('approval_status', 'pending'),
      supabase.from('certificates').select('id', { count: 'exact', head: true }),
    ]);

    const result = [users, activeEvents, pendingUsers, pendingEvents, certificates].find((item) => item.error);
    if (result?.error) throw result.error;

    return Response.json({
      stats: {
        totalMembers: users.count || 0,
        activeEvents: activeEvents.count || 0,
        pendingApprovals: pendingUsers.count || 0,
        pendingEventApprovals: pendingEvents.count || 0,
        totalCertificates: certificates.count || 0,
      },
    }, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (error) {
    console.error('Admin dashboard stats request failed:', error);
    return Response.json({ error: 'Could not load dashboard statistics' }, { status: 500 });
  }
}
