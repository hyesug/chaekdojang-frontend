/**
 * eclipse.js — 한 해의 일식·월식
 *
 * Meeus 『Astronomical Algorithms』 54장(일식·월식) 방식을 그대로 옮겼다.
 * 삭·망마다 달의 위도 인수(F)로 식이 날 수 있는지 먼저 거르고, 그림자 축과
 * 지구 중심 사이 거리(γ)와 그림자 크기(u)로 식의 종류를 가른다.
 *
 *   - 시각은 식의 가장 깊은 때(지구 전체 기준)이고, 여기서 TT → UT 로 바꾼다.
 *   - 식이 일어나는 황경은 그 시각의 태양 황경(일식) · 그 반대편(월식)이다.
 *     점성술에서 식을 읽을 때 쓰는 값이 이것이다.
 *   - 한국에서 보이는지는 따지지 않는다. 점성술은 지구 어디서 보이든 그 식을 쓴다.
 *
 * 검증: 2026~2028년 NASA 식 목록(날짜·종류·황경)과 대조 — tests/unse/yearly-timing.test.mjs
 */

import { DEG, norm360, deltaT, fromJD, sunLongitude } from './astro.js';

const sin = (d) => Math.sin(d * DEG);
const cos = (d) => Math.cos(d * DEG);

/**
 * 삭(k 정수) 또는 망(k + 0.5) 하나가 식인지 본다.
 * @returns {null | {kind:'solar'|'lunar', type:string, jdUT:number, gamma:number, magnitude:number}}
 */
export function eclipseAt(k) {
  const T = k / 1236.85;
  const F = norm360(160.7108 + 390.67050284 * k - 0.0016118 * T * T - 0.00000227 * T ** 3 + 0.000000011 * T ** 4);
  // 달이 교점에서 너무 멀면 식이 나지 않는다
  if (Math.abs(sin(F)) > 0.36) return null;

  const full = Math.abs(k - Math.floor(k) - 0.5) < 1e-6;
  const M = norm360(2.5534 + 29.10535670 * k - 0.0000014 * T * T - 0.00000011 * T ** 3);
  const Mp = norm360(201.5643 + 385.81693528 * k + 0.0107582 * T * T + 0.00001238 * T ** 3 - 0.000000058 * T ** 4);
  const Om = norm360(124.7746 - 1.56375588 * k + 0.0020672 * T * T + 0.00000215 * T ** 3);
  const E = 1 - 0.002516 * T - 0.0000074 * T * T;
  const F1 = F - 0.02665 * sin(Om);
  const A1 = 299.77 + 0.107408 * k - 0.009173 * T * T;

  let jde = 2451550.09766 + 29.530588861 * k + 0.00015437 * T * T - 0.000000150 * T ** 3 + 0.00000000073 * T ** 4;
  jde += (full ? -0.4065 : -0.4075) * sin(Mp) + (full ? 0.1727 : 0.1721) * E * sin(M)
    + 0.0161 * sin(2 * Mp) - 0.0097 * sin(2 * F1) + 0.0073 * E * sin(Mp - M) - 0.0050 * E * sin(Mp + M)
    - 0.0023 * sin(Mp - 2 * F1) + 0.0021 * E * sin(2 * M) + 0.0012 * sin(Mp + 2 * F1) + 0.0006 * E * sin(2 * Mp + M)
    - 0.0004 * sin(3 * Mp) - 0.0003 * E * sin(M + 2 * F1) + 0.0003 * sin(A1) - 0.0002 * E * sin(M - 2 * F1)
    - 0.0002 * E * sin(2 * Mp - M) - 0.0002 * sin(Om);

  const P = 0.2070 * E * sin(M) + 0.0024 * E * sin(2 * M) - 0.0392 * sin(Mp) + 0.0116 * sin(2 * Mp)
    - 0.0073 * E * sin(Mp + M) + 0.0067 * E * sin(Mp - M) + 0.0118 * sin(2 * F1);
  const Q = 5.2207 - 0.0048 * E * cos(M) + 0.0020 * E * cos(2 * M) - 0.3299 * cos(Mp)
    - 0.0060 * E * cos(Mp + M) + 0.0041 * E * cos(Mp - M);
  const W = Math.abs(cos(F1));
  const gamma = (P * cos(F1) + Q * sin(F1)) * (1 - 0.0048 * W);
  const u = 0.0059 + 0.0046 * E * cos(M) - 0.0182 * cos(Mp) + 0.0004 * cos(2 * Mp) - 0.0005 * cos(M + Mp);
  const g = Math.abs(gamma);

  const y = fromJD(jde).y;
  const jdUT = jde - deltaT(y) / 86400;

  if (!full) {
    if (g > 1.5433 + u) return null;
    let type;
    if (g < 0.9972) {
      if (u < 0) type = '개기';
      else if (u > 0.0047) type = '금환';
      else type = u < 0.00464 * Math.sqrt(1 - gamma * gamma) ? '혼성' : '금환';
    } else type = '부분';
    const magnitude = type === '부분' ? (1.5433 + u - g) / (0.5461 + 2 * u) : 1;
    return { kind: 'solar', type, jdUT, gamma: round(gamma, 4), magnitude: round(magnitude, 3) };
  }

  const penumbral = (1.5573 + u - g) / 0.5450;
  const umbral = (1.0128 - u - g) / 0.5450;
  // 이 근사식의 식분 오차는 0.01 안팎이다. 반영식 경계에 걸친 아주 얕은 식(2027-07-18, 식분 0.001 남짓)을
  // 놓치지 않게 -0.01 까지 받고, 목록마다 넣고 빼는 경계값이라고 표시한다
  if (penumbral <= -0.01) return null;
  const type = umbral >= 1 ? '개기' : umbral > 0 ? '부분' : '반영';
  return { kind: 'lunar', type, jdUT, gamma: round(gamma, 4), magnitude: round(Math.max(0, umbral > 0 ? umbral : penumbral), 3),
    ...(umbral <= 0 && penumbral < 0.02 ? { marginal: true } : {}) };
}

const round = (v, n) => Math.round(v * 10 ** n) / 10 ** n;

/**
 * 양력 한 해(한국 시각 1월 1일 ~ 12월 31일)의 식 전부.
 * @returns {{kind, type, jdUT, date:{y,m,d,h,mi}, lon:number, gamma, magnitude}[]}
 */
export function eclipsesInYear(year) {
  const out = [];
  const k0 = Math.floor((year - 2000) * 12.3685) - 2;
  for (let i = 0; i <= 30; i++) {
    for (const k of [k0 + i, k0 + i + 0.5]) {
      const e = eclipseAt(k);
      if (!e) continue;
      const kst = fromJD(e.jdUT + 9 / 24);
      if (kst.y !== year) continue;
      const sun = sunLongitude(e.jdUT);
      out.push({ ...e, date: kst, lon: round(e.kind === 'solar' ? sun : norm360(sun + 180), 2) });
    }
  }
  return out.sort((a, b) => a.jdUT - b.jdUT);
}
