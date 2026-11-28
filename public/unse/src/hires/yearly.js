/**
 * yearly.js — 신년운세: 한 해의 시기 계산값을 필드로 모은다
 *
 * 신년운세 리딩이 빠뜨린 신호(일식이 출생 태양을 정면으로 치는 날, 토성이 중천을 지나는 날,
 * 그해 월운이 삼형을 완성하는 달, 유년 사화가 생년 사화와 같은 궁에 겹치는 자리)는 모델이 못 읽은 게
 * 아니라 **입력에 없었다.** 그래서 그해의 신호를 문자열이 아니라 필드로 넘긴다.
 *
 *   서양  — 일·월식과 출생 점의 각 · 느린 행성·노드의 정확한 각 날짜(오브 1° 안) · 수성·금성·화성 역행일 ·
 *           솔라리턴 하우스 배치 · 프로펙션(홀사인) · 솔라 아크 · 진행 달
 *   사주  — 세운 · 절기월 열두 달의 월주와 원국·대운·세운 관계(충·합·형·파·해, 삼합·삼형 완성/부분)
 *   자미  — 유년 12궁(원국·대한 궁 이름) · 유년 사화가 놓인 궁과 생년·대한 사화 겹침 · 유년 명궁 삼방사정
 *   베딕  — 그해의 AD·PD 시작·끝, 그 행성이 주인인 하우스와 앉은 하우스 · 목성·토성·라후 별자리 진입일
 *   구성  — 그해 연반에서 본명성의 자리(중궁이면 큰 이동 보류 신호)
 *   수비  — 개인년·개인월
 *
 * **새 계산식은 일·월식 하나뿐이다(core/eclipse.js).** 나머지는 엔진이 이미 쓰는 함수를 그해에 맞춰 다시 부를 뿐이다.
 * 해석은 하지 않는다. 날짜·시각은 모두 한국 시각이다.
 */

import { planetPositions, houseOf, toSidereal } from '../core/planets.js';
import { toJD, fromJD } from '../core/astro.js';
import { eclipsesInYear } from '../core/eclipse.js';
import { SIGNS, signOf, degInSign } from '../systems/astrology.js';
import { STEMS, BRANCHES, TRIPLE_HARMONY, TRIPLE_PUNISH, yearPillar, tenGod, MAIN_HIDDEN } from '../core/ganzhi.js';
import { monthsOfYear } from '../forecast.js';
import { branchPair, stemPair, DIRECTIONAL } from './relations.js';
import { daeunAt } from './bazi.js';
import * as WS from './western.js';
import * as WE from './westernExt.js';
import * as ZW from './ziwei.js';
import * as VD from './vedic.js';
import * as VE from './vedicExt.js';
import { RASHI } from '../systems/vedic.js';
import { PALACES } from '../systems/jamidusu.js';
import { starOfYear, yearDirections, STARS as NINE_STARS } from '../systems/gujeong.js';
import { digitRoot } from '../systems/_base.js';

const KST = 9 / 24;
const p2 = (n) => String(n).padStart(2, '0');
const ymd = (t) => `${t.y}-${p2(t.m)}-${p2(t.d)}`;
const ymdhm = (t) => `${ymd(t)} ${p2(t.h ?? 0)}:${p2(t.mi ?? 0)}`;
const kstOf = (jd) => fromJD(jd + KST);
const r2 = (v) => Math.round(v * 100) / 100;
/** 두 황경 사이 각거리 0~180 */
const sepOf = (a, b) => Math.abs(((a - b + 540) % 360) - 180);
const signDeg = (lon) => `${SIGNS[signOf(lon)].name} ${degInSign(lon).toFixed(2)}°`;

/** 출생 차트에서 각을 재는 점 — 열 행성과 두 각(출생 시각을 알 때만) */
const NATAL_PLANETS = ['태양', '달', '수성', '금성', '화성', '목성', '토성', '천왕성', '해왕성', '명왕성'];
/** 개인 행성과 각 — 일·월식이 닿으면 강한 신호로 표시한다 */
const PERSONAL = new Set(['태양', '달', '수성', '금성', '화성', '상승점', '중천']);
/** 정확한 각 날짜를 재는 행성 — 느린 행성과 노드 */
const MOVERS = ['목성', '토성', '천왕성', '해왕성', '명왕성', '라후'];
const MAJOR = [['합', 0], ['육각', 60], ['사각', 90], ['삼각', 120], ['대각', 180]];
/** 노드는 합·대각(축)만 본다 */
const NODE_ASPECTS = MAJOR.filter(([, a]) => a === 0 || a === 180);
const RETRO_PLANETS = ['수성', '금성', '화성'];
/** 절기월 열둘의 들어오는 절기 — monthsOfYear 의 순서(寅월=입춘)와 같다 */
const TERMS = ['입춘', '경칩', '청명', '입하', '망종', '소서', '입추', '백로', '한로', '입동', '대설', '소한'];

function natalPoints(input, N) {
  const pts = NATAL_PLANETS.map((p) => ({ name: p, lon: N.pos[p].lon }));
  if (input.timeKnown) pts.push({ name: '상승점', lon: N.asc }, { name: '중천', lon: N.mc });
  return pts;
}

