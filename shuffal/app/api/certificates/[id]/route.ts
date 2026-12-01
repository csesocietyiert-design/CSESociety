import { createClient } from '@supabase/supabase-js';
import { NextRequest, NextResponse } from 'next/server';
import { logActivity } from '@/lib/activity-logger';
import { getSessionActor, hasVerifiedRole } from '@/lib/server-auth';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || '';

const supabase = createClient(supabaseUrl, supabaseServiceKey, {
  auth: { persistSession: false },
});

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;

    if (!id) {
      return NextResponse.json({ error: 'Certificate ID is required' }, { status: 400 });
    }

    if (!supabaseUrl || !supabaseServiceKey) {
      console.error('Missing Supabase credentials');
      return NextResponse.json({ error: 'Database not configured' }, { status: 503 });
    }

    const actor = await getSessionActor(supabase, request);
    if (!hasVerifiedRole(actor, ['admin'])) {
      return NextResponse.json({ error: 'Only admins can remove certificates' }, { status: 403 });
    }

    const { error } = await supabase
      .from('certificates')
      .delete()
      .eq('id', id);

    if (error) {
      console.error('Supabase error deleting certificate:', error);
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    await logActivity(supabase, {
      userId: actor.id,
      action: 'Certificate Removed',
      description: 'A certificate was removed',
      entityType: 'certificate',
      entityId: id,
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Error deleting certificate:', error);
    return NextResponse.json({ error: 'Failed to delete certificate' }, { status: 500 });
  }
}
