import { createClient } from '@supabase/supabase-js';
import { getSessionActor, hasVerifiedRole } from '@/lib/server-auth';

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
    const { userId } = await request.json();
    const supabase = getSupabase();

    if (!supabase) return Response.json({ error: 'Supabase not configured' }, { status: 500 });
    if (!userId) return Response.json({ error: 'Member ID is required' }, { status: 400 });

    const actor = await getSessionActor(supabase, request);
    if (!hasVerifiedRole(actor, ['admin', 'faculty'])) {
      return Response.json({ error: 'Only a verified admin or faculty user can approve members' }, { status: 403 });
    }

    const { data: member, error: memberError } = await supabase
      .from('users')
      .select('id, is_verified')
      .eq('id', userId)
      .maybeSingle();

    if (memberError) throw memberError;
    if (!member) return Response.json({ error: 'Member was not found' }, { status: 404 });
    if (member.is_verified) return Response.json({ success: true, alreadyVerified: true });

    const approvalUpdate: { is_verified: boolean; verified_at: string; verified_by?: string; updated_at: string } = {
      is_verified: true,
      verified_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };
    approvalUpdate.verified_by = actor.id;

    const { error: updateError } = await supabase
      .from('users')
      .update(approvalUpdate)
      .eq('id', userId)
      .eq('is_verified', false);

    if (updateError) {
      console.error('Member approval update error:', updateError);
      return Response.json({ error: `Could not approve member: ${updateError.message}` }, { status: 409 });
    }

    return Response.json({ success: true });
  } catch (error) {
    console.error('Member approval error:', error);
    return Response.json({ error: error instanceof Error ? error.message : 'Member approval failed' }, { status: 500 });
  }
}

export async function GET(request: Request) {
  try {
    const supabase = getSupabase();
    if (!supabase) return Response.json({ error: 'Supabase not configured' }, { status: 503 });

    const actor = await getSessionActor(supabase, request);
    if (!hasVerifiedRole(actor, ['admin', 'faculty'])) {
      return Response.json({ error: 'Only a verified admin or faculty user can review pending members' }, { status: 403 });
    }

    const { data, error } = await supabase
      .from('users')
      .select('id, cse_id, name, email, year, role, department, profile_image_url, admission_year, phone, bio, is_verified, created_at')
      .eq('is_verified', false)
      .order('created_at', { ascending: false });
    if (error) throw error;

    return Response.json({ users: data || [] }, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (error) {
    console.error('Pending member list error:', error);
    return Response.json({ error: 'Could not load pending members' }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  try {
    const { userIds: requestedUserIds } = await request.json();
    const userIds = Array.isArray(requestedUserIds)
      ? [...new Set(requestedUserIds.filter((id): id is string => typeof id === 'string' && id.trim().length > 0))]
      : [];
    const supabase = getSupabase();

    if (!supabase) return Response.json({ error: 'Supabase not configured' }, { status: 500 });
    if (userIds.length === 0) {
      return Response.json({ error: 'Pending member IDs are required' }, { status: 400 });
    }

    const actor = await getSessionActor(supabase, request);
    if (!hasVerifiedRole(actor, ['admin', 'faculty'])) {
      return Response.json({ error: 'Only a verified admin or faculty user can remove pending members' }, { status: 403 });
    }

    const { data: deletedMembers, error: deleteError } = await supabase
      .from('users')
      .delete()
      .in('id', userIds)
      .eq('is_verified', false)
      .select('id');

    if (deleteError) throw deleteError;

    const deletedIds = (deletedMembers || []).map((member) => member.id);
    if (deletedIds.length === 0) {
      return Response.json({ error: 'No pending accounts were found to remove' }, { status: 404 });
    }

    const deletedIdSet = new Set(deletedIds);
    const skippedIds = userIds.filter((id) => !deletedIdSet.has(id));
    return Response.json({ success: true, deletedIds, skippedIds });
  } catch (error) {
    console.error('Pending member removal error:', error);
    return Response.json({ error: error instanceof Error ? error.message : 'Pending member removal failed' }, { status: 500 });
  }
}
