/**
 * build-compat-baseline.mjs — 궁합 체계마다 점수가 무작위 두 사람 사이에서 어떻게 퍼지는지 표를 만든다
 *
 *   node scripts/build-compat-baseline.mjs [쌍 수=600]
 *
 * 궁합 종합(compat.js synthesizeCompat)은 체계마다 점수를 판정(아주 좋음~어려움)으로 바꿔 좋음·어려움 개수를 센다. 그런데
 * 체계마다 잣대가 후하고 박한 정도가 달라, 무작위 두 사람 150쌍에서 토정비결은 97% · 타로는 100%가 좋음 쪽이었고
 * 요약 첫 문장의 69%가 "크게 어긋나는 지점 없이 서로를 편하게 하는 관계"였다(2026-11-28). 체계 점수는 그대로 두고,
 * 좋음·어려움을 셀 때 체계마다 이 표의 평균·표준편차와 견준다.
 *
 * 표본 — 첫째 1965~2004년생, 둘째 ±6년·성별은 서로 다르게, 시각·지역 무작위(scripts/report-sameness.mjs --pair 와 같은 꼴).
 * 기준표는 날 점수만 쓰므로 다시 돌려도 같은 표가 나온다.
 * 결과: public/unse/src/data/compatBaseline.js
 */
import { writeFileSync } from 'node:fs';
import { compareFortune } from '../public/unse/src/compat.js';

const N = Number(process.argv[2] ?? 600);
let seed = 53;
const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
const PLACES = ['서울', '부산', '대구', '대전', '광주', '인천', '수원', '구미', '창원', '여주'];
const mk = (gender, year) => ({ name: '', gender, year, month: 1 + Math.floor(rnd() * 12), day: 1 + Math.floor(rnd() * 28),
  hour: Math.floor(rnd() * 24), minute: Math.floor(rnd() * 60), birthPlace: PLACES[Math.floor(rnd() * PLACES.length)], homePlace: '서울' });

const by = {};
let pairs = 0;
for (let i = 0; i < N; i++) {
  const g = rnd() < 0.5 ? 'female' : 'male';
  const ya = 1965 + Math.floor(rnd() * 40);
  try {
    const c = compareFortune(mk(g, ya), mk(g === 'female' ? 'male' : 'female', Math.min(2006, ya + Math.floor(rnd() * 13) - 6)));
    pairs++;
    for (const r of c.results) (by[r.id] ??= { name: r.name, xs: [] }).xs.push(r.score);
  } catch { /* 계산이 안 되는 쌍은 뺀다 */ }
}
const r2 = (x) => Math.round(x * 100) / 100;
const systems = Object.fromEntries(Object.entries(by).map(([id, { name, xs }]) => {
  const m = xs.reduce((a, b) => a + b, 0) / xs.length;
  return [id, { name, mean: r2(m), sd: r2(Math.sqrt(xs.reduce((a, b) => a + (b - m) ** 2, 0) / xs.length)) }];
}));
writeFileSync('public/unse/src/data/compatBaseline.js',
  '/** 궁합 체계별 점수의 기준표 — scripts/build-compat-baseline.mjs 가 만든다. 손으로 고치지 않는다 */\n' +
  `export const COMPAT_BASELINE = ${JSON.stringify({ sample: pairs, systems })};\n`);
for (const [id, v] of Object.entries(systems)) console.log(`${v.name}(${id}) 평균 ${v.mean} 표준편차 ${v.sd}`);
