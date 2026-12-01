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
    .from('announcements')
    .select('id, title, content, priority, created_by, created_at')
    .order('created_at', { ascending: false })
    .limit(20);

  if (error) {
    console.error('Public announcements request failed:', error);
    return Response.json({ error: 'Could not load announcements' }, { status: 500 });
  }
  return Response.json({ announcements: data || [] }, { headers: { 'Cache-Control': 'public, max-age=60' } });
}
