// 운세 페이지 헤더: 메뉴를 그리고, 로그인 상태 단추(관리자·알림·쪽지·프로필·로그아웃 / 로그인·회원가입)를 채운다.
// 메뉴 목록과 주소는 Next 헤더와 같은 public/shared/site-nav.js 에서 읽는다 — 메뉴는 그 파일만 고친다.
// 로그인 확인은 app/lib/auth.ts 의 isAuthenticated·refreshSession·logout 동작을 그대로 옮겼다.

import { ACCOUNT_LINKS, MOBILE_LINKS, NAV_LINKS, isActivePath } from "/shared/site-nav.js";

const LOGGED_OUT_KEY = "chaekdojang:logged-out";
const LOGGED_OUT_COOKIE = "chaekdojang_logged_out";
const AUTH_STATE_KEY = "chaekdojang:authenticated";
// 운세 번들(src/profile.js)과 같은 키. 갱신 토큰은 한 번 쓰면 바뀌므로(회전)
// 한 페이지 안의 갱신 요청은 반드시 하나로 묶어야 한다. 여러 개가 동시에 나가면
// 하나만 성공하고 나머지 요청은 로그인이 풀린 것처럼 실패한다(예전에 관리자 메뉴가 사라지던 원인).
const REFRESH_KEY = "__chaekdojangRefresh";

const CHEVRON = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 18 6-6-6-6"/></svg>';

// ── 메뉴 그리기 ───────────────────────────────────────────

function navLink(item, { withChevron = false } = {}) {
  const a = document.createElement("a");
  a.href = item.href;
  a.textContent = item.label;
  if (isActivePath(location.pathname, item.href)) {
    a.className = "on";
    a.setAttribute("aria-current", "page");
  }
  if (withChevron) a.insertAdjacentHTML("beforeend", CHEVRON);
  return a;
}

function renderMenus() {
  document.getElementById("cdNav")?.replaceChildren(...NAV_LINKS.map((item) => navLink(item)));
  document.getElementById("cdMenuNav")?.replaceChildren(
    ...MOBILE_LINKS.map((item) => navLink(item, { withChevron: true })),
  );
  document.querySelectorAll(".cd-header [data-link]").forEach((el) => {
    const href = ACCOUNT_LINKS[el.getAttribute("data-link")];
    if (href) el.setAttribute("href", href);
  });
  const login = ACCOUNT_LINKS.login + "?returnTo=" + encodeURIComponent(location.pathname);
  document.querySelectorAll('.cd-header [data-link="login"]').forEach((el) => el.setAttribute("href", login));
}

// ── 햄버거 메뉴 (app/components/MobileMenu.tsx 와 같은 동작) ─────────

function setupMenu() {
  const burger = document.getElementById("cdBurger");
  const menu = document.getElementById("cdMenu");
  const backdrop = document.getElementById("cdBackdrop");
  if (!burger || !menu) return;

  const setOpen = (open) => {
    menu.hidden = !open;
    if (backdrop) backdrop.hidden = !open;
    burger.setAttribute("aria-expanded", String(open));
    burger.setAttribute("aria-label", open ? "메뉴 닫기" : "메뉴 열기");
  };

  burger.addEventListener("click", () => setOpen(menu.hidden));
  backdrop?.addEventListener("click", () => setOpen(false));
  menu.addEventListener("click", (event) => {
    if (event.target.closest("a")) setOpen(false);
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !menu.hidden) setOpen(false);
  });
}

// ── 로그인 상태 ───────────────────────────────────────────

function isLogoutBlocked() {
  try { return localStorage.getItem(LOGGED_OUT_KEY) === "true"; } catch { return false; }
}

function setAuthState(authenticated) {
  try { sessionStorage.setItem(AUTH_STATE_KEY, authenticated ? "true" : "false"); } catch { /* 무시 */ }
}

async function fetchJson(url, init) {
  const res = await fetch(url, { cache: "no-store", credentials: "include", ...init });
  if (!res.ok) return { res, json: null };
  return { res, json: await res.json().catch(() => null) };
}

