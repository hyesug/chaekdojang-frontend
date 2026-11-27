/**
 * 결과지 문장을 고르는 기준이 명반들 사이의 기준선과 견주는가(2026-11-28) 회귀.
 *
 *   ① 분야 점수의 높음·보통·낮음은 분야마다 기준선 대비(±1 표준편차) — 고정 구간(62·42)은 건강운을 열에 넷 '낮음',
 *      학업운을 열에 셋 '높음'으로 보냈다(scripts/build-area-baseline.mjs)
 *   ② 올해 칸의 '붙는 인연'은 육합만 센다 — 반합까지 세면 무작위 명반의 65~73%에게 나갔다
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { AREA_BASELINE } from '../../public/unse/src/data/areaBaseline.js';
import { areaBand, areaText, forecastPeriod, makePeriod, readForecast } from '../../public/unse/src/forecast.js';
import { prepareInput, readFortune } from '../../public/unse/src/engine.js';
import { yearDetail } from '../../public/unse/src/report.js';
import { buildContext } from '../../public/unse/src/aiContext.js';

const AREAS = ['총운', '직장운', '금전운', '애정운', '학업운', '건강운'];
let seed = 4242;
const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
const form = () => ({ name: '표본', gender: rnd() < 0.5 ? 'female' : 'male', year: 1960 + Math.floor(rnd() * 50), month: 1 + Math.floor(rnd() * 12),
  day: 1 + Math.floor(rnd() * 28), hour: Math.floor(rnd() * 24), minute: Math.floor(rnd() * 60), birthPlace: '서울', homePlace: '서울' });

test('기준표 — 날·달·해마다 여섯 분야의 평균·표준편차가 있다', () => {
  assert.ok(AREA_BASELINE.sample >= 200);
  for (const kind of ['day', 'month', 'year']) {
    for (const a of AREAS) assert.ok(AREA_BASELINE.kinds[kind][a]?.sd > 0, `${kind} ${a}`);
  }
});

test('분야마다 기준선 대비로 높음·낮음 — 평균은 보통, ±1 표준편차 밖이면 높음·낮음', () => {
  for (const kind of ['day', 'month', 'year']) {
    for (const a of AREAS) {
      const { mean, sd } = AREA_BASELINE.kinds[kind][a];
      assert.equal(areaBand(a, mean, kind), 'mid', `${kind} ${a} 평균`);
      assert.equal(areaBand(a, mean + sd + 0.01, kind), 'high', `${kind} ${a} +1sd`);
      assert.equal(areaBand(a, mean - sd - 0.5, kind), 'low', `${kind} ${a} -1sd`);
    }
  }
  // 건강운 38점은 고정 구간으로는 '낮음'이었지만 건강운 평균(42 안팎) 바로 밑이라 보통이다
  assert.equal(areaBand('건강운', 38, 'year'), 'mid');
  assert.equal(areaText('건강운', 38, 'year'), '건강에 큰 기복이 없는 해입니다.');
  // 기준표에 없는 꼴(이레)은 예전 구간
  assert.equal(areaBand('건강운', 38, 'week'), 'low');
});

test('무작위 명반 — 올해 건강운이 열에 넷 낮음으로 가지 않는다 · 분야마다 높음·낮음이 비슷하게 나뉜다', () => {
  const N = 80;
  const c = Object.fromEntries(AREAS.map((a) => [a, { high: 0, low: 0 }]));
  for (let i = 0; i < N; i++) {
    const { input, chart } = prepareInput(form());
    const f = forecastPeriod(input, chart, makePeriod('year', { y: 2020 + Math.floor(rnd() * 16), m: 6, d: 15 }));
    for (const a of AREAS) {
      const s = f.areas[a]?.score;
      if (s == null) continue;
      const b = areaBand(a, s, 'year');
      if (b !== 'mid') c[a][b]++;
    }
  }
  for (const a of AREAS) {
    assert.ok(c[a].low / N <= 0.32, `${a} 낮음 ${c[a].low}/${N}`);
    assert.ok(c[a].high / N <= 0.32, `${a} 높음 ${c[a].high}/${N}`);
  }
  assert.ok(c.건강운.high >= 3, `건강운 높음 ${c.건강운.high}/${N} — 고정 구간에서는 3%였다`);
});

test('AI 문맥 — 분야 점수에 평소 대비를 붙이고 분야끼리 견주라고 하지 않는다 · 건강이 평소보다 낮은 달만 싣는다', () => {
  const form = { name: '표본', gender: 'female', year: 1988, month: 4, day: 9, hour: 14, minute: 30, birthPlace: '대구', homePlace: '서울' };
  const now = new Date('2026-11-28T03:00:00Z');
  const f = readForecast(form, now);
  const ctx = buildContext(form, readFortune(form, { now }), f);
  const lines = ctx.split('\n');
  for (const label of ['오늘 ', '이번 달 ', '올해 ']) {
    const i = lines.findIndex((l) => l.startsWith(label) && / — 총\d/.test(l));
    assert.ok(i >= 0, `${label} 줄이 없다`);
    assert.match(lines[i + 1], /^ {2}평소 대비: 높음 \S+ · 낮음 \S+ · 나머지 보통$/, label);
  }
  assert.doesNotMatch(ctx, /영역끼리·달끼리 견주는/);
  assert.match(ctx, /분야끼리 점수를 견주지 않는다/);
  const m = ctx.match(/올해 건강 흐름이 평소보다 낮은 절기: ([^.]+)\./);
  assert.ok(m, '건강 절기 줄이 없다');
  if (m[1] !== '없음') {
    for (const [, mo, d] of m[1].matchAll(/(\d+)월 (\d+)일 이후/g)) {
      const row = f.timeline.find((x) => x.from.m === Number(mo) && x.from.d === Number(d));
      assert.equal(areaBand('건강운', row.areas.건강운.score, 'month'), 'low', `${mo}월 ${d}일 — 평소보다 낮지 않은 달이 실렸다`);
    }
  }
});

test("올해 칸 '붙는 인연'은 육합만 — 무작위 명반 열에 일곱에게 나가지 않는다", () => {
  const N = 60;
  let hap = 0;
  for (let i = 0; i < N; i++) {
    const r = readFortune(form(), { now: new Date('2026-06-01T00:00:00Z') });
    const f = { year: forecastPeriod(r.input, r.chart, makePeriod('year', { y: 2026, m: 6, d: 15 })) };
    if (yearDetail(r, f).includes('붙는 인연')) hap++;
  }
  assert.ok(hap / N <= 0.45, `붙는 인연 ${hap}/${N} — 반합까지 세던 때는 65~73%였다`);
  assert.ok(hap >= 1, '육합이 하나도 잡히지 않았다');
});
