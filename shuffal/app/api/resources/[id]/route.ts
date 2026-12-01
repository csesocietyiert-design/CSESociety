import { createClient } from '@supabase/supabase-js';
import { NextRequest, NextResponse } from 'next/server';
import { logActivity } from '@/lib/activity-logger';
import { getSessionActor, hasVerifiedRole } from '@/lib/server-auth';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
const supabase = createClient(supabaseUrl, supabaseServiceKey, { auth: { persistSession: false } });

export async function DELETE(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const actor = await getSessionActor(supabase, request);
    if (!actor) return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
    if (!hasVerifiedRole(actor, ['admin'])) return NextResponse.json({ error: 'Only admins can remove resources' }, { status: 403 });

    const { error } = await supabase.from('resources').delete().eq('id', id);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    await logActivity(supabase, { userId: actor.id, action: 'Resource Removed', description: 'A resource was removed', entityType: 'resource', entityId: id });
    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json({ error: 'Failed to delete resource' }, { status: 500 });
  }
}
