import { createClient } from '@supabase/supabase-js';
import { getSessionActor } from '@/lib/server-auth';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
const contactRoles = [
  'admin',
  'faculty',
  'executive',
  'vice_president',
  'general_secretary',
  'treasurer',
  'technical_secretary',
  'cultural_secretary',
  'secretary',
  'year_representative',
  'yearrep',
];

export async function GET(request: Request) {
  if (!supabaseUrl || !serviceRoleKey) {
    return Response.json({ error: 'Supabase is not configured' }, { status: 503 });
  }

  const supabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  try {
    const actor = await getSessionActor(supabase, request);
    if (!actor) return Response.json({ error: 'Authentication required' }, { status: 401 });
    if (!actor.isVerified) return Response.json({ error: 'Account verification is required' }, { status: 403 });

    const canViewContacts = contactRoles.includes(actor.role);
    const canViewPrivateDetails = ['admin', 'faculty'].includes(actor.role);
    let usersQuery = supabase
      .from('users')
      .select('id, cse_id, name, email, year, department, profile_image_url, admission_year, phone, bio, role, is_verified, created_at')
      .order('created_at', { ascending: false });
    if (['year_representative', 'yearrep'].includes(actor.role)) {
      const { data: actorProfile, error: actorProfileError } = await supabase
        .from('users')
        .select('year')
        .eq('id', actor.id)
        .maybeSingle();
      if (actorProfileError) throw actorProfileError;
      if (actorProfile?.year) usersQuery = usersQuery.eq('year', actorProfile.year);
      else usersQuery = usersQuery.eq('id', actor.id);
    }

    const { data: users, error: usersError } = await usersQuery;
    if (usersError) throw usersError;

    const { data: assignments, error: assignmentsError } = await supabase
      .from('user_role_assignments')
      .select('user_id, role');
    if (assignmentsError) throw assignmentsError;

    const rolesByUserId = new Map((assignments || []).map((assignment) => [assignment.user_id, assignment.role]));
    const result = (users || []).map((user) => ({
      ...user,
      email: canViewContacts || user.id === actor.id ? user.email : '',
      phone: canViewPrivateDetails ? user.phone : null,
      bio: canViewPrivateDetails ? user.bio : null,
      role: rolesByUserId.get(user.id) || user.role || 'member',
    }));

    return Response.json({ users: result }, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (error) {
    console.error('User directory request failed:', error);
    return Response.json({ error: 'Could not load the user directory' }, { status: 500 });
  }
}
