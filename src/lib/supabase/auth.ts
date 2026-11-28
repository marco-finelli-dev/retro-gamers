import { supabaseAdmin, supabasePublic } from './server';
import { getAvatarPublicUrl, isMissingAvatarColumnError } from './avatars';
import {
  normalizePreferredLanguage,
  normalizeRetroExperience,
} from '../retro-experience';

export const authAccessCookie = 'rg_access_token';
export const authRefreshCookie = 'rg_refresh_token';
export const authAccessCookieMaxAge = 60 * 60;
export const authRefreshCookieMaxAge = 60 * 60 * 24 * 30;

const authCookieOptions = {
  path: '/',
  httpOnly: true,
  secure: import.meta.env.PROD,
  sameSite: 'lax' as const,
};

export function isBlockedProfileStatus(status?: string | null) {
  return status === 'blocked' || status === 'suspended' || status === 'banned';
}

function isMissingProfilePreferenceColumnError(
  error: { code?: string; message?: string; details?: string } | null
) {
  if (!error) return false;

  const message = `${error.message || ''} ${error.details || ''}`.toLowerCase();

  return (
    (message.includes('preferred_language') || message.includes('retro_experience')) &&
    (
      error.code === '42703' ||
      error.code === 'PGRST204' ||
      message.includes('column') ||
      message.includes('schema cache')
    )
  );
}

export function setAuthSessionCookies(cookies: any, session: { access_token: string; refresh_token?: string }) {
  cookies.set(authAccessCookie, session.access_token, {
    ...authCookieOptions,
    maxAge: authAccessCookieMaxAge,
  });

  if (session.refresh_token) {
    cookies.set(authRefreshCookie, session.refresh_token, {
      ...authCookieOptions,
      maxAge: authRefreshCookieMaxAge,
    });
  }
}

export function clearAuthSessionCookies(cookies: any) {
  cookies.delete(authAccessCookie, { path: '/' });
  cookies.delete(authRefreshCookie, { path: '/' });
}

export async function getUserProfileFromToken(token: string) {
  if (!token) {
    return {
      user: null,
      profile: null,
      error: 'Sessione assente.',
      status: 401,
    };
  }

  const { data: userData, error: userError } = await supabasePublic.auth.getUser(token);

  if (userError || !userData.user) {
    return {
      user: null,
      profile: null,
      error: 'Sessione non valida.',
      status: 401,
    };
  }

  const user = userData.user;
  if (!user.email_confirmed_at) {
    return { user, profile: null, error: 'Account non confermato.', status: 403 };
  }

  const getProfileSelect = ({ includeAvatar = true, includePreferences = true } = {}) => `
      id,
      user_id,
      username,
      display_name,
      ${includeAvatar ? 'avatar_path,' : ''}
      badge_key,
      role,
      status,
      ${includePreferences ? 'preferred_language, retro_experience,' : ''}
      notify_replies_to_my_comments,
      notify_threads_i_join,
      user_badges (
        key,
        label_it,
        label_en,
        image_path
      )
    `;
  let includeAvatar = true;
  let includePreferences = true;
  let profile: any = null;
  let profileError: any = null;

  for (let attempt = 0; attempt < 3; attempt += 1) {
    const result = await supabaseAdmin
      .from('profiles')
      .select(getProfileSelect({ includeAvatar, includePreferences }))
      .eq('user_id', user.id)
      .maybeSingle();

    profile = result.data;
    profileError = result.error;

    if (!profileError) break;

    if (includePreferences && isMissingProfilePreferenceColumnError(profileError)) {
      includePreferences = false;
      continue;
    }

    if (includeAvatar && isMissingAvatarColumnError(profileError)) {
      includeAvatar = false;
      continue;
    }

    break;
  }

  if (profileError) {
    return {
      user,
      profile: null,
      error: profileError.message,
      status: 500,
    };
  }

  if (!profile) {
    return {
      user,
      profile: null,
      error: 'Profilo lettore non trovato.',
      status: 404,
    };
  }

  if (isBlockedProfileStatus(profile.status)) {
    return {
      user,
      profile,
      error: 'Account bloccato.',
      status: 403,
    };
  }

  return {
    user,
    profile: {
      ...profile,
      avatar_url: getAvatarPublicUrl(profile.avatar_path),
      preferred_language: normalizePreferredLanguage(profile.preferred_language),
      retro_experience: normalizeRetroExperience(profile.retro_experience),
    },
    error: null,
    status: 200,
  };
}

type UserSession = Awaited<ReturnType<typeof readUserSessionFromCookies>>;

export type RequestUserSession = {
  accessToken: string;
  refreshToken: string;
  promise: Promise<UserSession>;
};

// Opt-in for SSR consumers sharing Astro.locals. API/mutation callers omit
// locals and retain their fresh authoritative verification. Never module-scoped.
export function getUserSessionFromCookies(
  cookies: any,
  locals?: Pick<App.Locals, 'requestUserSession'>,
): Promise<UserSession> {
  if (!locals) return readUserSessionFromCookies(cookies);

  const accessToken = cookies.get(authAccessCookie)?.value ?? '';
  const refreshToken = cookies.get(authRefreshCookie)?.value ?? '';
  const cached = locals.requestUserSession;
  if (cached?.accessToken === accessToken && cached.refreshToken === refreshToken) {
    return cached.promise;
  }

  const entry = { accessToken, refreshToken, promise: readUserSessionFromCookies(cookies) };
  locals.requestUserSession = entry;
  void entry.promise.catch(() => {
    if (locals.requestUserSession === entry) delete locals.requestUserSession;
  });
  // Keep the original cookie pair: refresh/login/logout or other cookie changes
  // invalidate reuse. An older in-flight request cannot replace a newer entry.
  return entry.promise;
}

async function readUserSessionFromCookies(cookies: any) {
  const accessToken = cookies.get(authAccessCookie)?.value ?? '';
  const currentSession = await getUserProfileFromToken(accessToken);

  if (!currentSession.error && currentSession.user && currentSession.profile) {
    return {
      ...currentSession,
      refreshed: false,
    };
  }

  const refreshToken = cookies.get(authRefreshCookie)?.value ?? '';

  if (!refreshToken) {
    return {
      ...currentSession,
      refreshed: false,
    };
  }

  const { data, error } = await supabasePublic.auth.refreshSession({
    refresh_token: refreshToken,
  });

  if (error || !data.session?.access_token) {
    return {
      user: null,
      profile: null,
      error: 'Sessione scaduta. Accedi di nuovo.',
      status: 401,
      refreshed: false,
    };
  }

  setAuthSessionCookies(cookies, {
    access_token: data.session.access_token,
    refresh_token: data.session.refresh_token || refreshToken,
  });

  const refreshedSession = await getUserProfileFromToken(data.session.access_token);

  return {
    ...refreshedSession,
    refreshed: true,
  };
}

export function isStaffProfile(profile: { role?: string } | null) {
  return profile?.role === 'admin' || profile?.role === 'moderator';
}
