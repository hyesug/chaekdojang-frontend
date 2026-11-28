/**
 * 명반 종합(synth.js)의 영역·기질을 명반 평균 대비로 읽는가(2026-11-28) 회귀.
 *
 *   ① 날 값으로는 건강이 무작위 명반의 96%에서 영역 꼴찌였고, 기질 문장은 양(+)쪽만 나갔다
 *   ② AI 문맥은 날 값과 "50이 보통·0이 중립"을 싣지 않고 평균 대비만 싣는다
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { NATAL_BASELINE } from '../../public/unse/src/data/natalBaseline.js';
import { readFortune } from '../../public/unse/src/engine.js';
import { readForecast } from '../../public/unse/src/forecast.js';
import { buildContext } from '../../public/unse/src/aiContext.js';

let seed = 5150;
const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
const form = () => ({ name: '표본', gender: rnd() < 0.5 ? 'female' : 'male', year: 1960 + Math.floor(rnd() * 50), month: 1 + Math.floor(rnd() * 12),
  day: 1 + Math.floor(rnd() * 28), hour: Math.floor(rnd() * 24), minute: Math.floor(rnd() * 60), birthPlace: '서울', homePlace: '서울' });
const NOW = { now: new Date('2026-06-01T00:00:00Z') };

test('기준표 — 영역 다섯·기질 다섯의 평균과 표준편차가 있다', () => {
  assert.ok(NATAL_BASELINE.sample >= 300);
  for (const k of ['재물', '관계', '직업', '건강', '학업']) assert.ok(NATAL_BASELINE.domains[k]?.sd > 0, k);
  for (const k of ['주도', '외향', '감성', '안정', '실리']) assert.ok(NATAL_BASELINE.traits[k]?.sd > 0, k);
});

test('무작위 명반 — 건강이 늘 영역 꼴찌가 아니고, 뚜렷한 기질은 양쪽으로 나간다', () => {
  const N = 120;
  let healthLast = 0;
  const poles = { '+': 0, '-': 0 };
  for (let i = 0; i < N; i++) {
    const s = readFortune(form(), NOW).synthesis;
    const r = s.ranked.slice().sort((a, b) => b.z - a.z);
    if (r.at(-1).key === '건강') healthLast++;
    for (const v of Object.values(s.traits)) if (Math.abs(v.z) >= 1.5) poles[v.z > 0 ? '+' : '-']++;
  }
  assert.ok(healthLast / N <= 0.45, `건강 꼴찌 ${healthLast}/${N} — 날 값으로는 96%였다`);
  assert.ok(poles['-'] >= 5 && poles['+'] >= 5, `뚜렷한 기질 +${poles['+']} / -${poles['-']} — 날 값으로는 음(-)쪽이 0이었다`);
});

test('AI 문맥 — 영역·기질은 명반 평균 대비만 싣는다', () => {
  const f = form();
  const ctx = buildContext(f, readFortune(f, NOW), readForecast(f));
  assert.match(ctx, /기질\(명반 평균 대비, 표준편차\) 주도[+-]?\d/);
  assert.match(ctx, /영역\(명반 평균 대비, 표준편차\) \S+[+-]?\d.*영역끼리 날 점수로 순위를 매기지 않는다/);
  assert.doesNotMatch(ctx, /0~100, 50이 보통|−1~\+1, 0이 중립/);
});
