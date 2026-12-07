import test from 'node:test';
import assert from 'node:assert/strict';

import { readFortune } from '../../public/unse/src/engine.js';
import { compareFortune } from '../../public/unse/src/compat.js';
import {
  jichimReadingText, jichimPairText, renderJichimReading, renderJichimPairReading, collectSignals, readingWindow,
} from '../../public/unse/src/jichimReading.js';

// 고정 명반 풀이 — 지침식 연간 리딩(AI 없음, 2026-12-07)
const NOW = new Date('2026-12-07T03:00:00Z');
const A = { name: '가나다', gender: 'female', year: 1992, month: 1, day: 30, hour: 16, minute: 28, birthPlace: '여주', homePlace: '대전' };
const B = { name: '라마바', gender: 'male', year: 1999, month: 4, day: 28, hour: 10, minute: 15, birthPlace: '대전', homePlace: '대전' };
const rA = readFortune(A, { now: NOW });
const rB = readFortune(B, { now: NOW });

const sections = (t) => [...t.matchAll(/^## (.+)$/gm)].map((m) => m[1]);
const body = (t) => t.split(/^## 근거/m)[0];

test('섹션 순서 — 총론·재물·직장·가정건강·이성·월별 세운·근거', () => {
  const t = jichimReadingText(rA);
  assert.deepEqual(sections(t), ['총론', '재물운', '직장·사업운', '가정·건강운', '이성·대인관계', '월별 세운', '근거 — 분야별', '근거 — 월별']);
});

test('월별 세운은 기준일이 든 절기월부터 열세 칸 안 — 기준일 전에 끝난 달은 없다', () => {
  const S = collectSignals(rA);
  assert.equal(readingWindow(rA).start, '2026-12-07');
  assert.equal(S.months[0].from, '2026-12-07');
  assert.ok(S.months.length >= 12 && S.months.length <= 13, String(S.months.length));
  const t = jichimReadingText(rA);
  assert.match(t, /^### 2026년 12월 \(12월 7일 대설부터\)$/m);
  assert.doesNotMatch(t, /### 2026년 11월/);
});

test('줄마다 강도 표시가 있고, 흉 신호 뒤에는 피할 것이 붙는다', () => {
  const t = body(jichimReadingText(rA));
  const bullets = t.split('\n').filter((l) => l.startsWith('- ') && !/^- (가장|올해)/.test(l) && !/올해는/.test(l));
  for (const l of bullets) assert.match(l, /^- \[(강|중|상징)\] /, l);
  assert.match(t, /피할 것: /);
  // 좋은 흐름과 조심할 흐름이 함께 나온다
  assert.match(t, /\*\*좋은 흐름\*\*/);
  assert.match(t, /\*\*조심할 흐름\*\*/);
});

test('본문에는 한자·계산 용어가 없고, 계산 용어는 근거 칸에만', () => {
  const t = jichimReadingText(rA);
  const b = body(t);
  assert.doesNotMatch(b, /[一-鿿]/);
  assert.doesNotMatch(b, /세운 |월운|십신|트랜짓|다샤|하우스|사화|유년|정관|편관|천간|지지|식신|상관/);
  assert.match(t, /## 근거 — 월별[\s\S]*월운 庚子\(정관\)/);
});

test('라그나 경계(저신뢰)면 하우스에 기댄 다샤 풀이는 [상징]', () => {
  const S = collectSignals(rA);
  assert.equal(S.low, true);
  const ad = S.period.filter((s) => s.adKey);
  assert.ok(ad.length > 0);
  assert.ok(ad.every((s) => s.symbol));
  assert.equal(collectSignals(rB).low, false);
});

test('출생 정보가 바뀌면 풀이도 달라진다', () => {
  assert.notEqual(jichimReadingText(rA), jichimReadingText(rB));
});

test('궁합 — 궁합 총론·함께 움직일 달·근거, 그리고 두 사람 연간 리딩을 펼쳐 보기로', () => {
  const t = jichimPairText(rA, rB, ['가나다', '라마바']);
  assert.deepEqual(sections(t), ['궁합 총론', '함께 움직일 달', '근거 — 궁합']);
  assert.match(t, /일간 乙庚 천간합/);
  assert.doesNotMatch(body(t), /[一-鿿]/);
  const html = renderJichimPairReading(rA, rB, ['가나다', '라마바'], compareFortune(A, B, { now: NOW }));
  assert.match(html, /<summary>가나다님 연간 리딩<\/summary>/);
  assert.match(html, /<summary>라마바님 연간 리딩<\/summary>/);
  assert.match(html, /아쉬타쿠타/);
});

test('화면 HTML — 근거 칸은 접히고 안내 문구가 붙는다', () => {
  const html = renderJichimReading(rA);
  assert.match(html, /aria-label="명반 풀이"/);
  assert.match(html, /<details class="ai-more"><summary>근거<\/summary>/);
  assert.match(html, /과학적으로 검증된 예측이 아니에요/);
});