async function sessionAuthenticated() {
  try {
    const { json } = await fetchJson("/api/auth/session");
    return Boolean(json?.data?.authenticated);
  } catch {
    return false;
  }
}

// 세션 확인은 접근 토큰만 본다. 접근 토큰이 만료돼도 갱신 토큰이 살아 있으면 로그인 상태이므로
// "아님"이면 한 번 갱신해 보고 다시 묻는다 (안 하면 헤더가 로그아웃 상태로 그려져 관리자 메뉴가 사라진다).
async function isAuthenticated() {
  if (isLogoutBlocked()) return false;
  let authenticated = await sessionAuthenticated();
  if (!authenticated && (await refreshOnce())) authenticated = await sessionAuthenticated();
  setAuthState(authenticated);
  return authenticated;
}

/** 페이지 전체에서 갱신 요청을 하나로 묶는다 (src/profile.js 도 같은 키를 쓴다) */
function refreshOnce() {
  if (!globalThis[REFRESH_KEY]) {
    globalThis[REFRESH_KEY] = fetch("/api/auth/refresh", { method: "POST", credentials: "include" })
      .then((r) => r.ok)
      .catch(() => false)
      .finally(() => setTimeout(() => { globalThis[REFRESH_KEY] = null; }, 0));
  }
  return globalThis[REFRESH_KEY];
}

// authFetch 처럼 401 이면 한 번 갱신 후 다시 시도한다.
async function authJson(url) {
  const headers = { Authorization: "Bearer cookie-session" };
  let { res, json } = await fetchJson(url, { headers });
  if (res.status === 401 && !isLogoutBlocked() && (await refreshOnce())) {
    ({ res, json } = await fetchJson(url, { headers }));
  }
  return res.ok ? json : null;
}

function show(state) {
  document.querySelectorAll(".cd-header [data-auth]").forEach((el) => {
    const want = el.getAttribute("data-auth");
    el.hidden = !(want === state.mode || (want === "admin" && state.admin));
  });
  const account = document.getElementById("cdAccount");
  if (account) account.hidden = false;
}

function showUnread(kind, count, label) {
  document.querySelectorAll(`.cd-header [data-unread="${kind}"]`).forEach((el) => {
    const badge = el.querySelector(".cd-badge");
    if (badge) {
      badge.hidden = count <= 0;
      badge.textContent = count > 9 ? "9+" : String(count);
    }
    el.setAttribute("aria-label", count > 0 ? `${label} ${count}개 안 읽음` : label);
  });
}

async function logout() {
  try { localStorage.setItem(LOGGED_OUT_KEY, "true"); } catch { /* 무시 */ }
  const secure = location.protocol === "https:" ? "; Secure" : "";
  document.cookie = `${LOGGED_OUT_COOKIE}=true; Max-Age=31536000; Path=/; SameSite=Lax${secure}`;
  setAuthState(false);
  await fetch("/api/auth/logout", { method: "POST", credentials: "include" }).catch(() => {});
  location.href = "/";
}

async function sync() {
  try {
    if (!(await isAuthenticated())) {
      show({ mode: "out", admin: false });
      return;
    }
    show({ mode: "in", admin: false });

    // 내 정보를 먼저 받아 토큰 갱신이 필요하면 여기서 한 번만 하고, 나머지는 그 뒤에 묻는다
    const me = await authJson("/api/users/me").catch(() => null);
    const role = me?.data?.role ?? me?.role;
    show({ mode: "in", admin: role === "ADMIN" || role === "SUPER_ADMIN" });

    const [notifications, messages] = await Promise.all([
      authJson("/api/notifications/unread-count").catch(() => null),
      authJson("/api/messages/unread-count").catch(() => null),
    ]);
    showUnread("notifications", Number(notifications?.data ?? 0), "알림");
    showUnread("messages", Number(messages?.data ?? 0), "쪽지");
  } catch {
    show({ mode: "out", admin: false });
  }
}

renderMenus();
setupMenu();
document.querySelectorAll("[data-logout]").forEach((el) => el.addEventListener("click", logout));
sync();
