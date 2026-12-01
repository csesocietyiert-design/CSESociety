import { createClient } from '@supabase/supabase-js';
import { getSessionActor } from '@/lib/server-auth';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY || '';

function getSupabase() {
  if (!supabaseUrl || !serviceRoleKey) return null;
  return createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export async function GET(request: Request) {
  const supabase = getSupabase();
  if (!supabase) return Response.json({ error: 'Supabase is not configured' }, { status: 503 });

  try {
    const actor = await getSessionActor(supabase, request);
    if (!actor) return Response.json({ error: 'Authentication required' }, { status: 401 });

    const { data, error } = await supabase
      .from('user_settings')
      .select('theme, notifications_enabled, email_notifications')
      .eq('user_id', actor.id)
      .maybeSingle();
    if (error) throw error;
    return Response.json({ settings: data }, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (error) {
    console.error('User settings request failed:', error);
    return Response.json({ error: 'Could not load user settings' }, { status: 500 });
  }
}

export async function PUT(request: Request) {
  const supabase = getSupabase();
  if (!supabase) return Response.json({ error: 'Supabase is not configured' }, { status: 503 });

  try {
    const actor = await getSessionActor(supabase, request);
    if (!actor) return Response.json({ error: 'Authentication required' }, { status: 401 });

    const body = await request.json();
    if (!['light', 'dark', 'auto'].includes(body?.theme)) {
      return Response.json({ error: 'A valid theme is required' }, { status: 400 });
    }

    const { data, error } = await supabase
      .from('user_settings')
      .upsert({ user_id: actor.id, theme: body.theme, updated_at: new Date().toISOString() }, { onConflict: 'user_id' })
      .select('theme, notifications_enabled, email_notifications')
      .single();
    if (error) throw error;
    return Response.json({ settings: data }, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (error) {
    console.error('User settings update failed:', error);
    return Response.json({ error: 'Could not update user settings' }, { status: 500 });
  }
}
