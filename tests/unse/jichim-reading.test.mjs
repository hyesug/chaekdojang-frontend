import test from 'node:test';
import assert from 'node:assert/strict';

import { readFortune } from '../../public/unse/src/engine.js';
import { compareFortune } from '../../public/unse/src/compat.js';
import {
  buildReport, buildPairReport, renderJichimReading, renderJichimPairReading, collectSignals, readingWindow,
} from '../../public/unse/src/jichimReading.js';

// 고정 명반 풀이 — 신년운세·궁합 리포트 꼴(AI 없음, 2026-12-07)
const NOW = new Date('2026-12-07T03:00:00Z');
const A = { name: '가나다', gender: 'female', year: 1992, month: 1, day: 30, hour: 16, minute: 28, birthPlace: '여주', homePlace: '대전' };
const B = { name: '라마바', gender: 'male', year: 1999, month: 4, day: 28, hour: 10, minute: 15, birthPlace: '대전', homePlace: '대전' };
const rA = readFortune(A, { now: NOW });
const rB = readFortune(B, { now: NOW });
const text = (html) => html.replace(/<details class="jr-basis">[\s\S]*?<\/details>/g, '').replace(/<[^>]+>/g, ' ');

test('월별 칸은 기준일이 든 절기월부터 — 기준일 전에 끝난 달은 없고, 같은 달 이름이 겹치면 해를 붙인다', () => {
  const S = collectSignals(rA);
  assert.equal(readingWindow(rA).start, '2026-12-07');
  assert.equal(S.months[0].from, '2026-12-07');
  const R = buildReport(rA);
  assert.ok(R.months.length >= 12 && R.months.length <= 13, String(R.months.length));
  assert.equal(R.months[0].label, '2026년 12월');
  assert.equal(R.months.at(-1).label, '12월');
  assert.equal(R.months[0].range, '2026.12.07–01.04');
});

test('리포트 재료 — 제목·종합 점수·좋은 달·조심할 달·키워드·행운 포인트·네 분야', () => {
  const R = buildReport(rA);
  assert.match(R.title, /^2027년, /);
  assert.ok(R.total >= 17 && R.total <= 93);
  assert.equal(R.keys.best.length, 3);
  assert.equal(R.keys.worst.length, 3);
  assert.deepEqual(R.lucky.map(([k]) => k), ['행운의 방향', '도와주는 사람', '돈이 크게 도는 달', '몸 관리 포인트']);
  assert.deepEqual(R.domains.map((x) => x.name), ['재물', '직장·사업', '가정·건강', '이성·대인관계']);
  for (const m of R.months) {
    assert.ok(m.score >= 10 && m.score <= 90, `${m.label} ${m.score}`);
    assert.ok(m.title, m.label);
  }
  // 좋은 달과 조심할 달은 겹치지 않는다
  assert.equal(R.keys.best.filter((x) => R.keys.worst.includes(x)).length, 0);
});

test('분야 카드 — 좋은 흐름과 조심할 흐름을 함께, 문장마다 강도 표시, 이렇게 하세요 한 줄', () => {
  const html = renderJichimReading(rA, '가나다');
  assert.equal((html.match(/class="jr-box jr-box-good"/g) ?? []).length, 4);
  assert.equal((html.match(/class="jr-box jr-box-bad"/g) ?? []).length, 4);
  assert.equal((html.match(/<b>이렇게 하세요<\/b>/g) ?? []).length, 4);
  for (const p of html.match(/<div class="jr-box[^"]*">[\s\S]*?<\/div>/g)) {
    for (const s of p.match(/<p>[\s\S]*?<\/p>/g) ?? []) if (!/두드러진 신호가 없어요/.test(s)) assert.match(s, /class="jr-t jr-t-(k|m|s)"/, s);
  }
});

test('본문에는 한자·계산 용어가 없고, 계산 용어는 근거 부록에만', () => {
  const html = renderJichimReading(rA, '가나다');
  const body = text(html);
  assert.doesNotMatch(body, /[一-鿿]/);
  assert.doesNotMatch(body, /세운 |월운|십신|트랜짓|다샤|하우스|사화|유년|정관|편관|천간|지지|식신|상관/);
  assert.match(html, /<details class="jr-basis"><summary>판정 근거 보기/);
  assert.match(html, /월운 庚子\(정관\)/);
});

