import { createClient } from '@supabase/supabase-js';
import { logActivity } from '@/lib/activity-logger';
import { getSessionUserId } from '@/lib/session';
import { getTrustedUserRole } from '@/lib/role-claims';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY || '';

function isValidUuid(value: unknown): boolean {
  if (typeof value !== 'string') return false;
  return /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-5][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}$/.test(value.trim());
}

function getErrorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (error && typeof error === 'object' && 'message' in error) {
    return String(error.message);
  }
  return 'Failed to send notification';
}

function getErrorDetails(error: unknown) {
  if (!error || typeof error !== 'object') return undefined;

  const databaseError = error as Record<string, unknown>;
  return {
    code: databaseError.code,
    hint: databaseError.hint,
    details: databaseError.details,
  };
}

function summarizeSentNotifications(notifications: Array<Record<string, any>>, senderId: string) {
  const summaries = new Map<string, Record<string, any>>();

  for (const notification of notifications) {
    if (notification.sender_id !== senderId) {
      summaries.set(notification.id, notification);
      continue;
    }

    const groupKey = [
      notification.title,
      notification.message,
      notification.recipient_type,
      notification.target_role,
      notification.target_year,
      Math.floor(new Date(notification.created_at).getTime() / 5000),
    ].join('|');
    const existing = summaries.get(groupKey);
    if (existing) {
      existing.recipient_count = (existing.recipient_count || 1) + 1;
    } else {
      summaries.set(groupKey, { ...notification, recipient_count: 1 });
    }
  }

  return [...summaries.values()].sort((first, second) => new Date(second.created_at).getTime() - new Date(first.created_at).getTime());
}

const notificationTeamRoles = new Set([
  'admin',
  'faculty',
  'vice_president',
  'general_secretary',
  'treasurer',
  'technical_secretary',
  'cultural_secretary',
  'year_representative',
  'yearRep',
]);
export async function GET(request: Request) {
  try {
    if (!supabaseUrl || !serviceRoleKey) {
      return Response.json(
        { error: 'Supabase not configured' },
        { status: 500 }
      );
    }

    const supabase = createClient(supabaseUrl, serviceRoleKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    });

    const resolvedUserId = getSessionUserId(request);
    if (!resolvedUserId || !isValidUuid(resolvedUserId)) return Response.json({ error: 'Authentication required' }, { status: 401 });

    let query = supabase
      .from('notifications')
      .select('id, user_id, sender_id, recipient_type, target_role, target_year, recipient_count, is_anonymous, title, message, type, is_read, created_at')
      .order('created_at', { ascending: false });

    query = query.or(`user_id.eq.${resolvedUserId},sender_id.eq.${resolvedUserId}`);

    const { data, error } = await query;

    if (error) throw error;
    let requestedUserIsAdmin = false;
    if (resolvedUserId) {
      const { data: requestedUser, error: requestedUserError } = await supabase
        .from('users')
        .select('id')
        .eq('id', resolvedUserId)
        .maybeSingle();
      if (requestedUserError) throw requestedUserError;
      requestedUserIsAdmin = requestedUser
        ? (await getTrustedUserRole(supabase, requestedUser.id)) === 'admin'
        : false;
    }
    const visibleNotifications = (data || []).filter((notification) =>
      !notification.is_anonymous || notification.sender_id === resolvedUserId || (requestedUserIsAdmin && notification.user_id === resolvedUserId)
    );
    const summarizedNotifications = summarizeSentNotifications(visibleNotifications, resolvedUserId).map((notification) => ({
      ...notification,
      sent_by_me: notification.sender_id === resolvedUserId,
      sender_id: notification.is_anonymous ? null : notification.sender_id,
    }));
    return Response.json({ notifications: summarizedNotifications });
  } catch (error) {
    console.error('Notification history error:', error);
    return Response.json(
      { error: getErrorMessage(error), details: getErrorDetails(error) },
      { status: 500 }
    );
  }
}

export async function PATCH(request: Request) {
  try {
    if (!supabaseUrl || !serviceRoleKey) {
      return Response.json({ error: 'Supabase not configured' }, { status: 500 });
    }

    const resolvedUserId = getSessionUserId(request);
    if (!resolvedUserId || !isValidUuid(resolvedUserId)) return Response.json({ error: 'Authentication required' }, { status: 401 });

    const supabase = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { error } = await supabase
      .from('notifications')
      .update({ is_read: true })
      .eq('user_id', resolvedUserId)
      .eq('is_read', false);
    if (error) throw error;
    return Response.json({ ok: true });
  } catch (error) {
    return Response.json({ error: getErrorMessage(error) }, { status: 500 });
  }
}

