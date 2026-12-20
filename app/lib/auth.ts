import { activityHeaders } from "./activity";

const LOGGED_OUT_KEY = "chaekdojang:logged-out";
const LOGGED_OUT_COOKIE = "chaekdojang_logged_out";
const AUTH_STATE_KEY = "chaekdojang:authenticated";
const REFRESH_FAILURE_COOLDOWN_MS = 10_000;

let refreshInFlight: Promise<boolean> | null = null;
let lastRefreshFailureAt = 0;

function isLogoutBlocked() {
  return typeof window !== "undefined" && localStorage.getItem(LOGGED_OUT_KEY) === "true";
}

function setLogoutMarker(loggedOut: boolean) {
  if (typeof window === "undefined") return;
  if (loggedOut) {
    localStorage.setItem(LOGGED_OUT_KEY, "true");
  } else {
    localStorage.removeItem(LOGGED_OUT_KEY);
  }
  const secure = window.location.protocol === "https:" ? "; Secure" : "";
  document.cookie = `${LOGGED_OUT_COOKIE}=${loggedOut ? "true; Max-Age=31536000" : "; Max-Age=0"}; Path=/; SameSite=Lax${secure}`;
}

function setAuthState(authenticated: boolean) {
  if (typeof window === "undefined") return;
  sessionStorage.setItem(AUTH_STATE_KEY, authenticated ? "true" : "false");
}

export function markLoggedIn() {
  if (typeof window === "undefined") return;
  setLogoutMarker(false);
  setAuthState(true);
}

export function getValidToken(): string | null {
  if (typeof window === "undefined") return null;
  if (isLogoutBlocked()) return null;
  return sessionStorage.getItem(AUTH_STATE_KEY) === "true" ? "cookie-session" : null;
}

export function clearToken() {
  // 이전 버전에서 저장했던 JWT를 정리하기 위한 호환 함수.
}

export async function logout() {
  if (typeof window !== "undefined") {
    setLogoutMarker(true);
    setAuthState(false);
  }

  const logoutTargets = ["/api/auth/logout"];
  const apiBase = process.env.NEXT_PUBLIC_API_BASE_URL?.replace(/\/$/, "");
  if (apiBase) {
    logoutTargets.push(`${apiBase}/api/auth/logout`);
  }

  try {
    await Promise.allSettled(
      [...new Set(logoutTargets)].map((url) =>
        fetch(url, { method: "POST", credentials: "include" })
      )
    );
  } catch {
    // 로컬 상태는 이미 비웠으므로 네트워크 실패는 무시한다.
  }
}

async function sessionAuthenticated() {
  try {
    const res = await fetch("/api/auth/session", { cache: "no-store", credentials: "include" });
    if (!res.ok) return false;
    const json = await res.json();
    return Boolean(json.data?.authenticated);
  } catch {
    return false;
  }
}

// 세션 확인은 접근 토큰만 본다. 접근 토큰이 만료돼도 갱신 토큰이 살아 있으면 로그인 상태이므로
// "아님"이면 한 번 갱신해 보고 다시 묻는다. 갱신은 refreshSession 이 동시 요청을 하나로 묶고,
// 실패하면 잠시 다시 시도하지 않으므로 비로그인 방문자도 페이지당 한 번 정도만 나간다.
export async function isAuthenticated() {
  if (isLogoutBlocked()) return false;

  let authenticated = await sessionAuthenticated();
  if (!authenticated && (await refreshSession())) {
    authenticated = await sessionAuthenticated();
  }
  setAuthState(authenticated);
  return authenticated;
}

export async function refreshSession() {
  if (isLogoutBlocked()) return false;
  if (refreshInFlight) return refreshInFlight;
  if (Date.now() - lastRefreshFailureAt < REFRESH_FAILURE_COOLDOWN_MS) return false;

  refreshInFlight = (async () => {
    try {
      const res = await fetch("/api/auth/refresh", { method: "POST", credentials: "include" });
      setAuthState(res.ok);
      if (!res.ok) lastRefreshFailureAt = Date.now();
      return res.ok;
    } catch {
      setAuthState(false);
      lastRefreshFailureAt = Date.now();
      return false;
    } finally {
      refreshInFlight = null;
    }
  })();

  return refreshInFlight;
}

export async function authFetch(input: RequestInfo | URL, init: RequestInit = {}) {
  const headers = new Headers(init.headers);
  Object.entries(activityHeaders()).forEach(([key, value]) => headers.set(key, value));
  const requestInit = {
    ...init,
    headers,
    credentials: init.credentials ?? "include",
  } satisfies RequestInit;
  const res = await fetch(input, requestInit);
  if (res.status !== 401) return res;

  if (isLogoutBlocked()) return res;

  const refreshed = await refreshSession();
  if (!refreshed) return res;
  return fetch(input, requestInit);
}