test('라그나 경계(저신뢰)면 하우스에 기댄 다샤 풀이는 [상징]', () => {
  const S = collectSignals(rA);
  assert.equal(S.low, true);
  const ad = S.period.filter((s) => s.adKey);
  assert.ok(ad.length > 0);
  assert.ok(ad.every((s) => s.symbol));
  assert.equal(collectSignals(rB).low, false);
});

test('일식은 실제 날짜가 든 절기월 칸에 붙는다', () => {
  const S = collectSignals(rA);
  const jul = S.months.find((m) => m.from.startsWith('2027-07'));
  assert.ok(jul.signals.some((s) => /2027-08-02 개기일식/.test(s.basis)), '8월 2일 일식은 7월 절기(7.7~8.7)');
});

test('출생 정보가 바뀌면 풀이도 달라진다', () => {
  assert.notEqual(renderJichimReading(rA), renderJichimReading(rB));
});

test('궁합 — 표지·관계 온도·궁합 카드 셋·월별 궁합·근거, 각자의 올해 운세는 없다', () => {
  const P = buildPairReport(rA, rB, ['가나다', '라마바']);
  assert.deepEqual(P.cards.map((x) => x.name), ['끌림과 인연', '돈과 생활', '올해 두 사람']);
  assert.ok(P.months.length >= 12);
  assert.match(P.months[0].lines.map((x) => x.text).join(' '), /가나다 님은 .+/);
  const html = renderJichimPairReading(rA, rB, ['가나다', '라마바'], compareFortune(A, B, { now: NOW }));
  assert.match(html, /종합 궁합 점수/);
  // 각자의 올해 운세는 싣지 않는다(사용자 요청 2026-12-07)
  assert.doesNotMatch(html, /jr-person|운세 펼쳐 보기/);
  assert.match(html, /일간 乙庚 천간합/);
  assert.match(html, /아쉬타쿠타/);
  assert.doesNotMatch(text(html.replace(/<details class="jr-person">[\s\S]*?<\/details>/g, '')), /[一-鿿]/);
});

test('화면 HTML — 명반 풀이 이름표와 안내 문구', () => {
  const html = renderJichimReading(rA, '가나다');
  assert.match(html, /aria-label="명반 풀이"/);
  assert.match(html, /가나다 님 · 2027년 운세/);
  assert.match(html, /<svg class="jr-wave"/);
  assert.match(html, /과학적으로 검증된 예측이 아니에요/);
});

test('사람마다 문장이 덜 겹친다 — 지지 십신 앞말·다툼 주제·올해 분야를 다루는 방식(자미 유년 궁) 줄', () => {
  const sent = (R) => new Set([...R.domains.flatMap((d) => [...d.good, ...d.bad].map((x) => x.text.replace(/^(\d+년|\d+월 무렵) /, ''))),
    ...R.months.flatMap((m) => m.lines.map((x) => x.text))]);
  const a = sent(buildReport(rA)), b = sent(buildReport(rB));
  const inter = [...a].filter((x) => b.has(x)).length;
  assert.ok(inter / Math.min(a.size, b.size) < 0.4, `겹침 ${inter}/${Math.min(a.size, b.size)}`);
  const R = buildReport(rA);
  assert.match(R.domains.find((x) => x.d === '재물').good[0].text, /^올해 돈은 /);
  // 지침 6 — 원국 성격 설명은 싣지 않는다
  assert.doesNotMatch(renderJichimReading(rA), /타고나기를/);
});

test('주변 사람(비슷한 나이) 열 명 — 종합 점수가 한 구간에 몰리지 않는다', () => {
  const totals = [[1988, 6, 9, 1], [1997, 5, 15, 11], [1993, 4, 7, 17], [1989, 5, 17, 19], [1992, 2, 7, 17],
    [1994, 7, 14, 5], [1991, 10, 1, 4], [1994, 9, 1, 9], [1997, 7, 3, 14], [1998, 4, 26, 0]]
    .map(([year, month, day, hour], i) => buildReport(readFortune({ name: 'x', gender: i % 2 ? 'male' : 'female', year, month, day, hour, minute: 0, birthPlace: '대전', homePlace: '대전' }, { now: NOW })).total);
  assert.ok(Math.max(...totals) - Math.min(...totals) >= 25, totals.join(','));
  assert.ok(new Set(totals).size >= 8, totals.join(','));
});

