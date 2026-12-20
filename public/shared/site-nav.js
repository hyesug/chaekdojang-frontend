// 책도장 공용 메뉴 — 한 곳에서만 고친다.
//
// Next 헤더(app/components/Header.tsx·MobileMenu.tsx)와 운세 정적 페이지 헤더(public/unse/header.js)가
// 이 파일을 함께 읽는다. 운세는 Next 앱이 아니라 public/ 에서 그대로 서빙되는 페이지라
// React 헤더를 가져다 쓸 수 없어서, 메뉴 목록과 주소만 이 ES 모듈로 나눠 쓴다.
// (/shared/site-nav.js 로 서빙되고, Next 는 상대 경로로 가져온다)

/**
 * @typedef {{ href: string, label: string, external?: boolean }} NavItem
 * external: Next 라우트가 아닌 정적 페이지(운세)라 일반 링크로 이동한다.
 */

/** 넓은 화면 가로 메뉴. "독후감 쓰기"는 메뉴가 아니라 오른쪽 주요 버튼으로 둔다. "고객센터"는 끝에 둔다. @type {ReadonlyArray<NavItem>} */
export const NAV_LINKS = Object.freeze([
  { href: "/", label: "피드" },
  { href: "/search?tab=books", label: "검색" },
  { href: "/library", label: "서재" },
  { href: "/assistant", label: "AI 도우미" },
  { href: "/groups", label: "독서모임" },
  { href: "/dojangdan", label: "도장단" },
  { href: "/contests", label: "공모전" },
  { href: "/stats", label: "독서 인생지도" },
  { href: "/unse", label: "운세", external: true },
  { href: "/cs", label: "고객센터" },
]);

/** 햄버거 메뉴 = 가로 메뉴 + 아래 항목. @type {ReadonlyArray<NavItem>} */
export const MOBILE_LINKS = Object.freeze([
  ...NAV_LINKS,
  { href: "/write", label: "독후감 쓰기" },
  { href: "/install", label: "앱처럼 사용하기" },
]);

/** 로그인 상태 단추가 가리키는 주소 */
export const ACCOUNT_LINKS = Object.freeze({
  admin: "/admin",
  notifications: "/notifications",
  messages: "/messages",
  profile: "/profile",
  login: "/auth/login",
  register: "/auth/register",
  write: "/write",
});

/**
 * "/search?tab=books" 같은 링크도 경로 부분만 비교해 현재 메뉴를 표시한다.
 * @param {string} pathname
 * @param {string} href
 */
export function isActivePath(pathname, href) {
  const path = href.split("?")[0];
  return path === "/" ? pathname === "/" : pathname === path || pathname.startsWith(`${path}/`);
}
