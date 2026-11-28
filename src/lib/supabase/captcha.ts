// Supabase Auth performs token validation. Do not redeem a single-use token here.
export const authCaptchaSiteKey = String(import.meta.env.PUBLIC_TURNSTILE_SITE_KEY || '').trim();

export const captchaErrorPayload = {
  ok: false,
  code: 'captcha_failed',
  error: 'Completa nuovamente la verifica di sicurezza e riprova.',
  errorEn: 'Complete the security check again and retry.',
};

export function authCaptchaOptions(payload: unknown, required = Boolean(authCaptchaSiteKey)) {
  const value = payload && typeof payload === 'object' && !Array.isArray(payload)
    ? (payload as Record<string, unknown>).captchaToken : undefined;
  if (value === undefined && !required) return {};
  if (typeof value !== 'string' || !value.trim() || value.length > 2048) return null;
  return { captchaToken: value.trim() };
}

export function authCaptchaFailure(error: { code?: string; status?: number } | null | undefined) {
  if (error?.code === 'captcha_failed') return captchaResponse();
  if (error?.status === 429) return new Response(JSON.stringify({
    ok: false, code: 'auth_rate_limited',
    error: 'Troppe richieste. Attendi qualche minuto e riprova.',
    errorEn: 'Too many requests. Wait a few minutes and try again.',
  }), { status: 429, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'private, no-store' } });
  return null;
}

export function captchaResponse() {
  return new Response(JSON.stringify(captchaErrorPayload), {
    status: 400,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'private, no-store' },
  });
}