export async function DELETE() {
  return Response.json({ error: 'Notifications cannot be deleted once sent.' }, { status: 405 });
}

export async function POST(request: Request) {
  try {
    if (!supabaseUrl || !serviceRoleKey) {
      return Response.json(
        { error: 'Supabase not configured' },
        { status: 500 }
      );
    }

    const body = await request.json();
    const {
      title,
      message,
      recipientType,
      recipientIds = [],
      targetRole,
      targetYear,
      isAnonymous = false,
    } = body ?? {};
    const senderId = getSessionUserId(request);
    if (!senderId || !isValidUuid(senderId)) return Response.json({ error: 'Authentication required' }, { status: 401 });

    if (!title || !message) {
      return Response.json(
        { error: 'Title and message are required' },
        { status: 400 }
      );
    }

    if (!Array.isArray(recipientIds) || (recipientIds.length === 0 && !isAnonymous && recipientType !== 'own_year' && recipientType !== 'first_second_year_core')) {
      return Response.json(
        { error: 'At least one recipient is required' },
        { status: 400 }
      );
    }

    let resolvedRecipientIds = recipientIds as string[];
    const invalidRecipientIds = resolvedRecipientIds.filter(
      (id) => typeof id !== 'string' || !isValidUuid(id)
    );

    if (invalidRecipientIds.length > 0) {
      return Response.json(
        {
          error:
            'Invalid recipient user IDs were supplied. Use UUID values from the authenticated user records.',
          invalidRecipientIds,
        },
        { status: 400 }
      );
    }

    if (senderId && !isValidUuid(senderId)) {
      return Response.json(
        {
          error:
            'Invalid sender user ID. The authenticated user must be a valid UUID.',
          senderId,
        },
        { status: 400 }
      );
    }

    const supabase = createClient(supabaseUrl, serviceRoleKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    });

    if (isAnonymous) {
      const { data: adminRoles, error: adminsError } = await supabase
        .from('user_role_assignments')
        .select('user_id')
        .eq('role', 'admin');
      if (adminsError) throw adminsError;
      const adminIds = (adminRoles || []).map((assignment) => assignment.user_id);
      const { data: admins, error: verifiedAdminsError } = adminIds.length
        ? await supabase.from('users').select('id').in('id', adminIds).eq('is_verified', true)
        : { data: [], error: null };
      if (verifiedAdminsError) throw verifiedAdminsError;
      resolvedRecipientIds = (admins || []).map((admin) => admin.id);
      if (resolvedRecipientIds.length === 0) return Response.json({ error: 'No verified admin is available to receive anonymous mail.' }, { status: 503 });
    }

    if (recipientType === 'own_year') {
      const { data: senderProfile, error: senderProfileError } = await supabase
        .from('users')
        .select('id, year, is_verified')
        .eq('id', senderId)
        .maybeSingle();
      if (senderProfileError) throw senderProfileError;
      const senderRole = senderProfile ? await getTrustedUserRole(supabase, senderProfile.id) : '';
      if (!senderProfile || !['year_representative', 'yearrep'].includes(senderRole.toLowerCase()) || senderProfile.is_verified !== true || !senderProfile.year) {
        return Response.json({ error: 'Only verified year representatives can message their own year.' }, { status: 403 });
      }
      const { data: yearMembers, error: yearMembersError } = await supabase
        .from('users')
        .select('id')
        .eq('year', senderProfile.year)
        .eq('role', 'member')
        .neq('is_verified', false);
      if (yearMembersError) throw yearMembersError;
      resolvedRecipientIds = (yearMembers || []).map((member) => member.id);
    }

    let validSenderId: string | null = null;
    let senderRole = '';
    if (senderId) {
      const { data: senderUser, error: senderCheckError } = await supabase
        .from('users')
        .select('id, is_verified')
        .eq('id', senderId)
        .maybeSingle();

      if (!senderCheckError && senderUser?.id && senderUser.is_verified === true) {
        const role = await getTrustedUserRole(supabase, senderUser.id);
        if (notificationTeamRoles.has(role) || role === 'member' || (isAnonymous && role !== 'admin')) {
          validSenderId = senderUser.id;
          senderRole = role;
        }
      }
    }

    if (!validSenderId) {
      return Response.json({ error: 'Only verified society team members can send notifications.' }, { status: 403 });
    }
    if (recipientType === 'first_second_year_core') {
      if (senderRole !== 'admin') {
        return Response.json({ error: 'Only admins can message first- and second-year members and core members.' }, { status: 403 });
      }

      const { data: eligibleUsers, error: eligibleUsersError } = await supabase
        .from('users')
        .select('id')
        .in('year', [1, 2])
        .eq('is_verified', true);
      if (eligibleUsersError) throw eligibleUsersError;

      resolvedRecipientIds = (eligibleUsers || []).map((recipient) => recipient.id);
      if (resolvedRecipientIds.length === 0) {
        return Response.json({ error: 'No verified first- or second-year members were found.' }, { status: 400 });
      }
    }
    if (isAnonymous && senderRole === 'admin') {
      return Response.json({ error: 'Admins cannot send anonymous mail.' }, { status: 403 });
    }
    if (senderRole === 'member' && !isAnonymous) {
      return Response.json({ error: 'Members can only send anonymous messages.' }, { status: 403 });
    }
    if (isAnonymous) {
      const { data: recipientUsersForAnonymous, error: recipientRoleError } = await supabase
        .from('users')
        .select('id, is_verified')
        .in('id', resolvedRecipientIds);
      if (recipientRoleError) throw recipientRoleError;
      const { data: recipientRoles, error: recipientAssignmentsError } = await supabase
        .from('user_role_assignments')
        .select('user_id')
        .eq('role', 'admin')
        .in('user_id', resolvedRecipientIds);
      if (recipientAssignmentsError) throw recipientAssignmentsError;
      const adminRecipientIds = new Set((recipientRoles || []).map((assignment) => assignment.user_id));
      const allRecipientsAreAdmins = (recipientUsersForAnonymous || []).length === resolvedRecipientIds.length
        && (recipientUsersForAnonymous || []).every((recipientUser) => recipientUser.is_verified === true && adminRecipientIds.has(recipientUser.id));
      if (!allRecipientsAreAdmins) return Response.json({ error: 'Anonymous Mails can only be sent to verified admins.' }, { status: 403 });
    }
    if (recipientType === 'all' && senderRole !== 'admin') {
      return Response.json({ error: 'Only the admin can send notifications to all society members.' }, { status: 403 });
    }

    const { data: recipientUsers, error: recipientCheckError } = await supabase
      .from('users')
      .select('id')
      .in('id', resolvedRecipientIds);

    if (recipientCheckError) {
      throw recipientCheckError;
    }

    const existingRecipientIds = new Set(
      (recipientUsers || []).map((recipientUser) => recipientUser.id)
    );
    const missingRecipientIds = resolvedRecipientIds.filter(
      (recipientId: string) => !existingRecipientIds.has(recipientId)
    );

    if (missingRecipientIds.length > 0) {
      return Response.json(
        {
          error: 'One or more notification recipients do not exist in the users table.',
          missingRecipientIds,
        },
        { status: 400 }
      );
    }

    const notificationsToCreate = resolvedRecipientIds.map((recipientId: string) => ({
      user_id: recipientId,
      title: String(title).trim(),
      message: String(message).trim(),
      sender_id: validSenderId,
      recipient_type: recipientType || 'specific',
      target_role: targetRole || null,
      target_year: targetYear ?? null,
      is_anonymous: Boolean(isAnonymous),
      type: 'info',
      is_read: false,
    }));

    const { error } = await supabase
      .from('notifications')
      .insert(notificationsToCreate);

    if (error) {
      if (
        error.message?.includes("Could not find the 'message' column") ||
        error.message?.includes("Could not find the 'title' column") ||
        error.message?.includes("column of 'notifications'")
      ) {
        throw new Error(
          'The notifications table in Supabase is missing required columns. Run the notifications schema fix migration in the Supabase SQL editor.'
        );
      }
      throw error;
    }

    await logActivity(supabase, {
      userId: validSenderId,
      action: 'Notification Sent',
      description: `${String(title).trim()} sent to ${notificationsToCreate.length} recipient${notificationsToCreate.length === 1 ? '' : 's'}`,
      entityType: 'notification',
    });

    return Response.json({ ok: true, created: notificationsToCreate.length });
  } catch (error) {
    console.error('Notification send error:', error);
    return Response.json(
      {
        error: getErrorMessage(error),
        details: getErrorDetails(error),
      },
      { status: 400 }
    );
  }
}
