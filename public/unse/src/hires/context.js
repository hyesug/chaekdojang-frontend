/**
 * context.js — 고해상도 계산을 구조화해 모델에게 넘긴다
 *
 * 두 가지를 만든다.
 *   json — 구조화된 계산 결과 한 덩이. 화면·테스트·디버깅이 이걸 본다
 *   text — 위를 프롬프트에 실을 수 있게 접은 글
 *
 * **계산과 추론을 글에서도 갈라 놓는다.** '계산 사실' 구획에 들어간 값은
 * 천문·역법 계산에서 그대로 나온 것이고, '사건 추론' 구획은 그 값을 현실
 * 사건으로 옮긴 해석이다. 모델이 둘을 섞지 않도록 구획 제목에 못박는다.
 */

import { elementDistribution, ELEMENTS, STEMS, BRANCHES } from '../core/ganzhi.js';
import { buildGrid } from './grid.js';
import { inferEvents, chainOf } from './events.js';
import * as LOC from './location.js';
import * as WS from './western.js';
import * as WE from './westernExt.js';
import { ASPECT_LEGEND, aspectNote } from '../systems/astrology.js';
import * as VD from './vedic.js';
import * as VE from './vedicExt.js';
import * as ZW from './ziwei.js';
import * as ZE from './ziweiExt.js';
import * as CL from './classical.js';
import * as W from './wealth.js';
import * as BD from './body.js';
import * as IN from './interpret.js';
import * as BR from './baserate.js';
import { profileFor, profileKindOf, formatProfile, tierOf, describeTier } from './profile.js';
import { verdictOf, formatVerdicts, windowEnded, bestLiveWindow } from './verdict.js';

/** 신뢰도 표기 — 답변에서 이 등급을 그대로 쓰게 한다 */
export const CONFIDENCE_LEGEND =
  'A=계산 사실(천문·역법 계산에서 그대로 나온 값) · ' +
  'B=강한 교차 신호(핵심 체계 3개 이상이 같은 주제) · ' +
  'C=중간 교차 신호(핵심 2개) · ' +
  'D=약한 해석(한 체계만 지지하거나 상충) · ' +
  'E=초구체화 추정(지역·조직 규모처럼 상징을 현실로 옮긴 것)';

/**
 * 이 값은 **순위이지 탐지기가 아니다.**
 *
 * 점유율은 "이 사람의 이 기간 안에서 몇 번째"라는 상대값이라, "여기서 실제로
 * 일이 벌어졌다"는 절대 기준이 없다. 그런데 순위를 주면 읽는 쪽은 반드시
 * 봉우리를 세고, 세면 개수가 된다. 실제로 그렇게 물어 봤다가 3년 창에
 * 이직 봉우리가 열 개 나왔다.
 *
 * 아래 숫자는 서로 다른 명반 다섯에서 19년(228달)씩 실제로 잰 값이다.
 * 사람 탓이 아니라 계산식의 모양 때문이다 — '전환' 신호가 이직 쪽 네 후보에
 * 더해지고 '현 직장 유지' 하나에서만 빠지는데, 합·충·사화·트랜싯은 조용한
 * 달에도 0이 아니라서 "아무 일 없음"이 구조적으로 진다.
 */
const NOT_A_DETECTOR = [
  '※ **이것은 순위이지 탐지기가 아니다.** 점유율은 이 사람의 이 기간 안에서의 상대값이고, ' +
  '"여기서 실제로 일이 벌어졌다"를 가리는 절대 기준이 아니다.',
  '  실측(서로 다른 명반 다섯, 각 228달): 37달마다 이직 봉우리가 7.8~8.8개씩 나온다. ' +
  "3년에 여덟 번 옮기는 사람은 없다. '현 직장 유지'가 이직 쪽을 이기는 달은 228달 중 0~14달(0~6%)뿐이다.",
  '  그러니 **1위는 "다른 달보다 그 사건에 가깝다"는 뜻이지 "그 일이 일어났다"는 뜻이 아니다.** ' +
  '봉우리를 세어 사건의 횟수를 말하지 말 것.',
];

/**
 * 두 길 중 하나를 고르는 질문 — 사건 후보 순위로 판정하지 않게 막는다.
 *
 * "2027년에 회사를 지키는 게 낫냐"에 '직무·역할 변경'(같은 회사인지 새 회사인지 가리지
 * 않는 후보)을 근거로 "네, 지키는 쪽"이라 답했다(2026-10-19 사용자 지적). 이사·주거·결혼·
 * 자녀·학업 후보에는 '그대로 두는 쪽'이 아예 없어 같은 일이 어느 분야에서나 생긴다.
 * 다만 회피도 답이 아니다 — 흐름을 근거로 어느 쪽이 더 맞는지는 조건과 함께 분명히 말하게 한다.
 */
function choiceLines(j, plan) {
  const STAY = { 직업: '현 직장 유지' };
  const out = ['### ⚠ 이 질문은 **두 길 중 하나를 고르는** 질문이다 — 아래 사건 후보 순위는 판정 근거가 아니다'];
  out.push("- 사건 후보는 '무언가 일어나는 쪽'을 줄 세운 것이다. 이사·주거·결혼·자녀·학업에는 '그대로 두는 쪽' 후보가 아예 없고, " +
    "직업 후보는 이제 명반 평균 대비로 매기지만(사건 추론의 결 정규화), 1위는 여전히 '그 쪽 결이 보통보다 짙다'는 뜻이지 그렇게 하는 게 낫다는 판정이 아니다.");
  for (const c of j.candidateEvents ?? []) {
    const top = c.scenarios?.main?.name;
    if (STAY[c.domain] && top === STAY[c.domain]) {
      out.push(`- [${c.domain}] 이번 계산은 '${top}'가 1위다(명반 평균 대비). 그대로 두는 쪽 결이 보통보다 짙다는 뜻이다.`);
    } else if (top) {
      out.push(`- [${c.domain}] 1위 '${top}'는 "그 일이 일어나기 쉬운 결"일 뿐, 하는 게 낫다는 판정이 아니다.`);
    }
  }
  if (plan.asksStayOrGo) {
    out.push("- 직업: '직무·역할 변경'·'승진·보상 조정'·'조직 개편에 따른 이동'은 **지금 회사 안인지 새 회사인지를 가리지 않는다.** " +
      '이 후보가 주 시나리오여도 "회사에 남는다"는 근거가 아니다.');
  }
  if ((plan.domains ?? []).includes('직업')) {
    out.push(...CAREER_CHOICE);
  } else {
    out.push('**답하는 법:** 첫 문장에서 사건 후보만으로 "○○하는 게 낫다"고 판정하지 말 것. 그렇다고 "운세로는 알 수 없다"로 피하지도 말 것. ' +
      '그 시기에 무엇이 강해지고 무엇이 약해지는지(질문 분야 핵심 궁의 사화, 사주 세운의 십성·합충, MC·해당 하우스 같은 계산값)를 근거로 ' +
      '"지금 흐름은 ○○ 쪽과 더 맞는다 — 다만 ~이면 반대쪽"처럼 기울기와 갈림 조건을 함께 분명히 말한다.');
  }
  out.push('');
  return out;
}

/**
 * 진로를 고르는 질문(이직·잔류·퇴사)의 답하는 법 — 사용자가 정한 진로·이직 의사결정 해석 규칙(route.ts SYSTEM)을 이 질문에 맞춰 다시 짚는다.
 *
 * 관록궁 화권·관성 세운 같은 기회 신호를 "그러니 남는다/옮긴다"로 바로 읽거나, 다음 해가 더 좋다며
 * 지금 기회를 미루라고 답하는 일을 막는다. 최종 선택은 명반 밖의 네 기준에 따른 조건부로만 말한다.
 */
const CAREER_CHOICE = [
  '- 직업: 직업을 보는 자리의 기회·주도권 표시, 책임과 조직의 기운, 10하우스·중천의 좋은 각은 **직업적 기회**다. ' +
    '별도 근거 없이 "지금 회사에 남는다" 또는 "밖으로 옮긴다" 한쪽으로 확정하지 말 것.',
  '- 직업: 정면으로 부딪침·서로 벼름·10년 운 전환 같은 변화 신호는 변화 **가능성**이다. ' +
    '내부 이동(지금 조직 안 자리·부서) / 외부 이직(다른 곳으로) / 업무 변화(같은 자리, 다른 일)를 나눠 적고, 가를 근거가 없으면 셋 다 열려 있다고 말할 것.',
  '- 직업: 다른 해가 더 좋다는 이유만으로 지금 확인할 수 있는 기회(실제 제안·면접·승진 자리)를 포기하거나 미루라고 결론 내지 말 것. 여러 해의 기회는 서로 배타적이지 않다.',
  '**답하는 법:** 첫 문장은 판정이 아니라 그 시기 명반상 **기회와 위험**(위 계산값으로). 그다음 최종 선택은 ' +
    '연봉·조직 안정성·업무 적합성·성장 가능성에 따라 "~이면 남는 쪽, ~이면 옮기는 쪽"으로 조건부로 제시한다. "운세로는 알 수 없다"로 피하지도 말 것.',
];

const p2 = (n) => String(n).padStart(2, '0');

/**
 * 고해상도 묶음 하나를 만든다.
 *
 * @param {object} r    readFortune 결과
 * @param {object} f    readForecast 결과 (없어도 된다)
 * @param {object} plan router.routeQuestion 또는 defaultPlan 결과
 */
