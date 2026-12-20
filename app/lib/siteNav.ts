// 공용 메뉴(public/shared/site-nav.js)를 Next 쪽에서 타입과 함께 쓰기 위한 입구.
// 목록을 고칠 때는 이 파일이 아니라 public/shared/site-nav.js 를 고친다.
export { NAV_LINKS, MOBILE_LINKS, ACCOUNT_LINKS, isActivePath } from "../../public/shared/site-nav.js";

export type NavItem = { href: string; label: string; external?: boolean };
