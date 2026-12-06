import { createClient } from '@supabase/supabase-js';
import { NextRequest, NextResponse } from 'next/server';
import { enforceRateLimits, rateLimitIp } from '@/lib/rate-limit';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
const ISSUED_CERTIFICATES_ISSUE_DATE = '2026-11-24';

type SocietyProfile = {
  name: string;
  branch: string;
  year: number | null;
  societyId: string;
  aktuRollNumber: string | null;
  role: string;
  profileImage: string | null;
  idCardUrl: string | null;
};

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ certificateId: string }> }
) {
  const { certificateId: requestedId } = await params;
  const certificateId = requestedId.trim().toUpperCase();

  if (!/^IERT-CSE-\d{5}$/.test(certificateId)) {
    return NextResponse.json({ error: 'Enter a valid certificate ID.' }, { status: 400 });
  }

  if (!supabaseUrl || !serviceRoleKey) {
    console.error('Certificate verification is unavailable: Supabase credentials are missing');
    return NextResponse.json({ error: 'Certificate verification is temporarily unavailable.' }, { status: 503 });
  }

  const limited = await enforceRateLimits(request, 'public-certificate.verify', [rateLimitIp(20, 900)]);
  if (limited) return limited;

  const supabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await supabase
    .from('issued_certificates')
    .select('certificate_id, recipient_name, participant_type, branch_year, certificate_url, society_id')
    .eq('certificate_id', certificateId)
    .maybeSingle();

  if (error) {
    console.error('Issued certificate lookup failed:', error);
    return NextResponse.json(
      { error: 'Certificate verification is temporarily unavailable.' },
      { status: 503 }
    );
  }

  if (!data) {
    return NextResponse.json(
      { error: 'No issued certificate matches this ID.' },
      { status: 404, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  let societyProfile: SocietyProfile | null = null;
  if (data.society_id) {
    const { data: member, error: memberError } = await supabase
      .from('users')
      .select('id, name, cse_id, department, year, profile_image_url, is_verified')
      .eq('cse_id', data.society_id)
      .maybeSingle();

    if (memberError) {
      console.error('Certificate society profile lookup failed:', memberError);
      return NextResponse.json(
        { error: 'Certificate verification is temporarily unavailable.' },
        { status: 503 }
      );
    }

    if (member?.is_verified === true) {
      const [membershipResult, roleResult] = await Promise.all([
        supabase
          .from('membership')
          .select('roll_number_aktu, student_photograph, id_card')
          .eq('society_id', member.cse_id)
          .order('id', { ascending: true })
          .limit(1)
          .maybeSingle(),
        supabase
          .from('user_role_assignments')
          .select('role')
          .eq('user_id', member.id)
          .maybeSingle(),
      ]);

      if (membershipResult.error || roleResult.error) {
        console.error('Certificate member details lookup failed:', membershipResult.error || roleResult.error);
        return NextResponse.json(
          { error: 'Certificate verification is temporarily unavailable.' },
          { status: 503 }
        );
      }

      societyProfile = {
        name: member.name,
        branch: member.department || 'CSE',
        year: member.year ?? null,
        societyId: member.cse_id,
        aktuRollNumber: membershipResult.data?.roll_number_aktu || null,
        role: roleResult.data?.role?.trim().toLowerCase() || 'member',
        profileImage: membershipResult.data?.student_photograph || member.profile_image_url || null,
        idCardUrl: membershipResult.data?.id_card || null,
      };
    }
  }

  return NextResponse.json(
    {
      certificate: {
        certificateId: data.certificate_id,
        recipientName: data.recipient_name,
        participantType: data.participant_type,
        branchYear: data.branch_year,
        issueDate: ISSUED_CERTIFICATES_ISSUE_DATE,
        certificateUrl: data.certificate_url,
        societyProfile,
      },
    },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}