export function buildHiRes(r, f = null, plan) {
  const { input, chart } = r;
  const domains = plan.domains ?? ['직업'];
  // 지금 — 한국 시각을 그대로 담는다(verdict.js msOf 와 같은 꼴). 계산 기간이 올해 초부터라 앞쪽 구간은 이미 지나 있다 —
  // 이미 끝난 구간은 단언 등급·사건 선후·가장 센 구간·번호표에서 빼고, 구간 목록에는 '이미 지남'으로 표시한다(2026-11-27 검토)
  const nowKst = input.nowJD != null ? (input.nowJD - 2440587.5) * 86400000 + 9 * 3600000 : null;

  const grid = buildGrid(input, chart, {
    fromYear: plan.fromYear, years: plan.years,
    domain: domains[0], forecast: f,
  });

  const inferences = domains.map((d) =>
    inferEvents(
      // 분야마다 자미 궁·서양 하우스 선택이 달라야 한다. 첫 분야 외에는
      // 격자를 다시 만들지 않고 같은 격자에서 그 분야 기준으로 다시 센다.
      d === domains[0] ? grid : buildGrid(input, chart, {
        fromYear: plan.fromYear, years: plan.years, domain: d, forecast: f,
      }),
      d,
      // 질문이 사건을 집어냈고 그 사건이 이 분야의 것이면 그것에 맞춘다.
      // 맞추지 않으면 정반대 사건을 골라 답이 뒤집힌다 (실측: 7위 vs 177위)
      (plan.event && plan.eventDomain === d) ? { event: plan.event } : {}
    )
  );

  const chain = chainOf(inferences.map((i) => ({ ...i, windows: i.windows.filter((w) => !windowEnded(w, i.rows, nowKst)) })));
  const location = plan.needsPlace ? buildLocation(r, plan) : null;
  const natal = safe(() => WS.natalPack(input));

  // 기저율 — 명반을 보기 전에 이미 알고 있는 것.
  //
  // 순위만 실으면 "상위 5%인 달"이 무슨 뜻인지 가늠할 자가 없다. 그 나이에
  // 그 사건이 한 해 5% 확률이면 한 달은 0.4% 다. 순위와 나란히 읽어야
  // 뜻이 선다. 점수에는 섞지 않는다 — 통계와 점술을 한 숫자로 만들면
  // 무엇이 무엇인지 가릴 수 없게 된다.
  const baseRates = domains
    .map((d) => ({ domain: d, rate: BR.baseRateFor(d, { age: input.age, gender: input.gender }) }))
    .filter((x) => !x.rate.unknown || domains[0] === x.domain);

  // 건강을 물을 때만 부위를 본다. 다른 질문에 실으면 문맥만 길어진다
  const body = domains.includes('건강') && natal
    ? safe(() => BD.bodyRead(natal, elementDistribution(chart.pillars).pct,
        grid.months.flatMap((m) => m.western?.transits ?? [])))
    : null;

  // ── 속성별 담당 체계 읽기 ──
  //
  // 융합하지 않는다. 속성마다 성적이 제일 나은 체계 하나에 맡기고,
  // 그 체계가 침묵하면 같이 침묵한다. 융합을 세 번 만들어 세 번 다
  // 무너진 뒤에 얻은 구조다 (interpret.js 의 AXIS_OWNER 주석 참조).
  const interpreted = safe(() => {
    const st = input.timeKnown ? ZW.stackAt(input, grid.fromYear, null) : null;
    const reads = [...IN.readAll(input, chart, st), ...IN.auxReads(r.results ?? r.systems ?? [])];
    return { reads, best: IN.bestRead(reads) };
  });

  // ── 분야별 프로파일 — "누구와·어떤 모양으로" ──
  // 층(원국·대한·유년·유월)을 한 번만 세워 여러 프로파일이 나눠 쓴다
  const stack = safe(() => input.timeKnown
    ? ZW.stackAt(input, grid.fromYear, null) : null);
  const kinds = new Set();
  const profiles = domains
    .filter((d) => { const k = profileKindOf(d); if (!k || kinds.has(k)) return false; kinds.add(k); return true; })
    .map((d) => safe(() => profileFor(input, d, stack)))
    .filter(Boolean);

  // ── 연 단위 타이밍 기법 — 솔라 아크와 프로펙션 ──
  const solarArc = natal ? safe(() => WE.solarArcYears(input, natal, grid.fromYear, grid.toYear)) ?? [] : [];
  const profections = natal ? safe(() => WE.profectionYears(input, natal, input.year, grid.fromYear, grid.toYear)) ?? [] : [];

  // ── 재물 — 돈이 어디서 들어오는가 ──
  // 재물 질문일 때만 돌린다. 고전 로트와 릴로케이션까지 도는 무거운 계산이다.
  const classical = plan.needsWealth ? safe(() => CL.classicalChart(input)) : null;
  const wealth = plan.needsWealth ? safe(() => W.wealthPaths(input, chart, stack)) : null;
  const windfall = (plan.needsWealth && plan.needsWindfall)
    ? safe(() => W.windfall(input, chart, stack, {
        fromYear: grid.fromYear, years: Math.max(12, plan.years), natal }))
    : null;
  const lifetime = (plan.needsWealth && (plan.needsLifetime || plan.needsWindfall))
    ? safe(() => W.lifetimeWealth(input, chart, { dashaTree: grid.dashaTree }))
    : null;

  // ── 단언 등급 ──
  // 여기서 중요한 것은 "여러 기법이 있다"가 아니라 **같은 시기를 함께 짚는가**다.
  // 기법이 있기만 하면 세 해쯤 보는 동안 거의 언제나 뭔가 하나는 걸리므로,
  // 그렇게 세면 모든 질문이 Tier S 가 된다. 실제로 그렇게 나왔다.
  // 그래서 가장 강한 구간 **그 해**를 함께 짚는 기법만 센다.
  const tiers = inferences.map((inf) => {
    // 시간 순서로 첫 구간을 집으면 앞쪽 달이 구조적으로 유리해진다.
    // 점수가 가장 높은 달이 든 구간을 쓴다 — 단 이미 끝난 구간은 빼고(지난 봉우리로 지금의 세기를 매기지 않는다)
    const top = nowKst != null ? bestLiveWindow(inf, nowKst) : (inf.bestWindow ?? null);
    if (!top) {
      return { domain: inf.domain, ...tierOf([], []), techs: [], window: null };
    }
    const y = top.peak.year;
    const techs = [];

    // 베딕 — 그 해에 안타르·프라탼타르다샤가 바뀌는가
    const changes = safe(() => VD.dashaChanges(grid.dashaTree, y, y)) ?? [];
    if (changes.length) techs.push('다샤전환');

    // 솔라 아크 — 그 해에 맺히는 각이 있는가
    if (solarArc.some((h) => h.year === y)) techs.push('솔라아크');

    // 프로펙션 — 그 해의 무대가 이 분야의 자리인가
    const prof = profections.find((p) => p.year === y);
    if (prof && (WE.DOMAIN_HOUSES[inf.domain] ?? []).includes(prof.house)) techs.push('프로펙션');

    // 자미 — 그 해 유년에서 분야 궁이 되풀이 켜지는가
    const zw = safe(() => {
      const st2 = input.timeKnown ? ZW.stackAt(input, y) : null;
      if (!st2) return false;
      const rows = ZE.domainPalaces(input, inf.domain, st2.layers);
      return rows.some((p) => p.repeated.length > 0 || p.rows.some((x) => x.sihwa.length >= 2));
    });
    if (zw) techs.push('유년사화');

    // 구간 전체가 아니라 **정점 달**에서 실제로 말한 체계만 센다
    const core = top.peak.systems ?? top.systems;
    const t = tierOf(core, techs);
    // 핵심 체계가 정면으로 갈리면 단언까지 올리지 않는다
    if (inf.conflicts.length && t.tier === 'S') {
      return { domain: inf.domain, ...tierOf(core, techs.slice(0, 1)), techs,
        window: top.label, cappedBy: '상충 신호가 있어 한 단계 내렸다' };
    }
    return { domain: inf.domain, ...t, techs, window: top.label };
  });

  // 판정 지표 — 신호 강도·후보 구분도·시기 정밀도·체계 일치를 분야마다 코드가 정한다(verdict.js)
  const verdicts = inferences.map((inf) => verdictOf(inf, tiers.find((t) => t.domain === inf.domain), undefined, undefined, plan.asked ?? null, nowKst));

  const json = {
    questionType: plan.primary ?? 'general',
    matchedQuestion: plan.matched,
    period: `${grid.fromYear}-${grid.toYear}`,
    bazi: baziJson(grid, chart),
    ziwei: ziweiJson(grid, input),
    western: westernJson(grid, input),
    vedic: vedicJson(grid, input, plan),
    location,
    crossValidation: {
      legend: CONFIDENCE_LEGEND,
      byDomain: inferences.map((i) => ({
        domain: i.domain, confidence: i.confidence, systems: i.activeSystems,
        conflicts: i.conflicts,
      })),
    },
    tiers,
    verdicts,
    profiles,
    yearTiming: { solarArc, profections },
    classical: classical && !classical.unavailable ? {
      sect: classical.sect,
      dignities: Object.fromEntries(Object.entries(classical.dignities)
        .map(([k, v]) => [k, CL.stateLine(v)])),
      lots: Object.fromEntries(Object.entries(classical.lots).map(([k, v]) => [k, CL.lotLine(v)])),
      moneyHouses: Object.fromEntries(Object.entries(classical.moneyHouses)
        .map(([k, v]) => [k, CL.houseLine(v)])),
      substanceNote: classical.substanceNote,
    } : (classical?.unavailable ? { unavailable: classical.unavailable } : null),
    wealth, windfall, lifetime,
    // 속성마다 담당 체계 하나가 읽은 것. 섞지 않았다
    interpreted: interpreted && {
      best: interpreted.best,
      // 담당으로 이미 실린 넷은 빼고, 나머지 열한 체계가 한 말만 참고로 남긴다
      reads: interpreted.reads
        .filter((x) => !x.unavailable && x.직업
          && !(interpreted.best?.직업?.owners ?? IN.axisPolicy().직업.owners).includes(x.system))
        .map((x) => ({ system: x.system, 직업: x.직업 })),
    },
    // 통계청 공표값. 명반 점수와 섞이지 않은 채 나란히 실린다
    baseRates: baseRates.map((x) => ({ domain: x.domain, ...x.rate })),
    who: { age: input.age, gender: input.gender },
    body: body && !body.unavailable
      ? { west: body.west.slice(0, 6), saju: body.saju, agree: body.agree,
          spread: body.spread, flat: body.flat, school: body.school }
      : (body?.unavailable ? { unavailable: body.unavailable } : null),
    // 자미 — 질문 분야의 궁을 층마다 삼방사정·길성·살성까지 펴 본다
    ziweiPalaces: stack ? domains.map((d) => ({
      domain: d,
      palaces: safe(() => ZE.domainPalaces(input, d, stack.layers)) ?? [],
    })).filter((x) => x.palaces.length) : [],
    askedEvent: plan.event ?? null,
    // past — 이미 끝난 구간(계산 기간이 올해 초부터라 앞쪽 구간은 지나 있다). 목록에는 남기되 표시하고, 번호표·가장 센 구간에서는 뺀다
    timingWindows: inferences.flatMap((i) =>
      i.windows.map((w) => ({ domain: i.domain, label: w.label, band: w.band,
        peak: w.peak.label, systems: w.systems, phases: w.phases,
        rankedBy: i.rankedBy, past: windowEnded(w, i.rows, nowKst) }))),
    // 사건마다 따로 세운 달. 구간만 보면 정반대 사건이 섞인다
    perEvent: inferences.map((i) => ({ domain: i.domain, focusEvent: i.focusEvent,
      rankedBy: i.rankedBy, events: i.perEvent })),
    candidateEvents: inferences.map((i) => ({
      domain: i.domain,
      flatEvents: i.flatEvents,
      candidates: i.candidates.slice(0, 5),
      attributes: i.attributes,
      scenarios: i.scenarios,
    })),
    chain,
  };

  return { json, grid, inferences, chain, location, profiles, tiers, stack,
           classical, wealth, windfall, lifetime,
           text: formatHiRes(json, plan) };
}

