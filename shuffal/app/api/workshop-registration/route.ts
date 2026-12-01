import { NextResponse } from 'next/server';
import {
  createEventSupabase,
  hashEventOtp,
  sendWorkshopRegistrationConfirmation,
} from '@/lib/event-registration-server';
import { WORKSHOP_REGISTRATION } from '@/lib/workshop-registration';
import { getWorkshopRegistrationClosesAt } from '@/lib/workshop-registration-server';
import { enforceRateLimits, rateLimitIdentifier, rateLimitIp } from '@/lib/rate-limit';

const IERT_BRANCHES = new Set(['CSE', 'IC', 'IP', 'ELECTRICAL', 'MECHANICAL', 'ECE', 'CIVIL']);

export async function GET() {
  return NextResponse.json({ error: 'Method not implemented.' }, { status: 405 });
}

export async function POST(request: Request) {
  const ipLimited = await enforceRateLimits(request, 'workshop-registration.submit', [rateLimitIp(10, 3600)]);
  if (ipLimited) return ipLimited;

  let supabase;
  try {
    supabase = createEventSupabase();
  } catch {
    return NextResponse.json({ error: 'Registration is temporarily unavailable.' }, { status: 503 });
  }

  let closesAt: string;
  try {
    closesAt = await getWorkshopRegistrationClosesAt(supabase);
  } catch (error) {
    console.error('Workshop registration deadline lookup failed:', error);
    return NextResponse.json({ error: 'Registration is temporarily unavailable.' }, { status: 503 });
  }
  if (Date.now() >= new Date(closesAt).getTime()) {
    return NextResponse.json({ error: 'Workshop registration is closed.' }, { status: 410 });
  }

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid registration submission.' }, { status: 400 });
  }

  const category = body.category;
  const verificationToken = typeof body.verificationToken === 'string' ? body.verificationToken : '';
  let fullName = typeof body.fullName === 'string' ? body.fullName.trim().slice(0, 255) : '';
  if (!['society', 'iert', 'iit_madras'].includes(String(category)) || !verificationToken) {
    return NextResponse.json({ error: 'Complete verification before submitting.' }, { status: 400 });
  }

  let societyId = '';
  let memberUserId: string | null = null;
  let email = '';
  let aktuRollNumber: string | null = null;
  let branch: string | null = null;
  let year: number | null = null;
  let whatsappPhone: string | null = null;
  let iitRollNumber: string | null = null;
  let joinChance: string | null = null;
  let transactionId: string | null = null;
  let feeAmount = 0;

  if (category === 'society') {
    societyId = typeof body.societyId === 'string' ? body.societyId.trim().toUpperCase() : '';
    const { data: member, error: memberError } = await supabase
      .from('users')
      .select('id,cse_id,name,email,is_verified')
      .ilike('cse_id', societyId)
      .maybeSingle();
    if (memberError) {
      console.error('Workshop registration member lookup failed:', memberError);
      return NextResponse.json({ error: 'Member verification is temporarily unavailable.' }, { status: 503 });
    }
    if (!member || member.is_verified !== true) return NextResponse.json({ error: 'Society verification is required.' }, { status: 400 });
    if (!member.name || !member.email) return NextResponse.json({ error: 'Your registered name and email are missing. Contact the core team.' }, { status: 400 });
    memberUserId = member.id;
    societyId = String(member.cse_id).toUpperCase();
    email = member.email;
    fullName = member.name.trim();
    branch = typeof body.branch === 'string' ? body.branch.trim() : '';
    year = typeof body.year === 'number' ? body.year : null;
    whatsappPhone = typeof body.whatsappPhone === 'string' ? body.whatsappPhone.trim() : null;
    if (
      !branch
      || year === null
      || !Number.isInteger(year)
      || year < 1
      || year > 6
      || !whatsappPhone
      || !/^\+?[0-9 ()-]{8,25}$/.test(whatsappPhone)
    ) {
      return NextResponse.json({ error: 'Complete your registered department, year, and WhatsApp number before submitting.' }, { status: 400 });
    }
  } else if (category === 'iert') {
    email = typeof body.iertEmail === 'string' ? body.iertEmail.trim().toLowerCase() : '';
    aktuRollNumber = typeof body.aktuRollNumber === 'string' ? body.aktuRollNumber.trim().toUpperCase() : '';
    branch = typeof body.branch === 'string' ? body.branch.trim().slice(0, 100) : '';
    year = typeof body.year === 'number' ? body.year : null;
    whatsappPhone = typeof body.whatsappPhone === 'string' ? body.whatsappPhone.trim() : null;
    transactionId = typeof body.transactionId === 'string' ? body.transactionId.trim().slice(0, 80) : '';
    feeAmount = 149;
    if (
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
      || (year !== 1 && !aktuRollNumber)
      || !branch
      || !IERT_BRANCHES.has(branch.toUpperCase())
      || year === null
      || !Number.isInteger(year)
      || year < 1
      || year > 4
      || !whatsappPhone
      || !/^\+?[0-9 ()-]{8,25}$/.test(whatsappPhone)
      || !transactionId
    ) {
      return NextResponse.json({ error: 'Complete every IERT field, including WhatsApp number and payment transaction ID.' }, { status: 400 });
    }
  } else {
    iitRollNumber = typeof body.iitRollNumber === 'string' ? body.iitRollNumber.trim().toUpperCase() : '';
    whatsappPhone = typeof body.whatsappPhone === 'string' ? body.whatsappPhone.trim() : null;
    joinChance = typeof body.joinChance === 'string' ? body.joinChance : null;
    email = `${iitRollNumber.toLowerCase()}@ds.study.iitm.ac.in`;
    if (!iitRollNumber || !whatsappPhone || !joinChance) {
      return NextResponse.json({ error: 'Complete IIT Madras participant details.' }, { status: 400 });
    }
  }

  if (!fullName) {
    return NextResponse.json({ error: 'Your full name is required.' }, { status: 400 });
  }

  let identityKey = '';
  if (category === 'society') identityKey = `society:${societyId}`;
  if (category === 'iert') identityKey = `iert:${email}`;
  if (category === 'iit_madras') identityKey = `iit_madras:${iitRollNumber}`;

  const limited = await enforceRateLimits(request, 'workshop-registration.submit', [
    rateLimitIdentifier(identityKey, 5, 3600),
  ]);
  if (limited) return limited;

  const { data: otp, error: otpError } = await supabase
    .from('workshop_registration_otps')
    .select('expires_at,verified_at,used_at,verified_token_hash')
    .eq('identity_key', identityKey)
    .maybeSingle();
  if (otpError || !otp || !otp.verified_at || otp.used_at || new Date(otp.expires_at).getTime() <= Date.now()) {
    return NextResponse.json({ error: 'Email verification is required.' }, { status: 400 });
  }
  if (!otp.verified_token_hash || otp.verified_token_hash !== hashEventOtp(identityKey, verificationToken)) {
    return NextResponse.json({ error: 'Email verification is required.' }, { status: 400 });
  }
  if (body.rulesAccepted !== true || (category === 'iit_madras' && body.declarationAccepted !== true)) {
    return NextResponse.json({ error: 'Accept the declaration and terms before submitting.' }, { status: 400 });
  }

  const suggestion = typeof body.suggestion === 'string' ? body.suggestion.trim().slice(0, 2000) : '';
  if (category === 'iit_madras' && !suggestion) {
    return NextResponse.json({ error: 'Suggestions are required for IIT Madras participants.' }, { status: 400 });
  }

  const { data: registration, error: insertError } = await supabase
    .from('workshop_registrations')
    .insert({
      event_key: WORKSHOP_REGISTRATION.key,
      participant_category: category,
      society_id: societyId || null,
      member_user_id: memberUserId,
      full_name: fullName,
      email,
      aktu_roll_number: aktuRollNumber,
      branch,
      year,
      whatsapp_phone: whatsappPhone,
      iit_roll_number: iitRollNumber,
      join_chance: joinChance,
      suggestion: suggestion || null,
      fee_amount: feeAmount,
      payment_transaction_id: transactionId,
      declaration_accepted: true,
      rules_accepted: true,
    })
    .select('id')
    .single();
  if (insertError) {
    console.error('Workshop registration insert failed:', insertError);
    return NextResponse.json({ error: 'Could not save the registration.' }, { status: 500 });
  }

  const { error: otpUseError } = await supabase
    .from('workshop_registration_otps')
    .update({ used_at: new Date().toISOString(), updated_at: new Date().toISOString() })
    .eq('identity_key', identityKey);
  if (otpUseError) console.error('Workshop registration OTP could not be marked used:', otpUseError);

  let confirmationEmailSent = true;
  try {
    await sendWorkshopRegistrationConfirmation(email, fullName, registration.id);
  } catch (emailError) {
    confirmationEmailSent = false;
    console.error('Workshop registration confirmation email failed:', emailError);
  }

  return NextResponse.json({ registrationId: registration.id, confirmationEmailSent }, { status: 201 });
}