test('제목은 유년 명궁(원국 궁 × 주성), 시각 모르면 세운 십신 × 분야 — 주변 사람 열 명이 같은 제목을 셋 이상 받지 않는다', () => {
  const titles = [[1988, 6, 9, 1], [1997, 5, 15, 11], [1993, 4, 7, 17], [1989, 5, 17, 19], [1992, 2, 7, 17],
    [1994, 7, 14, 5], [1991, 10, 1, 4], [1994, 9, 1, 9], [1997, 7, 3, 14], [1998, 4, 26, 0]]
    .map(([year, month, day, hour], i) => buildReport(readFortune({ name: 'x', gender: i % 2 ? 'male' : 'female', year, month, day, hour, minute: 0, birthPlace: '대전', homePlace: '대전' }, { now: NOW })).title);
  const count = new Map(); for (const t of titles) count.set(t, (count.get(t) ?? 0) + 1);
  assert.ok(Math.max(...count.values()) <= 2, titles.join(' / '));
  assert.ok(count.size >= 7, titles.join(' / '));
});

test('용신 — 필요한 기운이 든 달과 넘치는 기운이 든 달이 문장으로 갈린다', () => {
  const S = collectSignals(rB);
  const texts = S.months.flatMap((m) => m.signals.map((s) => s.text));
  assert.ok(texts.some((t) => /^필요한 (나무|불|흙|쇠|물) 기운이 들어와 /.test(t)) || texts.some((t) => /^넘치는 /.test(t)), '용신 문장 없음');
});

test('그 사람에게만 해당하는 신호 — 대운 10년 바탕과 자미 유년 명궁이 풀이·제목에 들어간다(2026-12-08)', () => {
  const S = collectSignals(rA);
  assert.ok(S.daeun?.god, '대운 없음');
  assert.ok(S.period.some((s) => /^지금 지나는 10년은 /.test(s.text)), '대운 문장 없음');
  assert.ok(S.yearPalace?.palace, '유년 명궁 없음');
  assert.ok(S.period.some((s) => /^올해는 .+ 중심/.test(s.text)), '유년 명궁 문장 없음');
  // 시각을 모르면 유년 명궁은 쓰지 않는다
  const noTime = readFortune({ ...A, hour: undefined, minute: undefined, timeKnown: false }, { now: NOW });
  if (noTime.input.timeKnown === false) assert.equal(collectSignals(noTime).yearPalace, null);
});

test('도와주는 사람 — 천을귀인 띠 두 개와 용신 성씨(2026-12-08)', () => {
  const v = buildReport(rA).lucky.find(([k]) => k === '도와주는 사람')[1];
  assert.match(v, /^(쥐|소|범|토끼|용|뱀|말|양|원숭이|닭|개|돼지)·(쥐|소|범|토끼|용|뱀|말|양|원숭이|닭|개|돼지)띠 · .+ 성씨$/, v);
  assert.match(renderJichimReading(rA), /천을귀인 일간 乙 → 子·申/);
});

test('지침 맞춤(2026-12-08) — 단정형, 분야 길흉 같은 비중, 피할 행동에 시기, 제목 연도는 기간에 많이 걸친 해', () => {
  const R = buildReport(rA);
  const all = [...R.domains.flatMap((d) => [...d.good, ...d.bad]), ...R.months.flatMap((m) => m.lines)].map((x) => x.text);
  assert.ok(all.every((t) => !/쉽습니다/.test(t)), all.find((t) => /쉽습니다/.test(t)));
  assert.ok(all.every((t) => !/^\d{4}년 (올해|지금)/.test(t)));
  for (const d of R.domains) { assert.ok(d.good.length <= 3 && d.bad.length <= 3); }
  assert.ok(R.domains.some((d) => /^\d+월 무렵에/.test(d.tip)));
  const June = buildReport(readFortune(A, { now: new Date('2027-06-10T03:00:00Z') }));
  assert.match(June.title, /^2027년, /);
  assert.match(buildReport(readFortune(A, { now: new Date('2027-10-10T03:00:00Z') })).title, /^2028년, /);
});
