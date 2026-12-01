import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY || '';

export async function GET() {
  if (!supabaseUrl || !serviceRoleKey) {
    return Response.json({ error: 'Supabase is not configured' }, { status: 503 });
  }

  const supabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await supabase
    .from('events')
    .select('id, title, description, caption, authority_letter_url, start_date, end_date, location, capacity, registrations, status, approval_status, event_type, created_by, created_at')
    .eq('approval_status', 'approved');

  if (error) {
    console.error('Public events request failed:', error);
    return Response.json({ error: 'Could not load events' }, { status: 500 });
  }
  return Response.json({ events: data || [] }, { headers: { 'Cache-Control': 'public, max-age=60' } });
}
