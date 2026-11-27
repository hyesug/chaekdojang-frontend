/**
 * build-pair-report-baseline.mjs — 궁합 풀이(report.js pairLoveDigest)의 갈래를 정하는 값이 무작위 두 사람에게 어떻게 퍼지는지 표를 만든다
 *
 *   node scripts/build-pair-report-baseline.mjs [쌍 수=1000]
 *
 * 궁합 풀이는 두 값으로 갈래를 정한다.
 *   연애·결혼 기울기(lean) — 끌림·감정·대화 축 평균 − 생활·돈·역할·장기유지 축 평균(± 일간·배우자 자리). ±2 를 넘으면 연애형·결혼형.
 *   자녀 점수(kidsScore)   — 두 사람의 자녀 인연 + 시주 관계 + 함께 키울 사건. 3 이상 / 1 이상 / 0 / 음수로 네 갈래.
 * 무작위 두 사람 200쌍에서 기울기 평균이 +0.44 라 연애형 24% · 결혼형 15%로 한쪽에 쏠렸고, 자녀 점수 평균이 +1.58 이라
 * 79%가 "아이가 관계에 힘이 되는" 쪽 두 갈래를 받았다(2026-11-28). 계산식은 그대로 두고 갈래를 자를 때 이 표의 평균과 견준다.
 *
 * 표본 — scripts/report-sameness.mjs --pair 와 같은 꼴(첫째 1965~2004년생, 둘째 ±6년·성별은 서로 다르게). 씨앗이 같아 다시 돌려도 같은 표가 나온다.
 * 결과: public/unse/src/data/pairReportBaseline.js
 */
import { writeFileSync } from 'node:fs';
import { readFortune } from '../public/unse/src/engine.js';
import { buildCompatView } from '../public/unse/src/viewmodel.js';
import { pairLoveDigest } from '../public/unse/src/report.js';
import { compareFortune } from '../public/unse/src/compat.js';
import { loadDicts } from '../public/unse/src/semantic/dict.js';

await loadDicts();
const N = Number(process.argv[2] ?? 1000); // 200쌍은 기울기 평균이 씨앗마다 0.25~0.44 로 흔들렸다
let seed = 31;
const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
const PLACES = ['서울', '부산', '대구', '대전', '광주', '인천', '수원', '구미', '창원', '여주'];
const mk = (gender, year) => ({ name: '', gender, year, month: 1 + Math.floor(rnd() * 12), day: 1 + Math.floor(rnd() * 28),
  hour: Math.floor(rnd() * 24), minute: Math.floor(rnd() * 60), birthPlace: PLACES[Math.floor(rnd() * PLACES.length)], homePlace: '서울' });

const leans = [], kids = [];
for (let i = 0; i < N; i++) {
  const g = rnd() < 0.5 ? 'female' : 'male';
  const ya = 1965 + Math.floor(rnd() * 40);
  const A = mk(g, ya), B = mk(g === 'female' ? 'male' : 'female', Math.min(2006, ya + Math.floor(rnd() * 13) - 6));
  try {
    const c = compareFortune(A, B);
    const d = pairLoveDigest(readFortune(A), readFortune(B), 'A', 'B', buildCompatView(A, B, c));
    if (d.verdict?.lean != null) leans.push(d.verdict.lean);
    if (d.kidsScore != null) kids.push(d.kidsScore);
  } catch { /* 계산이 안 되는 쌍은 뺀다 */ }
}
const r2 = (x) => Math.round(x * 100) / 100;
const statOf = (xs) => {
  const m = xs.reduce((a, b) => a + b, 0) / xs.length;
  return { mean: r2(m), sd: r2(Math.sqrt(xs.reduce((a, b) => a + (b - m) ** 2, 0) / xs.length)), n: xs.length };
};
const baseline = { sample: N, lean: statOf(leans), kids: statOf(kids) };
writeFileSync('public/unse/src/data/pairReportBaseline.js',
  '/** 궁합 풀이 갈래의 기준표 — scripts/build-pair-report-baseline.mjs 가 만든다. 손으로 고치지 않는다 */\n' +
  `export const PAIR_REPORT_BASELINE = ${JSON.stringify(baseline)};\n`);
console.log(JSON.stringify(baseline));