/**
 * 신년 시기 계산 한 벌.
 * @param {object} r     readFortune 결과 ({input, chart})
 * @param {number} year  양력 연도(신년운세의 해)
 */
export function yearlyTiming(r, year) {
  const { input, chart } = r;
  const N = WS.natalPack(input);
  const jd0 = toJD(year, 1, 1, 12) - KST;                 // 한국 시각 1월 1일 정오
  const days = Math.round(toJD(year + 1, 1, 1, 12) - toJD(year, 1, 1, 12));
  // 하루 간격 위치 — 앞뒤로 하루씩 더 둔다(그 전부터 이어진 각·역행을 가리려고). pos[i] 는 1월 1일 + (i - 1)일
  const pos = [];
  for (let i = 0; i <= days + 1; i++) pos.push(planetPositions(jd0 + i - 1));
  const dateOf = (i) => kstOf(jd0 + i - 1);

  const unavailable = [];
  if (!input.timeKnown) unavailable.push('출생 시각이 없어 상승점·중천·하우스·자미두수·프로펙션·솔라리턴·베딕 하우스는 미계산');

  return {
    year,
    timeKnown: !!input.timeKnown,
    eclipses: safe(() => eclipseRows(input, N, year)) ?? [],
    aspects: capAspects(safe(() => exactAspects(input, N, pos, days, dateOf)) ?? []),
    stations: safe(() => stationRows(input, N, pos, days, dateOf)) ?? [],
    solarReturn: input.timeKnown ? safe(() => solarReturnRow(input, N, year)) : null,
    profection: input.timeKnown ? safe(() => profectionRow(input, N, year)) : null,
    solarArc: safe(() => WE.solarArcYears(input, N, year, year)) ?? [],
    progressed: safe(() => progressedRow(input, N, year)),
    saju: safe(() => sajuRows(input, chart, year)),
    ziwei: input.timeKnown ? safe(() => ziweiRows(input, year)) : null,
    vedic: safe(() => vedicRows(input, year, pos, days, dateOf)),
    gujeong: safe(() => gujeongRow(input, year)),
    numerology: { personalYear: digitRoot(input.month + input.day + year, false),
      months: Array.from({ length: 12 }, (_, i) => digitRoot(digitRoot(input.month + input.day + year, false) + i + 1, false)) },
    unavailable,
  };
}

function safe(fn) {
  try { return fn(); } catch { return null; }
}

// ─────────────────────────────────────────────────────────────
// 서양
// ─────────────────────────────────────────────────────────────

/** 일·월식이 출생 행성·각에 ±3° 안으로 붙거나(합) 마주 보는가(대각) */
function eclipseRows(input, N, year, orb = 3) {
  return eclipsesInYear(year).map((e) => {
    const hits = [];
    for (const t of natalPoints(input, N)) {
      const s = sepOf(e.lon, t.lon);
      if (s <= orb) hits.push({ natal: t.name, aspect: '합', orb: r2(s) });
      else if (180 - s <= orb) hits.push({ natal: t.name, aspect: '대각', orb: r2(180 - s) });
    }
    hits.sort((a, b) => a.orb - b.orb);
    return {
      date: ymd(e.date), time: ymdhm(e.date).slice(11),
      // 'type' 은 문맥 줄의 종류(eclipse)가 쓰는 이름이라 식의 종류는 eclipseType 으로 둔다
      kind: e.kind === 'solar' ? '일식' : '월식', eclipseType: e.type,
      ...(e.marginal ? { note: '아주 얕은 반영식 — 식 목록마다 넣고 빼는 경계값' } : {}),
      point: signDeg(e.lon),
      house_placidus: input.timeKnown ? houseOf(e.lon, N.cusps) : null,
      hits, personalHit: hits.some((h) => PERSONAL.has(h.natal)),
    };
  });
}

/**
 * 느린 행성·노드가 출생 점에 만드는 주요 각 — 오브 1° 안에 드는 구간마다 한 줄.
 * 정확한 날은 각이 0을 지나는 날(역행으로 여러 번이면 모두). 0을 지나지 않고 1° 안에만 머문 구간은 가장 가까운 날과 오브를 적는다.
 */
function exactAspects(input, N, pos, days, dateOf, orb = 1) {
  const out = [];
  for (const m of MOVERS) {
    for (const t of natalPoints(input, N)) {
      for (const [name, angle] of (m === '라후' ? NODE_ASPECTS : MAJOR)) {
        // 부호 있는 차이 — 정확한 각을 지날 때 부호가 바뀐다
        const signed = pos.map((p) => {
          const d = ((p[m].lon - t.lon + 540) % 360) - 180;          // -180~180
          if (angle === 0) return d;
          if (angle === 180) return ((p[m].lon - t.lon + 360) % 360) - 180;
          return Math.abs(d) - angle;
        });
        const off = signed.map(Math.abs);
        for (let i = 1; i <= days; i++) {
          if (off[i] > orb) continue;
          let j = i;
          while (j + 1 <= days && off[j + 1] <= orb) j++;
          const exact = [];
          for (let k = Math.max(1, i - 1); k < Math.min(days + 1, j + 1); k++) {
            if (signed[k] === 0 || (signed[k] < 0) !== (signed[k + 1] < 0)) {
              if (Math.abs(signed[k] - signed[k + 1]) > 10) continue;    // -180/180 이음매
              const f = signed[k] === signed[k + 1] ? 0 : signed[k] / (signed[k] - signed[k + 1]);
              const at = k + f;
              if (at >= 1 && at < days + 1) exact.push(ymd(dateFrac(dateOf, at)));
            }
          }
          let best = i;
          for (let k = i; k <= j; k++) if (off[k] < off[best]) best = k;
          out.push({
            mover: m, natal: t.name, aspect: name,
            start: i === 1 && off[0] <= orb ? '전년부터' : ymd(dateOf(i)),
            end: j === days && off[days + 1] <= orb ? '이듬해까지' : ymd(dateOf(j)),
            exact: [...new Set(exact)],
            minOrb: exact.length ? 0 : r2(off[best]),
            nearest: ymd(dateOf(best)),
            retro: !!pos[best][m].retrograde,
            house_placidus: input.timeKnown && m !== '라후' ? houseOf(pos[best][m].lon, N.cusps) : null,
          });
          i = j;
        }
      }
    }
  }
  return out.sort((a, b) => (a.exact[0] ?? a.nearest).localeCompare(b.exact[0] ?? b.nearest));
}

