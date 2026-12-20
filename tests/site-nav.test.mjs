// 공용 헤더 메뉴가 한 곳(public/shared/site-nav.js)에서만 관리되는지,
// 운세 헤더가 토큰 갱신을 페이지 전체에서 하나로 묶는지 확인한다.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (p) => readFileSync(path.join(root, p), "utf8");
const nav = await import(pathToFileURL(path.join(root, "public/shared/site-nav.js")).href);

test("공용 메뉴는 넓은 화면 메뉴를 모두 담고 모바일 메뉴에 쓰기·설치를 더한다", () => {
  const hrefs = nav.NAV_LINKS.map((item) => item.href);
  assert.ok(hrefs.includes("/unse"));
  assert.deepEqual(nav.MOBILE_LINKS.slice(0, nav.NAV_LINKS.length), [...nav.NAV_LINKS]);
  assert.ok(nav.MOBILE_LINKS.some((item) => item.href === "/write"));
  assert.ok(nav.MOBILE_LINKS.some((item) => item.href === "/install"));
  assert.equal(nav.ACCOUNT_LINKS.admin, "/admin");
  assert.equal(nav.ACCOUNT_LINKS.messages, "/messages");
});

test("현재 메뉴 표시는 쿼리를 빼고 경로로 비교한다", () => {
  assert.equal(nav.isActivePath("/search", "/search?tab=books"), true);
  assert.equal(nav.isActivePath("/unse", "/unse"), true);
  assert.equal(nav.isActivePath("/unse", "/"), false);
  assert.equal(nav.isActivePath("/groups/abc", "/groups"), true);
});

test("Next 헤더와 운세 헤더가 같은 공용 메뉴 파일을 읽는다", () => {
  assert.match(read("app/lib/siteNav.ts"), /public\/shared\/site-nav\.js/);
  assert.match(read("app/components/Header.tsx"), /from "\.\.\/lib\/siteNav"/);
  assert.match(read("public/unse/header.js"), /from "\/shared\/site-nav\.js"/);
  // 운세 index.html 에는 메뉴 링크를 손으로 적지 않는다
  const html = read("public/unse/index.html");
  const header = html.slice(html.indexOf('<header class="cd-header">'), html.indexOf("</header>"));
  assert.doesNotMatch(header, /href="\/(library|groups|dojangdan|contests|stats|cs|assistant)"/);
});

test("운세 헤더는 관리자·쪽지 단추를 모바일 메뉴에도 둔다", () => {
  const html = read("public/unse/index.html");
  const menu = html.slice(html.indexOf('id="cdMenu"'), html.indexOf("</header>"));
  assert.match(menu, /data-link="admin" data-auth="admin"/);
  assert.match(menu, /data-link="messages" data-auth="in"/);
});

test("운세 페이지의 토큰 갱신은 헤더와 저장 프로필이 같은 키로 하나만 보낸다", () => {
  const header = read("public/unse/header.js");
  const profile = read("public/unse/src/profile.js");
  for (const source of [header, profile]) {
    assert.match(source, /__chaekdojangRefresh/);
    assert.equal((source.match(/\/api\/auth\/refresh/g) ?? []).length, 1);
  }
  // 내 정보(관리자 여부)를 먼저 받고 나서 안 읽은 수들을 묻는다
  assert.ok(header.indexOf('authJson("/api/users/me")') < header.indexOf("Promise.all"));
});

test("접근 토큰만 만료돼도 로그아웃으로 그리지 않게, 세션이 아니면 한 번 갱신하고 다시 묻는다", () => {
  const header = read("public/unse/header.js");
  assert.match(header, /if \(!authenticated && \(await refreshOnce\(\)\)\) authenticated = await sessionAuthenticated\(\);/);
  const auth = read("app/lib/auth.ts");
  assert.match(auth, /if \(!authenticated && \(await refreshSession\(\)\)\) \{\s*authenticated = await sessionAuthenticated\(\);/);
});

test("운세 햄버거 버튼은 메뉴가 열리면 X 아이콘으로 바뀐다", () => {
  const html = read("public/unse/index.html");
  assert.match(html, /id="cdBurger"[\s\S]*?class="cd-burger-open"[\s\S]*?class="cd-burger-close"/);
  const css = read("public/unse/assets/style.css");
  assert.match(css, /\.cd-burger\[aria-expanded="true"\] \.cd-burger-open \{ display: none; \}/);
  assert.match(css, /\.cd-burger\[aria-expanded="true"\] \.cd-burger-close \{ display: block; \}/);
  assert.match(read("public/unse/header.js"), /burger\.setAttribute\("aria-expanded", String\(open\)\)/);
});