/** 한 군데가 터져도 나머지는 나가야 한다 */
function safe(fn) {
  try { return fn(); } catch { return null; }
}

// ─────────────────────────────────────────────────────────────
// 구조화 — LEVEL 1 계산값
// ─────────────────────────────────────────────────────────────

function baziJson(grid, chart) {
  const d = grid.daeun;
  return {
    natal: {
      pillars: ['year', 'month', 'day', 'hour']
        .map((k) => chart.pillars[k]?.hanja).filter(Boolean).join(' '),
      dayStem: STEMS[chart.dayStem],
      elements: elementDistribution(chart.pillars).pct,
    },
    decadeLuck: d.current ? {
      gz: d.current.hanja, god: d.current.god,
      fromAge: d.current.fromAge, toAge: d.current.toAge,
      yearsToTurn: d.toTurn,
      next: d.next ? d.next.hanja : null,
    } : null,
    annual: grid.years.map((y) => ({
      year: y.year, gz: y.bazi.gz.hanja, god: y.bazi.god,
      hits: y.bazi.hits, combos: y.bazi.combos,
      daeunTurn: y.bazi.daeunTurn,
      sexagenaryReturn: y.bazi.sexagenaryReturn,
      zodiacReturn: y.bazi.zodiacReturn,
    })),
    monthly: grid.months.map((m) => ({
      year: m.year, label: m.label, from: m.from, gz: m.bazi.gz.hanja, god: m.bazi.god,
      hits: m.bazi.hits.map((h) => `${h.with}${h.kind}`),
      combos: m.bazi.combos.map((c) => c.kind),
      elementShift: m.bazi.elementShift,
      activated: m.bazi.activated,
    })),
  };
}

function ziweiJson(grid, input) {
  if (!input.timeKnown) return { unavailable: '출생 시각을 몰라 판을 세우지 못함' };
  const b = grid.board;
  return {
    natal: {
      myeong: BRANCHES[b.myeong], stars: b.mainStars, guk: b.guk.name,
      sihwa: ZW.sihwaOn(b.board, b.yearStem).map((s) => `${s.star}${s.kind}@${s.branchName ?? '없음'}`),
      helpers: Object.fromEntries(Object.entries(b.helpers).map(([k, v]) => [k, BRANCHES[v]])),
    },
    decade: grid.years.map((y) => y.ziwei.decade && {
      year: y.year, n: y.ziwei.decade.n,
      myeong: BRANCHES[y.ziwei.decade.branch],
      natalPalace: y.ziwei.decade.palaceOfNatal,
      span: `${y.ziwei.decade.fromYear}~${y.ziwei.decade.toYear}`,
      stars: y.ziwei.decade.stars,
      sihwa: y.ziwei.decade.sihwa.map((s) => `${s.star}${s.kind}@${s.branchName ?? '없음'}`),
    }).filter(Boolean)[0] ?? null,
    annual: grid.years.map((y) => ({
      year: y.year, myeong: BRANCHES[y.ziwei.annual.branch],
      natalPalace: y.ziwei.annual.palaceOfNatal,
      sihwa: y.ziwei.annual.sihwa.map((s) => `${s.star}${s.kind}@${s.branchName ?? '없음'}`),
      overlap: y.ziwei.overlap.rows.map((x) => ({
        palace: x.palace, repeated: x.repeated, sihwa: x.hits.flatMap((h) => h.sihwa),
      })),
    })),
    monthly: grid.months.map((m) => m.ziwei.month && {
      year: m.year, label: m.label, lunarMonth: m.ziwei.lunarMonth,
      myeong: BRANCHES[m.ziwei.month.branch],
      natalPalace: m.ziwei.month.palaceOfNatal,
      stars: m.ziwei.month.stars,
      sihwa: m.ziwei.month.sihwa.map((s) => `${s.star}${s.kind}@${s.branchName ?? '없음'}`),
    }).filter(Boolean),
  };
}

function westernJson(grid, input) {
  return {
    natal: {
      asc: input.timeKnown ? Math.round(grid.natal.asc * 10) / 10 : null,
      mc: input.timeKnown ? Math.round(grid.natal.mc * 10) / 10 : null,
      ruler: grid.natal.ruler,
      houseSystem: grid.natal.houses.system,
    },
    transits: grid.months.map((m) => ({
      year: m.year, label: m.label,
      hits: (m.western.transits?.hits ?? []).slice(0, 4).map((h) =>
        `${h.planet}${h.retro ? '℞' : ''}-${h.target} ${h.aspect} ${h.orb}°${h.applying ? '↗' : '↘'}`),
      inHouse: m.western.transits?.inHouse ?? {},
    })),
    // 진행 달이 자리를 옮기는 때 — 사건의 문턱으로 가장 많이 쓰인다
    progressedMoonIngress: input.timeKnown
      ? WS.progressedMoonIngress(input, grid.natal, grid.fromYear, grid.toYear)
        .map((x) => `${x.y}.${p2(x.m)} ${x.kind}→${x.to}`)
      : [],
    progressions: grid.months.filter((_, i) => i % 3 === 0).map((m) => ({
      year: m.year, label: m.label,
      moon: m.western.progressed
        ? `${m.western.progressed.planets.달.sign}${m.western.progressed.planets.달.natalHouse ? ` ${m.western.progressed.planets.달.natalHouse}하우스` : ''}`
        : null,
      sun: m.western.progressed?.planets.태양.sign ?? null,
      asc: m.western.progressed?.asc?.sign ?? null,
      mc: m.western.progressed?.mc?.sign ?? null,
    })),
    solarReturn: grid.years.map((y) => y.western.solarReturn && {
      year: y.year,
      at: `${y.western.solarReturn.at.y}.${y.western.solarReturn.at.m}.${y.western.solarReturn.at.d}`,
      asc: y.western.solarReturn.asc.sign, mc: y.western.solarReturn.mc.sign,
      sunHouse: y.western.solarReturn.sunHouse, moonHouse: y.western.solarReturn.moonHouse,
      ascInNatalHouse: y.western.solarReturn.ascInNatalHouse,
      mcInNatalHouse: y.western.solarReturn.mcInNatalHouse,
    }).filter(Boolean),
  };
}