/**
 * 각이 아주 많이 걸리는 명반(출생 행성이 한데 몰린 경우)에서 문맥이 넘치지 않게 위만 남긴다.
 * 개인 행성·각을 치는 것 → 정확한 각까지 가는 것 → 정면 각(합·사각·대각) 순으로 고르고, 날짜 순서는 그대로 둔다.
 */
export const ASPECT_CAP = 36;
function capAspects(list, cap = ASPECT_CAP) {
  if (list.length <= cap) return list;
  const score = (a) => (PERSONAL.has(a.natal) ? 2 : 0) + (a.exact.length ? 1 : 0) + (['합', '사각', '대각'].includes(a.aspect) ? 0.5 : 0);
  const keep = new Set([...list].sort((a, b) => score(b) - score(a)).slice(0, cap));
  return list.filter((a) => keep.has(a));
}

/** 인덱스(소수)를 날짜로 — 정확한 각이 하루 사이 어디서 맺혔는지까지 반영해 날을 고른다 */
function dateFrac(dateOf, at) {
  const i = Math.floor(at);
  const base = dateOf(i);
  const jd = toJD(base.y, base.m, base.d, base.h ?? 12, base.mi ?? 0) + (at - i);
  return fromJD(jd);
}

/** 수성·금성·화성이 멈춰 서는 날 — 역행 시작과 순행 복귀 */
function stationRows(input, N, pos, days, dateOf) {
  const out = [];
  for (const p of RETRO_PLANETS) {
    if (pos[1][p].retrograde) out.push({ planet: p, kind: '역행 중(전년부터)', date: ymd(dateOf(1)), point: signDeg(pos[1][p].lon) });
    for (let i = 2; i <= days; i++) {
      if (pos[i][p].retrograde === pos[i - 1][p].retrograde) continue;
      out.push({
        planet: p, kind: pos[i][p].retrograde ? '역행 시작' : '순행 복귀',
        date: ymd(dateOf(i)), point: signDeg(pos[i][p].lon),
        house_placidus: input.timeKnown ? houseOf(pos[i][p].lon, N.cusps) : null,
      });
    }
  }
  return out.sort((a, b) => a.date.localeCompare(b.date));
}

/** 솔라리턴 — 거주지 기준 차트의 하우스 배치와 몰린 하우스 */
function solarReturnRow(input, N, year) {
  const sr = WS.solarReturn(input, N, year, input.home);
  const byHouse = {};
  for (const [p, x] of Object.entries(sr.planetHouses)) (byHouse[x.house] ??= []).push(p);
  return {
    at: ymdhm(sr.at), place: sr.place,
    house_system: '플라시두스(솔라리턴 차트)',
    asc: `${sr.asc.sign} ${sr.asc.deg}°`, mc: `${sr.mc.sign} ${sr.mc.deg}°`,
    ascInNatalHouse: sr.ascInNatalHouse, mcInNatalHouse: sr.mcInNatalHouse,
    planets: Object.fromEntries(Object.entries(sr.planetHouses).map(([p, x]) => [p, `${x.sign} ${x.house}H${x.retro ? '℞' : ''}`])),
    stacked: Object.entries(byHouse).filter(([, ps]) => ps.length >= 3).map(([h, ps]) => ({ house: Number(h), planets: ps })),
  };
}

/** 프로펙션 — 홀사인. 생일 전(1/1~생일 전날)은 앞 나이의 하우스다 */
function profectionRow(input, N, year) {
  const ascSign = signOf(N.asc);
  const one = (age) => {
    const p = WE.profection(input, N, Math.max(0, age));
    if (!p) return null;
    return {
      age, house_whole: p.house, topic: p.topic, sign: p.sign, lord: p.timeLord,
      lord_house_whole: ((signOf(N.pos[p.timeLord].lon) - ascSign + 12) % 12) + 1,
      lord_house_placidus: p.lordNatalHouse, lord_sign: p.lordNatalSign, lord_retro: p.lordRetro,
    };
  };
  const age = year - input.year;
  return { birthday: `${year}-${p2(input.month)}-${p2(input.day)}`, before: one(age - 1), from: one(age) };
}

