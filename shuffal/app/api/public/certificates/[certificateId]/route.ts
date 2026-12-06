import { createClient } from '@supabase/supabase-js';
import { NextRequest, NextResponse } from 'next/server';
import { enforceRateLimits, rateLimitIp } from '@/lib/rate-limit';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY || '';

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

  const limited = await enforceRateLimits(request, 'public-certificate.verify', [rateLimitIp(45, 900)]);
  if (limited) return limited;

  const supabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await supabase
    .from('issued_certificates')
    .select('certificate_id, recipient_name, participant_type, branch_year, certificate_url')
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

  return NextResponse.json(
    {
      certificate: {
        certificateId: data.certificate_id,
        recipientName: data.recipient_name,
        participantType: data.participant_type,
        branchYear: data.branch_year,
        certificateUrl: data.certificate_url,
      },
    },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}
