import { API_BASE } from "./api";
import { authFetch, isAuthenticated } from "./auth";

// 지금 로그인한 사람의 id. 한 화면에서 여러 컴포넌트가 물어도 요청은 한 번만 보낸다.
// 로그인·로그아웃(auth-change) 때는 다시 묻는다.
let cached: Promise<number | null> | null = null;

if (typeof window !== "undefined") {
  window.addEventListener("auth-change", () => { cached = null; });
}

export function getMyUserId(): Promise<number | null> {
  if (typeof window === "undefined") return Promise.resolve(null);
  if (!cached) {
    cached = (async () => {
      try {
        if (!(await isAuthenticated())) return null;
        const res = await authFetch(`${API_BASE}/api/users/me`);
        if (!res.ok) return null;
        const json = await res.json();
        const id = json.data?.id ?? json.id;
        return typeof id === "number" ? id : null;
      } catch {
        return null;
      }
    })();
  }
  return cached;
}
