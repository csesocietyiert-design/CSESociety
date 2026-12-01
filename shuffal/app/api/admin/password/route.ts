import { createClient } from '@supabase/supabase-js';
import { hashPassword } from '@/lib/auth-utils';
import { getSessionActor, hasVerifiedRole } from '@/lib/server-auth';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY || '';

function getSupabase() {
  if (!supabaseUrl || !serviceRoleKey) return null;
  return createClient(supabaseUrl, serviceRoleKey, { auth: { persistSession: false, autoRefreshToken: false } });
}

export async function GET(request: Request) {
  try {
    const params = new URL(request.url).searchParams;
    const cseId = params.get('cseId')?.trim();
    const supabase = getSupabase();
    if (!supabase) return Response.json({ error: 'Supabase not configured' }, { status: 500 });
    if (!cseId) return Response.json({ error: 'Student CSE ID is required' }, { status: 400 });

    const actor = await getSessionActor(supabase, request);
    if (!hasVerifiedRole(actor, ['admin'])) return Response.json({ error: 'Only a verified admin can change member passwords' }, { status: 403 });

    const { data: user, error } = await supabase.from('users').select('id, cse_id, name, email, role, year, department, is_verified').eq('cse_id', cseId).maybeSingle();
    if (error) return Response.json({ error: 'Could not search students' }, { status: 500 });
    if (!user) return Response.json({ error: 'No student found with that CSE ID' }, { status: 404 });
    return Response.json({ user });
  } catch (error) {
    console.error('Admin password lookup error:', error);
    return Response.json({ error: 'Student lookup failed' }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const { targetUserId, newPassword } = await request.json();
    const supabase = getSupabase();
    if (!supabase) return Response.json({ error: 'Supabase not configured' }, { status: 500 });
    if (!targetUserId || typeof newPassword !== 'string' || newPassword.length < 6) return Response.json({ error: 'Target user and a password of at least 6 characters are required' }, { status: 400 });

    const actor = await getSessionActor(supabase, request);
    if (!hasVerifiedRole(actor, ['admin'])) return Response.json({ error: 'Only a verified admin can change member passwords' }, { status: 403 });

    const passwordHash = await hashPassword(newPassword);
    const { error: updateError } = await supabase.from('users').update({ password_hash: passwordHash, updated_at: new Date().toISOString() }).eq('id', targetUserId);
    if (updateError) return Response.json({ error: `Could not update password: ${updateError.message}` }, { status: 500 });

    const { error: logError } = await supabase.from('password_change_logs').insert({ user_id: targetUserId, changed_by: actor.id });
    if (logError) return Response.json({ error: `Password updated, but audit log failed: ${logError.message}` }, { status: 500 });
    return Response.json({ success: true });
  } catch (error) {
    console.error('Admin password update error:', error);
    return Response.json({ error: 'Admin password update failed' }, { status: 500 });
  }
}