/** 진행 달 — 그해 한가운데의 자리와 닿는 각, 그해 안에 자리를 옮기는 때 */
function progressedRow(input, N, year) {
  const mid = WS.progressedAt(input, N, toJD(year, 7, 1, 12) - KST);
  return {
    moon: `${mid.planets.달.sign} ${mid.planets.달.deg}°${mid.planets.달.natalHouse ? ` ${mid.planets.달.natalHouse}H` : ''}`,
    hits: mid.moonHits.map((h) => `${h.target} ${h.aspect} ${h.orb}°`),
    ingress: WS.progressedMoonIngress(input, N, year, year).map((x) => `${x.y}-${p2(x.m)} ${x.kind}→${x.to}`),
  };
}

// ─────────────────────────────────────────────────────────────
// 사주
// ─────────────────────────────────────────────────────────────

/** 원국 네 기둥 — 일지는 배우자궁, 월지는 사회·직장궁으로 이름을 붙인다 */
function natalLayers(chart) {
  const NAME = { year: '년', month: '월', day: '일', hour: '시' };
  const PAL = { month: '(사회·직장궁)', day: '(배우자궁)' };
  return Object.entries(NAME).filter(([k]) => chart.pillars[k]).map(([k, n]) => ({
    stemLabel: `${n}간`, branchLabel: `${n}지${PAL[k] ?? ''}`, stem: chart.pillars[k].stem, branch: chart.pillars[k].branch, natal: true,
  }));
}

/** 세 글자 묶음 — 삼합·방합·삼형 */
const TRIADS = [
  ...TRIPLE_HARMONY.map((t) => ({ kind: '삼합', members: t.members })),
  ...DIRECTIONAL.map((t) => ({ kind: '방합', members: t.members })),
  ...TRIPLE_PUNISH.map((m) => ({ kind: '삼형', members: m })),
];
const triadName = (t) => t.members.map((b) => BRANCHES[b]).join('');

/** 두 층의 관계(지지·천간) */
function pairRel(L, M) {
  const out = [];
  for (const x of branchPair(L.branch, M.branch)) {
    out.push({ with: `${L.branchLabel} ${BRANCHES[L.branch]}`, kind: x.kind === '삼형' ? '삼형 두 글자' : x.kind });
  }
  const s = stemPair(L.stem, M.stem);
  if (s) out.push({ with: `${L.stemLabel} ${STEMS[L.stem]}`, kind: s.kind });
  return out;
}

/**
 * 묶음의 완성·부분. 세 글자가 다 있어야 '완성', 둘이면 '부분'이고 빠진 글자가 오는 달을 적는다.
 * 원국만으로 이미 선 묶음은 평생 구조라 시기 신호가 아니다 — 뺀다.
 * 방합은 엔진 기준대로 셋이 다 모였을 때만 센다(relations.js).
 */
function triadsOf(layers, focus, months) {
  const out = [];
  const natal = new Set(layers.filter((l) => l.natal).map((l) => l.branch));
  for (const t of TRIADS) {
    if (!t.members.includes(focus.branch)) continue;
    if (t.members.every((b) => natal.has(b))) continue;
    const by = t.members.map((b) => layers.filter((l) => l.branch === b).map((l) => `${l.branchLabel} ${BRANCHES[b]}`));
    const have = by.filter((x) => x.length).length;
    if (have === 3) out.push({ kind: t.kind, members: triadName(t), state: '완성', by: by.map((x) => x[0]) });
    else if (have === 2 && t.kind !== '방합') {
      const missing = t.members.find((b, i) => !by[i].length);
      const arrives = months.filter((m) => m.branch === missing).map((m) => m.from.slice(0, 10));
      out.push({ kind: t.kind, members: triadName(t), state: '부분', have: by.flat(), missing: BRANCHES[missing],
        arrives: arrives.length ? arrives : ['올해 월운에 없음'] });
    }
  }
  return out;
}

