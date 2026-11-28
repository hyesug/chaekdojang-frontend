/**
 * build-natal-baseline.mjs — 명반 종합(synth.js)의 영역 점수·기질 값이 무작위 명반 사이에서 어떻게 퍼지는지 표를 만든다
 *
 *   node scripts/build-natal-baseline.mjs [표본 수=600]
 *
 * 종합은 열다섯 체계의 영역 점수·기질 값을 평균 낸다. 무작위 명반 300개에서 영역은 평균 48~57 · 표준편차 2~3으로 좁게
 * 모였고 건강이 96%의 명반에서 꼴찌였다 — 체계들의 계산식이 건강을 늘 낮게 내서다. 기질도 다섯 축 모두 평균이 +0.05~+0.15 라
 * "0이 중립"이 아니었고, |값| ≥ 0.25 문장은 양(+)쪽만 나갔다(2026-11-28). 값은 그대로 두고, 이 표의 평균·표준편차와 견줘 읽는다
 * (AI 문맥 aiContext.js · 요약 문장 synth.js).
 *
 * 표본 — 1960~2009년생, 시각·지역 무작위(build-event-baseline.mjs 와 같은 방식). 같은 씨앗이라 다시 돌려도 같은 표가 나온다.
 * 기준표는 날 값(평균 전)만 쓰므로 이 표가 바뀌어도 다음 표는 같다.
 * 결과: public/unse/src/data/natalBaseline.js
 */
import { writeFileSync } from 'node:fs';
import { readFortune } from '../public/unse/src/engine.js';

const N = Number(process.argv[2] ?? 600);
let seed = 41;
const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
const PLACES = ['서울', '부산', '대구', '대전', '광주', '인천', '수원', '구미', '창원', '여주', '제주', '전주'];

const dom = {}, tr = {};
let people = 0;
for (let i = 0; i < N; i++) {
  const form = {
    name: '표본', gender: rnd() < 0.5 ? 'female' : 'male',
    year: 1960 + Math.floor(rnd() * 50), month: 1 + Math.floor(rnd() * 12), day: 1 + Math.floor(rnd() * 28),
    hour: Math.floor(rnd() * 24), minute: Math.floor(rnd() * 60),
    birthPlace: PLACES[Math.floor(rnd() * PLACES.length)], homePlace: '서울',
  };
  let s;
  try { s = readFortune(form, { now: new Date('2026-06-01T00:00:00Z') }).synthesis; } catch { continue; }
  people++;
  for (const [k, v] of Object.entries(s.domains)) if (v.score != null) (dom[k] ??= []).push(v.score);
  for (const [k, v] of Object.entries(s.traits)) (tr[k] ??= []).push(v.value);
}
const r3 = (x) => Math.round(x * 1000) / 1000;
const statOf = (xs) => {
  const m = xs.reduce((a, b) => a + b, 0) / xs.length;
  return { mean: r3(m), sd: r3(Math.sqrt(xs.reduce((a, b) => a + (b - m) ** 2, 0) / xs.length)) };
};
const baseline = {
  sample: people,
  domains: Object.fromEntries(Object.entries(dom).map(([k, xs]) => [k, statOf(xs)])),
  traits: Object.fromEntries(Object.entries(tr).map(([k, xs]) => [k, statOf(xs)])),
};
writeFileSync('public/unse/src/data/natalBaseline.js',
  '/** 명반 종합(영역·기질)의 기준표 — scripts/build-natal-baseline.mjs 가 만든다. 손으로 고치지 않는다 */\n' +
  `export const NATAL_BASELINE = ${JSON.stringify(baseline)};\n`);
console.log(JSON.stringify(baseline));