/** 베딕 분야 묶음을 한 줄씩 편다 */
function formatPack(kind, d) {
  const h = (x, label) => x ? `${label} ${x.sign}(${x.quality}) 주 ${x.lord}→${x.lordIn}H` +
    `${x.lordDignity && x.lordDignity !== '보통' ? `·${x.lordDignity}` : ''}` +
    `${x.lordCombust ? '·조합' : ''}${x.occupants?.length ? ` 내 ${x.occupants.join('·')}` : ''}` +
    `${x.aspects?.length ? ` 조견 ${x.aspects.join('·')}` : ''}` : null;
  const L = [];
  if (kind === '결혼') {
    L.push(h(d.d1_7, 'D1 7궁'), h(d.d9_7, 'D9 7궁'));
    L.push(`D9 라그나 ${d.d9Lagna ?? '—'} · 금성 ${d.venus?.signName}${d.venus?.dignity && d.venus.dignity !== '보통' ? `(${d.venus.dignity})` : ''}${d.venus?.combust ? '·조합' : ''} ${d.venus?.house}H · 목성 ${d.jupiter?.signName} ${d.jupiter?.house}H`);
    if (d.darakaraka) L.push(`다라카라카 ${d.darakaraka.planet} — D1 ${d.darakaraka.d1.sign} ${d.darakaraka.d1.house}H / D9 ${d.darakaraka.d9?.sign ?? '—'} ${d.darakaraka.d9?.house ?? '—'}H`);
    if (d.upapada) L.push(`우파파다(UL) ${d.upapada.signName} — 라그나에서 ${d.upapada.fromLagna}번째${d.upapada.occupants.length ? ` (${d.upapada.occupants.join('·')})` : ''} / UL2 ${d.upapada2?.signName ?? '—'}${d.upapada2?.occupants?.length ? ` (${d.upapada2.occupants.join('·')})` : ' 비어 있음'}`);
    L.push(`결혼을 여는 행성(다샤에서 이것이 오면 무대에 오른다): ${d.activators.join('·')}`);
  }
  if (kind === '자녀') {
    L.push(h(d.d1_5, 'D1 5궁'), h(d.d7_5, 'D7 5궁'));
    L.push(`D7 라그나 ${d.d7Lagna ?? '—'} · 목성 ${d.jupiter?.signName}${d.jupiter?.dignity && d.jupiter.dignity !== '보통' ? `(${d.jupiter.dignity})` : ''} ${d.jupiter?.house}H / D7 목성 ${d.jupiterInD7?.signName ?? '—'} ${d.jupiterInD7?.house ?? '—'}H`);
    if (d.maleficsOn5.length) L.push(`5하우스 흉성 ${d.maleficsOn5.join('·')}`);
    L.push(`자녀 자리를 여는 행성: ${d.activators.join('·')}`);
  }
  if (kind === '재물') {
    L.push(h(d.d1_2, 'D1 2궁'), h(d.d1_11, 'D1 11궁'), h(d.d1_10, 'D1 10궁'), h(d.d1_6, 'D1 6궁'));
    L.push(`D10 라그나 ${d.d10Lagna ?? '—'}`, h(d.d10_10, 'D10 10궁'), h(d.d10_7, 'D10 7궁(거래처)'), h(d.d10_6, 'D10 6궁(고용)'));
    if (d.hora) L.push(`D2 호라 — 태양 쪽 ${d.hora.sunHora}개 / 달 쪽 ${d.hora.moonHora}개 (태양 쪽=스스로 버는 결, 달 쪽=받아 버는 결)`);
    if (d.arudha) L.push(`아루다 AL ${d.arudha.AL?.signName ?? '—'} · A2(보이는 재물) ${d.arudha.A2?.signName ?? '—'} · A10(보이는 직업) ${d.arudha.A10?.signName ?? '—'}`);
    if (d.dhanaYogas.length) L.push(`다나 요가 ${d.dhanaYogas.length}개 — ${d.dhanaYogas.map((y) => y.note).join(' / ')}`);
    if (d.rajaYogas.length) L.push(`라자 요가 ${d.rajaYogas.length}개 — ${d.rajaYogas.map((y) => y.note).join(' / ')}`);
    L.push(`재물 자리를 여는 행성: ${d.activators.join('·')}`);
  }
  if (kind === '주거') {
    L.push(h(d.d1_4, 'D1 4궁'), h(d.d4_4, 'D4 4궁'));
    L.push(`D4 라그나 ${d.d4Lagna ?? '—'} · 화성 ${d.mars?.signName} ${d.mars?.house}H · 달 ${d.moon?.signName} ${d.moon?.house}H`);
    L.push(h(d.d1_3, 'D1 3궁'), h(d.d1_9, 'D1 9궁'), h(d.d1_12, 'D1 12궁'));
    L.push(`주거 자리를 여는 행성: ${d.activators.join('·')}`);
  }
  return L.filter(Boolean);
}

/**
 * 질문이 콕 집은 분할도 — "D9", "나밤샤"처럼 물으면 분야와 상관없이 싣는다.
 * 예전에는 직업 질문에 D1·D10만 실어, "D1·D9·D10으로 각각 봐 달라"고 해도 D9가 빠졌다(외부 검증 3번).
 */
const VARGA_NAMES = { D2: /호라/, D4: /차투르탐샤/, D7: /삽탐샤/, D9: /나밤샤|나밤사/, D10: /다샴샤|다삼샤/ };
export function askedVargas(question = '') {
  const q = String(question);
  const out = new Set();
  for (const m of q.matchAll(/D\s?(1|2|4|7|9|10)(?!\d)/gi)) out.add(`D${m[1]}`);
  for (const [code, re] of Object.entries(VARGA_NAMES)) if (re.test(q)) out.add(code);
  return [...out];
}

function vedicJson(grid, input, plan) {
  const codes = [...new Set([...(plan.pipeline?.vedic ?? []), ...askedVargas(plan.question)].filter((x) => /^D\d+$/.test(x)))];
  const vargas = {};
  for (const c of ['D1', ...codes]) {
    const v = VD.vargaChart(input, c);
    if (v) {
      vargas[c] = {
        lagna: v.lagnaSign,
        placements: Object.fromEntries(Object.entries(v.placements)
          .map(([k, x]) => [k, `${x.sign}${x.house ? ` ${x.house}H` : ''}${x.retro ? '℞' : ''}`])),
      };
    }
  }
  const first = grid.months[0]?.vedic;
  // 프라탼타르다샤는 한 해에 스물 몇 개씩 바뀐다. 전부 실으면 정작 큰 전환인
  // 안타르다샤가 묻히므로, 안타르다샤는 다 싣고 그 아래는 여덟 개까지만 싣는다.
  const all = VD.dashaChanges(grid.dashaTree, grid.fromYear, grid.toYear);
  const ad = all.filter((c) => c.level === 'AD');
  const pd = all.filter((c) => c.level === 'PD').slice(0, 8);
  // 분야 전용 묶음 — 7궁·5궁·2/11궁·4궁을 궁주까지 펴서 본다
  const packs = {};
  for (const d of plan.domains ?? []) {
    const p = VE.packFor(input, d);
    if (p?.data) packs[p.kind] = p.data;
  }
  const karakas = (() => { try { return VE.charaKarakas(input); } catch { return null; } })();

  return {
    dasha: {
      nakshatra: grid.dashaTree.nakName, lord: grid.dashaTree.nakLord,
      now: first ? VD.formatDasha(first.dasha) : null,
      changes: [...ad, ...pd]
        .sort((a, b) => (a.from.y - b.from.y) || (a.from.m - b.from.m))
        .map((c) => `${c.level} ${c.lord} ${c.from.y}.${p2(c.from.m)}`),
    },
    karakas: karakas && {
      atmakaraka: karakas.atmakaraka?.planet ?? null,
      darakaraka: karakas.darakaraka?.planet ?? null,
      order: karakas.list.map((x) => `${x.role ?? '-'}:${x.planet}`).join(' '),
    },
    packs,
    transits: grid.months.filter((_, i) => i % 3 === 0).map((m) => ({
      year: m.year, label: m.label,
      rows: (m.vedic.gochara?.rows ?? []).map((x) => `${x.planet} ${x.sign}(달에서 ${x.fromMoon})`),
      sadeSati: m.vedic.gochara?.sadeSati ?? false,
    })),
    vargas,
  };
}

/** 지역 — 계산 세 가지 + 지도 매핑 */
export function buildLocation(r, plan) {
  const { input, chart } = r;
  const dist = elementDistribution(chart.pillars);
  const ls = LOC.localSpace(input.jdUT, input.home.lat, input.home.lon);
  const acg = LOC.astrocartography(input.jdUT);
  const near = LOC.linesNear(acg, input.home.lat, input.home.lon, 500);

  const signals = LOC.directionSignals({
    weakElementIndex: dist.weakest,
    localSpaceRows: ls,
    moveBearing: input.place.name === input.home.name
      ? null : LOC.bearing(input.place, input.home),
  });

  // 반복되는 방향이 있으면 그쪽으로 후보를 찾는다. 없으면 만들지 않는다
  const repeated = signals.repeated[0] ?? null;
  const pickDeg = repeated
    ? signals.signals.find((s) => LOC.dir8(s.deg) === repeated.dir)?.deg ?? null
    : null;

  const candidates = pickDeg == null ? [] : LOC.candidatesToward(input.home, pickDeg, { maxKm: 300 });

  const cities = (plan.cities ?? []).map((c) => LOC.relocation(input, c)).filter(Boolean);
  // 후보 도시를 대지 않았으면 국내 주요 생활권을 전부 돌려 견준다.
  // 방향만 말하고 끝나면 답이 지도까지 내려가지 못한다.
  const zones = cities.length ? null : safe(() => LOC.compareZones(input));

  return {
    origin: input.home.name,
    weakElement: ELEMENTS[dist.weakest],
    localSpace: ls.map((x) => `${x.planet} ${x.dir8}(${x.azimuth}°)${x.aboveHorizon ? '' : '·지평아래'}`),
    astrocartographyNear: near.map((x) => `${x.planet} ${x.kind}선 ${x.km}km — ${x.meaning}`),
    directionSignals: signals.signals.map((s) => `${s.source}: ${LOC.dir16(s.deg)}(${Math.round(s.deg)}°)`),
    repeatedDirection: repeated,
    candidates: candidates.map((c) => `${c.name} ${c.dir} ${c.km}km`),
    relocation: cities.map((c) => c.unavailable ? `${c.city}: ${c.unavailable}` : {
      city: c.city, asc: c.asc, mc: c.mc,
      byFocus: c.byFocus, lines: c.lines.map((x) => `${x.planet} ${x.kind} ${x.km}km`),
    }),
    zones,
    caveat: '방향은 계산값이고, 도시 이름은 그 방향을 실제 지도에 대본 초구체화 추정이다. 명반이 도시를 직접 가리킨 것이 아니다.',
  };
}