function sajuRows(input, chart, year) {
  const natal = natalLayers(chart);
  // 양력 그해를 덮는 절기월 열둘 — 1월 소한(앞 사주 해의 丑월)부터 12월 대설(子월)까지
  const prev = monthsOfYear(year - 1)[11];
  const list = [{ p: prev, term: TERMS[11] }, ...monthsOfYear(year).slice(0, 11).map((p, i) => ({ p, term: TERMS[i] }))];
  const months = list.map(({ p, term }) => ({ p, term, from: ymdhm(p.termStart), branch: p.gz.month.branch }));

  const layerOf = (label, gz) => ({ stemLabel: `${label}간`, branchLabel: label, stem: gz.stem, branch: gz.branch });
  const flowAt = (jd, sajuYear) => {
    const d = daeunAt(input, chart, jd).current;
    return [
      ...(d ? [{ ...layerOf('대운', d), stemLabel: '대운 천간' }] : []),
      { ...layerOf('세운', yearPillar(sajuYear)), stemLabel: '세운 천간' },
    ];
  };

  // 세운 — 입춘이 지난 그해 사주 연도
  const seunGZ = yearPillar(year);
  const yearLayers = [...natal, ...flowAt(toJD(year, 3, 1, 12) - KST, year)];
  const seun = yearLayers.find((l) => l.branchLabel === '세운');
  const d0 = daeunAt(input, chart, toJD(year, 1, 1, 12) - KST);
  const turnJD = d0.toTurn != null && d0.toTurn < 1 ? toJD(year, 1, 1, 12) - KST + d0.toTurn * 365.2425 : null;
  // 육십갑자가 돌아온 해(환갑)·띠해 — 달력이 만드는 사건이라 계산 사실로 함께 적는다(hires/bazi.js annualTrack 과 같은 판정)
  const natalYear = chart.pillars?.year;
  const returned = natalYear && year > input.year
    ? (seunGZ.hanja === natalYear.hanja ? '환갑(세운 간지가 원국 년주로 돌아옴)' : seunGZ.branch === natalYear.branch ? '본명년(띠해)' : null)
    : null;
  const yearRow = {
    pillar: seunGZ.hanja, from: ymdhm(monthsOfYear(year)[0].termStart), ...(returned ? { returns: returned } : {}),
    god: tenGod(chart.dayStem, seunGZ.stem), branchGod: tenGod(chart.dayStem, MAIN_HIDDEN[seunGZ.branch]),
    daeun: d0.current ? `${d0.current.hanja}(${d0.current.god})` : null,
    ...(turnJD ? { daeunTurn: ymd(kstOf(turnJD)), nextDaeun: d0.next?.hanja ?? null } : {}),
    rel: yearLayers.filter((l) => l !== seun).flatMap((l) => pairRel(l, seun)),
    triads: triadsOf(yearLayers, seun, months),
  };

  const monthRows = months.map(({ p, term, from }) => {
    const mg = p.gz.month;
    const M = { stemLabel: '월운 천간', branchLabel: '월운', stem: mg.stem, branch: mg.branch };
    const layers = [...natal, ...flowAt(p.jd, p.sajuYear), M];
    return {
      term, from, pillar: mg.hanja,
      god: tenGod(chart.dayStem, mg.stem), branchGod: tenGod(chart.dayStem, MAIN_HIDDEN[mg.branch]),
      ...(p.sajuYear !== year ? { seun: yearPillar(p.sajuYear).hanja } : {}),
      rel: layers.filter((l) => l !== M).flatMap((l) => pairRel(l, M)),
      triads: triadsOf(layers, M, months),
    };
  });
  return { year: yearRow, months: monthRows };
}

// ─────────────────────────────────────────────────────────────
// 자미두수
// ─────────────────────────────────────────────────────────────

function ziweiRows(input, year) {
  const b = ZW.buildBoard(input);
  const dec = ZW.decadeAt(ZW.decadeLimits(input, b), year);
  const an = ZW.annualLayer(b, year);
  const natalMap = ZW.palaceMap(b.myeong);
  const decMap = dec ? ZW.palaceMap(dec.branch) : null;
  const layers = [
    ['생년', ZW.sihwaOn(b.board, b.yearStem)],
    ...(dec ? [['대한', ZW.sihwaOn(b.board, dec.stem)]] : []),
    ['유년', an.sihwa],
  ];
  const sihwaAt = (br) => layers.flatMap(([n, list]) => list.filter((s) => s.branch === br).map((s) => `${n} ${s.star}${s.kind}`));
  const where = (br) => ({ branch: BRANCHES[br], 유년궁: an.map[br], 원국궁: natalMap[br], 대한궁: decMap?.[br] ?? null });

  const palaces = PALACES.map(([name]) => {
    const br = ZW.palaceBranch(an.branch, name);
    return { ...where(br), stars: b.board[br], sihwa: sihwaAt(br) };
  });
  const annualSihwa = an.sihwa.map((s) => ({
    star: s.star, kind: s.kind,
    ...(s.branch == null ? { branch: null, note: '그 별이 판에 없음' } : where(s.branch)),
    overlap: s.branch == null ? [] : sihwaAt(s.branch).filter((x) => !x.startsWith('유년 ')),
  }));
  const overlaps = [...new Set(layers.flatMap(([, list]) => list.map((s) => s.branch)).filter((x) => x != null))]
    .map((br) => ({ ...where(br), sihwa: sihwaAt(br) }))
    .filter((x) => x.sihwa.length >= 2);
  const sam = [0, 4, 8, 6].map((k) => (an.branch + k) % 12)
    .map((br, i) => ({ role: ['유년 명궁', '삼합', '삼합', '대궁'][i], ...where(br), stars: b.board[br], sihwa: sihwaAt(br) }));
  return {
    annual: { gz: an.gz, 명궁: BRANCHES[an.branch], 원국궁: an.palaceOfNatal },
    decade: dec ? { span: `${dec.fromYear}~${dec.toYear}`, 명궁: BRANCHES[dec.branch], 원국궁: dec.palaceOfNatal } : null,
    annualSihwa, overlaps, samBang: sam, palaces,
  };
}

// ─────────────────────────────────────────────────────────────
// 베딕
// ─────────────────────────────────────────────────────────────

