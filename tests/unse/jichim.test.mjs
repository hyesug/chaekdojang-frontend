import test from 'node:test';
import assert from 'node:assert/strict';

import { readFortune } from '../../public/unse/src/engine.js';
import { compareFortune } from '../../public/unse/src/compat.js';
import { buildJichimContext, buildJichimPairContext, periodLines } from '../../public/unse/src/jichim.js';
import { JICHIM, jichimLong } from '../../app/fortune-ai/prompt.ts';

// 지침식 AI 문맥(2026-12-07) — 고정 명반 + 기간 계산값을 짧은 줄로
const NOW = new Date('2026-12-07T03:00:00Z');
const A = { name: '가나다', gender: 'female', year: 1992, month: 1, day: 30, hour: 16, minute: 28, birthPlace: '여주', homePlace: '대전' };
const B = { name: '라마바', gender: 'male', year: 1999, month: 4, day: 28, hour: 10, minute: 15, birthPlace: '대전', homePlace: '대전' };

test('개인 문맥 — 사주·자미 12궁·서양·베딕·보조·기간 계산값이 짧게 실린다', () => {
  const c = buildJichimContext(readFortune(A, { now: NOW }));
  assert.match(c, /^\[요청 기본값\] 기준일 2026-12-07 \/ .+ \/ 출발지 대전$/m);
  assert.match(c, /^사주 辛未 辛丑 乙巳 甲申\. 오행 목2\.4 화1\.2 토2\.4 금3\.8 수0\.6\./m);
  assert.match(c, /원국 관계 未丑충/);
  // 자미 열두 궁과 생년·대한 사화
  const zw = c.match(/^자미 수이국\. (.+)$/m)[1];
  assert.equal(zw.split(' / ').length, 12);
  assert.match(zw, /^명巳 거문 \/ 형제辰 탐랑 \/ 부처卯 태음·좌보/);
  assert.match(c, /생년사화 거문록@巳·태양권@亥·문곡과@子·문창기@寅\. 현 대한 丙申/);
  assert.match(c, /^서양\(Placidus·노드 Mean\) ASC 게23\.9 · MC 양9\.2 · 태양 물병9\.7 7H/m);
  assert.match(c, /^베딕\(Lahiri\) 라그나 게0\.1 · /m);
  assert.match(c, /^현재 다샤 태양\(2022\.04~2028\.04\) \/ 케투\(2026\.12~2027\.04\)\.$/m);
  assert.match(c, /^보조: 구성 본명九紫火星/m);
  // 예전 문맥(3만 자 안팎 + 질문마다 고해상도 4만 자)보다 훨씬 짧다
  assert.ok(c.length < 12_000, `문맥 ${c.length}자`);
});

test('개인 문맥은 이름·생년월일·출생 시각·출생지를 싣지 않는다', () => {
  const c = buildJichimContext(readFortune(A, { now: NOW }));
  assert.doesNotMatch(c, /가나다/);
  assert.doesNotMatch(c, /1992[.년-]\s*0?1[.월-]\s*30/);
  assert.doesNotMatch(c, /16[:시]\s*28/);
  assert.doesNotMatch(c, /여주/);
});

test('라그나가 별자리 경계 1° 안이거나 출생 시각을 모르면 하우스 해석을 저신뢰로 표시하게 한다', () => {
  assert.match(buildJichimContext(readFortune(A, { now: NOW })), /※ 라그나 게0\.1°는 별자리 경계/);
  assert.doesNotMatch(buildJichimContext(readFortune(B, { now: NOW })), /※ 라그나/);
  const noTime = buildJichimContext(readFortune({ ...A, hour: null, minute: null }, { now: NOW }));
  assert.match(noTime, /※ 출생 시각 모름/);
  assert.match(noTime, /자미 출생 시각을 몰라 판을 세우지 않음/);
  assert.match(noTime, /\(시주 없음\)/);
});

test('기간 계산값은 기준일부터 12개월 뒤 달 말일까지 — 월운·유년 사화·다샤·트랜짓·연반', () => {
  const p = periodLines(readFortune(A, { now: NOW }));
  assert.equal(p.start, '2026-12-07');
  assert.equal(p.end, '2027-12-31');
  const all = p.lines.join('\n');
  assert.match(all, /^사주 2026 세운 丙午/m);
  assert.match(all, /^사주 2027-01-05~ 소한 월운 辛丑\(편관\)/m);
  assert.match(all, /^사주 2027-12-07~ 대설 월운 壬子/m);
  assert.match(all, /^자미 2027 유년 거문화기 유년 부처궁·원국 명궁/m);
  assert.match(all, /^베딕 AD 금성 시작 2027-04-09/m);
  assert.doesNotMatch(all, /PD /);
  assert.match(all, /^서양 2027-08-02 개기일식 사자자리 9\.92° 출생 태양 대각/m);
  assert.match(all, /^구성 2027\(입춘~\) 연반 길방 .+ \/ 흉방 .*북\(오황살\)/m);
  // 기간 밖의 해 단위 줄은 싣지 않는다
  assert.doesNotMatch(all, /2028 세운|2026 유년|2026 솔라리턴/);
  for (const d of all.matchAll(/(\d{4}-\d{2}-\d{2})~ \S+ 월운/g)) assert.ok(d[1] <= p.end, d[1]);
});

test('궁합 문맥 — 두 사람 블록·궁합 교차값·두 사람의 기간 계산값, 이름은 순서 이름으로', () => {
  const c = compareFortune(A, B, { now: NOW });
  const ctx = buildJichimPairContext(A, B, c, undefined, NOW);
  assert.match(ctx, /^■ 첫 번째 사람 여 /m);
  assert.match(ctx, /^■ 두 번째 사람 남 /m);
  assert.match(ctx, /^사주 교차: .*乙庚합.*甲庚충/m);
  assert.match(ctx, /^자미 같은 이름 궁끼리: 명\(巳\/亥\) 충/m);
  assert.match(ctx, /^서양 시너스트리\(오브 3° 안\): 첫 번째 사람 토성–두 번째 사람 달 삼각 0\.3°/m);
  assert.match(ctx, /베딕: 아쉬타쿠타 12\.5\/36/);
  assert.equal(ctx.match(/^■ .+ 기간 계산값/gm).length, 2);
  assert.doesNotMatch(ctx, /가나다|라마바/);
  assert.ok(ctx.length < 25_000, `문맥 ${ctx.length}자`);
});

test('지침 지시문 — 입력 범위·강도 표시·저신뢰·근거 섹션·연간 리딩 순서', () => {
  assert.match(JICHIM, /\[입력 범위 — 최우선 규칙\]/);
  assert.match(JICHIM, /\[강\/중\/상징\]/);
  assert.match(JICHIM, /8-1\. <chart> 에 "※ 라그나 … 경계" 또는 "※ 출생 시각 모름" 표시가 있으면/);
  assert.match(JICHIM, /## 총론 \/ ## 재물운 \/ ## 직장·사업운 \/ ## 가정·건강운 \/ ## 이성·대인관계 \/ ## 월별 세운 \(### 월마다\) \/ ## 근거/);
  assert.match(JICHIM, /\[이어서 물어보기\]/);
  assert.equal(jichimLong('기본값대로 연간 리딩을 써 주세요.'), true);
  assert.equal(jichimLong('이사 방향 알려줘'), false);
  assert.equal(jichimLong('두 사람의 궁합을 판정해 주세요.'), true);
});
