import { clearAllWorkspaceStorage } from "@/lib/safeStorage";

export type AuthUser = {
  id: string;
  email: string;
  name: string;
  role?: string;
  avatarUrl?: string;
  signedInAt: number;
  plan?: {
    name: string;
    slug: string;
  };
};

const USER_KEY = "mcustock_user";
let accessToken: string | null = null;
let logoutRequested = false;

export function disableGoogleAutoSelect() {
  if (typeof window === "undefined") return;
  const googleApi = (window as Window & { google?: { accounts?: { id?: { disableAutoSelect?: () => void } } } }).google;
  googleApi?.accounts?.id?.disableAutoSelect?.();
  document.cookie = "g_state=; Max-Age=0; path=/";
}

export const getAccessToken = () => accessToken;

export const setAccessToken = (token: string) => {
  logoutRequested = false;
  accessToken = token;
};

export const clearAccessToken = () => {
  accessToken = null;
};

type RefreshPayload = { accessToken?: string; user?: Omit<AuthUser, 'signedInAt'> };
let refreshInFlight: Promise<{ ok: boolean; data: RefreshPayload }> | null = null;

// Components that mount together share one refresh call instead of racing.
function requestRefresh() {
  refreshInFlight ??= fetch('/api/auth/refresh', { method: 'POST', credentials: 'include' })
    .then(async (response) => ({ ok: response.ok, data: await response.json() as RefreshPayload }))
    .finally(() => { refreshInFlight = null; });
  return refreshInFlight;
}

export async function ensureAccessToken() {
  if (logoutRequested) return null;
  if (accessToken) return accessToken;
  try {
    const { ok, data } = await requestRefresh();
    if (!logoutRequested && ok && data.accessToken) {
      accessToken = data.accessToken;
      if (data.user) {
        const existing = getAuthUser();
        const mergedPlan = data.user.plan || existing?.plan;
        setAuthUser({ ...data.user, plan: mergedPlan, signedInAt: Date.now() });
      }
      return accessToken;
    }
  } catch {
    // The user may be logged out or the refresh cookie may be expired.
  }
  return null;
}

export async function refreshAuthSession() {
  if (logoutRequested) return null;
  try {
    const { ok, data } = await requestRefresh();
    if (!logoutRequested && ok && data.accessToken && data.user) {
      accessToken = data.accessToken;
      const existing = getAuthUser();
      const mergedPlan = data.user.plan || existing?.plan;
      const finalUser = { ...data.user, plan: mergedPlan, signedInAt: Date.now() };
      setAuthUser(finalUser);
      return finalUser;
    }
  } catch {
    // Keep the current session when the refresh endpoint is temporarily unavailable.
  }
  return null;
}

export const getAuthUser = (): AuthUser | null => {
  if (typeof window === "undefined") return null;

  const raw = localStorage.getItem(USER_KEY);
  if (!raw) return null;

  try {
    return JSON.parse(raw) as AuthUser;
  } catch {
    return null;
  }
};

export const setAuthUser = (user: AuthUser): boolean => {
  if (typeof window === "undefined") return false;
  try {
    localStorage.setItem(USER_KEY, JSON.stringify(user));
    return true;
  } catch {
    return false;
  }
};

export const clearAuthUser = () => {
  if (typeof window === "undefined") return;

  // Do not permanently lock the auth flow here. This helper is used both for
  // real sign-outs and for session restoration when the user is unauthenticated,
  // so leaving logoutRequested=true would freeze future login attempts.
  logoutRequested = false;
  localStorage.removeItem(USER_KEY);
  clearAccessToken();
  void clearAllWorkspaceStorage();
};

export const getDownloadsKey = (email?: string | null) => {
  const safeEmail = (email || "guest").toLowerCase().trim();
  return `mcustock_downloads_${safeEmail}`;
};

export async function signInWithGoogle(): Promise<void> {
  throw new Error("Google sign-in is not enabled for MongoDB authentication.");
}
