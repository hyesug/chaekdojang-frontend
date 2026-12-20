"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Mail } from "lucide-react";
import { getMyUserId } from "../../lib/currentUser";

// 공개 프로필의 "쪽지 보내기". 내 프로필이면 숨기고, 로그인 전이면 로그인 뒤 쪽지 화면으로 보낸다.
export default function PublicProfileMessageButton({ userId }: { userId: number }) {
  const [myId, setMyId] = useState<number | null | undefined>(undefined);

  useEffect(() => {
    getMyUserId().then(setMyId);
  }, []);

  if (myId === undefined || myId === userId) return null;

  const target = `/messages/${userId}`;
  const href = myId === null ? `/auth/login?returnTo=${encodeURIComponent(target)}` : target;

  return (
    <Link
      href={href}
      className="inline-flex items-center gap-1.5 rounded-full border border-cream-300 px-4 py-2 text-sm font-semibold text-brown-800 transition-colors hover:bg-cream-200"
    >
      <Mail size={15} strokeWidth={1.75} aria-hidden="true" />
      쪽지 보내기
    </Link>
  );
}
