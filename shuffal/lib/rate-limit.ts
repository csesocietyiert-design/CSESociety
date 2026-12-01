import { createHmac } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';

type RateLimitRule = {
  scope: 'ip' | 'identifier';
  value?: string | null;
  limit: number;
  windowSeconds: number;
};

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY || '';

function getRateLimitClient() {
  if (!supabaseUrl || !serviceRoleKey) return null;
  return createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

function getClientAddress(request: Request) {
  const trustedAddress = request.headers.get('x-vercel-forwarded-for')
    || request.headers.get('x-real-ip');
  const address = trustedAddress?.split(',')[0]?.trim();
  return address && address.length <= 64 ? address : 'unknown';
}

function hashRateLimitValue(value: string) {
  const secret = process.env.AUTH_SESSION_SECRET || serviceRoleKey;
  if (!secret) throw new Error('Rate-limit signing secret is not configured');
  return createHmac('sha256', secret).update(value).digest('hex');
}

export async function enforceRateLimits(
  request: Request,
  endpoint: string,
  rules: RateLimitRule[]
): Promise<Response | null> {
  const supabase = getRateLimitClient();
  if (!supabase) {
    console.error('Rate limiting unavailable: Supabase service credentials are not configured');
    return Response.json({ error: 'Request protection is temporarily unavailable' }, { status: 503 });
  }

  try {
    for (const rule of rules) {
      const value = rule.scope === 'ip' ? getClientAddress(request) : rule.value?.trim().toLowerCase();
      if (!value) continue;

      const key = `${endpoint}:${rule.scope}:${hashRateLimitValue(value)}`;
      const { data, error } = await supabase.rpc('consume_api_rate_limit', {
        p_key: key,
        p_limit: rule.limit,
        p_window_seconds: rule.windowSeconds,
      });

      if (error) throw error;
      const result = Array.isArray(data) ? data[0] : data;
      if (!result || typeof result.allowed !== 'boolean') {
        throw new Error('Rate-limit database returned an invalid result');
      }
      if (!result.allowed) {
        return Response.json(
          { error: 'Too many requests. Please try again later.' },
          {
            status: 429,
            headers: { 'Retry-After': String(Math.max(1, Number(result.retry_after) || 1)) },
          }
        );
      }
    }
    return null;
  } catch (error) {
    console.error(`Rate limiting failed for ${endpoint}:`, error);
    return Response.json({ error: 'Request protection is temporarily unavailable' }, { status: 503 });
  }
}

export function rateLimitIp(limit: number, windowSeconds: number): RateLimitRule {
  return { scope: 'ip', limit, windowSeconds };
}

export function rateLimitIdentifier(value: string | null | undefined, limit: number, windowSeconds: number): RateLimitRule {
  return { scope: 'identifier', value, limit, windowSeconds };
}