function vedicRows(input, year, pos, days, dateOf) {
  const tree = VD.dashaTree(input, 3);
  const now = VD.dashaAt(input, tree, toJD(year, 1, 1, 12) - KST);
  const d1 = input.timeKnown ? safe(() => VE.chart(input, 'D1')) : null;
  const lordInfo = (lord) => {
    if (!d1) return {};
    const owns = [];
    for (let h = 1; h <= 12; h++) if (VE.signLord(d1.signOfHouse(h)) === lord) owns.push(h);
    return { owns, placed: d1.planets[lord]?.house ?? null };
  };
  const period = (x, level) => x && ({ level, lord: x.lord, from: ymd(x.from), to: ymd(x.to), ...lordInfo(x.lord) });
  const changes = VD.dashaChanges(tree, year, year).map((c) => period(c, c.level));

  // 목성·토성·라후가 별자리(항성 황도)를 옮기는 날
  const moonSign = Math.floor(toSidereal(planetPositions(input.jdUT).달.lon, input.jdUT) / 30);
  const ingress = [];
  for (const p of ['목성', '토성', '라후']) {
    let prev = null;
    for (let i = 1; i <= days; i++) {
      const jd = toJD(year, 1, 1, 12) - KST + i - 1;
      const s = Math.floor(toSidereal(pos[i][p].lon, jd) / 30);
      if (prev == null) {
        ingress.push({ planet: p, kind: '1월 1일 위치', date: ymd(dateOf(1)), sign: RASHI[s].kr, house_lagna: d1?.houseOf(s) ?? null, house_moon: ((s - moonSign + 12) % 12) + 1 });
      } else if (s !== prev) {
        ingress.push({ planet: p, kind: '진입', date: ymd(dateOf(i)), sign: RASHI[s].kr, house_lagna: d1?.houseOf(s) ?? null, house_moon: ((s - moonSign + 12) % 12) + 1 });
      }
      prev = s;
    }
  }
  return {
    lagna: d1?.lagnaSign ?? null,
    now: [period(now.md, 'MD'), period(now.ad, 'AD'), period(now.pd, 'PD')].filter(Boolean),
    changes, ingress,
  };
}

// ─────────────────────────────────────────────────────────────
// 구성학
// ─────────────────────────────────────────────────────────────

function gujeongRow(input, year) {
  const honmei = starOfYear(input.sajuYear);
  const center = starOfYear(year);
  const yd = yearDirections(input.sajuYear, year);
  const at = honmei === center ? '중앙' : yd.myDir;
  return {
    honmei: NINE_STARS[honmei].name, center: NINE_STARS[center].name, position: at,
    centerPalace: at === '중앙',
    good: yd.good.map((g) => g.dir), bad: yd.bad.map((x) => `${x.dir}(${x.kind})`),
  };
}

// ─────────────────────────────────────────────────────────────
// 프롬프트용 — 한 줄에 계산값 하나(JSON)
// ─────────────────────────────────────────────────────────────

/**
 * 근거표에서 인용할 줄들. 줄마다 체계·항목·값(이름표 — 화면 칩에만 쓴다)과 문맥에 싣는 JSON 한 덩이를 만든다.
 *
 * 문맥에 싣는 JSON 은 질문마다 정가로 나가므로 겹치는 것을 덜어 낸다(계산 결과 Y 자체는 그대로 둔다).
 *   - system·type 은 줄마다 되풀이하지 않고 종류별 머리줄에 한 번(formatYearly)
 *   - 월운·세운의 관계는 {with, kind} 대신 "일지(배우자궁) 巳 충" 한 마디로
 *   - 다샤 행성의 주인 하우스·앉은 하우스는 행성마다 한 번(dasha_lords) — PD 마다 같은 행성이 되풀이된다
 *   - 유년 사화가 낀 사화 겹침은 annual_sihwa 의 overlap 에 이미 있다 — 겹침 줄에는 생년×대한만
 *   - 삼방사정 줄은 자리 이름만(별·사화는 annual_palaces 에 있다)
 * @returns {{system:string, field:string, value:string, type:string, json:object}[]}
 */