// ─────────────────────────────────────────────────────────────
// 프롬프트용 글
// ─────────────────────────────────────────────────────────────

const cap = (arr, n) => arr.slice(0, n);

export function formatHiRes(j, plan) {
  const out = [];
  // 달 단위 값(월운·유월·달별 트랜싯·진행·고차라)은 **달을 물었을 때만** 싣는다.
  // 달 단위 시기는 검증에서 기준선을 못 넘어 답에 꺼내지 않는데, 질문마다 1.3만 자가 따라가 비용만 들었다.
  const monthly = !!plan?.wantsMonths;
  // 신년운세 — 그해의 세운·월운·유년 사화·다샤·솔라리턴·프로펙션·솔라 아크는 앞의 '신년 시기 계산'(yearly.js)이
  // 번호와 함께 싣는다. 같은 값을 여기서 또 적으면 질문마다 정가로 두 번 나간다 — 겹치는 줄은 뺀다
  const yearly = !!plan?.yearly;
  out.push('## 고해상도 계산 (기간 ' + j.period + ')');
  // **질문 범위 잠금은 맨 앞에 온다.** 뒤에 적으면 이미 다 읽고 난 다음이라
  // 늦는다. 분야 라우팅보다 앞선다는 것도 여기서 못박는다
  if (plan?.scopeLock?.length) {
    out.push('');
    out.push(`### ※ 질문 범위 잠금 — 사용자가 **${plan.scopeLock.join(' · ')}**를 지정했다`);
    out.push('이 체계(와 그 안의 지정된 배치)로만 답한다. 아래에 다른 체계 계산이 함께'
      + ' 실려 있어도 **끌어다 쓰지 않는다.** 분야 라우팅보다 이 지정이 앞선다.');
    out.push('지정한 체계에 답이 없으면 "그 체계로는 여기까지"라고 밝히고 멈춘다 —'
      + ' 다른 체계로 메우지 않는다. 사용자가 "종합해서"라고 할 때만 나머지를 켠다.');
  }
  out.push(`신뢰도 표기 — ${CONFIDENCE_LEGEND}`);
  if (yearly) out.push('그해의 달 단위 값(월운·정확한 각 날짜·역행·식·다샤 전환)은 앞의 「신년 시기 계산」에 날짜로 있다. 이 구획에는 그와 겹치지 않는 값만 싣는다.');
  else if (!monthly) out.push('달 단위 값(월운·유월·달별 트랜싯·고차라)은 이번 질문이 달을 묻지 않아 싣지 않았다. 시기는 해 단위로 답할 것.');
  if (j.matchedQuestion === false) {
    out.push('※ 질문이 특정 분야(직업·재물·연애…)를 묻지 않는다. 분야별 사건 후보는 싣지 않았으니, 질문 자체에 맞는 명반 배치·그날/그달 운으로 답할 것. 이런 내부 사정은 사용자에게 설명하지 말 것.');
  }
  out.push('');
  // 판정 지표는 맨 앞에 — 사건 후보 순위를 읽기 전에 "가를 수 있는가"부터 정해 둔다(단순 답에서도 빠지지 않는 자리)
  if (j.matchedQuestion !== false && j.verdicts?.length) { out.push(formatVerdicts(j.verdicts)); out.push(''); }

  // ── A. 계산 사실 ──
  // 신년운세는 원국(명반 문맥)·대운(번호표)·세운·월운(신년 시기 계산)이 다 다른 자리에 있어 이 구획을 통째로 뺀다
  if (!yearly) {
  out.push('### [A] 계산 사실 — 사주 다층 (원국×대운×세운×월운)');
  out.push(`원국 ${j.bazi.natal.pillars} · 일간 ${j.bazi.natal.dayStem} · 오행 ${ELEMENTS.map((e, i) => e + j.bazi.natal.elements[i]).join(' ')}`);
  if (j.bazi.decadeLuck) {
    out.push(`대운 ${j.bazi.decadeLuck.gz}(${j.bazi.decadeLuck.god}) ${j.bazi.decadeLuck.fromAge}~${j.bazi.decadeLuck.toAge}세 · 전환까지 약 ${j.bazi.decadeLuck.yearsToTurn}년 · 다음 ${j.bazi.decadeLuck.next ?? '없음'}`);
  }
  for (const y of j.bazi.annual) {
    out.push(`${y.year} ${y.gz} ${y.god}` +
      (y.hits.length ? ` [${y.hits.join('·')}]` : '') +
      (y.combos.length ? ` [${y.combos.join('·')}]` : '') +
      (y.daeunTurn ? ' ※대운전환해' : '') +
      // 육십갑자가 한 바퀴 돌아온 해. 한국에서는 이 해에 기념 여행·잔치가
      // 실제로 몰린다 — 명반이 아니라 달력이 만드는 사건이라 따로 적는다
      (y.sexagenaryReturn ? ' ※환갑(세운 간지가 원국 년주로 돌아옴 — 기념 행사·여행이 몰리는 해)' : '') +
      (y.zodiacReturn && !y.sexagenaryReturn ? ' ※본명년(띠해)' : ''));
  }
  if (monthly) out.push('월운 (절기 기준, 시작일~):');
  for (const m of monthly ? j.bazi.monthly : []) {
    const bits = [m.gz, m.god];
    if (m.hits.length) bits.push(m.hits.join('·'));
    if (m.combos.length) bits.push(m.combos.join('·'));
    if (m.activated.length) bits.push('장간 ' + m.activated.slice(0, 3).join(','));
    out.push(`  ${m.label} ${bits.join(' ')}`);
  }
  out.push('');
  }

  // ── 자미 ──
  out.push('### [A] 계산 사실 — 자미두수 층 (원국·대한·유년·유월)');
  if (j.ziwei.unavailable) {
    out.push(j.ziwei.unavailable);
  } else {
    // 신년운세는 원국·대한·유년 머리줄(명궁·사화)을 번호표와 신년 시기 계산이 이미 싣는다 — 분야 궁 줄만 남긴다
    if (!yearly) {
    out.push(`원국 명궁 ${j.ziwei.natal.myeong} ${j.ziwei.natal.stars.join('·') || '공궁'} · ${j.ziwei.natal.guk}`);
    out.push(`생년사화 ${j.ziwei.natal.sihwa.join(' ')}`);
    if (j.ziwei.decade) {
      out.push(`대한 ${j.ziwei.decade.span} 명궁 ${j.ziwei.decade.myeong}(원국 ${j.ziwei.decade.natalPalace}) ${j.ziwei.decade.stars.join('·') || '공궁'}`);
      out.push(`대한사화 ${j.ziwei.decade.sihwa.join(' ')}`);
    }
    for (const y of j.ziwei.annual) {
      out.push(`유년 ${y.year} 명궁 ${y.myeong}(원국 ${y.natalPalace}) · 유년사화 ${y.sihwa.join(' ')}`);
      const rep = y.overlap.filter((x) => x.repeated.length);
      if (rep.length) {
        out.push('  궁 겹침: ' + rep.map((x) =>
          `${x.palace}×${x.repeated.map((r2) => r2.layers).join('/')}(${x.repeated.map((r2) => r2.branchName).join(',')})`).join(' '));
      }
    }
    }
    // 질문 분야의 궁 — 자미두수는 한 궁만 보지 않고 삼방사정을 함께 본다.
    // 명궁·관록궁·재백궁처럼 여러 분야에 드는 궁은 층별 줄이 분야마다 똑같다 — 처음 한 번만 펴고 뒤에서는 가리킨다
    const palaceShownIn = new Map();
    for (const g of j.ziweiPalaces ?? []) {
      out.push(`[${g.domain}] 관련 궁 — 층마다 삼방사정·길성·살성까지`);
      for (const p of g.palaces) {
        if (palaceShownIn.has(p.palace)) { out.push(`  ${p.palace} — 위 [${palaceShownIn.get(p.palace)}]에 실은 줄과 같다`); continue; }
        palaceShownIn.set(p.palace, g.domain);
        out.push(`  ${p.palace} (층 합계 ${p.toneSum}` +
          (p.repeated.length ? ` · 겹침 ${p.repeated.map((x) => `${x.branchName}×${x.layers}`).join(',')}` : '') + ')');
        for (const row of p.rows) out.push(`    ${ZE.formatPalace(row)}`);
      }
      // 이 분야 궁 자체에 떨어진 사화를 한 줄로 모은다. 줄 사이에 묻혀 있으니 답이
      // 명궁 화기 하나만 집고 관록궁 화권은 빠뜨렸다(2026-10-19 사용자 지적)
      // 명궁은 어느 분야에나 들어가니, 그 분야의 핵심 궁(직업=관록궁, 재물=재백궁 …)을 앞에 둔다
      const core = g.palaces.find((p) => p.palace !== '명궁') ?? g.palaces[0];
      const lines = (ps) => ps.flatMap((p) => p.rows.filter((row) => row.sihwa.length)
        .map((row) => `${row.layer} ${row.palace} ${row.branchName}(원국 ${row.natalPalace})에 ${row.sihwa.join('·')}`));
      const coreLines = core ? lines([core]) : [], restLines = lines(g.palaces.filter((p) => p !== core));
      out.push(`  ▶ ${g.domain} 핵심 궁(${core?.palace ?? '—'})에 직접 떨어진 사화: ${coreLines.join(' / ') || '없음 — 삼방사정 쪽 사화로 볼 것'}`);
      if (restLines.length) out.push(`    그 밖의 ${g.domain} 관련 궁: ${restLines.join(' / ')}`);
    }
    // 분야마다 똑같이 붙던 안내는 한 번만
    if (j.ziweiPalaces?.length) out.push('  자미두수를 근거로 쓸 때는 **핵심 궁 사화부터** 쓸 것. 화록·화권·화과·화기를 함께 보고, 한 궁의 화기 하나만 들어 결론 내지 말 것.');
    if (monthly) out.push('유월 (음력 달 기준. 앞의 날짜는 짝지은 절기월의 시작일이다):');
    for (const m of monthly ? cap(j.ziwei.monthly, 72) : []) {
      out.push(`  ${m.label} 음${m.lunarMonth}월 명궁 ${m.myeong}(원국 ${m.natalPalace})` +
        (m.stars.length ? ` ${m.stars.join('·')}` : ' 공궁') +
        (m.sihwa.length ? ` · ${m.sihwa.join(' ')}` : ''));
    }
  }
  out.push('');

  // ── 서양 ──
  // 신년운세는 솔라리턴·진행 달·정확한 각 날짜를 신년 시기 계산이 싣고, 출생 각은 명반 문맥에 있다 — 통째로 뺀다
  if (!yearly) {
  out.push('### [A] 계산 사실 — 서양 점성술 (트랜싯·프로그레션·솔라리턴)');
  out.push(`네이탈 상승 ${j.western.natal.asc ?? '—'}° 중천 ${j.western.natal.mc ?? '—'}° · 차트 주인 ${j.western.natal.ruler} · 하우스 ${j.western.natal.houseSystem}`);
  for (const s of j.western.solarReturn) {
    out.push(`솔라리턴 ${s.year} (${s.at}) ASC ${s.asc} MC ${s.mc} · 태양 ${s.sunHouse}H 달 ${s.moonHouse}H · SR ASC는 출생 ${s.ascInNatalHouse ?? '—'}H, SR MC는 출생 ${s.mcInNatalHouse ?? '—'}H`);
  }
  if (monthly) {
    out.push('트랜싯 (달별, 위 네 개까지):');
    out.push(`  ${ASPECT_LEGEND} — 줄 끝 숫자는 정확한 각에서 벗어난 오차, ↗ 다가오는 각 · ↘ 멀어지는 각`);
  }
  for (const t of monthly ? j.western.transits : []) {
    if (!t.hits.length) continue;
    out.push(`  ${t.label} ${t.hits.join(', ')}`);
  }
  if (monthly) out.push('진행(2차 프로그레션) 석 달 간격 — 별자리 위치만이다. 각도·오차가 없으니 각으로 말하지 말 것:');
  for (const p of monthly ? j.western.progressions : []) {
    out.push(`  ${p.label} 달 ${p.moon ?? '—'} · 태양 ${p.sun ?? '—'} · ASC ${p.asc ?? '—'} · MC ${p.mc ?? '—'}`);
  }
  if (j.western.progressedMoonIngress.length) {
    out.push(`진행 달이 자리를 옮기는 때: ${j.western.progressedMoonIngress.join(' / ')}`);
  }
  out.push('');
  }

  // ── 베딕 ──
  out.push('### [A] 계산 사실 — 베딕 (다샤·고차라·바르가)');
  // 신년운세의 다샤(지금 구간·전환일)는 신년 시기 계산이 날짜와 하우스까지 싣는다 — 바르가·카라카·분야 배치만 남긴다
  if (!yearly) {
    out.push(`나크샤트라 ${j.vedic.dasha.nakshatra}(지배 ${j.vedic.dasha.lord}) · 현재 ${j.vedic.dasha.now ?? '—'}`);
    if (j.vedic.dasha.changes.length) {
      out.push(`이 기간 다샤 전환: ${j.vedic.dasha.changes.join(' / ')}`);
    }
  }
  for (const [code, v] of Object.entries(j.vedic.vargas)) {
    out.push(`${code} 라그나 ${v.lagna ?? '—'} · ` +
      Object.entries(v.placements).slice(0, 7).map(([k, x]) => `${k} ${x}`).join(' '));
  }
  if (j.vedic.karakas) {
    out.push(`차라 카라카(일곱 방식) ${j.vedic.karakas.order}`);
    out.push(`  아트마카라카 ${j.vedic.karakas.atmakaraka ?? '—'} · 다라카라카(배우자) ${j.vedic.karakas.darakaraka ?? '—'}`);
  }
  for (const [kind, d] of Object.entries(j.vedic.packs ?? {})) {
    out.push(`[${kind}] 전용 배치`);
    for (const line of formatPack(kind, d)) out.push(`  ${line}`);
  }
  for (const t of monthly ? j.vedic.transits : []) {
    out.push(`  고차라 ${t.label} ${t.rows.join(' ')}${t.sadeSati ? ' ※사데사티' : ''}`);
  }
  out.push('');

  // ── 연 단위 타이밍 기법 ──
  const yt = j.yearTiming ?? { solarArc: [], profections: [] };
  // 신년운세의 솔라 아크·프로펙션은 신년 시기 계산이 홀사인·연주의 하우스까지 싣는다
  if (!yearly && (yt.solarArc.length || yt.profections.length)) {
    out.push('### [A] 계산 사실 — 연도를 좁히는 기법 (솔라 아크 · 프로펙션)');
    if (yt.solarArc.length) {
      out.push('솔라 아크 — 한 해에 약 1도라 한 각이 한두 해로 좁혀진다. 큰 사건의 연도를 고르는 자리다.');
      for (const h of yt.solarArc) out.push(`  ${h.year} ${h.from}→${h.to} ${aspectNote(h.aspect, h.orb, WE.SOLAR_ARC_ORB)}`);
    }
    if (yt.profections.length) {
      out.push('프로펙션 — 그 해의 무대와 주인. 주인 행성에 걸린 트랜싯이 그 해 사건을 만든다고 본다.');
      for (const p of yt.profections) {
        out.push(`  ${p.year} ${p.age}세 → ${p.house}하우스(${p.topic}) ${p.sign} · 그 해 주인 ${p.timeLord} → 출생 ${p.lordNatalHouse}하우스 ${p.lordNatalSign}${p.lordRetro ? ' 역행' : ''}`);
      }
    }
    out.push('');
  }

  // 판정을 묻는 질문도 순위를 보기 전에 먼저 막는다
  if (plan.asksOutcome) {
    out.push('### ⚠ 이 질문은 **되는가 안 되는가**를 묻는다 — 이 엔진은 판정하지 못한다');
    out.push('달 순위는 **그 사람의 여러 시기를 서로 견준 값**이다. 바깥 상대(회사·학교·심사위원)가 ' +
      '예라고 할지를 재는 자가 아니다. 시기의 강약과 판정은 다른 문제다.');
    if (!plan.hasNegativeCandidate) {
      out.push(`더구나 이 분야(${plan.primary ?? '—'})의 후보 목록에는 **'안 된 쪽'이 아예 없다.** ` +
        '그래서 여기 나오는 점수는 아무리 높아도 "된다"를 뜻할 수 없다 — 질 상대가 없기 때문이다.');
    }
    // 예전 문구("되고 안 되고는 이 계산으로 가릴 수 없다")를 그대로 첫 문장에 써서 답이 회피처럼 읽혔다(2026-10-19 전수 점검)
    out.push('**합격·불합격, 된다·안 된다를 단정하지 말 것.** 대신 첫 문장부터 그 일이 어떤 결로 풀리기 쉬운지(점시·그날 운·이 시기의 강약)를 말하고, ' +
      '무엇을 챙기면 좋은지로 잇는다. 결과 보장이 아니라는 말은 맨 끝 한 문장("운세로 본 흐름이에요")으로만. 위의 엔진 사정은 사용자에게 설명하지 말 것.');
    out.push('실제로 이것 때문에 틀린 적이 있다. \'합격·수료 상위 17%\'를 근거로 서류합격을 단언했고 결과는 불합격이었다.');
    out.push('');
  }

  // 개수를 묻는 질문은 아래 순위를 보기 전에 먼저 막는다. 뒤에 적으면
  // 이미 봉우리를 센 다음이다
  if (plan.asksCount) {
    out.push('### ⚠ 이 질문은 **횟수**를 묻는다 — 이 엔진은 횟수를 세지 못한다');
    out.push('아래 값은 전부 "이 사람의 이 기간 안에서 몇 번째 달인가"라는 상대 순위다. ' +
      '"여기서 일이 벌어졌다"를 가리는 절대 기준이 없어서, 봉우리를 세면 실제 횟수의 몇 배가 나온다.');
    out.push(...NOT_A_DETECTOR);
    out.push('**횟수를 숫자로 답하지 말 것.** 대신 이렇게 답한다 — ' +
      '"횟수는 이 계산으로 셀 수 없다. 다만 그 기간 안에서 가장 그럴듯한 시기는 ~ 이다."');
    out.push('');
  }

  // 남을까 옮길까 — 아래 사건 후보를 보기 전에 막는다. 뒤에 적으면 이미 주 시나리오로 판정한 다음이다
  if (plan.asksChoice || plan.asksStayOrGo) out.push(...choiceLines(j, plan));

  out.push(...interpretedLines(j));

  // 분야를 가리지 않은 질문(이번 달 운세·인생 흐름·가족)에는 기본 분야(직업)의 사건 후보를 싣지 않는다.
  // "참고만 하라"고 적어 두었지만 '직업 주 시나리오: 외부 제안으로 이동'이 그대로 실려 답이 직장 얘기로
  // 끌려갔다(2026-10-19 답변 품질 전수 점검). [A] 계산 사실은 위에 그대로 남는다
  // (사건 후보·프로파일·단언 등급은 afterBaseRates 가 빼고, 지역·부위 같은 구획은 남긴다)
  if (j.matchedQuestion === false) {
    out.push('### 분야를 가리지 않은 질문 — 특정 분야의 사건 후보·기저율은 싣지 않았다');
    out.push('위 [A] 계산 사실과 기본 문맥(올해·이번 달 흐름, 명반 배치)으로 질문 자체에 답할 것.');
    out.push('');
  }

  // ── F. 기저율 — 순위를 보기 전에 ──
  // 뒤에 적으면 이미 순위를 확률로 읽은 다음이다
  for (const b of j.matchedQuestion === false ? [] : j.baseRates ?? []) {
    out.push(BR.formatBaseRate(b.domain, j.who));
    out.push('');
  }

  out.push(...afterBaseRates(j, plan));
  return out.join('\n');
}

