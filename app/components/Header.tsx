import Link from "next/link";
import { PenLine } from "lucide-react";
import MobileMenu from "./MobileMenu";
import AuthButtons from "./AuthButtons";
import NotificationBell from "./NotificationBell";
import AdminNavLink from "./AdminNavLink";
import MessageBell from "./MessageBell";
import HeaderNav from "./HeaderNav";
import { ACCOUNT_LINKS, MOBILE_LINKS, NAV_LINKS } from "../lib/siteNav";

// 메뉴 목록은 public/shared/site-nav.js 한 곳에서 고친다 — 운세 정적 페이지 헤더도 같은 파일을 읽는다.

export default function Header() {
  return (
    <header className="sticky top-0 z-50 border-b border-cream-300/80 bg-white/85 backdrop-blur-md backdrop-saturate-150">
      <div className="mx-auto flex h-16 max-w-6xl items-center gap-5 px-5">
        <Link
          href="/"
          aria-label="책도장 홈으로 이동"
          className="relative z-10 -ml-1 inline-flex min-h-11 flex-none items-center gap-2 px-1 text-[1.125rem] font-extrabold tracking-[-0.04em] text-brown-800"
        >
          <span className="stamp-mark pointer-events-none" aria-hidden="true">冊</span>
          책도장
        </Link>

        <HeaderNav links={NAV_LINKS} />

        <div className="ml-auto hidden flex-none items-center gap-1.5 xl:flex">
          <AdminNavLink />
          <NotificationBell />
          <MessageBell />
          <AuthButtons />
          <Link href={ACCOUNT_LINKS.write} className="cdj-button cdj-button--primary cdj-button--sm ml-1.5">
            <PenLine size={15} strokeWidth={2} aria-hidden="true" />
            독후감 쓰기
          </Link>
        </div>

        <div className="ml-auto flex flex-none items-center gap-1 xl:hidden">
          <NotificationBell />
          <MessageBell />
          <MobileMenu links={MOBILE_LINKS} />
        </div>
      </div>
    </header>
  );
}
