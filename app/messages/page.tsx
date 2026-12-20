"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Mail } from "lucide-react";
import ProfileAvatar from "../components/ProfileAvatar";
import { EmptyState } from "../components/ui/EmptyState";
import { LoadingState } from "../components/ui/LoadingState";
import { API_BASE } from "../lib/api";
import { authFetch, isAuthenticated } from "../lib/auth";
import { formatMessageTime, type ConversationSummary } from "./types";

export default function MessagesPage() {
  const router = useRouter();
  const [conversations, setConversations] = useState<ConversationSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      if (!(await isAuthenticated())) {
        router.replace(`/auth/login?returnTo=${encodeURIComponent("/messages")}`);
        return;
      }
      try {
        const res = await authFetch(`${API_BASE}/api/messages/conversations`);
        if (!res.ok) throw new Error();
        const json = await res.json();
        setConversations(json.data ?? []);
      } catch {
        setError("쪽지함을 불러오지 못했습니다. 잠시 뒤 다시 시도해 주세요.");
      } finally {
        setLoading(false);
      }
    })();
  }, [router]);

  const unreadTotal = conversations.reduce((sum, c) => sum + c.unreadCount, 0);

  return (
    <div className="cdj-page cdj-page--reading">
      <div className="mb-6">
        <h1 className="cdj-title">쪽지함</h1>
        <p className="cdj-lead mt-1.5">
          {unreadTotal > 0 ? (
            <>읽지 않은 쪽지 <span className="font-semibold text-brown-800 tabular">{unreadTotal}</span>개</>
          ) : (
            "다른 독자의 이름을 누르면 쪽지를 보낼 수 있어요."
          )}
        </p>
      </div>

      <p className="cdj-meta mb-4">
        쪽지는 보낸 지 1년이 지나면 자동으로 지워져요. 양쪽이 모두 지운 쪽지는 바로 삭제돼요.{" "}
        <Link href="/privacy" className="underline hover:text-brown-800">개인정보처리방침</Link>
      </p>

      {loading ? (
        <LoadingState label="쪽지함을 불러오는 중입니다" />
      ) : error ? (
        <p className="cdj-alert cdj-alert--error" role="alert">{error}</p>
      ) : conversations.length === 0 ? (
        <EmptyState title="아직 주고받은 쪽지가 없어요" icon={<Mail size={22} strokeWidth={1.75} aria-hidden="true" />}>
          피드나 독후감에서 독자의 이름을 누르고 ‘쪽지 보내기’를 골라 보세요.
        </EmptyState>
      ) : (
        <ul className="cdj-card divide-y divide-cream-200 overflow-hidden">
          {conversations.map((c) => {
            const row = (
              <>
                <ProfileAvatar src={c.partner.profileImage} name={c.partner.nickname} size="sm" />
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline justify-between gap-3">
                    <p className={`truncate text-sm ${c.unreadCount > 0 ? "font-bold text-brown-900" : "font-semibold text-brown-800"}`}>
                      {c.partner.nickname}
                    </p>
                    <span className="cdj-meta shrink-0">{formatMessageTime(c.lastAt)}</span>
                  </div>
                  <div className="mt-0.5 flex items-center justify-between gap-3">
                    <p className={`truncate text-[13px] ${c.unreadCount > 0 ? "text-brown-800" : "text-sage-600"}`}>
                      {c.lastMine && <span className="text-sage-500">나: </span>}
                      {c.lastContent}
                    </p>
                    {c.unreadCount > 0 && (
                      <span className="flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-wine-500 px-1.5 text-[11px] font-bold text-white tabular">
                        {c.unreadCount > 99 ? "99+" : c.unreadCount}
                      </span>
                    )}
                  </div>
                </div>
              </>
            );
            return (
              <li key={c.partner.id ?? c.lastAt}>
                <Link
                  href={`/messages/${c.partner.id}`}
                  className={`flex items-center gap-3 px-4 py-3.5 transition-colors hover:bg-cream-50 ${c.partner.deleted ? "opacity-70" : ""}`}
                >
                  {row}
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
