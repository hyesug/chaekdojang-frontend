/**
 * 궁합 풀이 갈래가 무작위 두 사람 기준선과 견주는가(2026-11-28) 회귀.
 *
 *   ① 연애형·결혼형은 기울기를 무작위 쌍 평균(+0.35)에 맞춰 ±2 로 자른다 — 0에 맞추면 연애형 24% · 결혼형 15%였다
 *   ② 아이 갈래는 자녀 점수를 무작위 쌍 평균·표준편차와 견준다 — 0에 맞추면 79%가 좋은 두 갈래였다
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { PAIR_REPORT_BASELINE } from '../../public/unse/src/data/pairReportBaseline.js';
import { pairLoveDigest } from '../../public/unse/src/report.js';
import { readFortune } from '../../public/unse/src/engine.js';
import { buildCompatView } from '../../public/unse/src/viewmodel.js';
import { compareFortune } from '../../public/unse/src/compat.js';
import { loadDicts } from '../../public/unse/src/semantic/dict.js';

await loadDicts();

test('기준표 — 기울기·자녀 점수의 평균과 표준편차가 있다', () => {
  assert.ok(PAIR_REPORT_BASELINE.sample >= 500);
  assert.ok(PAIR_REPORT_BASELINE.lean.sd > 0 && PAIR_REPORT_BASELINE.kids.sd > 0);
});

test('무작위 두 사람 — 연애형·결혼형이 한쪽으로 쏠리지 않고, 아이 갈래가 늘 좋은 쪽이 아니다', () => {
  let seed = 8080;
  const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
  const mk = (gender, year) => ({ name: '', gender, year, month: 1 + Math.floor(rnd() * 12), day: 1 + Math.floor(rnd() * 28),
    hour: Math.floor(rnd() * 24), minute: Math.floor(rnd() * 60), birthPlace: '서울', homePlace: '서울' });
  const N = 150;
  const kinds = { 연애: 0, 결혼: 0, '둘 다': 0 };
  let goodKids = 0, kidsN = 0;
  for (let i = 0; i < N; i++) {
    const ya = 1965 + Math.floor(rnd() * 40);
    const A = mk('female', ya), B = mk('male', Math.min(2006, ya + Math.floor(rnd() * 13) - 6));
    const c = compareFortune(A, B);
    const d = pairLoveDigest(readFortune(A), readFortune(B), 'A', 'B', buildCompatView(A, B, c));
    kinds[d.verdict.kind]++;
    assert.equal(typeof d.verdict.lean, 'number');
    const whether = d.kids?.[0]?.[1] ?? '';
    if (whether) { kidsN++; if (/힘이 되는|단단하게 묶어/.test(whether)) goodKids++; }
  }
  // 이 표본에서 0에 맞춰 자르면 연애 45 · 결혼 25(13%p 차), 평균에 맞추면 40 · 29
  assert.ok(Math.abs(kinds.연애 - kinds.결혼) / N <= 0.1, `연애 ${kinds.연애} · 결혼 ${kinds.결혼} / ${N}`);
  assert.ok(kinds['둘 다'] / N <= 0.8, `균형형 ${kinds['둘 다']}/${N}`);
  assert.ok(kidsN > N / 2, '아이 갈래가 계산되지 않았다');
  assert.ok(goodKids / kidsN <= 0.68, `아이 쪽 좋은 갈래 ${goodKids}/${kidsN} — 0에 맞춰 자르던 때는 79%였다`);
});
