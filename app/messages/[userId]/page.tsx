"use client";

import { use, useCallback, useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronLeft, Trash2 } from "lucide-react";
import ProfileAvatar from "../../components/ProfileAvatar";
import { LoadingState } from "../../components/ui/LoadingState";
import { API_BASE } from "../../lib/api";
import { authFetch, isAuthenticated } from "../../lib/auth";
import { MESSAGE_MAX_LENGTH, formatMessageTime, type Conversation, type DirectMessage } from "../types";

async function errorMessage(res: Response, fallback: string) {
  const json = await res.json().catch(() => null);
  return (json?.message as string | undefined) ?? fallback;
}

export default function ConversationPage({ params }: { params: Promise<{ userId: string }> }) {
  const { userId } = use(params);
  const partnerId = Number(userId);
  const router = useRouter();
  const [conversation, setConversation] = useState<Conversation | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    const res = await authFetch(`${API_BASE}/api/messages/conversations/${partnerId}`);
    if (!res.ok) throw new Error(await errorMessage(res, "쪽지를 불러오지 못했습니다."));
    const json = await res.json();
    setConversation(json.data);
    // 열면서 받은 쪽지를 읽음으로 바꿨으니 헤더 숫자를 다시 센다
    window.dispatchEvent(new Event("message-read"));
  }, [partnerId]);

  useEffect(() => {
    if (!Number.isInteger(partnerId) || partnerId <= 0) {
      setError("잘못된 주소입니다.");
      setLoading(false);
      return;
    }
    (async () => {
      if (!(await isAuthenticated())) {
        router.replace(`/auth/login?returnTo=${encodeURIComponent(`/messages/${partnerId}`)}`);
        return;
      }
      try {
        await load();
      } catch (e) {
        setError(e instanceof Error ? e.message : "쪽지를 불러오지 못했습니다.");
      } finally {
        setLoading(false);
      }
    })();
  }, [partnerId, load, router]);

  // 처음 열 때와 새로 보냈을 때 맨 아래로
  const lastId = conversation?.messages.at(-1)?.id;
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ block: "end" });
  }, [lastId]);

  async function loadOlder() {
    if (!conversation || conversation.messages.length === 0) return;
    setLoadingOlder(true);
    try {
      const before = conversation.messages[0].id;
      const res = await authFetch(`${API_BASE}/api/messages/conversations/${partnerId}?before=${before}`);
      if (!res.ok) return;
      const json = await res.json();
      const older: Conversation = json.data;
      setConversation((current) =>
        current ? { ...current, hasMore: older.hasMore, messages: [...older.messages, ...current.messages] } : current,
      );
    } finally {
      setLoadingOlder(false);
    }
  }

  async function send(event?: FormEvent) {
    event?.preventDefault();
    const content = text.trim();
    if (!content || sending) return;
    setSending(true);
    setSendError(null);
    try {
      const res = await authFetch(`${API_BASE}/api/messages`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ receiverId: partnerId, content }),
      });
      if (!res.ok) {
        setSendError(await errorMessage(res, "쪽지를 보내지 못했습니다."));
        return;
      }
      const json = await res.json();
      const sent: DirectMessage = json.data;
      setConversation((current) => (current ? { ...current, messages: [...current.messages, sent] } : current));
      setText("");
    } catch {
      setSendError("쪽지를 보내지 못했습니다. 잠시 뒤 다시 시도해 주세요.");
    } finally {
      setSending(false);
    }
  }

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    // Enter 로 보내고, Shift+Enter 는 줄바꿈 (한글 조합 중에는 보내지 않는다)
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      send();
    }
  }

  async function deleteMessage(id: number) {
    if (!confirm("이 쪽지를 지울까요? 내 쪽지함에서만 사라집니다.")) return;
    const res = await authFetch(`${API_BASE}/api/messages/${id}`, { method: "DELETE" });
    if (res.ok) {
      setConversation((current) =>
        current ? { ...current, messages: current.messages.filter((m) => m.id !== id) } : current,
      );
    }
  }

  async function deleteConversation() {
    if (!confirm("이 사람과 주고받은 쪽지를 모두 지울까요? 내 쪽지함에서만 사라집니다.")) return;
    const res = await authFetch(`${API_BASE}/api/messages/conversations/${partnerId}`, { method: "DELETE" });
    if (res.ok) {
      window.dispatchEvent(new Event("message-read"));
      router.push("/messages");
    }
  }

  async function toggleBlock() {
    if (!conversation) return;
    const blocking = !conversation.blockedByMe;
    if (blocking && !confirm(`${conversation.partner.nickname} 님을 차단할까요? 서로 쪽지를 주고받을 수 없고, 책 채팅에서도 가려집니다.`)) return;
    const res = await authFetch(`${API_BASE}/api/chat/blocks/${partnerId}`, { method: blocking ? "POST" : "DELETE" });
    if (res.ok) await load().catch(() => {});
  }

  if (loading) {
    return (
      <div className="cdj-page cdj-page--reading">
        <LoadingState label="쪽지를 불러오는 중입니다" />
      </div>
    );
  }

  if (error || !conversation) {
    return (
      <div className="cdj-page cdj-page--reading">
        <p className="cdj-alert cdj-alert--error" role="alert">{error ?? "쪽지를 불러오지 못했습니다."}</p>
        <Link href="/messages" className="cdj-button cdj-button--ghost cdj-button--sm mt-4">쪽지함으로</Link>
      </div>
    );
  }

  const { partner, messages } = conversation;
  const isSelf = conversation.messages.length === 0 && !conversation.canSend && !partner.deleted && !conversation.blockedByMe;

  return (
    <div className="cdj-page cdj-page--reading">
      <div className="mb-4 flex items-center gap-2">
        <Link href="/messages" className="cdj-icon-button -ml-2" aria-label="쪽지함으로">
          <ChevronLeft size={22} strokeWidth={1.75} aria-hidden="true" />
        </Link>
        <ProfileAvatar src={partner.profileImage} name={partner.nickname} size="sm" />
        <div className="min-w-0 flex-1">
          {partner.deleted ? (
            <h1 className="truncate text-base font-bold text-brown-800">{partner.nickname}</h1>
          ) : (
            <h1 className="truncate text-base font-bold text-brown-800">
              <Link href={`/u/${encodeURIComponent(partner.nickname)}`} className="hover:underline">{partner.nickname}</Link>
            </h1>
          )}
        </div>
        {!partner.deleted && (
          <button type="button" onClick={toggleBlock} className="cdj-button cdj-button--ghost cdj-button--sm">
            {conversation.blockedByMe ? "차단 풀기" : "차단"}
          </button>
        )}
        <button type="button" onClick={deleteConversation} className="cdj-button cdj-button--ghost cdj-button--sm hover:!text-wine-500">
          대화 지우기
        </button>
      </div>

      <section className="cdj-card flex flex-col gap-3 p-4" aria-label={`${partner.nickname} 님과 주고받은 쪽지`}>
        {conversation.hasMore && (
          <button
            type="button"
            onClick={loadOlder}
            disabled={loadingOlder}
            className="cdj-button cdj-button--ghost cdj-button--sm self-center"
          >
            {loadingOlder ? "불러오는 중…" : "이전 쪽지 더 보기"}
          </button>
        )}
        {messages.length === 0 ? (
          <p className="py-10 text-center text-sm text-sage-600">
            {conversation.canSend ? "첫 쪽지를 보내 보세요." : "주고받은 쪽지가 없어요."}
          </p>
        ) : (
          messages.map((m) => (
            <div key={m.id} className={`group flex items-end gap-1.5 ${m.mine ? "flex-row-reverse" : ""}`}>
              <p
                className={`max-w-[80%] whitespace-pre-wrap break-words rounded-xl px-3.5 py-2.5 text-sm leading-relaxed ${
                  m.mine ? "bg-brand text-white" : "bg-cream-200 text-brown-900"
                }`}
              >
                {m.content}
              </p>
              <div className={`flex shrink-0 flex-col gap-0.5 pb-0.5 text-[11px] text-sage-500 ${m.mine ? "items-end" : "items-start"}`}>
                <button
                  type="button"
                  onClick={() => deleteMessage(m.id)}
                  className="rounded p-0.5 opacity-0 transition-opacity hover:text-wine-500 focus:opacity-100 group-hover:opacity-100"
                  aria-label="쪽지 지우기"
                >
                  <Trash2 size={13} aria-hidden="true" />
                </button>
                {m.mine && <span>{m.readAt ? "읽음" : "안 읽음"}</span>}
                <time dateTime={m.createdAt} className="tabular">{formatMessageTime(m.createdAt)}</time>
              </div>
            </div>
          ))
        )}
        <div ref={bottomRef} />
      </section>

      {conversation.canSend ? (
        <form onSubmit={send} className="mt-3">
          <div className="flex items-end gap-2">
            <textarea
              value={text}
              onChange={(e) => setText(e.target.value.slice(0, MESSAGE_MAX_LENGTH))}
              onKeyDown={onKeyDown}
              rows={2}
              disabled={sending}
              placeholder={`${partner.nickname} 님에게 쪽지 쓰기`}
              aria-label="쪽지 내용"
              className="cdj-field flex-1 resize-none text-sm"
            />
            <button type="submit" disabled={!text.trim() || sending} className="cdj-button cdj-button--primary">
              {sending ? "보내는 중" : "보내기"}
            </button>
          </div>
          <div className="mt-1 flex items-center justify-between text-xs text-sage-500">
            <span role="alert" className="text-wine-500">{sendError}</span>
            <span className="tabular">{text.length}/{MESSAGE_MAX_LENGTH}</span>
          </div>
        </form>
      ) : (
        <p className="mt-3 rounded-lg bg-cream-100 px-4 py-3 text-center text-sm text-sage-600">
          {partner.deleted
            ? "탈퇴한 사용자에게는 쪽지를 보낼 수 없어요."
            : conversation.blockedByMe
              ? "차단한 사용자예요. 차단을 풀면 다시 쪽지를 주고받을 수 있어요."
              : isSelf
                ? "자기 자신에게는 쪽지를 보낼 수 없어요."
                : "지금은 이 사용자에게 쪽지를 보낼 수 없어요."}
        </p>
      )}
    </div>
  );
}
