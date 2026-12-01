import { createClient } from '@supabase/supabase-js';
import { hashPassword } from '@/lib/auth-utils';
import { getSessionActor, hasVerifiedRole } from '@/lib/server-auth';
import { enforceRateLimits, rateLimitIdentifier, rateLimitIp } from '@/lib/rate-limit';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY || '';

function getSupabase() {
  if (!supabaseUrl || !serviceRoleKey) return null;
  return createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export async function POST(request: Request) {
  try {
    const { action = 'request', newPassword, requestId } = await request.json();
    const supabase = getSupabase();

    if (!supabase) {
      return Response.json({ error: 'Supabase not configured' }, { status: 500 });
    }

    const actor = await getSessionActor(supabase, request);
    if (!actor) return Response.json({ error: 'Authentication required' }, { status: 401 });

    if (action === 'request') {
      const limited = await enforceRateLimits(request, 'auth.password-change', [
        rateLimitIp(10, 900),
        rateLimitIdentifier(actor.id, 5, 3600),
      ]);
      if (limited) return limited;

      if (typeof newPassword !== 'string' || newPassword.length < 6) {
        return Response.json({ error: 'A valid new password of at least 6 characters is required' }, { status: 400 });
      }

      const passwordHash = await hashPassword(newPassword);
      const { error } = await supabase.from('password_change_requests').insert({
        user_id: actor.id,
        password_hash: passwordHash,
        status: 'pending',
      });

      if (error) {
        console.error('Password request insert error:', error);
        if (error.code === 'PGRST205') {
          return Response.json({
            error: 'Password approval is not configured in Supabase. Run supabase/migrations/010_repair_account_settings_and_password_requests.sql in the Supabase SQL Editor, then refresh this page.',
          }, { status: 503 });
        }
        return Response.json({ error: `Could not create password change request: ${error.message}` }, { status: 500 });
      }

      return Response.json({ success: true, status: 'pending' });
    }

    if (!requestId || !['approve', 'reject'].includes(action)) {
      return Response.json({ error: 'Request ID and a valid action are required' }, { status: 400 });
    }

    if (!hasVerifiedRole(actor, ['admin', 'faculty'])) {
      return Response.json({ error: 'Only a verified admin can review password requests' }, { status: 403 });
    }

    const { data: changeRequest, error: requestError } = await supabase
      .from('password_change_requests')
      .select('id, user_id, password_hash, status')
      .eq('id', requestId)
      .eq('status', 'pending')
      .maybeSingle();

    if (requestError || !changeRequest) {
      return Response.json({ error: 'Password change request is no longer pending' }, { status: 404 });
    }

    if (action === 'approve') {
      const { error: updateError } = await supabase
        .from('users')
        .update({ password_hash: changeRequest.password_hash, updated_at: new Date().toISOString() })
        .eq('id', changeRequest.user_id);

      if (updateError) {
        return Response.json({ error: 'Could not apply password change' }, { status: 500 });
      }

      const passwordChangeLog: { user_id: string; changed_by: string } = { user_id: changeRequest.user_id, changed_by: actor.id };
      await supabase.from('password_change_logs').insert(passwordChangeLog);
    }

    const reviewValues: { status: string; reviewed_by?: string; reviewed_at: string } = {
      status: action === 'approve' ? 'approved' : 'rejected',
      reviewed_at: new Date().toISOString(),
    };
    reviewValues.reviewed_by = actor.id;

    const { error: reviewError } = await supabase
      .from('password_change_requests')
      .update(reviewValues)
      .eq('id', requestId)
      .eq('status', 'pending');

    if (reviewError) {
      return Response.json({ error: 'Could not update request status' }, { status: 500 });
    }

    return Response.json({ success: true, status: action === 'approve' ? 'approved' : 'rejected' });
  } catch (error) {
    console.error('Password change request error:', error);
    return Response.json({ error: 'Password change request failed' }, { status: 500 });
  }
}

export async function GET(request: Request) {
  try {
    const supabase = getSupabase();
    if (!supabase) return Response.json({ error: 'Supabase not configured' }, { status: 500 });

    const actor = await getSessionActor(supabase, request);
    if (!hasVerifiedRole(actor, ['admin', 'faculty'])) {
      return Response.json({ error: 'Only a verified admin can view password requests' }, { status: 403 });
    }

    const { data, error } = await supabase
      .from('password_change_requests')
      .select('id, user_id, status, created_at, users!password_change_requests_user_id_fkey(name, email, cse_id)')
      .eq('status', 'pending')
      .order('created_at', { ascending: false });

    if (error) {
      console.error('Password request list query error:', error);
      return Response.json({ error: `Could not load password requests: ${error.message}` }, { status: 500 });
    }
    return Response.json({ requests: data || [] });
  } catch (error) {
    console.error('Password request list error:', error);
    return Response.json({ error: 'Could not load password requests' }, { status: 500 });
  }
}
