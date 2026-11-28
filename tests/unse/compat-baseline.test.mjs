/**
 * 궁합 종합(compat.js)의 좋음·어려움을 체계마다 무작위 두 사람과 견주는가(2026-11-28) 회귀.
 *
 *   ① 날 판정으로 세면 늘 좋다는 체계(토정비결 97% · 타로 100%)가 개수를 부풀려 요약 첫 문장의 69%가 "잘 맞는 조합"이었다
 *   ② 셋씩이면 우연히도 42%가 '갈림' — 넷부터 센다
 *   ③ AI 문맥의 '가장 좋게 보는 곳'이 배열을 한 개로 읽어 "undefined: undefined"였다
 *   ④ 두 사람에게 함께 힘이 실리는 달·건강 저점 달에 이미 지난 달이 실렸다
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { COMPAT_BASELINE } from '../../public/unse/src/data/compatBaseline.js';
import { compareFortune, compatZ, LEAN_MIN } from '../../public/unse/src/compat.js';
import { readForecast } from '../../public/unse/src/forecast.js';
import { buildCompatContext, liveMonths } from '../../public/unse/src/aiContext.js';
import { compatReading } from '../../public/unse/src/reading.js';
import { loadDicts } from '../../public/unse/src/semantic/dict.js';

await loadDicts();
let seed = 1357;
const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
const mk = (gender, year) => ({ name: '', gender, year, month: 1 + Math.floor(rnd() * 12), day: 1 + Math.floor(rnd() * 28),
  hour: Math.floor(rnd() * 24), minute: Math.floor(rnd() * 60), birthPlace: '서울', homePlace: '서울' });
const pair = () => { const ya = 1965 + Math.floor(rnd() * 40); return [mk('female', ya), mk('male', Math.min(2006, ya + Math.floor(rnd() * 13) - 6))]; };

test('기준표 — 체계마다 평균·표준편차가 있고, 체계 점수에 무작위 두 사람 대비가 붙는다', () => {
  assert.ok(COMPAT_BASELINE.sample >= 300);
  for (const id of ['saju', 'vedic', 'tojeong', 'tarot']) assert.ok(COMPAT_BASELINE.systems[id]?.sd > 0, id);
  const { mean, sd } = COMPAT_BASELINE.systems.tarot;
  assert.equal(compatZ('tarot', mean), 0);
  assert.ok(compatZ('tarot', mean + sd) >= 0.99);
  const c = compareFortune(...pair());
  assert.ok(c.results.every((r) => typeof r.z === 'number'));
});

test('무작위 두 사람 — 요약·총평이 "잘 맞는 조합"이나 "갈린다"로 쏠리지 않는다', () => {
  const N = 120;
  let good = 0, split = 0, even = 0;
  for (let i = 0; i < N; i++) {
    const c = compareFortune(...pair());
    const s = c.synthesis;
    if (s.split) split++;
    else if (s.summary[0].includes('잘 맞는 조합이라고')) good++;
    if (compatReading(c).총평.text.startsWith('크게 좋지도 나쁘지도')) even++;
    // 가장 후하게·박하게 본 쪽은 실제로 보통보다 치우친 체계만
    for (const r of s.best) assert.ok(r.z >= 1, `${r.name} z=${r.z}`);
    for (const r of s.worst) assert.ok(r.z <= -1, `${r.name} z=${r.z}`);
  }
  assert.equal(LEAN_MIN, 4);
  assert.ok(good / N <= 0.4, `잘 맞는 조합 ${good}/${N} — 날 판정으로 세던 때는 69%였다`);
  assert.ok(split / N <= 0.3, `갈림 ${split}/${N} — 셋씩이면 42%였다`);
  assert.ok(even / N >= 0.15, `평범한 분포 ${even}/${N}`);
});

test('지난 절기월은 고를 달이 아니다', () => {
  const tl = [{ from: { y: 2026, m: 2, d: 4 } }, { from: { y: 2026, m: 10, d: 8 } }, { from: { y: 2026, m: 11, d: 7 } }, { from: { y: 2026, m: 12, d: 7 } }];
  assert.deepEqual(liveMonths(tl, { y: 2026, m: 11, d: 28 }).map((x) => x.from.m), [11, 12]);
  assert.deepEqual(liveMonths(tl, { y: 2027, m: 2, d: 1 }).map((x) => x.from.m), []);
  assert.equal(liveMonths(tl, null).length, 4);
});

test('AI 궁합 문맥 — undefined 가 없고, 체계마다 무작위 두 사람 대비를 싣고, 지난 달을 고르지 않는다', () => {
  const [A, B] = pair();
  const now = new Date('2026-11-28T03:00:00Z');
  const fa = readForecast(A, now), fb = readForecast(B, now);
  const ctx = buildCompatContext(A, B, compareFortune(A, B), fa, fb);
  assert.doesNotMatch(ctx, /undefined/);
  assert.match(ctx, /\(무작위 두 사람 대비 [+-]?\d/);
  assert.match(ctx, /보통의 두 사람보다 좋게 본 것 \d+개/);
  const live = liveMonths(fa.timeline, fa.today).map((m) => `${m.from.m}월 ${m.from.d}일`);
  for (const line of ctx.split('\n').filter((l) => /힘이 실리는 시기:|피하는 편이 좋은 시기:/.test(l))) {
    for (const [, md] of line.matchAll(/(\d+월 \d+일) 이후/g)) assert.ok(live.includes(md), `${md} — 이미 지난 달`);
  }
});