export function yearlyRecords(Y) {
  const rows = [];
  const add = (system, field, value, type, json) => rows.push({ system, field, value, type, json });
  const rel = (list) => list.map((r) => `${r.with} ${r.kind}`);

  for (const e of Y.eclipses) {
    add('점성술', `${e.date} ${e.eclipseType}${e.kind} ${e.point}`, e.hits.length ? e.hits.map((h) => `출생 ${h.natal} ${h.aspect} ${h.orb}°`).join(' · ') : '출생 점에 ±3° 안으로 닿지 않음',
      'eclipse', e);
  }
  for (const a of Y.aspects) {
    const when = a.exact.length ? `정확 ${a.exact.join('·')}` : `가장 가까운 날 ${a.nearest}(${a.minOrb}°)`;
    // 정확한 날이 있으면 가장 가까운 날·최소 오브는 군더더기다
    const { nearest, minOrb, ...rest } = a;
    add('점성술', `트랜싯 ${a.mover}${a.retro ? '℞' : ''}–출생 ${a.natal} ${a.aspect}`, `${when} · 오브 1° 구간 ${a.start}~${a.end}`,
      'transit_exact', { ...rest, ...(a.exact.length ? {} : { nearest, minOrb }) });
  }
  for (const s of Y.stations) add('점성술', `${s.planet} ${s.kind}`, `${s.date} ${s.point}${s.house_placidus ? ` ${s.house_placidus}H` : ''}`, 'station', s);
  if (Y.solarReturn) {
    const s = Y.solarReturn;
    add('점성술', `${Y.year} 솔라리턴(${s.place ?? '거주지'})`, `ASC ${s.asc}(출생 ${s.ascInNatalHouse}H) · MC ${s.mc}${s.stacked.length ? ` · 몰린 하우스 ${s.stacked.map((x) => `${x.house}H(${x.planets.join('·')})`).join(' ')}` : ''}`,
      'solar_return', s);
  }
  if (Y.profection?.from) {
    const f = Y.profection.from, b = Y.profection.before;
    add('점성술', `${Y.year} 프로펙션(홀사인)`, `생일 ${Y.profection.birthday}부터 ${f.house_whole}하우스(${f.topic}) · 연주 ${f.lord} 출생 ${f.lord_house_whole}H(홀사인)/${f.lord_house_placidus}H(플라시두스)${b ? ` · 생일 전 ${b.house_whole}하우스 연주 ${b.lord}` : ''}`,
      'profection', Y.profection);
  }
  for (const s of Y.solarArc) add('점성술', `${Y.year} 솔라 아크`, `${s.label} (오차 ${Number(s.orb).toFixed(2)}°)`, 'solar_arc', { from: s.from, to: s.to, aspect: s.aspect, orb: s.orb });
  if (Y.progressed) add('점성술', `${Y.year} 진행 달`, `${Y.progressed.moon}${Y.progressed.hits.length ? ` · ${Y.progressed.hits.join(', ')}` : ''}${Y.progressed.ingress.length ? ` · ${Y.progressed.ingress.join(', ')}` : ''}`, 'progressed_moon', Y.progressed);

  if (Y.saju) {
    const y = Y.saju.year;
    add('사주', `${Y.year} 세운 ${y.pillar}(${y.god})`, `${rel(y.rel).join(' · ') || '원국과 맺는 관계 없음'}${y.returns ? ` · ${y.returns}` : ''}${y.daeunTurn ? ` · 대운 전환 ${y.daeunTurn}→${y.nextDaeun}` : ''}`,
      'saju_year', { ...y, rel: rel(y.rel) });
    for (const m of Y.saju.months) {
      const tri = m.triads.map((t) => `${t.members} ${t.kind} ${t.state}${t.state === '부분' ? `(빠진 ${t.missing} → ${t.arrives.join('·')})` : ''}`);
      add('사주', `${m.from.slice(0, 10)}~ ${m.term} 월운 ${m.pillar}(${m.god})`, [...rel(m.rel), ...tri].join(' · ') || '두드러진 관계 없음',
        'saju_month', { ...m, rel: rel(m.rel) });
    }
  }
  if (Y.ziwei) {
    const z = Y.ziwei;
    for (const s of z.annualSihwa) {
      add('자미두수', `${Y.year} 유년 ${s.star}${s.kind}`, s.branch ? `유년 ${s.유년궁}·원국 ${s.원국궁}${s.대한궁 ? `·대한 ${s.대한궁}` : ''}(${s.branch})${s.overlap.length ? ` · 겹침 ${s.overlap.join('·')}` : ''}` : '판에 그 별이 없음',
        'annual_sihwa', s);
    }
    for (const o of z.overlaps.filter((x) => !x.sihwa.some((t) => t.startsWith('유년 ')))) {
      add('자미두수', `사화 겹침 ${o.branch}`, `유년 ${o.유년궁}·원국 ${o.원국궁}${o.대한궁 ? `·대한 ${o.대한궁}` : ''} — ${o.sihwa.join('·')}`, 'sihwa_overlap', o);
    }
    add('자미두수', `${Y.year} 유년 명궁 삼방사정`, z.samBang.map((x) => `${x.role} ${x.branch}(원국 ${x.원국궁})${x.sihwa.length ? ` ${x.sihwa.join('·')}` : ''}`).join(' · '),
      'annual_sanbang', { annual: z.annual, decade: z.decade, samBang: z.samBang.map((x) => `${x.role} ${x.branch}`) });
    add('자미두수', `${Y.year} 유년 12궁`, z.palaces.map((p) => `${p.유년궁}=${p.branch}(원국 ${p.원국궁})`).join(' '), 'annual_palaces', { palaces: z.palaces });
  }
  if (Y.vedic) {
    const v = Y.vedic;
    const all = [...v.now, ...v.changes];
    const lords = Object.fromEntries(all.filter((x) => x.owns).map((x) => [x.lord, `${x.owns.length ? `${x.owns.join('·')}H 주인` : '주인 아님'}·${x.placed ?? '—'}H`]));
    const own = (x) => (lords[x.lord] ? ` · ${lords[x.lord]}` : '');
    const bare = ({ level, lord, from, to }) => ({ level, lord, from, to });
    if (Object.keys(lords).length) add('베딕', '다샤 행성의 하우스(라그나 기준)', Object.entries(lords).map(([k, x]) => `${k} ${x}`).join(' · '), 'dasha_lords', { lagna: v.lagna, lords });
    add('베딕', '1월 1일 다샤', v.now.map((x) => `${x.level} ${x.lord} ${x.from}~${x.to}`).join(' / '), 'dasha_now', { now: v.now.map(bare) });
    for (const c of v.changes) add('베딕', `${c.level} ${c.lord} 시작 ${c.from}`, `끝 ${c.to}${own(c)}`, 'dasha_change', bare(c));
    for (const g of v.ingress.filter((x) => x.kind === '진입')) {
      // 종류(진입)는 머리줄이 말한다
      const { planet, date, sign, house_lagna, house_moon } = g;
      add('베딕', `${g.planet} ${g.sign} 진입 ${g.date}`, `라그나에서 ${g.house_lagna ?? '—'}하우스 · 달에서 ${g.house_moon}번째`, 'ingress', { planet, date, sign, house_lagna, house_moon });
    }
    const start = v.ingress.filter((x) => x.kind !== '진입');
    if (start.length) add('베딕', '1월 1일 목성·토성·라후 위치', start.map((g) => `${g.planet} ${g.sign}(라그나 ${g.house_lagna ?? '—'}H·달 ${g.house_moon})`).join(' · '), 'slow_signs',
      { rows: start.map(({ planet, sign, house_lagna, house_moon }) => ({ planet, sign, house_lagna, house_moon })) });
  }
  if (Y.gujeong) {
    const g = Y.gujeong;
    add('구성학', `${Y.year} 연반 본명성 ${g.honmei}`, `${g.position === '중앙' ? '중궁(회좌) — 큰 이동 보류 신호' : `${g.position} 자리`} · 그해 중궁 ${g.center}`, 'year_board', g);
  }
  add('수비학', `${Y.year} 개인년 ${Y.numerology.personalYear}`, `개인월 1~12월 ${Y.numerology.months.join(' ')}`, 'personal_year', Y.numerology);
  return rows;
}

