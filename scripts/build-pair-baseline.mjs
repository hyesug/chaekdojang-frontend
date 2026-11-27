/**
 * build-pair-baseline.mjs — 두 사람의 결혼 시기 신호(hires/pair.js marriageWindow)가 무작위 두 사람에게 얼마나 흔한지 표를 만든다
 *
 *   node scripts/build-pair-baseline.mjs [쌍 수=300]
 *
 * marriageWindow 는 해마다 두 사람이 같은 체계에서 켜졌는지(both)와 겹친 점수(joint)를 센다. 그런데 무작위 두 사람
 * 80쌍 × 6년을 재 보니 99%의 해가 '양쪽 켜짐'이었다(2026-11-28) — 한 사람만 봐도 체계 넷이 해마다 56~90% 켜진다.
 * 켜졌다는 것만으로는 어느 해도 가를 수 없어서, 그 해의 겹친 점수를 무작위 쌍 평균 대비로 바꿔 읽게 한다(hires/pairVerdict.js).
 * 계산식(marriageWindow)은 그대로 두고 견줄 기준만 만든다.
 *
 * 표본 — 첫째는 1965~2004년생, 둘째는 첫째와 ±6년(성별은 서로 다르게), 시각·지역 무작위. 같은 씨앗이라 다시 돌려도 같은 표가 나온다.
 * 결과: public/unse/src/hires/data/pairBaseline.js
 */
import { writeFileSync, mkdirSync } from 'node:fs';
import { readFortune } from '../public/unse/src/engine.js';
import { marriageWindow } from '../public/unse/src/hires/pair.js';

const N = Number(process.argv[2] ?? 300);
const NOW = new Date('2026-06-01T00:00:00Z');
const FROM = 2026;
const YEARS = 10; // ai.js pairFocus 가 물은 해에 맞춰 10해까지 센다
let seed = 11;
const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
const PLACES = ['서울', '부산', '대구', '대전', '광주', '인천', '수원', '구미', '창원', '여주', '제주', '전주'];

function person(year, gender) {
  const form = {
    name: '표본', gender, year, month: 1 + Math.floor(rnd() * 12), day: 1 + Math.floor(rnd() * 28),
    hour: Math.floor(rnd() * 24), minute: Math.floor(rnd() * 60),
    birthPlace: PLACES[Math.floor(rnd() * PLACES.length)], homePlace: '서울',
  };
  return readFortune(form, { now: NOW });
}

const windows = [];
for (let i = 0; i < N; i++) {
  const ya = 1965 + Math.floor(rnd() * 40);
  const yb = Math.min(2006, ya + Math.floor(rnd() * 13) - 6);
  const ga = rnd() < 0.5 ? 'female' : 'male';
  try {
    const A = person(ya, ga), B = person(yb, ga === 'female' ? 'male' : 'female');
    windows.push(marriageWindow(A, B, FROM, YEARS));
  } catch { /* 계산이 안 되는 출생은 뺀다 */ }
}

const r2 = (x) => Math.round(x * 100) / 100;
const r3 = (x) => Math.round(x * 1000) / 1000;
const rows = windows.flatMap((w) => w.rows);
const joints = rows.map((r) => r.joint);
const mean = joints.reduce((a, b) => a + b, 0) / joints.length;
const sd = Math.sqrt(joints.reduce((a, b) => a + (b - mean) ** 2, 0) / joints.length);

// 같은 길이(n해)의 기간에서 가장 높은 겹친 점수 — 해가 많을수록 최댓값이 커지므로 길이마다 따로 센다(이어진 n해를 모두)
const bestOf = {};
for (let n = 1; n <= YEARS; n++) {
  const hist = new Map();
  for (const w of windows) {
    for (let s = 0; s + n <= w.rows.length; s++) {
      const best = Math.max(...w.rows.slice(s, s + n).map((r) => r.joint));
      hist.set(best, (hist.get(best) ?? 0) + 1);
    }
  }
  bestOf[n] = [...hist.entries()].sort((a, b) => a[0] - b[0]);
}

const sharedAtLeast = [1, 2, 3, 4].map((k) => r3(rows.filter((r) => r.sharedSystems.length >= k).length / rows.length));
const baseline = {
  sample: windows.length, years: YEARS,
  both: r3(rows.filter((r) => r.both).length / rows.length),
  row: { mean: r2(mean), sd: r2(sd) },
  sharedAtLeast,
  bestOf,
};

mkdirSync('public/unse/src/hires/data', { recursive: true });
writeFileSync('public/unse/src/hires/data/pairBaseline.js',
  '/** 두 사람 결혼 시기 신호의 기준표 — scripts/build-pair-baseline.mjs 가 만든다. 손으로 고치지 않는다 */\n' +
  `export const PAIR_BASELINE = ${JSON.stringify(baseline)};\n`);

console.log(`${windows.length}쌍 × ${YEARS}년 — 양쪽 켜짐 ${Math.round(baseline.both * 100)}% · 겹친 점수 평균 ${baseline.row.mean} 표준편차 ${baseline.row.sd}`);
console.log(`같은 체계 겹침 1개 이상 ${sharedAtLeast.map((x, i) => `${i + 1}+ ${Math.round(x * 100)}%`).join(' · ')}`);
