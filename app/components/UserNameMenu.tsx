"use client";

import { useEffect, useRef, useState, type MouseEvent as ReactMouseEvent, type ReactNode } from "react";
import Link from "next/link";
import { Mail, UserRound } from "lucide-react";
import { getMyUserId } from "../lib/currentUser";

type Props = {
  userId: number | null | undefined;
  nickname: string;
  className?: string;
  /** 메뉴 항목으로 다른 화면에 갈 때 (모달 닫기 등) */
  onNavigate?: () => void;
  children?: ReactNode;
};

// 사용자 이름을 누르면 "프로필 보기 / 쪽지 보내기" 작은 메뉴를 연다.
// 탈퇴한 사용자(id 없음)는 그냥 이름만 보여준다. 내 이름이면 쪽지 보내기는 뺀다.
export default function UserNameMenu({ userId, nickname, className = "", onNavigate, children }: Props) {
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState<{ top: number; left: number } | null>(null);
  const [myId, setMyId] = useState<number | null | undefined>(undefined);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    getMyUserId().then(setMyId);

    const close = () => setOpen(false);
    const onPointer = (event: MouseEvent) => {
      const target = event.target as Node;
      if (menuRef.current?.contains(target) || buttonRef.current?.contains(target)) return;
      close();
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        close();
        buttonRef.current?.focus();
      }
    };
    document.addEventListener("mousedown", onPointer);
    document.addEventListener("keydown", onKey);
    window.addEventListener("scroll", close, true);
    window.addEventListener("resize", close);
    return () => {
      document.removeEventListener("mousedown", onPointer);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("scroll", close, true);
      window.removeEventListener("resize", close);
    };
  }, [open]);

  if (userId == null) {
    return <span className={className}>{children ?? nickname}</span>;
  }

  function toggle(event: ReactMouseEvent) {
    // 카드 전체가 링크인 곳에서도 이름만 누르면 메뉴가 열리게 한다
    event.preventDefault();
    event.stopPropagation();
    if (!open && buttonRef.current) {
      // 카드의 overflow 에 잘리지 않게 화면 기준(fixed)으로 띄운다
      const rect = buttonRef.current.getBoundingClientRect();
      const width = 176;
      setPosition({
        top: rect.bottom + 6,
        left: Math.max(8, Math.min(rect.left, window.innerWidth - width - 8)),
      });
    }
    setOpen((value) => !value);
  }

  function go() {
    setOpen(false);
    onNavigate?.();
  }

  const isMe = myId != null && myId === userId;
  const loggedOut = myId === null;
  const messageHref = loggedOut
    ? `/auth/login?returnTo=${encodeURIComponent(`/messages/${userId}`)}`
    : `/messages/${userId}`;
  const itemCls =
    "flex min-h-10 items-center gap-2 rounded-md px-3 text-sm text-brown-900 transition-colors hover:bg-cream-200";

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        onClick={toggle}
        aria-haspopup="menu"
        aria-expanded={open}
        className={`cursor-pointer text-left hover:underline ${className}`}
      >
        {children ?? nickname}
      </button>
      {open && position && (
        <div
          ref={menuRef}
          role="menu"
          aria-label={`${nickname} 님 메뉴`}
          className="fixed z-[60] w-44 rounded-lg border border-cream-300 bg-white p-1 shadow-[var(--shadow-floating)]"
          style={{ top: position.top, left: position.left }}
          onClick={(event) => event.stopPropagation()}
        >
          <Link role="menuitem" href={`/u/${encodeURIComponent(nickname)}`} onClick={go} className={itemCls}>
            <UserRound size={16} strokeWidth={1.75} className="text-sage-500" aria-hidden="true" />
            프로필 보기
          </Link>
          {!isMe && (
            <Link role="menuitem" href={messageHref} onClick={go} className={itemCls}>
              <Mail size={16} strokeWidth={1.75} className="text-sage-500" aria-hidden="true" />
              쪽지 보내기
            </Link>
          )}
        </div>
      )}
    </>
  );
}