/** 종류별 머리줄 — 필드 뜻은 여기 한 번만 적는다(줄마다 되풀이하지 않는다) */
const TYPE_HEAD = {
  eclipse: '서양 일·월식 — hits: 출생 점과 ±3° 안 합·대각, personalHit: 개인 행성·각에 닿음',
  transit_exact: '서양 느린 행성·노드가 출생 점에 만드는 주요 각 — 오브 1° 안 구간마다 한 줄. exact 가 없으면 정확한 각까지 가지 않고 nearest 날 minOrb 까지 다가온 것',
  station: '서양 수성·금성·화성 역행 시작·순행 복귀',
  solar_return: '서양 솔라리턴(거주지 기준 차트)',
  profection: '서양 프로펙션(홀사인) — before 생일 전, from 생일부터',
  solar_arc: '서양 솔라 아크',
  progressed_moon: '서양 진행 달',
  saju_year: '사주 세운 — rel: 원국·대운과의 관계, triads: 세 글자 묶음(완성/부분 · 빠진 missing 이 오는 달 arrives)',
  saju_month: '사주 절기월(1월 소한 ~ 12월 대설) — rel·triads 는 세운 줄과 같은 뜻',
  annual_sihwa: '자미두수 유년 사화 — 놓인 궁의 유년·원국·대한 이름, overlap: 같은 궁의 생년·대한 사화',
  sihwa_overlap: '자미두수 생년·대한 사화가 한 궁에 겹친 곳(유년 사화가 낀 겹침은 위 overlap 에 있다)',
  annual_sanbang: '자미두수 유년 명궁 삼방사정',
  annual_palaces: '자미두수 유년 12궁 — 원국·대한 궁 이름, 주성, 그 궁의 모든 층 사화',
  dasha_lords: '베딕 다샤 행성의 하우스(D1 라그나 기준) — "n H 주인·앉은 하우스"',
  dasha_now: '베딕 1월 1일 다샤',
  dasha_change: '베딕 그해의 AD·PD 시작·끝(행성의 하우스는 dasha_lords)',
  ingress: '베딕 목성·토성·라후 별자리 진입',
  slow_signs: '베딕 1월 1일 목성·토성·라후 자리',
  year_board: '구성 연반 본명성 자리(중앙 = 중궁)',
  personal_year: '수비 개인년·개인월',
};

/**
 * 문맥에 싣는 글. 종류별 머리줄 아래 줄마다 [TM번호] + JSON 한 줄.
 * @param {object} Y yearlyTiming 결과
 * @param {{id:string, type:string, json:object}[]} entries yearlyRecords 에 번호를 붙인 것(순서 같음)
 */
export function formatYearly(Y, entries) {
  const out = [
    `## 신년 시기 계산 — ${Y.year}년 (구조화 데이터)`,
    '- 한 줄이 계산값 하나다(JSON). 날짜·시각은 한국 시각. 줄 앞 [TM번호]는 계산값의 이름표다(신년운세 답에는 근거표를 쓰지 않으므로 번호를 옮기지 않는다).',
    '- house_placidus = 출생 차트 플라시두스 하우스, house_whole = 홀사인 하우스.',
    ...(Y.unavailable.length ? [`- 미계산: ${Y.unavailable.join(' / ')}`] : []),
  ];
  let type = null;
  for (const e of entries) {
    if (e.type !== type) { type = e.type; out.push(`### ${type} — ${TYPE_HEAD[type] ?? ''}`); }
    out.push(`[${e.id}] ${JSON.stringify(e.json, compact)}`);
  }
  return out.join('\n');
}

/** 빈 값·거짓·빈 배열은 싣지 않는다 — 질문마다 정가로 나가는 자리다 */
function compact(_key, v) {
  if (v === null || v === undefined || v === false) return undefined;
  if (Array.isArray(v) && v.length === 0) return undefined;
  return v;
}