/**
 * 성향만 묻는 질문용 — 속성별 담당 체계 구획만 낸다.
 *
 * "내 성격은?"에는 분야도 기간도 없어서 예전에는 기본 분야(직업)의 3년치 시기
 * 계산(약 2만 자)이 통째로 실렸다. 시스템 프롬프트가 성향 질문에는 이 구획을
 * 1순위로 쓰고 시기를 말하지 말라고 하므로, 나머지는 돈만 들고 답에 잡음이 된다.
 * 원국 자체(열다섯 체계·타고난 구성·내면)는 캐시된 명반에 이미 있다.
 */
export function formatTraits(j) {
  const lines = interpretedLines(j);
  if (!lines.length) return '';
  return ['## 성향 질문용 계산 — 시기 계산은 싣지 않았다 (성향 질문에는 시기를 말하지 않는다)', '', ...lines]
    .join('\n').trim();
}

function interpretedLines(j) {
  const out = [];
  // ── 속성별 담당 체계 ──
  if (j.interpreted) {
    out.push('### [B~D] 속성마다 담당 체계 하나가 읽은 것 — **섞지 않았다**');
    out.push('열다섯을 버무리면 언제나 가장 흔한 답으로 무너진다(세 번 만들어 세 번 다 영점보다 나빴다). ' +
      '그래서 속성마다 담당을 하나씩 두고, **담당이 침묵하면 같이 침묵한다.** ' +
      '다른 체계로 빈칸을 메우지 말 것 — 메우면 정확도가 내려간다는 것을 실제로 쟀다.');
    out.push('등급: 측정됨=영점을 넘었다 · 잠정=표본이 모자라 영점과 구별되지 않는다 · 비움=영점보다 나빠 답하지 않는다');
    for (const [axis, box] of Object.entries(j.interpreted.best)) {
      if (box.grade === '비움') {
        out.push(`  ${axis}: **말하지 말 것** — ${box.note}. ${box.say} (이 속성만 뺀다 — 질문은 나머지 근거로 답할 것)`);
        continue;
      }
      if (!box.said) { out.push(`  ${axis}: 담당이 침묵한다 — **말하지 말 것** (${box.note}) (이 속성만 뺀다 — 질문은 나머지 근거로 답할 것)`); continue; }
      out.push(`  ${axis} [${box.grade}] — ${box.note} · ${box.say}`);
      for (const x of box.said) out.push(`    [${x.system}] ${x.value}   (${x.basis})`);
    }
    if (j.interpreted.reads.length) {
      out.push('  참고 — 담당이 **아닌** 나머지 체계가 직업에 대해 한 말. ' +
        '이 열한 체계는 달 단위로 재면 거의 같은 값만 내놓아 채점이 불가능했다. **근거로 쓰지 말 것**:');
      for (const x of j.interpreted.reads.slice(0, 8)) out.push(`    ${x.system}: ${x.직업.value}`);
    }
    out.push('※ 위 담당·등급은 내부 판단이다. 답변에서 성적·숫자·사례를 인용하지 말 것.');
    out.push('※ 이것은 **지금 어떤 사람인가**를 읽은 것이다. 성향은 잘 변하지 않으므로 "앞으로도 그 쪽"까지는 ' +
      '말할 수 있지만, **언제 무슨 일이 일어난다고는 말하지 말 것**');
    out.push('');
  }
  return out;
}

