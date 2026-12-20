"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Mail } from "lucide-react";
import { API_BASE } from "../lib/api";
import { authFetch, isAuthenticated } from "../lib/auth";
import { ACCOUNT_LINKS } from "../lib/siteNav";

// 헤더의 쪽지함 단추. 로그인했을 때만 보이고, 안 읽은 쪽지 수를 붙인다.
// 쪽지를 읽으면 "message-read" 이벤트로 다시 센다.
export default function MessageBell() {
  const [loggedIn, setLoggedIn] = useState(false);
  const [unread, setUnread] = useState(0);

  useEffect(() => {
    let active = true;

    async function refresh() {
      const authenticated = await isAuthenticated();
      if (!active) return;
      setLoggedIn(authenticated);
      if (!authenticated) {
        setUnread(0);
        return;
      }
      try {
        const res = await authFetch(`${API_BASE}/api/messages/unread-count`);
        if (res.ok && active) {
          const json = await res.json();
          setUnread(Number(json.data ?? 0));
        }
      } catch {
        /* 서버 미연결 시 무시 */
      }
    }

    refresh();
    const interval = setInterval(refresh, 60_000);
    window.addEventListener("auth-change", refresh);
    window.addEventListener("message-read", refresh);
    return () => {
      active = false;
      clearInterval(interval);
      window.removeEventListener("auth-change", refresh);
      window.removeEventListener("message-read", refresh);
    };
  }, []);

  if (!loggedIn) return null;

  return (
    <Link
      href={ACCOUNT_LINKS.messages}
      className="cdj-icon-button relative"
      aria-label={unread > 0 ? `쪽지 ${unread}개 안 읽음` : "쪽지함"}
      title="쪽지함"
    >
      <Mail size={20} strokeWidth={1.75} aria-hidden="true" />
      {unread > 0 && (
        <span className="absolute right-1 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-wine-500 px-1 text-[10px] font-bold leading-none text-white ring-2 ring-cream-50 tabular">
          {unread > 9 ? "9+" : unread}
        </span>
      )}
    </Link>
  );
}
