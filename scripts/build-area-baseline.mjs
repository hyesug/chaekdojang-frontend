/**
 * build-area-baseline.mjs — 분야 점수(총운·직장·금전·애정·학업·건강)가 명반·날짜 사이에서 어떻게 퍼지는지 표를 만든다
 *
 *   node scripts/build-area-baseline.mjs [표본 수=300]
 *
 * 분야 점수는 한 눈금(forecast.js amplify — 모든 분야를 한데 모아 맞춘 중심 52.2)으로 벌린다. 그런데 분야마다 계산식이
 * 기우는 쪽이 달라, 무작위 300명의 올해 점수에서 건강운은 평균 42(높음 2% · 낮음 41%), 학업운은 평균 56(높음 29% · 낮음 7%)이었다
 * (2026-11-28). 고정 구간(62·42)으로 문장을 고르면 "소모가 큰 해"가 열에 넷에게 나가고 "체력이 받쳐주는 해"는 거의 나가지 않는다 —
 * 사람이 아니라 계산식의 기울기를 말하는 셈이다. 점수는 그대로 두고, 문장을 고를 때 분야마다 이 표의 평균·표준편차와 견준다.
 *
 * 표본 — 1960~2009년생(시각·지역 무작위, build-event-baseline.mjs 와 같은 방식) × 2020~2035년의 무작위 해·달·날 둘씩.
 * 해를 섞는 까닭: 한 해만 쓰면 그해 모두에게 같은 기운(세운 등)까지 평균에 녹아 "올해가 어떤 해인가"가 지워진다.
 * 결과: public/unse/src/data/areaBaseline.js
 */
import { writeFileSync } from 'node:fs';
import { prepareInput } from '../public/unse/src/engine.js';
import { forecastPeriod, makePeriod } from '../public/unse/src/forecast.js';

const N = Number(process.argv[2] ?? 300);
const AREAS = ['총운', '직장운', '금전운', '애정운', '학업운', '건강운'];
const KINDS = ['day', 'month', 'year'];
const PER = 2;
let seed = 23;
const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
const PLACES = ['서울', '부산', '대구', '대전', '광주', '인천', '수원', '구미', '창원', '여주', '제주', '전주'];
const pickDay = () => ({ y: 2020 + Math.floor(rnd() * 16), m: 1 + Math.floor(rnd() * 12), d: 1 + Math.floor(rnd() * 28) });

const scores = Object.fromEntries(KINDS.map((k) => [k, Object.fromEntries(AREAS.map((a) => [a, []]))]));
let people = 0;
for (let i = 0; i < N; i++) {
  const form = {
    name: '표본', gender: rnd() < 0.5 ? 'female' : 'male',
    year: 1960 + Math.floor(rnd() * 50), month: 1 + Math.floor(rnd() * 12), day: 1 + Math.floor(rnd() * 28),
    hour: Math.floor(rnd() * 24), minute: Math.floor(rnd() * 60),
    birthPlace: PLACES[Math.floor(rnd() * PLACES.length)], homePlace: '서울',
  };
  let p;
  try { p = prepareInput(form); } catch { continue; }
  people++;
  for (const kind of KINDS) {
    for (let k = 0; k < PER; k++) {
      const on = pickDay();
      // 해는 입춘 뒤 한가운데로 — 사주 해가 앞 해로 넘어가지 않게
      const f = forecastPeriod(p.input, p.chart, makePeriod(kind, kind === 'year' ? { y: on.y, m: 6, d: 15 } : kind === 'month' ? { y: on.y, m: on.m, d: 15 } : on));
      for (const a of AREAS) { const s = f.areas?.[a]?.score; if (s != null) scores[kind][a].push(s); }
    }
  }
}

const r1 = (x) => Math.round(x * 10) / 10;
const kinds = {};
for (const kind of KINDS) {
  kinds[kind] = {};
  for (const a of AREAS) {
    const xs = scores[kind][a];
    const m = xs.reduce((s, v) => s + v, 0) / xs.length;
    kinds[kind][a] = { mean: r1(m), sd: r1(Math.sqrt(xs.reduce((s, v) => s + (v - m) ** 2, 0) / xs.length)), n: xs.length };
  }
}

writeFileSync('public/unse/src/data/areaBaseline.js',
  '/** 분야 점수의 기준표 — scripts/build-area-baseline.mjs 가 만든다. 손으로 고치지 않는다 */\n' +
  `export const AREA_BASELINE = ${JSON.stringify({ sample: people, years: [2020, 2035], kinds })};\n`);

const pct = (x, n) => `${Math.round((x / n) * 100)}%`;
for (const kind of KINDS) {
  console.log(`== ${kind}`);
  for (const a of AREAS) {
    const xs = scores[kind][a], { mean, sd } = kinds[kind][a];
    const fixed = { high: xs.filter((v) => v >= 62).length, low: xs.filter((v) => v < 42).length };
    const z = { high: xs.filter((v) => (v - mean) / sd >= 1).length, low: xs.filter((v) => (v - mean) / sd < -1).length };
    console.log(`${a} 평균 ${mean} 표준편차 ${sd} · 고정 구간 높음 ${pct(fixed.high, xs.length)} 낮음 ${pct(fixed.low, xs.length)} → 기준선 대비 높음 ${pct(z.high, xs.length)} 낮음 ${pct(z.low, xs.length)}`);
  }
}