/** formatHiRes 의 기저율 다음 부분 (사건 추론부터 끝까지) */
function afterBaseRates(j, plan) {
  const out = [];
  // 분야를 가리지 않은 질문이면 기본 분야(직업)의 사건 추론·프로파일·단언 등급을 빼낸다
  const keepEvents = j.matchedQuestion !== false;
  // ── B~E. 사건 추론 ──
  out.push('### [B~E] 사건 추론 — 위 계산값을 현실 사건으로 옮긴 것 (계산이 아니라 해석)');
  out.push('구간 등급은 이 사람의 이 기간 안에서의 상대 순위다. 확률이 아니며 숫자로 옮기지 말 것.');
  if (j.askedEvent) {
    out.push(`질문이 집어낸 사건: **${j.askedEvent}** — 아래 구간은 이 사건에 맞춰 고른 것이다.`);
  } else {
    out.push('질문에서 사건을 집어내지 못했다. 아래 구간은 "그 영역이 언제 시끄러운가"일 뿐이고, ' +
      '**어떤 사건인지는 가리지 않는다.** 사건별로는 그 아래 "사건마다 따로 세운 달"을 볼 것.');
  }
  for (const w of j.timingWindows) {
    out.push(`[${w.domain}] ${w.band} 구간 ${w.label}${w.past ? ' (이미 지남 — 앞으로의 시기로 쓰지 말 것)' : ''} · 정점 ${w.peak} · 기준 ${w.rankedBy} · 지지 체계 ${w.systems.join('·') || '없음'}`);
    const ph = w.phases.filter((p) => p.phase).map((p) => `${p.label}${p.phase}`);
    if (ph.length) out.push(`  국면: ${ph.join(' → ')}`);
  }
  if (!j.timingWindows.length) {
    out.push('두드러진 구간 없음 — 달로 좁히지 말고, 이 기간 전체(해 단위)의 흐름으로 답할 것.');
  }
  out.push('');

  // ── 사건마다 따로 세운 달 ──
  // 영역 활성도로만 줄을 세우면 정반대 사건이 같은 달에 겹친다. 실제로
  // '새 만남'과 '관계 정리'가 둘 다 같은 달을 가리켰고, 활성도 1위 달이
  // '정리 쪽'이었다. 사건마다 갈라 세워야 "무엇이 언제"가 맞물린다.
  out.push('### [B~E] 사건마다 따로 세운 달');
  out.push('같은 영역이라도 정반대 사건이 있다(새 만남 / 관계 정리, 자발적 이직 / 현 직장 유지). ' +
    '활성도로만 고르면 둘이 섞인다. 아래는 사건마다 "그 달 후보 총량 가운데 몇 할을 차지하는가"로 따로 세운 것이다.');
  for (const g of j.perEvent) {
    out.push(`[${g.domain}]`);
    for (const [name, e] of Object.entries(g.events)) {
      // 달을 가르지 못하는 후보는 순위 대신 그 사실을 적는다. 뜻 없는
      // 1위를 내놓으면 그게 답이 된다 (실측: 어느 달이나 43~46%)
      if (e.flat) {
        const why = e.tied >= 3
          ? `1위와 같은 값(${e.top}%)인 달이 ${e.tied}개나 되어 하나를 고를 수 없다`
          : `가장 높은 달 ${e.top}%, 보통 달 ${e.typical}% (차이 ${e.spread}%p)`;
        out.push(`  ${name}: 이 후보로는 달을 가리지 못한다 — ${why}. **이 사건의 달은 고르지 말고 해 단위 흐름으로 말할 것.**`);
        continue;
      }
      const top = e.months.filter((m) => m.share > 0).slice(0, 3);
      if (!top.length) { out.push(`  ${name}: 앞서는 달 없음 — 이 사건은 달 대신 해 단위 흐름으로 말할 것`); continue; }
      out.push(`  ${name}: ${top.map((m) =>
        `${m.label}(점유 ${Math.round(m.share * 100)}%${m.margin > 0 ? '·1위' : ''})`).join(' / ')}`);
    }
  }
  out.push('※ 점유율은 그 달의 사건 후보 총량 가운데 이 사건이 차지하는 몫이다. ' +
    '조용한 달과 시끄러운 달을 같은 자로 재려고 이렇게 쓴다. ' +
    "'1위' 표시가 없으면 그 달에 더 그럴듯한 다른 사건이 있다는 뜻이니 억지로 고르지 말 것.");
  out.push(...NOT_A_DETECTOR);
  out.push('');

  for (const c of j.candidateEvents) {
    // 달을 가르지 못하는 후보는 여기서도 표시한다. 위에서 "시기를 말하지
    // 말 것"이라고 해 놓고 여기서 주 시나리오로 올리면 그게 답이 된다
    const flat = new Set(c.flatEvents ?? []);
    const mark = (n) => (flat.has(n) ? `${n}(시기 못 가림)` : n);
    // 판정 지표(verdict.js)의 후보 구분도가 '없음'이면 주 시나리오를 올리지 않는다.
    // 1위가 명반 대부분에서 같은 1위인데 "주 시나리오"로 올리면 그게 그대로 답이 된다
    const v = (j.verdicts ?? []).find((x) => x.domain === c.domain);
    const level = v?.discrimination?.level ?? '없음';
    // 구분도가 없으면 순위 자체를 싣지 않는다 — 1·2위가 갈리지 않는 순서를 실으면 근거처럼 읽히고, 값만 든다
    if (level === '없음') {
      out.push(`[${c.domain}] 사건 후보: 순위를 싣지 않는다 — 판정 지표의 후보 구분도 없음. 주 시나리오를 고르지 말 것`);
      continue;
    }
    out.push(`[${c.domain}] 사건 후보 (앞설수록 근거가 두텁다): ` + c.candidates.map((x) => mark(x.name)).join(' > '));
    // 성향 축은 명반 대부분과 다른 쪽으로 두드러진 것만 — 나머지는 누구에게나 같은 쪽이라 근거가 아니다
    if (v?.distinct?.length) out.push(`  속성(이 사람에게서 두드러진 것만): ${v.distinct.map((a) => `${a.key}=${a.lean}(${a.strength})`).join(' · ')}`);
    if (c.scenarios.main) {
      const pick = v.discrimination.top;
      out.push(`  주 시나리오${level === '약함' ? '(근소 우세 — 2위와 함께 말할 것)' : ''}: ${pick && pick !== c.scenarios.main.name ? `${pick}(엔진 이름 ${mark(c.scenarios.main.name)})` : mark(c.scenarios.main.name)}`);
      if (flat.has(c.scenarios.main.name)) {
        out.push('    ↳ 이 후보는 어느 달에나 비슷하게 나온다. **무슨 일인지로는 써도 언제인지로는 쓰지 말 것.**');
      }
      const alt = v.discrimination.second ?? c.scenarios.alternative?.name;
      if (alt) out.push(`  대안: ${mark(alt)}`);
    }
    // 점수가 음수라는 건 반대쪽 신호가 더 많다는 뜻일 뿐이다. "막는 신호"로 적었더니
    // 답이 "창업은 막혀 있다"로 단정했다(2026-10-19 사용자 지적)
    if (c.scenarios.contrary) out.push(`  근거가 가장 얇은 쪽: ${c.scenarios.contrary.name} — 반대쪽 신호가 더 많을 뿐, "막혀 있다·불가능하다"로 단정하지 말 것`);
  }
  out.push('');
  if (!keepEvents) out.length = 0;

  // ── 몸의 어느 자리인가 — 건강 질문에만 ──
  if (j.body) {
    out.push(j.body.unavailable ? `### 부위\n${j.body.unavailable}` : BD.formatBody(j.body));
    out.push('');
  }

  // ── 고전 점성술 — 섹트·디그니티·로트·재물 하우스 ──
  if (j.classical && !j.classical.unavailable) {
    out.push('### [A] 계산 사실 — 고전 점성술 (섹트·디그니티·로트)');
    out.push(`${j.classical.sect.label} (태양이 ${j.classical.sect.sunHouse}하우스) · ` +
      `이 차트의 섹트 길성 ${j.classical.sect.benefic}, 섹트 흉성 ${j.classical.sect.malefic}, ` +
      `섹트에 어긋난 흉성 ${j.classical.sect.outOfSectMalefic}`);
    out.push('행성의 힘 (에센셜 점수 / 액시덴털 상태):');
    for (const line of Object.values(j.classical.dignities)) out.push(`  ${line}`);
    out.push('로트 (주인의 상태까지 봐야 한다 — 로트만 보고 결론 내리지 말 것):');
    for (const line of Object.values(j.classical.lots)) out.push(`  ${line}`);
    out.push(`  ※ substance 는 ${j.classical.substanceNote}`);
    out.push('재물 하우스 — 고전은 돈을 다섯 자리로 나눠 본다:');
    for (const line of Object.values(j.classical.moneyHouses)) out.push(`  ${line}`);
    out.push('');
  } else if (j.classical?.unavailable) {
    out.push(`### 고전 점성술 — ${j.classical.unavailable}`);
    out.push('');
  }

  // ── 재물 경로 ──
  if (j.wealth) {
    out.push(W.formatWealth(j.wealth, j.windfall, j.lifetime));
    out.push('');
  }

  // ── 분야별 프로파일 — 누구와·어떤 모양으로 ──
  const beforeProfiles = out.length;
  if (j.profiles?.length) {
    out.push('### [B~E] 프로파일 — "무엇이 일어나는가"를 "어떤 것인가"까지 내린 것');
    out.push('항목마다 근거를 달았다. 근거를 대지 못하는 항목은 아예 만들지 않았으니, 여기 없는 차원은 답에서도 만들지 말 것.');
    for (const p of j.profiles) {
      const t = formatProfile(p);
      if (t) out.push(t);
    }
    out.push('');
    out.push('※ 계산 불확실성: 행성 위치는 근사식으로 구한다. 도수 순서로 정해지는 것(베딕 카라카)은 ' +
      '순서가 뒤집힐 수 있어, 흔들리는 경우 위 프로파일에 그렇게 적어 두었다. ' +
      '그 표시가 붙은 항목은 단언하지 말 것.');
    out.push('');
  }

  // ── 단언 등급 ──
  if (j.tiers?.length) {
    out.push('### 단언 등급 — 얼마나 세게 말해도 되는가');
    out.push('근거가 모인 만큼만 세게 말한다. 단언은 근거의 강도를 드러내는 표현 방식이지, 빈자리를 채우는 허가증이 아니다.');
    out.push('등급은 "가장 강한 구간 그 해"를 함께 짚는 기법만 세어 매겼다. 기법이 있기만 한 것은 세지 않았다.');
    for (const t of j.tiers) {
      out.push(`  [${t.domain}] ${describeTier(t)}` +
        (t.window ? ` · 대상 구간 ${t.window}` : '') +
        (t.techs.length ? ` · 같은 시기를 짚은 기법 ${t.techs.join('·')}` : ' · 같은 시기를 짚은 기법 없음') +
        (t.cappedBy ? ` ※${t.cappedBy}` : ''));
    }
    out.push('');
  }

  const conf = j.crossValidation.byDomain;
  out.push('신뢰도 등급:');
  for (const c of conf) {
    out.push(`  ${c.domain} — ${c.confidence.grade}: ${c.confidence.text}` +
      (c.conflicts.length ? ` ※상충 ${c.conflicts.join(' / ')}` : ''));
  }
  if (j.chain.order) {
    out.push(`사건 선후: ${j.chain.order}`);
    if (j.chain.notes.length) out.push(`  ${j.chain.notes.join(' · ')}`);
  }
  out.push('');
  if (!keepEvents) out.length = beforeProfiles;

  // ── 지역 ──
  if (j.location) {
    out.push('### [A/E] 지역 — 방향은 계산, 도시는 추정');
    out.push(`기준 ${j.location.origin} · 보완 오행 ${j.location.weakElement}`);
    out.push(`방향 신호(A): ${j.location.directionSignals.join(' / ')}`);
    if (j.location.repeatedDirection) {
      out.push(`반복되는 방향(A): ${j.location.repeatedDirection.dir} — ${j.location.repeatedDirection.from.join(', ')}`);
    } else {
      out.push('반복되는 방향 없음 — 방향을 하나로 좁히지 말 것');
    }
    if (j.location.astrocartographyNear.length) {
      out.push(`가까운 아스트로카토그래피 라인(A): ${j.location.astrocartographyNear.join(' / ')}`);
    }
    if (j.location.candidates.length) {
      out.push(`후보 생활권(E, 지도 매핑): ${j.location.candidates.join(' / ')}`);
    }
    for (const rl of j.location.relocation) {
      if (typeof rl === 'string') { out.push(`  ${rl}`); continue; }
      out.push(`릴로케이션 ${rl.city}: ASC ${rl.asc} MC ${rl.mc} · ` +
        Object.entries(rl.byFocus).map(([k, v]) => `${k}[${v.join('·') || '비어 있음'}]`).join(' ') +
        (rl.lines.length ? ` · 라인 ${rl.lines.join(', ')}` : ''));
    }
    const z = j.location.zones;
    if (z && !z.unavailable) {
      out.push(`국내 주요 생활권 ${z.checked}곳을 같은 명반으로 다시 세워 기준 ${z.origin} 과 견준 결과:`);
      if (z.noDifference) {
        out.push(`  실제로 달라지는 곳이 없다. ${z.caveat}`);
      } else {
        out.push(`  달라지는 곳: ${z.different.join(' / ')}`);
        for (const [focus, list] of Object.entries(z.byFocus)) {
          // 이 함수의 매개변수 이름이 j 라 core/josa.js 의 j() 를 쓸 수 없다.
          // 조사가 필요 없게 적는다.
          if (list.length) out.push(`  '${focus}' 쪽이 달라지는 곳: ${list.join(' / ')}`);
        }
        out.push(`  ※ ${z.caveat}`);
      }
    } else if (z?.unavailable) {
      out.push(`  도시 비교 불가 — ${z.unavailable}`);
    }
    out.push(`※ ${j.location.caveat}`);
    out.push('');
  }

  out.push('### 이 구획을 쓰는 법');
  out.push('- [A] 로 표시된 값은 이미 계산된 것이다. 다시 계산하지 말고 그대로 쓸 것.');
  out.push('- [B~E] 는 해석이다. 다만 위의 **단언 등급**이 허락하는 만큼은 세게 말할 것. Tier S 에서까지 "~일 수도 있습니다"로 흐리면 계산한 보람이 없다.');
  out.push('- 여기 적히지 않은 달·구간·도시·사람을 만들어내지 말 것. 없으면 없다고 적는 것이 답의 일부다.');
  out.push('- 구간 등급(최강·강함·보조·약함)은 이 사람의 이 기간 안에서의 상대 순위다. 확률·퍼센트로 옮기지 말 것.');
  out.push('- 프로파일의 각 항목은 근거를 달고 나왔다. 그 근거 밖의 차원(이름·얼굴·회사명·정확한 나이)은 만들지 말 것.');
  out.push('- 숫자는 범위로만 쓰고, 명반에서 직접 나온 값이 아니라는 것을 한 번 밝힐 것.');
  out.push('- 가능성을 셋 이상 늘어놓지 말 것. 판정 지표의 후보 구분도가 있을 때만 주 시나리오 하나와 대안 하나로 끝내고, 없으면 사건 종류를 고르지 않는다.');
  void plan;
  return out;
}
