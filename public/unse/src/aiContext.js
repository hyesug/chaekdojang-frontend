/**
 * aiContext.js — 엔진 결과를 프롬프트에 실을 형태로 정리한다
 *
 * 이 파일이 이 프로젝트 전체의 이유에 해당한다.
 *
 * 언어 모델에게 "1993년 3월 17일 10시 08분 여주 출생 사주 봐줘"라고 물으면
 * 그럴듯한 여덟 글자가 나오지만 대개 틀린다. 입춘 시각을 알아야 하고,
 * 율리우스일을 60으로 돌려야 하고, 경도와 균시차로 43분을 빼야 하기 때문이다.
 * 날짜 산술은 언어 모델이 가장 자주 틀리는 자리다.
 *
 * 그래서 계산은 엔진이 하고, 모델에게는 **이미 구해진 값**만 넘긴다.
 * 모델은 계산하지 않고 해석만 한다. 열다섯 체계를 한 번에 다룰 수 있는 것도
 * 같은 이유다 — 매번 명반을 말로 설명할 필요 없이 한 덩어리로 실으면 된다.
 *
 * 토큰을 아끼려고 줄임말을 쓰되, 모델이 알아볼 수 없을 만큼 줄이지는 않는다.
 */

import { ELEMENTS, computeDaeun } from './core/ganzhi.js';
import { dictEntries, ziweiPalaceEntry } from './semantic/dict.js';
import { readFortune } from './engine.js';
import { futureDigest, careerFocus, lifeEventItems, periodFlow, pairLoveDigest, pairEventItems } from './report.js';
import { buildCompatView } from './viewmodel.js';
import { AREAS, readDay, makePeriod, todayKST, areaBand } from './forecast.js';
import { candidatesToward, DIR8 } from './hires/location.js';
import { yearDirections, monthDirections, goodDirectionsOn, dailyStar } from './systems/gujeong.js';
import { solarTermSector, fromJD } from './core/astro.js';
import { dayRange, rankSurgeryDays, structureReading, patternReading,
         yearTimeline, innerReading, tabooReading } from './reading.js';
import { buildMultilayer, formatMultilayer } from './multilayerInterpretation.js';
import { lifeChapters, chaptersAt, chapterTurns } from './semantic/compose/life.js';
import { readChildren, childPalaceStars, childrenVerdict } from './semantic/structure/children.js';
import { childrenPack, marriagePack } from './hires/vedicExt.js';
import { monthlyTrack } from './hires/bazi.js';
import { j } from './core/josa.js';
import { readSpouse, spousePalaceStars, spouseVerdict } from './semantic/structure/spouse.js';
import { westernPair } from './semantic/structure/western.js';
import { readClassical } from './semantic/structure/yukchin.js';
import { SCHOOLS } from './semantic/structure/school.js';
import { readStructures } from './semantic/structure/saju.js';
import { colorAdvice, colorElement } from './semantic/structure/yongsin.js';
import { palaceStars, natureOf } from './semantic/structure/stars.js';
import { selectedWindows, selectedSpan } from './semantic/timing/selected.js';
import { verifiedCareer } from './semantic/index.js';
import { FACTS_MAX, factId, hasValue } from './evidence.js';

const p2 = (n) => String(n).padStart(2, '0');

/**
 * 분야 점수의 평소 대비 한 줄 — 같은 분야를 무작위 명반·날짜의 기준선과 견준다(forecast.js areaBand, 화면 문장과 같은 잣대).
 * 날 점수만 실으면 모델이 분야끼리 견줘 "건강이 가장 약하다"고 읽었다 — 건강운은 계산식이 늘 낮게 내서
 * 무작위 명반의 47%가 고정 구간 '낮음'이었다(scripts/build-area-baseline.mjs).
 * @param {object} block forecastPeriod 결과 · @param {'day'|'month'|'year'} kind
 */
/**
 * 아직 끝나지 않은 절기월만 — 열두 달 표(forecast timeline)는 사주 해 첫 달부터라 11월에 물어도 봄·여름 달이 "고를 달"로 나갔다.
 * 그 달이 끝나는 때 = 다음 달 절기 시작일(마지막 달은 시작일 + 31일). today 는 {y,m,d}
 */
export function liveMonths(timeline = [], today) {
  if (!today?.y) return timeline;
  const key = (t) => t.y * 10000 + t.m * 100 + t.d;
  const now = key(today);
  return timeline.filter((m, i) => {
    const next = timeline[i + 1]?.from;
    if (next?.y) return key(next) > now;
    const end = new Date(Date.UTC(m.from.y, m.from.m - 1, m.from.d + 31));
    return key({ y: end.getUTCFullYear(), m: end.getUTCMonth() + 1, d: end.getUTCDate() }) > now;
  });
}

function vsUsual(block, kind) {
  const by = { high: [], low: [] };
  for (const a of AREAS) {
    const s = block?.areas?.[a]?.score;
    if (s == null) continue;
    const b = areaBand(a, s, kind);
    if (b !== 'mid') by[b].push(a.replace('운', ''));
  }
  return `평소 대비: 높음 ${by.high.join('·') || '없음'} · 낮음 ${by.low.join('·') || '없음'} · 나머지 보통`;
}

/**
 * facts 배열을 한 줄로 접는다.
 * sysId 를 주면 칸마다 근거 번호([SJ3] …)를 앞에 붙인다 — 답이 이 번호를 인용하면 화면이
 * 엔진의 계산값 이름표로 바꿔 보여 준다(evidence.js). 번호는 원래 facts 순서라 근거 목록과 늘 같다.
 */
function foldFacts(facts, max = FACTS_MAX, sysId = null) {
  return facts
    .slice(0, max)
    .map((f, i) => ({ f, id: sysId ? factId(sysId, i) : null }))
    .filter(({ f }) => hasValue(f))
    // 값이 이미 괄호로 끝나면(한자 병기 등) 주석을 또 괄호로 싸지 않는다 —
    // '사궁(巳)(거문)' 처럼 겹쳐서 읽기가 나빠진다
    .map(({ f, id }) => `${id ? `[${id}] ` : ''}${f.label} ${f.value}`
      + (f.note ? (/\)$/.test(String(f.value)) ? ` · ${f.note}` : `(${f.note})`) : ''))
    .join(' · ');
}



/** 한 분야를 체계마다 펼친다 — 자녀·배우자와 같은 모양 */
function formatDomain(title, reads, verdictLines) {
  if (!reads.length) return '';
  const L = [`## ${title}`, ''];
  for (const x of reads) {
    L.push(`- **${x.system}** (${x.what ?? ''}): ${String(x.text).replace(/\n+/g, ' ')}`
      + (x.source ? `  [출전: ${x.source}]` : ''));
  }
  if (verdictLines?.length) {
    L.push('');
    L.push('**종합 (겹치면 단정 · 갈리면 뺌 · 하나뿐이면 보수적):**');
    for (const l of verdictLines) L.push(`  ${l}`);
    L.push('위 종합은 이미 규칙대로 정리한 것이다. 다시 종합하지 말고 그대로 쓸 것.');
  }
  return L.join('\n');
}

/**
 * 한 분야의 **시기** — 리포트와 **같은 계산**(timing/selected.js)을 그대로 싣는다.
 *
 * 예전에는 AI 쪽만 따로 세 체계 교집합(compose/timing.js)으로 해를 골라 리포트와
 * 다른 해를 말했다. 이제 분야마다 policy.js 가 고른 체계로 세운 창을 둘이 함께 쓴다.
 */
const NO_YEAR = { 결혼: '결혼', 자녀: '출산' };
const rCache = new WeakMap();
const asFortune = (input) => {
  if (!rCache.has(input)) rCache.set(input, { input });
  return rCache.get(input);
};
function formatTiming(input, chart, domain) {
  // 리포트와 같은 판정 — 결혼·자녀는 정책이 없어 연도를 내지 않는다 (docs/unse/rebuild-result.md)
  if (NO_YEAR[domain]) {
    return `### ${domain} — 시기\n이 엔진은 ${NO_YEAR[domain]} 연도·나이를 계산하지 않는다.`
      + ' 연도나 나이를 지어내지 말고, 위의 성향·관계 풀이로 답할 것.';
  }
  const r = asFortune(input);
  let ws = [];
  try { ws = selectedWindows(r, domain, 15, 3); } catch { return ''; }
  if (!ws.length) return '';
  return [`### ${domain} — 신호가 높은 때 (리포트와 같은 계산)`,
    ...ws.map((w, i) => `  ${i + 1}순위 ${selectedSpan(r, w)}`)].join('\n');
}

/**
 * 열두 절기월 — **간지·십성·합충은 계산값이다.**
 *
 * "9월 丁酉, 원국 巳·丑과 酉가 만나 巳酉丑 금국" 같은 말을 하려면 달마다의
 * 간지와 그 달이 만든 합충이 있어야 하는데, 여태 문맥에 '시기 교집합'(순위)만
 * 실리고 **달의 간지 자체가 없었다.**
 *
 * 순위와 계산을 섞지 않는 것이 여기서 중요하다. 달 단위 **순위**는 검증에서
 * 기준선보다 나빴지만(p=0.868), 그 달의 **간지와 충·합**은 역법으로 정해지는
 * 사실이다. 사실은 싣고, 순위로 읽지 말라고 적는다.
 */
function formatMonths(input, chart, sajuYear) {
  let rows = [];
  try { rows = monthlyTrack(input, chart, sajuYear); } catch { return ''; }
  if (!rows.length) return '';

  const L = [`## ${sajuYear}년 열두 절기월 (간지·십성·합충은 계산값)`];
  for (const m of rows) {
    const gods = [`천간 ${m.god}`, `지지 ${m.branchGod}`].join(' · ');
    const rel = (m.hits ?? []).map((h) => `${j(h.with, '와')} ${h.kind}`).join(' / ');
    const combo = (m.combos ?? []).map((c) => `${c.kind}(${ELEMENTS[c.element]})`).join(' · ');
    L.push(`${m.label} ${m.gz.hanja} ${gods}`
      + (rel ? ` — ${rel}` : '')
      + (combo ? ` · ${combo}` : ''));
  }
  L.push('위 간지·십성·합충은 역법으로 정해지는 **계산 사실**이라 그대로 말해도 된다.'
    + ' 다만 **어느 달이 더 좋다는 순위로 읽지 말 것**.'
    + ' "이 달에 무엇이 맞물린다"까지가 할 수 있는 말이다.');
  return L.join('\n');
}

/** 배우자 — 자미 부처궁 · 사주 일지 · 베딕 7궁/D9 · 고전·현대 7하우스 · 육친 */
function formatSpouse(input, chart, fortune) {
  let reads = [];
  try {
    reads = [
      ...readSpouse({ ...chart, gender: input.gender },
        spousePalaceStars(input), marriagePack(input),
        palaceStars(input, '부처궁')),
      ...westernPair(input, fortune, 7, '결'),
      ...readClassical(fortune, chart.dayStem, '관계'),
    ];
  } catch { return ''; }
  let v = { lines: [] };
  try { v = spouseVerdict(reads); } catch { /* 종합만 건너뛴다 */ }
  return [
    formatDomain('배우자 — 체계마다 무엇이라 하는가', reads, v.lines),
    formatTiming(input, chart, '결혼'),
  ].filter(Boolean).join('\n\n');
}

/**
 * 직업 종합 — 리포트의 "가능성이 높은 직업 분야"와 같은 계산(자미두수·육임·숙요 합산 상위 3범주).
 * 출생 시각이 없으면 셋을 다 세울 수 없어 분야를 단정하지 않는다.
 */
function careerVerdict(input) {
  let vc = null;
  try { vc = verifiedCareer(input); } catch { /* */ }
  if (!vc?.available) return ['직업 분야는 단정하지 말고 위 전통 읽기의 성향으로만 답할 것.'];
  const basis = (vc.basis ?? []).filter((b) => b.items.length).map((b) => `${b.system}(${b.items.join('·')})`).join(' + ');
  // 리포트 '잘 맞는 일'과 같은 수(앞선 두 범주)만 앞세운다 — 셋을 예시까지 다 주면 답이 직업을 늘어놓았다(2026-11-03)
  const lead = vc.top.slice(0, 2), rest = vc.top.slice(2);
  return [`가장 유력한 직업 분야(단정하지 말고 '가능성이 높다'로 말할 것): ${lead.map((x) => `${x.label}(예: ${x.examples.slice(0, 2).join('·')})`).join(', ')} 순.` +
      (rest.length ? ` 그다음 후보 ${rest.map((x) => x.label).join(', ')}는 점수 차가 작은 덜 유력한 쪽이라 직업을 넓게 물을 때만 한 줄로.` : ''),
    `근거: ${basis || vc.systems.join('·')}의 직업 성향을 합산한 상위 범주. 분야를 말할 땐 이 체계와 명반 요소를 함께 밝힐 것.`,
    '이것은 타고난 기질에 맞는 분야이지 그 일의 실제 능력·적응력·성과가 아니다.',
    '직업 분야는 이 순서를 그대로 쓸 것. "이직할 사람인지 한 우물 팔 사람인지"는 단정하지 말 것.'];
}

/**
 * 행운의 색 — 사주 용신 검토와 다른 체계가 권한 색을 나란히.
 *
 * 태국 점성술은 태어난 요일의 행성으로, 사주는 오행 균형(조후·억부)으로 색을 정한다. 기준이 달라
 * 사주가 피하라는 색을 태국이 권할 수 있다. 그 이유를 계산 쪽에서 적어 두고, 용신이 확정되지 않았으면
 * 평생의 행운색으로 말하지 말라고 못박는다(행운의 색 규칙 2026-10-24). 사주 쪽 풀이 문장은 위
 * 사주 구획의 '보태면 좋은 것'에 이미 있으니 여기서는 판정과 견줌만 싣는다.
 */
const YONG_STATUS = {
  settled: '억부·조후가 같은 쪽 — 용신 확정', eokbuOnly: '조후가 급하지 않아 억부대로 — 용신 확정',
  split: '억부와 조후가 갈림 — 용신 미확정', climateOnly: '중화라 조후로만 본 후보 — 용신 미확정',
  none: '중화이고 조후도 급하지 않음 — 용신 미정',
};
function formatColors(r) {
  const fact = (sys, label) => sys?.facts?.find((x) => x.label === label)?.value;
  const thai = r.results.find((x) => x.id === 'thai');
  const tc = fact(thai, '행운의 색');
  const others = tc
    ? [{ system: '태국 점성술', color: tc, basis: `태어난 요일(${fact(thai, '태어난 요일')})의 수호 행성 ${fact(thai, '수호 행성')}` }]
    : [];
  let a;
  try { a = colorAdvice(r.chart, others); } catch { return ''; }
  const u = a.review;
  const E = (i) => (i == null ? '—' : ELEMENTS[i]);
  const L = ['## 행운의 색 — 사주 용신 검토와 다른 체계의 색'];
  L.push(`- 사주: ${YONG_STATUS[u.status]} · 계절 ${u.season} · ${u.strength.level} · 용신 ${E(u.yong)} · 희신 ${E(u.hee)} · 기신 ${E(u.gi)} · 가장 약한 오행 ${E(u.weak)}`);
  L.push(`  추천색 ${a.colors.join(', ') || '없음'} · 기피색 ${a.avoid.join(', ') || '없음'} · 평생의 행운색으로 말해도 되는가: ${a.lifetime ? '예' : '아니오(후보로만)'}`);
  if (tc) {
    const el = colorElement(tc);
    L.push(`- 태국 점성술: ${tc} — ${j(others[0].basis, '으로')} 정한 색`);
    L.push(a.conflicts.length ? `  ⚠ 충돌: ${a.conflicts[0]}`
      : el == null ? '  이 색은 오방색 대응이 유파마다 갈려 사주 색과 견주지 않는다.'
        : el === u.yong ? '  사주 용신의 색과 같은 오행이다. 다만 기준이 다른 두 체계가 우연히 겹친 것이라 서로의 검증으로 세지 않는다.'
          : '  사주의 추천색과도 기피색과도 다른 오행이다 — 두 체계가 색을 정하는 기준이 달라서다.');
  }
  return L.join('\n');
}

/** 직업 — 사주 격 · 자미 관록궁 · 태을 · 고전·현대 10하우스 · 육친 */
function formatCareer(input, chart, fortune, structures) {
  const reads = [];
  for (const n of ['상관견관', '관살혼잡', '관유인무', '무관', '관인상생']) {
    const st = structures.find((x) => x.name === n);
    if (st) reads.push({ system: '사주(격)', what: `${st.name} ${st.hanja}`, text: st.text, source: st.source });
  }
  try {
    // 관록궁·명궁은 **본인**의 상이다 — 같은 성정표를 궁만 바꿔 읽는다
    for (const [pal, who] of [['관록궁', '일할 때의 본인'], ['명궁', '본인']]) {
      const nat = natureOf(palaceStars(input, pal), who);
      if (nat) {
        reads.push({
          system: '자미두수', what: `${pal} ${nat.stars.join('·')}`, text: nat.text,
          source: `자미두수전서 성계 각론 — ${pal}`,
        });
      }
    }
    reads.push(...westernPair(input, fortune, 10, '직업'));
    reads.push(...readClassical(fortune, chart.dayStem, '직업'));
  } catch { /* 넘어간다 */ }
  return [
    formatDomain('직업 — 체계마다 무엇이라 하는가', reads, careerVerdict(input)),
    formatTiming(input, chart, '직업'),
  ].filter(Boolean).join('\n\n');
}

/**
 * 나머지 분야도 같은 모양으로 — **자녀만 고치면 또 자녀만 나아진다.**
 *
 * 재물·주거·학업은 여태 육친과 하우스만 나가고 성향도 시기도 없었다.
 * 같은 세 가지(체계별 읽기 · 성향 · 시기 창)를 똑같이 붙인다.
 */
function formatOthers(input, chart, fortune, only = null) {
  const BY_DOMAIN = [
    ['재물', 5, '재백궁', '돈을 다루는 결'],
    ['주거', 4, '전택궁', '사는 자리의 결'],
    // 학업은 본인이 배우는 결이라 명궁에서 읽는다. 자녀궁은 자녀의 자리다
    ['학업', 9, '명궁', '배우는 결'],
    ['건강', 6, '질액궁', '몸의 결'],
  ];
  const out = [];
  for (const [domain, house, palace, who] of BY_DOMAIN) {
    if (only && !only.includes(domain)) continue;
    const reads = [];
    try {
      const nat = natureOf(palaceStars(input, palace), who);
      if (nat) {
        reads.push({
          system: '자미두수', what: `${palace} ${nat.stars.join('·')}`, text: nat.text,
          source: `자미두수전서 성계 각론 — ${palace}`,
        });
      }
      reads.push(...westernPair(input, fortune, house, domain));
      reads.push(...readClassical(fortune, chart.dayStem, domain));
    } catch { continue; }
    const body = formatDomain(`${domain} — 체계마다 무엇이라 하는가`, reads, null);
    // 건강은 시기 십성 배정이 없다(DOMAIN_GOD 주석 참고) — 창이 비면 그냥 빠진다
    const when = formatTiming(input, chart, domain);
    if (body || when) out.push([body, when].filter(Boolean).join('\n\n'));
  }
  return out.join('\n\n');
}

/** 이 사이트가 고른 유파 — 물으면 이 표를 보여 준다 */
function formatSchools() {
  return ['## 이 사이트가 고른 유파', '',
    ...SCHOOLS.map(([k, v]) => `- ${k}: ${v}`),
    '',
    '유파가 갈리는 자리는 **고른 것을 밝히고** 쓴다. 고르는 것이 문제가 아니라 고르고 안 밝히는 것이 문제다.',
  ].join('\n');
}

/**
 * 자녀 — 체계마다 따로. **수와 성별을 포함한다.**
 *
 * 오래도록 "자녀 수·성별은 만들지 않는다"로 막아 두었는데, 그 결정은 열다섯을
 * 하나로 합쳐 단정하던 때에 나온 것이다. 지금은 체계마다 따로 말하고 갈리면
 * 갈린다고 적으므로 막을 이유가 없다 — "자미 전서의 수 표로는 둘"은 예언이
 * 아니라 그 전통의 규칙이 무엇인지를 옮긴 것이다.
 */
function formatChildren(input, chart) {
  let reads = [];
  try {
    reads = readChildren(
      { ...chart, gender: input.gender },
      childPalaceStars(input),
      childrenPack(input),
      palaceStars(input, '자녀궁'),
    );
  } catch { return ''; }
  if (!reads.length) return '';

  const L = ['## 자녀 — 체계마다 무엇이라 하는가', ''];
  for (const r of reads) L.push(`- **${r.system}** (${r.what}): ${r.text}  [출전: ${r.source}]`);

  // 규칙대로 종합한 결과. 갈린 자리는 여기서 이미 빠져 있다
  const v = childrenVerdict(reads);
  L.push('');
  L.push('**종합 (겹치면 단정 · 갈리면 뺌 · 하나뿐이면 보수적):**');
  for (const line of v.lines) L.push(`  ${line}`);
  L.push('');
  L.push('위 종합은 이미 규칙대로 정리한 것이다. **다시 종합하지 말고 그대로 쓸 것.**');
  L.push('갈린다고 적힌 자리는 답에서 빼고, 겹친 자리는 단정해서 말할 것.');
  // 자녀 성별은 사례 검증에서 찍기만 못해 화면에서도 말하지 않는다(children.js GENDER_VERIFIED)
  L.push('자녀가 아들인지 딸인지는 말하지 말 것 — 물어도 이 계산으로는 가릴 수 없다고 답할 것.');

  // 자녀는 되풀이되는 일이라 창에 이름을 준다 — 첫째·둘째·셋째
  const when = formatTiming(input, chart, '자녀');
  return [L.join('\n'), when].filter(Boolean).join('\n\n');
}

/**
 * 평생 구간을 문맥에 싣는 모양으로.
 *
 * **경계가 확정 계산인 것만 넣는다.** 대운·대한·다샤·ZR·9년 주기·24년 주기는
 * 천문과 셈으로 정해지는 값이라 지어낼 여지가 없다. 모델이 "내년 어때요"에
 * 분위기로 답하던 것은 이 표가 문맥에 없었기 때문이다.
 *
 * 사람마다 고정이라 캐시에 함께 태운다 — 질문마다 다시 보내지 않는다.
 */
function formatLife(input, chart) {
  let chapters = [];
  try { chapters = lifeChapters(input, chart, input.isMale); } catch { return ''; }
  if (!chapters.length) return '';

  const now = input.currentYear;
  const L = [];
  L.push('## 평생 구간 (경계는 확정 계산)');
  L.push('시간축이 있는 체계의 구간을 한 축에 놓은 것이다. 주기가 저마다 달라(10·9·24년·가변) 시작과 끝이 어긋난다.');
  L.push('');

  const bySys = {};
  for (const c of chapters) (bySys[c.system] ??= []).push(c);
  for (const [sys, list] of Object.entries(bySys)) {
    const near = list.filter((c) => c.toYear >= now - 10 && c.fromYear <= now + 40);
    if (!near.length) continue;
    L.push(`${sys} — ${near.map((c) => `${c.fromYear}~${c.toYear} ${c.label}`).join(' | ')}`);
  }
  L.push('');

  const here = chaptersAt(chapters, now);
  if (here.length) {
    L.push(`지금(${now}년) 걸려 있는 구간: ` +
      here.map((c) => `${c.system} ${c.label}(${c.fromYear}~${c.toYear})`).join(' · '));
  }

  const turns = chapterTurns(chapters, { from: now, to: now + 40, minSystems: 2, birthYear: input.year });
  if (turns.length) {
    L.push('');
    L.push('둘 이상이 함께 바뀌는 해 (주기가 어긋나 있어 드물다):');
    for (const t of turns) L.push(`  ${t.year}년 (${t.age}세) — ${t.systems.join(' + ')}`);
  }
  return L.join('\n');
}

/** 120일은 해를 넘긴다. 표에 연도를 다 적으면 길어지니 한 줄로 일러둔다 */
function yearNote(days) {
  const first = days[0], last = days[days.length - 1];
  return first.y === last.y
    ? `아래 날짜는 모두 ${first.y}년이다.`
    : `아래 날짜 가운데 ${first.m}월~12월은 ${first.y}년, 1월 이후는 ${last.y}년이다.`;
}

/**
 * **질문에 걸린 분야만** 펼친다 — 캐시에 태우지 않고 물을 때마다 만든다.
 *
 * 예전에는 일곱 분야를 전부 명반 문맥에 넣어 캐시에 태웠다. 그런데 분야
 * 구획이 문맥의 35%(16,855자)라, 자녀를 물어도 재물·주거·건강·학업이 통째로
 * 따라갔다. 캐시는 5분이면 만료되므로 그만큼을 계속 다시 써야 했다.
 *
 * 질문마다 다른 것을 캐시에 넣으면 캐시가 아예 안 맞으므로, **고정인 것만
 * 캐시에 두고 달라지는 것은 이쪽으로 뺀다.** 값이 줄어드는 김에 답도
 * 좋아진다 — 묻지 않은 분야가 섞이지 않는다.
 *
 * @param {object} r        readFortune 결과
 * @param {string[]} domains `routeQuestion(...).domains`
 */
/**
 * 분야마다 똑같이 붙는 설명 — 여러 분야를 이어 붙일 때 처음 한 번만 싣는다.
 * 체계 판독(semantic/structure)은 리포트 화면에도 쓰여 문장 자체는 두고, 분야 구획을 잇는 여기서만 뺀다.
 * 분야마다 값이 다른 문장(주인의 자리·상태·판정, 괘에서 그 분야를 보는 효)은 건드리지 않는다.
 * 배우자·직업·재물을 함께 물으면 육임 삼전 설명·주역 괘 풀이·고전 섹트 안내가 세 번씩 실렸다.
 */
const SAY_ONCE = [
  /삼전은 일이 시작해서\(초전\) 거쳐 가고\(중전\) 끝나는\(말전\) 자리입니다\. /,
  / 다만 육임의 삼전은 본래 \*\*묻는 순간\*\*으로 세웁니다\. 여기서는 태어난 시각으로 세웠으므로 타고난 판에 가깝고, 물을 때마다 새로 세우는 전통 용법과는 다릅니다\./,
  /고전은 \d+하우스를 \*\*그 자리의 주인이 어디에서 어떤 상태로 있는가\*\*로 읽습니다\. /,
  / \(차트는 [^()\n]+, 이 차트를 받쳐 주는 길성은 [^()\n]+, 조심할 흉성은 [^()\n]+입니다\.\)/,
  / \*\*빈 하우스는 약한 하우스가 아닙니다\*\* — 행성 열 개를 열두 자리에 나누면 어느 차트에서든 절반은 비고, 비었다는 것은 거주 행성으로는 읽을 수 없다는 뜻일 뿐입니다\./,
];
/** 주역 줄의 앞머리(본괘 풀이)는 분야마다 같다 — "이 괘에서 ○○을 보는 자리는"부터가 분야마다 다르다 */
const JUYEOK_HEAD = /^(- \*\*주역\*\* \([^\n]*?\): )(.+?) (?=이 괘에서 )/gm;

export function sayOnce(text) {
  let out = String(text ?? '');
  for (const re of SAY_ONCE) {
    let seen = false;
    out = out.replace(new RegExp(re.source, 'g'), (m) => (seen ? '' : ((seen = true), m)));
  }
  const heads = new Set();
  return out.replace(JUYEOK_HEAD, (all, lead, head) => {
    if (!heads.has(head)) { heads.add(head); return all; }
    return lead;
  });
}

export function domainSections(r, domains = []) {
  const { chart, input } = r;
  const want = new Set(domains);
  const out = [];
  const add = (t) => { if (t) { out.push(t); out.push(''); } };

  try {
    if (want.has('자녀')) add(formatChildren(input, chart));
    if (want.has('결혼') || want.has('관계')) add(formatSpouse(input, chart, r));
    if (want.has('직업')) {
      add(formatCareer(input, chart, r, (() => {
        try { return readStructures({ ...chart, gender: input.gender }).structures; } catch { return []; }
      })()));
    }
    // 재물·주거·학업·건강은 한 함수가 만드므로 걸린 것만 골라 넘긴다
    const others = ['재물', '주거', '학업', '건강'].filter((d) => want.has(d));
    if (others.length) add(formatOthers(input, chart, r, others));
  } catch { /* 한 분야가 터져도 나머지는 간다 */ }

  return sayOnce(out.join('\n').trim());
}

/** 열두 절기월 — 달을 물었을 때만 만든다 (달 단위는 검증에서 진 값이다) */
export function monthSection(r) {
  return formatMonths(r.input, r.chart, r.input.currentYear);
}

/**
 * @param {object} form   사용자 입력
 * @param {object} r      readFortune 결과
 * @param {object} f      readForecast 결과 (없으면 생략)
 */
/**
 * 이 사람의 해석 — 리포트가 쓰는 **같은 사전**(semantic/dict.js)에서 고른 문장.
 * AI가 리포트와 다른 말을 하지 않도록, 성향·일·돈·관계·조심할 점과 자미 네 자리,
 * 지금의 10년 운을 그대로 싣는다. 사전을 못 불러왔으면 빈 문자열.
 */
function formatDict(r) {
  let es = [];
  try { es = dictEntries(r); } catch { return ''; }
  if (!es.length) return '';
  // 손님이 받은 리포트 맨 위 네 카드와 같은 내용·같은 순서 (report.js futureDigest)
  const d = futureDigest(r);
  const sn = d.season;
  const row = (name, xs) => { const t = (Array.isArray(xs) ? xs : [xs]).filter(Boolean); if (t.length) L.push(`${name}: ${t.join(' / ')}`); };
  const L = ['## 이 사람의 해석 (손님이 받은 리포트와 같은 내용 — 지금 → 앞으로 갈 방향 → 알아 둘 것 → 조심할 것)'];
  L.push('### 지금 어떤 시기인가');
  if (sn) {
    row(`지금(${sn.cur.from}~${sn.cur.to}년)`, sn.cur.e.h);
    row('지금 힘을 쓸 곳', sn.cur.e.g);
    if (sn.next) row(`${sn.next.from}년(${sn.next.age}세)부터`, sn.next.e.h);
  }
  L.push('### 앞으로 가야 할 방향');
  row('가능성이 높은 직업 분야', d.direction.career);
  row('잘 맞는 일', d.direction.fields);
  row('돈을 키우는 방향', d.direction.earn);
  row('곁에 두면 좋은 사람', d.direction.drawn);
  // 일을 키우려면(자미 관록궁)은 리포트처럼 "잘 맞는 일"과 같은 갈래일 때만 — 다르면 직업 말이 엇갈린다
  const workFits = careerFocus(r).workFits;
  for (const [which, name] of [['career', '일을 키우려면'], ['money', '돈을 키우려면'], ['spouse', '앞으로 함께할 사람'], ['children', '자녀와의 관계']]) {
    if (which === 'career' && !workFits) continue;
    const e = ziweiPalaceEntry(r, which);
    if (e) L.push(`${name}: ${e.h} ${e.g} (조심: ${e.c})`);
  }
  L.push('### 알아 두면 좋은 나');
  row('성격', d.know.p);
  row('일할 때', d.know.work);
  row('돈을 쓰는 습관', d.know.spend);
  row('관계 속에서', d.know.rel);
  L.push('### 조심해야 할 것');
  row('지금 시기에', sn?.cur?.e?.c);
  row('늘 조심할 것', d.caution.careful);
  row('지켜야 할 원칙', d.caution.principles);
  L.push('### 앞으로 마주할 중요한 일 (무슨 일이, 어떤 모양으로, 어떻게 대비할지 — 나이는 무렵으로만)');
  for (const it of lifeEventItems(r)) L.push(`- ${it.when} · ${it.title}: ${it.what} 대비: ${it.prep}`);
  L.push('위 내용은 손님이 받은 리포트에 실린 해석이다. 무엇을 물어도 이것을 먼저 근거로 쓰고, 리포트와 반대되는 말을 하지 말 것. 문장을 그대로 베끼지 말고 질문에 맞게 풀어서 말할 것.');
  return L.join('\n');
}

export function buildContext(form, r, f = null) {
  const out = [];
  const { chart, input, synthesis: s } = r;

  // ── 기본 ──
  out.push('## 기본');
  // AI 전송 문맥에는 직접 식별자인 이름을 넣지 않는다.
  out.push([form.gender === 'male' ? '남성' : '여성', `만 ${input.age}세`]
    .filter(Boolean).join(' · '));
  out.push(`출생 정보는 브라우저에서 계산했고, AI에는 계산 결과만 전송한다. 올해 이동 방위: ${input.moveDirection}쪽`);
  out.push(
    `사주 연도 ${chart.sajuYear}년 ${chart.zodiac}띠` +
    (chart.sajuYear !== form.year
      ? `  ※ 입춘 전 출생으로 명리 연도는 ${chart.sajuYear}년으로 본다`
      : '')
  );
  if (!input.timeKnown) {
    out.push('※ 출생 시각을 몰라 시주가 없다. 자미두수·육임·홍국기문은 계산하지 않았고 나머지도 정확도가 떨어진다.');
  }
  if (input.pillarBasis) {
    const b = input.pillarBasis;
    const part = (x) => (b.dayDiffers ? `${x.day.hanja}일 ${x.hour.hanja}시` : `${x.hour.hanja}시`);
    const usedStd = input.timeBasis === 'std';
    out.push(`※ 시 경계 출생: 진태양시 기준 ${part(b.tst)}${usedStd ? '' : '(이 명반)'} · 일반 만세력 방식(표준시 30분 보정) 기준 ${part(b.common)}${usedStd ? '(이 명반 — 사용자가 이 기준을 골랐다)' : ''}. ` +
      '사용자가 다른 앱과 시주가 다르다고 하면 이 차이를 설명하고, 어느 한쪽을 정답으로 단정하지 말 것.');
  }
  out.push('');

  // ── 리포트와 같은 해석 사전 ──
  const dictText = formatDict(r);
  if (dictText) { out.push(dictText); out.push(''); }

  // ── 체계별 ──
  out.push('## 열다섯 체계');
  out.push('');
  for (const sys of r.results) {
    out.push(`### ${sys.name}${sys.hanja ? ` (${sys.hanja})` : ''}`);
    out.push(sys.headline);
    const folded = foldFacts(sys.facts, FACTS_MAX, sys.id);
    if (folded) out.push(folded);
    // 부처궁·관록궁·올해 열린 방위 같은 해석은 facts가 아니라 readings에만 있다
    for (const v of sys.readings ?? []) {
      out.push(`- ${v.title}: ${String(v.text).replace(/\n+/g, ' ')}`);
    }
    if (sys.confidence < 1) {
      out.push(`※ 재료가 부족해 종합 반영 ${Math.round(sys.confidence * 100)}%`);
    }
    out.push('');
  }
  if (r.skipped?.length) {
    out.push(`계산하지 못한 체계: ${r.skipped.map((x) => x.system).join(', ')} — ${r.skipped[0].reason}`);
    out.push('');
  }
  const colors = formatColors(r);
  if (colors) { out.push(colors); out.push(''); }

  // ── 종합 ──
  out.push('## 종합');
  // 합의도·겹친 낱말·합산 오행은 싣지 않는다. 체계마다 상징표가 다른 꼬리표를 센 값이라
  // 모델이 "열다섯 중 일곱이 인내"처럼 한 낱말로 체계를 끌어모았다(외부 검증 11~14번).
  // 합산 오행도 셈법이 다른 체계를 그냥 더한 것이라 사주 오행과 어긋나 보인다.
  out.push('체계끼리 공통점을 말할 때는 꼬리표를 세지 말고, 각 체계의 계산값(궁·별·괘·배치)이 그 뜻을 실제로 가리키는지 하나씩 확인한다. 오행은 사주 줄의 값만 쓴다.');
  // 날 값은 싣지 않는다 — 기질은 다섯 축 모두 평균이 양(+)이고("0이 중립"이 아니었다), 영역은 평균 48~57 · 표준편차 2~3에
  // 건강이 무작위 명반의 96%에서 꼴찌였다(체계들의 계산식이 건강을 늘 낮게 낸다). 명반 평균 대비(표준편차)만 싣는다(data/natalBaseline.js)
  const sz = (z) => (z == null ? '?' : `${z > 0 ? '+' : ''}${z}`);
  out.push(`기질(명반 평균 대비, 표준편차) ${Object.entries(s.traits).map(([k, v]) => `${k}${sz(v.z)}`).join(' ')}  — ±1.5 밖만 뚜렷, 그 안은 보통`);
  out.push(`영역(명반 평균 대비, 표준편차) ${s.ranked.slice().sort((a, b) => (b.z ?? 0) - (a.z ?? 0)).map((d) => `${d.key}${sz(d.z)}`).join(' ')}`
    + '  — ±1 밖만 이 명반에서 두드러진 분야. 영역끼리 날 점수로 순위를 매기지 않는다');
  if (s.summary?.length) out.push(`요약 — ${s.summary.join(' ')}`);
  out.push('');

  // ── 시기 ──
  if (f) {
    const t = f.today;
    out.push(`## 시기 운세 (기준일 ${t.y}년 ${t.m}월 ${t.d}일)`);
    out.push('');
    for (const [label, block] of [['오늘', f.day], ['이번 달', f.month], ['올해', f.year]]) {
      const gz = block.period.ruling;
      out.push(
        `${label} ${block.period.label} · ${gz.hanja}(${gz.kr}) — ` +
        AREAS.map((a) => `${a.replace('운', '')}${block.areas[a].score}`).join(' ')
      );
      out.push(`  ${vsUsual(block, label === '오늘' ? 'day' : label === '이번 달' ? 'month' : 'year')}`);
      const top = block.results
        .slice()
        .sort((x, y) => (y.areas?.총운 ?? 0) - (x.areas?.총운 ?? 0))
        .slice(0, 4)
        .map((x) => `${x.name}(${x.headline})`)
        .join(', ');
      out.push(`  주요 근거: ${top}`);
      // 화면의 오늘·이달의 운세와 같은 문장 — 그날·그달 기운이 이 사람에게 무엇인지, 내 일지와 무엇을 맺는지
      if (label !== '올해') {
        const fl = periodFlow(r, block, label === '오늘' ? 'day' : 'month');
        if (fl?.theme) out.push(`  화면에 보인 ${label}의 결: ${fl.theme}${fl.seat ? ` ${fl.seat}` : ''}`);
        if (fl?.areas?.length) out.push(`  화면에 보인 분야별 조언: ${fl.areas.map(([a, t]) => `${a.replace('운', '')} — ${t}`).join(' / ')}`);
      }
    }
    out.push('');
    out.push('올해 열두 달 (절기 기준)');
    out.push(
      f.timeline
        .map((m) => `${m.from.m}/${m.from.d}~ ${m.gz.hanja} ${m.score}`)
        .join('  ')
    );
    // 연간 평균이 무난해도 특정 절기에는 건강 흐름이 크게 내려갈 수 있다.
    // AI가 연간 점수 하나로 그 저점을 지워버리지 않도록 별도 근거로 준다 — 다만 평소(같은 분야의 명반·날짜 기준선)보다
    // 낮은 달만. 예전에는 열두 달 가운데 낮은 세 달을 늘 실어, 건강이 무난한 사람에게도 "먼저 짚을 구간"이 생겼다
    const healthLow = liveMonths(f.timeline, f.today)
      .filter((m) => m.areas.건강운?.score != null && areaBand('건강운', m.areas.건강운.score, 'month') === 'low')
      .sort((a, b) => a.areas.건강운.score - b.areas.건강운.score)
      .slice(0, 3)
      .map((m) => `${m.from.m}월 ${m.from.d}일 이후`)
      .join(' / ');
    out.push(healthLow
      ? `올해 건강 흐름이 평소보다 낮은 절기: ${healthLow}. 연간 평균이 무난하더라도 건강 질문에서는 이 구간을 먼저 짚을 것.`
      : '올해 건강 흐름이 평소보다 낮은 절기: 없음.');
    out.push('※ 점수는 열다섯 체계 평균을 눈금만 벌린 값이다. 분야마다 평균이 달라(건강은 낮게·학업은 높게 나오는 눈금) 분야끼리 점수를 견주지 않는다 — '
      + '"평소 대비"(같은 분야를 무작위 명반·날짜와 견준 값)로 높고 낮음을 말하고, 같은 분야 안에서 달끼리는 견줘도 된다.');
    out.push('');
  }

  // ── 다층 해석 근거 ──
  // 위까지는 체계별 결과를 늘어놓은 것이고, 여기서부터는 그걸 센 것이다.
  // 모델이 "몇 개가 같은 말을 하는가"를 눈대중으로 세면 매번 답이 달라지므로
  // 세는 일은 코드가 하고 개수만 넘긴다.
  out.push(formatMultilayer(buildMultilayer(r, f)));
  out.push('');

  // ── 이동 방위 ──
  // "어디로 옮길까"에 방위만 주면 모델이 도시를 지어낸다. 거주지에서 그 방위에
  // 실제로 있는 도시를 좌표로 골라 둔다. 구성학 연반은 입춘에 바뀌므로 내년 것도 싣는다.
  out.push(`## 이동 방위와 도시 후보 (거주지 ${input.home.name} 기준, 구성학 연반)`);
  for (const year of [input.currentYear, input.currentYear + 1]) {
    const d = yearDirections(input.sajuYear, year);
    const bad = new Set(d.bad.map((x) => x.dir));
    const good = d.good.filter((x) => !bad.has(x.dir));
    out.push(`${year}년(입춘~이듬해 입춘)`);
    out.push(good.length
      ? good.map((x) => {
          const near = candidatesToward(input.home, DIR8.indexOf(x.dir) * 45, { spread: 22.5, limit: 3 });
          return `- 열린 방위 ${x.dir}: ${near.length ? near.map((c) => `${c.name}(${c.km}km)`).join(', ') : '목록에 해당 도시 없음'}`;
        }).join('\n')
      : '- 열린 방위 없음 — 큰 이동보다 자리를 지키는 해');
    if (d.bad.length) {
      out.push(`- 피할 방위: ${d.bad.map((x) =>
        `${x.dir}(${x.kind}${x.overlap ? ` · 흉방 ${x.overlap}개 겹침` : ''})`).join(', ')}`);
      out.push('  ※ 세파는 구성 배치가 아니라 그 해 간지에서 나온다 — 근거가 다른 흉방이라'
        + ' 겹칠 수 있다. **겹쳤다는 사실만 말하고 "두 배로 나쁘다"로 세지 말 것.**'
        + ' 그리고 방위는 계산값이지만 **도시 이름은 그 방위를 지도에 대 본 추정**이다.');
    }
  }
  out.push('도시는 방위에 맞는 후보일 뿐 운세가 특정 도시를 고른 것이 아니다. 동네·회사까지 단정하지 말 것.');
  if (input.atJD) out.push(monthBoardSection(input));
  out.push('');

  // ── 타고난 구성 ──
  // 시기 점수는 '그 시기'를 재는 값이라, 구조가 무너진 명반도 평범하게 나온다.
  // 사람의 삶에 실제로 들어맞은 건 늘 이쪽이었다. 그래서 따로 싣는다.
  const st = structureReading(r.input, r.chart);
  const pat = patternReading(r.input, r.chart);
  if (st.lines.length || pat.length) {
    out.push('## 타고난 구성 (원국을 그대로 읽은 것 — 시기와 무관하게 평생 간다)');
    if (st.head) out.push(st.head);
    for (const t of st.lines) out.push(`- ${t}`);
    for (const x of pat) out.push(`- ${x.name}: ${x.text}`);
    out.push('');
  }

  // ── 내면과 금기 ──
  // 사람이 가장 세게 반응하는 자리다. 모델이 이걸 모르면 앞날 이야기만 한다.
  const inner = innerReading(r.input, r.chart);
  if (inner.length) {
    out.push('## 내면 (원국의 십신 분포에서 읽은 것)');
    for (const x of inner) out.push(`- ${x.title}: ${x.text}`);
    out.push('');
  }
  const taboo = tabooReading(r.input, r.chart);
  if (taboo.length) {
    out.push('## 이 사람에게 되풀이되기 쉬운 패턴 (금지가 아니라 경향이다. 명령하듯 옮기지 말 것)');
    for (const x of taboo) out.push(`- ${x.head}: ${x.text}`);
    out.push('');
  }

  // ── 대운 ──
  const daeun = computeDaeun(r.chart, r.input.isMale, r.input.jdUT);
  if (daeun?.list?.length) {
    out.push('## 대운 (십 년 단위)');
    out.push(daeun.list
      .map((p) => `${p.fromAge}~${p.toAge}세 ${p.hanja}(${p.kr})`)
      .join(' · '));
    out.push('');
  }

  // ── 연도별 ──
  // "2019년에 무슨 일 있었나요" 같은 질문에 답하려면 해마다의 값이 있어야 한다.
  if (f) {
    const tl = yearTimeline(r.input, r.chart,
      Math.max(r.input.sajuYear + 8, f.today.y - 15), f.today.y + 10);
    out.push('## 연도별 (지난 해는 맞춰보는 자리, 앞으로는 준비하는 자리)');
    for (const x of tl) {
      out.push(`${x.year}(${x.age}세) ${x.gz.hanja} [${x.tag}]` +
        `${x.bond ? ' 인연' : ''}${x.daeunFrom ? ' 대운시작' : ''} — ${x.text}` +
        // 어느 지지끼리 부딪쳤는지 — 근거를 댈 수 있게 괄호로 짧게 붙인다
        `${x.hit?.pair ? ` (${x.hit.pair})` : ''}`);
    }
    out.push('특정 연도를 물으면 위 줄을 근거로 답할 것. 지난 해는 단정해서 말하고, 앞날은 경향으로 말할 것.');
    out.push('');
  }

  // ── 일자별 달력·수술 택일은 여기 없다 ──
  // 120일 표(약 2,800자)와 수술 택일 후보(약 1,500자)를 모든 질문에 실어 보냈는데,
  // 쓰이는 것은 날짜를 묻는 질문뿐이었다. 지금은 `dayContext()` 가 날짜 질문에만 focus 로 붙는다.

  // ── 평생 축 ──
  // 여기가 없어서 모델이 "내년 어때요"에 분위기로만 답했다. 대운·다샤·ZR 처럼
  // **경계가 확정 계산인** 구간을 그대로 실어 주면, 지어내지 않고도 연도를
  // 말할 수 있다. 사람마다 고정이라 캐시에 함께 태워도 값이 붙지 않는다.
  out.push(formatLife(input, r.chart));
  out.push('');
  // **분야 구획(자녀·배우자·직업·재물·주거·학업·건강)과 절기월 표는 여기 없다.**
  // 이 덩이는 캐시에 태우는 자리인데, 일곱 분야를 다 실으니 자녀를 물어도
  // 재물·건강까지 매번 따라가 캐시 덩어리가 47,600자까지 불었다. 캐시가
  // 만료될 때마다(5분) 그만큼을 다시 쓰느라 질문 한 번에 944원이 나갔다.
  // 지금은 `domainSections()` 가 질문에 걸린 분야만 만들어 focus 로 보낸다.
  out.push(formatSchools());
  out.push('');

  out.push('## 읽는 법');
  out.push(FUTURE_RULE);
  out.push('위 값은 모두 천문 계산으로 구한 것이다. 간지·절기·음력·행성 위치를 다시 계산하지 말고 그대로 쓸 것.');
  out.push('체계마다 보는 대상이 다르므로 결론이 갈릴 수 있다. 갈리면 갈린다고 말할 것.');
  out.push('"평생 구간" 표의 시작·끝 연도는 확정 계산이다. **연도를 물으면 이 표에서 골라 답하고, 표에 없는 해를 지어내지 말 것.** 구간이 바뀌는 해를 물으면 "둘 이상이 함께 바뀌는 해"를 쓸 것.');
  out.push('다만 **구간의 경계가 곧 사건은 아니다.** "○○년에 두 구간이 함께 바뀐다"까지가 계산이고, "그래서 이직한다"는 계산이 아니다. 구간과 그 구간에 든 것을 말하되 사건을 단정하지 말 것.');
  out.push('**달을 짚지 말 것.** 해까지만 단정하고, 굳이 달을 물으면 "이 해 안에서 굳이 꼽자면"이라고 밝히고 순위로만 답할 것.');
  out.push('**양쪽을 다 말하는 문장을 쓰지 말 것.** "정리하면서 동시에 결실이 나오는 해"처럼 쓰면 틀릴 수가 없어서 아무 말도 아니다. 체계끼리 갈리면 누가 어느 쪽인지 밝힐 것.');
  out.push('**좋은 해·나쁜 해로 말하지 말 것.** \'전성기\'·\'화려한 시기\' 같은 말을 쓰지 않는다. 충이 많으면 나쁘다는 것은 유파가 갈리고 이 사이트가 검증한 적이 없다. 대신 **어디가** 부딪히는지를 말할 것 — 재성이 부딪히는 것과 배우자궁이 흔들리는 것은 전혀 다른 이야기이고 그 구별은 확정 계산이다.');
  out.push('"다층 해석 근거"에 적힌 개수와 구간은 이미 센 것이다. 다시 세지 말고 그대로 쓸 것. 거기에 없는 달·구간을 만들어내지 말 것.');

  return out.join('\n');
}

/**
 * 질문이 짚은 하루의 운 — "내일 수술", "다음 주 금요일 면접"처럼 날이 정해진 일을 물을 때만 붙인다.
 * 120일 표 전체(약 4천 자)가 아니라 그날 한 줄짜리 묶음이라 짧다. 화면의 '오늘의 운세'와 같은 계산(readDay·periodFlow).
 * @param {{y,m,d,label}} day router.targetDayOf 결과
 */
export function targetDayContext(form, r, day) {
  if (!form || !day) return '';
  try {
    const block = readDay(form, day);
    const row = dayRange(r.input, r.chart, { y: day.y, m: day.m, d: day.d }, 1)[0];
    const gz = block.period.ruling;
    const out = [`## 그날 운 — 질문이 짚은 날: ${day.label} (${day.y}년 ${day.m}월 ${day.d}일${row ? `, ${row.weekday}요일` : ''})`];
    out.push(`${gz.hanja}(${gz.kr})일 — ` + AREAS.map((a) => `${a.replace('운', '')}${block.areas[a].score}`).join(' '));
    out.push(vsUsual(block, 'day'));
    const top = block.results.slice().sort((x, y) => (y.areas?.총운 ?? 0) - (x.areas?.총운 ?? 0)).slice(0, 4)
      .map((x) => `${x.name}(${x.headline})`).join(', ');
    if (top) out.push(`주요 근거: ${top}`);
    const fl = periodFlow(r, block, 'day');
    if (fl?.theme) out.push(`그날의 결: ${fl.theme}${fl.seat ? ` ${fl.seat}` : ''}`);
    if (fl?.areas?.length) out.push(`분야별: ${fl.areas.map(([a, t]) => `${a.replace('운', '')} — ${t}`).join(' / ')}`);
    if (row) {
      const t = row.taekil;
      const tags = [t.good ? '황도(일이 잘 풀리는 날)' : '흑도(조심하는 날)', t.cheonui ? '천의(치료·수술에 쓰는 날)' : '',
        t.clashDay ? '일지충(본인과 부딪치는 날)' : '', t.clashYear ? '띠충' : '', ...row.sinsal].filter(Boolean).join(' · ');
      out.push(`택일 표시: ${tags} · 일반 등급 ${row.grade}`);
    }
    try {
      const p = block.period, g = goodDirectionsOn(r.chart.sajuYear, p.sajuYear, p.sectorIndex, day.y, day.m, day.d);
      out.push(`구성학 그날의 판(일반): 그날의 별 ${dailyStar(day.y, day.m, day.d)} · ` +
        (g.myDir === '중앙' ? '본명성이 중궁에 갇히는 날(사방이 막힘 — 큰 결정·먼 이동은 미룸)' : `본명성 자리 ${g.myDir}`) +
        ` · 그날 움직이기 좋은 방향 ${g.day.join('·') || '없음'} · 연반·월반까지 모두 열린 방향(이사·여행용) ${g.all.join('·') || '없음'}`);
    } catch { /* 방위가 없어도 그날 운은 간다 */ }
    out.push('이 구획이 그 일에 대한 1차 근거다. 점수는 순서로만 쓰고 숫자를 옮기지 말 것. 그날 흐름을 바탕으로 그 일이 어떤 결로 풀리기 쉬운지, 무엇을 챙기면 좋은지를 구체적으로 말할 것.');
    return out.join('\n');
  } catch { return ''; }
}

/**
 * 가족(부모·형제·시댁)을 물었을 때 — 시기표 분야가 따로 없어 볼 자리를 일러 둔다.
 */
export const FAMILY_NOTE = '## 가족 관계 질문\n가족(부모·형제·시댁)을 물었다. 명반 문맥에서 자미두수 부모를 보는 자리·형제를 보는 자리(와 그 자리의 별·표시), 사주의 가족 자리(년주·월주)와 육친 줄, 서양 4하우스(집안)·10하우스(부모)를 먼저 근거로 쓸 것. 직업·재물 구획이 있어도 끌어다 쓰지 말 것.';

/**
 * 날짜를 고를 때만 붙이는 구획 — 120일 일자별 표, 영역별로 앞서는 날, 수술·시술 택일 후보, 택일 규칙.
 * 캐시되는 명반 문맥(buildContext)에서 떼어 냈다. ai.js 의 focusFor 가 날짜 질문(router needsDay)에만 붙인다.
 * 이 표가 없으면 모델은 날짜를 물어도 "11월 초쯤"이라고밖에 답하지 못한다 — 날짜 질문에는 꼭 실린다.
 */
export function dayContext(r, f) {
  const out = [];

  // 이 표가 이 파일에서 두 번째로 중요한 대목이다. 없으면 모델은 날짜를
  // 물어도 "11월 초쯤"이라고밖에 답하지 못한다 — 없는 날을 지어내지 않으려면
  // 그럴 수밖에 없다. 등급은 이 구간 안에서의 순위다.
  if (!f) return '';
  {
    const days = dayRange(r.input, r.chart, f.today, 120);
    out.push(`## 일자별 (${f.today.y}년 ${f.today.m}월 ${f.today.d}일부터 120일)`);
    out.push('형식: 월/일(요일) 일진 등급 [황도|흑도] [천의=치료·수술에 쓰는 날] [일지충=본인과 부딪치는 날] 신살 [이사길방=구성학 연반·월반·일반이 모두 열린 방향] [팔방색=본명성이 그날 중궁에 갇힘]');
    out.push(yearNote(days));
    for (const x of days) {
      const t = x.taekil;
      const tags = [
        t.good ? '황도' : '흑도',
        t.cheonui ? '천의' : '',
        t.clashDay ? '일지충' : '',
        t.clashYear ? '띠충' : '',
        ...x.sinsal,
      ].filter(Boolean).join(' ');
      let dir = '';
      try {
        const p = makePeriod('day', { y: x.y, m: x.m, d: x.d });
        const g = goodDirectionsOn(r.chart.sajuYear, p.sajuYear, p.sectorIndex, x.y, x.m, x.d);
        dir = g.myDir === '중앙' ? ' 팔방색' : g.all.length ? ` 이사길방 ${g.all.join('·')}` : '';
      } catch { /* */ }
      out.push(`${x.m}/${x.d}(${x.weekday}) ${x.gz.hanja} ${x.grade} ${tags}${dir}`);
    }
    out.push('');

    // 해를 넘기는 구간이라 월·일이 아니라 원래 순서로 되돌려야 한다
    const order = new Map(days.map((x, i) => [x, i]));
    const tops = (key, n = 5) => days.slice()
      .sort((a, b) => b[key] - a[key]).slice(0, n)
      .sort((a, b) => order.get(a) - order.get(b))
      .map((x) => `${x.m}/${x.d}`).join(', ');
    out.push('120일 가운데 영역별로 앞서는 날');
    out.push(`재물 ${tops('wealth')} · 관계 ${tops('love')} · 일 ${tops('work')} · 몸 ${tops('health')}`);
    out.push('');

    // 수술 후보는 일반 일진과 별도로 근거를 모으되, 절대 순위로 고정하지 않는다.
    // 천의·황도·원국/대운 관계·건강 흐름을 내부 참고점수로 합쳐 후보를 정리한다.
    const surgery = rankSurgeryDays(r.input, r.chart, days);
    const topSurgery = surgery.candidates.slice(0, 10);
    out.push('## 수술·시술 택일 참고 후보');
    out.push('아래는 사이트 내부 규칙으로 계산한 참고 후보다. 확정 택일이나 통서 전체의 판정으로 표현하지 말 것.');
    out.push('내부 점수는 일지충·양인 제외 후 천의·황도 가점, 원국/대운 충·형·해·파 감점, 절기월·당일 건강 흐름과 일반 일진을 함께 반영한다.');
    out.push('천의는 일부 택일법의 치료 관련 참고 신호일 뿐 求醫/治病 宜忌·十二直·통서 전체와 동일하지 않다. 외부 자료나 사용자가 제시한 다른 산법이 있으면 내부 후보와 분리해 비교하고, 내부 순위를 절대값처럼 방어하지 말 것.');
    for (const [i, x] of topSurgery.entries()) {
      const s = x.surgery;
      const t = s.daeunTransition;
      const trans = t
        ? ` · 대운전환 약 ${Math.abs(t.delta)}일 ${t.delta < 0 ? '전' : '후'}(${t.from}→${t.to}, 약 ${t.date.y}.${t.date.m}.${t.date.d})`
        : '';
      out.push(
        `${i + 1}순위 ${x.y}.${x.m}.${x.d}(${x.weekday}) ${x.gz.hanja} · ` +
        `${s.cheonui ? '천의' : '천의 아님'} · ${s.hwangdo ? '황도' : '흑도'} ${s.hwangdoName} · ` +
        `참고점수 ${s.referenceScore} · 충감점 ${s.clashPenalty} · 형해파감점 ${s.minorPenalty} · ` +
        `대운 ${s.activeDaeun?.hanja ?? '없음'} · 절기월 건강 ${s.monthHealth} · 당일 건강 ${s.dayHealth} · 일반등급 ${x.grade}${trans}` +
        (s.branchRisk.length ? ` · 지지관계 ${s.branchRisk.map((r) => `${r.label}${r.relation}`).join(', ')}` : '')
      );
    }
    out.push('※ 이 순위는 전통 택일 규칙을 사이트 내부 기준으로 정렬한 것이며, 실제 수술의 안전성·예후를 예측하는 의학적 근거는 아니다. 실제 날짜는 집도의와 병원의 판단을 우선할 것.');
    out.push('');
  }
  out.push('날짜를 물으면 위 일자별 표에서 실제 날짜를 골라 답할 것. 표에 있는 날은 이미 계산된 날이므로 지어내는 것이 아니다. "월 초"처럼 뭉개지 말고 "11월 3일(화)"처럼 날짜와 요일을 적고, 왜 그 날인지 한 줄로 밝힐 것. 두세 개를 우선순위대로 주고, 함께 피할 날도 같이 적을 것.');
  out.push('택일의 기준: 몸에 손대는 일(수술·시술·치료 시작)은 위의 "수술·시술 택일 참고 후보"를 1차 자료로 쓴다. 일지충·양인은 강하게 제외하고, 천의·황도·원국/대운 충형파해·건강 흐름·일반 일진을 함께 본다. 천의나 황도 하나만으로 확정하지 말고, 외부 통서·十二直·求醫/治病 자료가 주어지면 서로 다른 기준으로 구분해 설명한다. 내부 참고순위를 "확정", "재정렬 불가", "이 기준이 정답"처럼 표현하지 말 것. 계약·문서·면접은 황도와 일반 등급을 함께 보고, 이사·출발은 역마, 부탁·지원 요청은 천을을 참고한다.');
  out.push('표 밖의 날짜(120일 이후)를 물으면 그때는 월·절기 단위로만 답하고 표가 거기까지 없다고 한 줄로 밝힐 것.');
  return out.join('\n');
}

/**
 * 답의 방향 — 리포트와 같다. "어떤 사람인가"로 끝내지 말고 "그래서 앞으로 어떻게"까지.
 * (피드백: 리포트가 전부 내가 어떤 사람인지만 말한다 → 가야 할 방향·알아 둘 것·조심할 것으로)
 */
const FUTURE_RULE = '**답은 앞을 향하게 할 것.** 성향이나 구조를 설명하는 데서 멈추지 말고, 그래서 앞으로 (1) 어느 쪽으로 가면 좋은지 (2) 알아 두면 결정에 도움이 되는 것 (3) 조심할 것 을 구체적인 행동으로 말할 것. 성격을 물어도 "이런 사람입니다"로 끝내지 말고 "그래서 이렇게 쓰면 좋습니다"까지 갈 것. 지난 일은 앞을 설명할 때만 짧게 쓸 것. '
  + '**앞날의 일을 물으면 위 "앞으로 마주할 중요한 일" 목록이 먼저다.** 리포트에 실린 사건이니 그 사건을 근거로 무슨 일이 → 어떤 모양으로 → 어떻게 대비할지 순서로 답하고, 시기는 목록의 "무렵"까지만 말할 것. 목록에 없는 사건을 새로 단정하거나 목록과 반대되는 말을 하지 말 것.';

/** 사람이 처음 열었을 때 자동으로 받는 전체 풀이 요청문 — 리포트 맨 위 카드와 같은 순서 */
export const READING_PROMPT =
  '위 명반을 바탕으로 이 사람의 전체 풀이를 써 주세요. ' +
  '소제목을 넣어 (1) 지금 어떤 시기인가 (2) 앞으로 가야 할 방향 (3) 알아 두면 좋은 것 (4) 조심해야 할 것 (5) 앞으로 마주할 중요한 일 순으로 정리해 주세요. ' +
  '(5)는 리포트의 "앞으로 마주할 중요한 일" 목록에서 가장 큰 두세 가지를 골라 무슨 일이, 어떤 모양으로 오고, 어떻게 대비할지로 풀어 주세요. ' +
  '첫 문단은 이 사람이 어떤 사람인지 생활에서 알아볼 수 있는 장면으로 시작해 주세요. 행동 조언은 꼭 필요한 소제목에만 하나씩 붙이고, 모든 소제목을 행동으로 끝내지는 마세요. 신호가 엇갈리는 지점이 있으면 무엇이 다른지만 덧붙여 주세요.';

/**
 * 궁합용 명반 — 두 사람 것을 한 덩이로
 *
 * 개인용과 같은 이유로 만든다. "이 두 사람 궁합 봐줘"라고 물으면 모델이
 * 두 사람 사주를 각각 세우고 합·충까지 따져야 하는데, 그 앞단에서 이미
 * 틀린다. 여기서는 열다섯 체계가 견준 결과를 그대로 넘긴다.
 *
 * @param {object} formA 첫 번째 사람
 * @param {object} formB 두 번째 사람
 * @param {object} c     compareFortune 결과
 */
/**
 * 궁합 리포트와 같은 해석 — 두 사람의 기운 짝·배우자 자리, 각자의 사전 문장, 닮은 점·부딪치는 점.
 * 체계별 결과가 이미 이름으로 부르므로 같은 이름을 쓴다(이름이 없으면 첫째·둘째).
 */
function formatPairDict(formA, formB, c) {
  let rA, rB;
  try { rA = readFortune(formA); rB = readFortune(formB); } catch { return []; }
  const nA = formA.name || '첫째', nB = formB.name || '둘째';
  let v = null;
  try { v = buildCompatView(formA, formB, c); } catch { /* 축 점수만 빠진다 */ }
  // 한 사람이라도 기혼을 골랐으면 부부용 — 리포트와 같은 판단
  const married = [formA.marital, formB.marital].includes('married');
  const d = pairLoveDigest(rA, rB, nA, nB, v, { married });
  // 궁합 리포트와 같은 순서와 같은 제목
  const out = ['## 두 사람의 해석 (손님이 받은 궁합 리포트와 같은 내용 — 답은 이 내용을 바탕으로)'];
  if (married) out.push('두 사람은 이미 결혼한 부부다. 결혼을 할지·언제 할지, 연애 궁합인지 결혼 궁합인지를 다시 판정하지 말고, 함께 사는 지금과 앞으로를 기준으로 답할 것. 아이가 이미 있을 수 있으니 아이 수를 단정하지 말 것.');
  const sec = (title, rows) => { if (rows.length) out.push(`### ${title}`, ...rows.map((t) => `- ${t}`)); };
  sec(married ? '두 사람은 어떤 부부인가' : '연애 궁합인가, 결혼 궁합인가', [d.verdict.text, d.relation].filter(Boolean));
  sec(`${married ? '두 사람 사이의 설렘과 대화' : '연애할 때'} — 좋은 점`, d.dating.good);
  sec(`${married ? '두 사람 사이의 설렘과 대화' : '연애할 때'} — 아쉬운 점`, d.dating.bad);
  sec(`${married ? '함께 사는 일' : '결혼하면'} — 좋은 점`, d.marriage.good);
  sec(`${married ? '함께 사는 일' : '결혼하면'} — 아쉬운 점`, d.marriage.bad);
  sec(married ? '함께 살며 — 재산·육아·일' : '함께 산다면 — 재산·육아·일', d.home.map(([k, t]) => `${k}: ${t}`));
  sec('서로 배려할 점', d.care.map(([k, t]) => `${k}: ${t}`));
  sec('각자 고쳐야 할 점', d.fix.map(([k, t]) => `${k}: ${t}`));
  sec('자녀와 함께라면 (두 사람 궁합으로 본 권하는 말이다 — "몇 명을 낳게 된다"는 예측으로 바꿔 말하지 말 것)', d.kids.map(([k, t]) => `${k}: ${t}`));
  // 리포트의 사건 장과 같은 목록(각자의 일·목돈·이사 사건까지) — 시기 계산은 캐시를 다시 쓴다
  let events = [];
  try { events = pairEventItems(rA, rB, nA, nB, { married }); } catch { /* */ }
  sec('앞으로 두 사람이 마주할 중요한 일 (무슨 일이, 어떤 모양으로, 어떻게 대비할지)', events.map((it) => `${it.when} · ${it.title}: ${it.what} 대비: ${it.prep}`));
  out.push('');
  return out;
}

export function buildCompatContext(formA, formB, c, forecastA = null, forecastB = null) {
  const out = [];
  const s = c.synthesis;
  // 출생 시각을 모르는 사람이 있으면 1인 명반과 같은 문구를 적는다 — 서버가 사건 판정의 입력 완성도를 이 문구로 센다
  const who = (f, input) => `${f.gender === 'male' ? '남성' : '여성'} · ` +
    `출생 정보는 브라우저에서 계산했고, AI에는 궁합 계산 결과만 전송` +
    (input?.timeKnown === false ? ' · ※ 출생 시각을 몰라 시주가 없다(시주·자미두수는 견주지 못했다)' : '');

  out.push('## 두 사람');
  out.push(who(formA, c.A?.input));
  out.push(who(formB, c.B?.input));
  out.push('');
  out.push(...formatPairDict(formA, formB, c));

  out.push('## 체계별로 견준 결과');
  out.push('');
  for (const x of c.results) {
    out.push(`### ${x.name}`);
    // 체계 판정은 그 체계의 잣대다(후한 체계·박한 체계가 있다) — 보통의 두 사람과 견준 높이를 함께
    out.push(`${x.verdict} — ${x.headline}${x.z != null ? ` (무작위 두 사람 대비 ${x.z > 0 ? '+' : ''}${x.z} 표준편차)` : ''}`);
    // 1인 명반과 같은 근거 번호 — 두 사람을 견준 계산값(evidence.js pairLedger 와 같은 번호)
    const folded = foldFacts(x.facts, FACTS_MAX, x.id);
    if (folded) out.push(folded);
    for (const v of (x.readings ?? []).slice(0, 2)) {
      out.push(`${v.title}: ${String(v.text).replace(/\n+/g, ' ')}`);
    }
    out.push('');
  }
  if (c.skipped?.length) {
    out.push(`견주지 못한 체계: ${c.skipped.map((x) => x.system).join(', ')} — ${c.skipped[0].reason}`);
    out.push('');
  }

  out.push('## 종합');
  // 좋음·어려움은 체계마다 무작위 두 사람과 견줘 ±1 표준편차 밖인 것만 센다(compat.js) — 날 판정으로 세면 늘 좋다는 체계가 개수를 부풀렸다
  out.push(`견준 ${s.count}개 가운데 보통의 두 사람보다 좋게 본 것 ${s.buckets['좋음'].length}개(${s.buckets['좋음'].join(', ') || '없음'}), ` +
    `보통 수준 ${s.buckets['무난'].length}개, ` +
    `보통보다 어렵게 본 것 ${s.buckets['어려움'].length}개(${s.buckets['어려움'].join(', ') || '없음'})`);
  if (s.coreBuckets) {
    const cb = s.coreBuckets;
    out.push(`명반을 통째로 세우는 넷(사주·자미두수·점성술·베딕)만 세면 — 보통보다 좋음 ${cb['좋음'].length} / 보통 ${cb['무난'].length} / 보통보다 어려움 ${cb['어려움'].length}. 개수만 볼 때는 이쪽을 먼저 볼 것. 요일 하나로 보는 잣대와 여덟 항목을 따지는 잣대가 같은 한 표일 수 없다.`);
  }
  // best·worst 는 상위 셋 배열이다 — 예전에는 한 개로 읽어 "undefined: undefined"가 실렸다
  if (s.best?.[0]) out.push(`보통의 두 사람보다 가장 좋게 보는 곳 — ${s.best[0].name}: ${s.best[0].headline}`);
  if (s.worst?.[0]) out.push(`보통의 두 사람보다 가장 어렵게 보는 곳 — ${s.worst[0].name}: ${s.worst[0].headline}`);
  if (s.summary?.length) out.push(`요약 — ${s.summary.join(' ')}`);
  out.push('');

  // 궁합은 관계의 성질이고, 결혼 시기는 각자에게 들어오는 흐름을 겹쳐야 한다.
  // 같은 절기 순서의 월별 점수를 나란히 놓아 둘 다 편한 달만 추린다.
  if (forecastA && forecastB) {
    // 이미 지난 달은 고를 달이 아니다(liveMonths) — 두 사람 표는 같은 절기 순서라 첫째 표로 거른 달을 둘째 표와 맞춘다
    const live = new Set(liveMonths(forecastA.timeline, forecastA.today).map((m) => m.from));
    const months = forecastA.timeline.map((a, i) => {
      const b = forecastB.timeline[i];
      return {
        from: a.from,
        a: a.score,
        b: b?.score ?? 50,
        together: a.score + (b?.score ?? 50),
      };
    }).filter((m) => live.has(m.from));
    const best = months.slice().sort((a, b) => b.together - a.together).slice(0, Math.min(3, Math.ceil(months.length / 2)));
    const careful = months.slice().sort((a, b) => a.together - b.together).slice(0, Math.min(3, Math.floor(months.length / 2)));
    const describe = (x) => `${x.from.m}월 ${x.from.d}일 이후 (첫째 ${x.a}, 둘째 ${x.b})`;

    // 결혼·출산 시기는 사례 검증에서 떨어져 리포트에서 뺐다(docs/unse/rebuild-result.md) — AI도 같은 기준.
    // 이 표는 "언제 결혼할까"를 점치는 자료가 아니라, 이미 정한 일정을 올해 안에서 고를 때 쓰는 참고다.
    out.push('## 두 사람에게 함께 힘이 실리는 달 — 올해 안에서 일정을 고를 때만 참고');
    out.push(`기준 연도 ${forecastA.today.y}년. 아래 달은 절기 시작일 기준이고, 이미 지난 달은 뺐다(남은 달 ${months.length}개).`);
    out.push(`두 사람 모두에게 비교적 힘이 실리는 시기: ${best.map(describe).join(' / ') || '올해 남은 달 없음'}`);
    out.push(`두 사람 모두에게 부담이 될 수 있어 피하는 편이 좋은 시기: ${careful.map(describe).join(' / ') || '없음'}`);
    out.push('결혼·출산을 몇 년·몇 월에 하게 되는지 예측하는 데 쓰지 말 것(이 사이트의 사례 검증을 통과하지 못했다). 상견례·식장 예약처럼 두 사람이 이미 하기로 한 일의 날짜를 올해 안에서 고를 때만 이 표를 쓸 것.');
    out.push('');

    // 달까지만 알려주면 "가을쯤이 좋겠습니다"에서 끝난다. 실제로 사람들이
    // 묻는 건 예식 날짜, 상견례 날짜처럼 하루짜리다. 두 사람의 일진을
    // 각각 계산해 겹쳐두면 그 질문에 답할 수 있다.
    const dA = dayRange(c.A.input, c.A.chart, forecastA.today, 120);
    const dB = dayRange(c.B.input, c.B.chart, forecastB.today, 120);
    const RANK = { '아주 좋음': 5, '좋음': 4, '무난': 3, '조심': 2, '나쁨': 1, '특히 조심': 0 };
    const rows = dA.map((a, i) => {
      const b = dB[i];
      return {
        a, b, i,
        sum: (RANK[a.grade] ?? 3) + (RANK[b.grade] ?? 3),
        bad: a.taekil.clashDay || b.taekil.clashDay ||
             a.sinsal.includes('양인') || b.sinsal.includes('양인'),
      };
    });
    const label = (x) => {
      const tags = [x.a.taekil.good && x.b.taekil.good ? '둘 다 황도' : x.a.taekil.good || x.b.taekil.good ? '한쪽 황도' : '흑도'];
      if (x.bad) tags.push('한쪽에 충·양인');
      return `${x.a.m}/${x.a.d}(${x.a.weekday}) ${x.a.gz.hanja} 첫째 ${x.a.grade} / 둘째 ${x.b.grade} · ${tags.join(' ')}`;
    };
    // 120일은 해를 넘기므로 월·일로 정렬하면 1월이 9월 앞에 선다. 원래 순서로 되돌린다.
    const bestDays = rows.filter((x) => !x.bad).sort((x, y) => y.sum - x.sum).slice(0, 12)
      .sort((x, y) => x.i - y.i);
    const avoidDays = rows.filter((x) => x.bad).sort((x, y) => x.sum - y.sum).slice(0, 8)
      .sort((x, y) => x.i - y.i);

    out.push(`## 두 사람에게 같이 맞는 날 (${forecastA.today.y}년 ${forecastA.today.m}월 ${forecastA.today.d}일부터 120일)`);
    out.push('두 사람의 일진을 각각 계산해 겹친 것이다. 120일 안의 가까운 일정(상견례·여행·데이트)은 여기서 실제 날짜를 골라 답할 것. 결혼식·예식 날짜는 날짜 질문에 따로 붙는 "결혼식·예식 날짜 후보"(18개월)를 먼저 쓸 것 — 이 표에서 가장 가까운 날을 고르지 말 것.');
    out.push(yearNote(dA));
    for (const x of bestDays) out.push(`좋음 ${label(x)}`);
    for (const x of avoidDays) out.push(`피함 ${label(x)}`);
    out.push('');
    out.push('');
  }

  out.push('## 읽는 법');
  out.push(FUTURE_RULE.replace('성격을 물어도', '두 사람이 어떤지 물어도')
    .replace('"앞으로 마주할 중요한 일" 목록', '"앞으로 두 사람이 마주할 중요한 일" 목록'));
  out.push('위 값은 모두 천문 계산으로 구한 것이다. 간지·절기·음력·행성 위치를 다시 계산하지 말고 그대로 쓸 것.');
  out.push('체계마다 잣대가 다르다. 베딕 아쉬타쿠타처럼 혼인을 전제로 만든 잣대는 박하고, 요일 하나로 보는 체계는 후하다. 점수를 가로로 견주지 말 것.');
  out.push('궁합은 두 사람 사이의 경향이지 판결이 아니다. 헤어지라거나 결혼하라고 말하지 말 것. 두 사람의 앞날은 "앞으로 두 사람이 마주할 중요한 일" 목록의 사건과 "무렵"을 근거로 답할 것. 결혼·출산을 언제 하게 되는지는 예측하지 말고, 그 대신 목록에 있는 두 사람의 사건(관계를 공식적으로 묶는 일 등)이 있으면 그것을 말할 것. 아이를 낳으면 좋은지·몇 명이 좋은지 물으면 위 "자녀와 함께라면"의 권하는 말을 근거로 답하고, 리포트와 다른 수를 말하지 말 것. 이미 하기로 한 일의 날짜를 고를 때는 두 사람에게 함께 힘이 실리는 달, 같이 맞는 날 표에서 실제 날짜와 요일을 두세 개 골라 주고 피할 날도 함께 적을 것.');

  return out.join('\n');
}

/**
 * 결혼식·예식 날짜 후보 — 앞으로 열여덟 달, 달마다 두 사람에게 같이 맞는 주말 이틀.
 * 120일 표만 있으면 "결혼 날짜"를 물어도 다음 달 날짜를 골랐다(2026-10-19 사용자 지적). 예식은 보통 반년 이상 준비하므로
 * 멀리까지 달별로 싣고, 가까운 석 달은 따로 표시한다. 날짜 질문(ai.js pairFocus)에만 붙인다.
 */
export function weddingDayCandidates(A, B, months = 18, now = new Date()) {
  const today = todayKST(now);
  const span = months * 31;
  const dA = dayRange(A.input, A.chart, today, span), dB = dayRange(B.input, B.chart, today, span);
  const RANK = { '아주 좋음': 5, '좋음': 4, '무난': 3, '조심': 2, '나쁨': 1, '특히 조심': 0 };
  const byMonth = new Map();
  dA.forEach((a, i) => {
    const b = dB[i];
    if (!b || !/[토일]/.test(a.weekday)) return; // 예식은 대개 주말
    if (a.taekil.clashDay || b.taekil.clashDay || a.sinsal.includes('양인') || b.sinsal.includes('양인')) return;
    const score = (RANK[a.grade] ?? 3) + (RANK[b.grade] ?? 3) + (a.taekil.good && b.taekil.good ? 2 : a.taekil.good || b.taekil.good ? 1 : 0);
    const key = `${a.y}-${a.m}`;
    (byMonth.get(key) ?? byMonth.set(key, []).get(key)).push({ a, b, score, i });
  });
  const out = [`## 결혼식·예식 날짜 후보 — ${today.y}년 ${today.m}월부터 ${months}개월, 달마다 두 사람에게 같이 맞는 주말`];
  out.push('형식: 연/월/일(요일) 일진 · 첫째 등급 / 둘째 등급 · 황도. 일지충·양인이 한쪽에라도 있는 날은 뺐다.');
  let k = 0;
  for (const [key, list] of byMonth) {
    const top = list.sort((x, y) => y.score - x.score || x.i - y.i).slice(0, 2).sort((x, y) => x.i - y.i);
    const near = k++ < 3 ? ' (준비 기간이 짧은 가까운 석 달)' : '';
    out.push(`${key.replace('-', '년 ')}월${near}: ` + top.map(({ a, b }) => `${a.y}/${a.m}/${a.d}(${a.weekday}) ${a.gz.hanja} · ${a.grade} / ${b.grade}${a.taekil.good && b.taekil.good ? ' · 둘 다 황도' : ''}`).join(' , '));
  }
  out.push('결혼·예식 날짜를 물으면 **가장 가까운 날부터 고르지 말 것.** 사용자가 시기를 말했으면 그 시기 안에서, 말하지 않았으면 준비 기간에 맞는 달들에서 날짜 두세 개를 우선순위로 준다. 결혼할 해를 정해 주지 않는다 — "양쪽 켜짐"은 거의 매해이고, 판정 지표가 가른 해도 관계 신호가 센 해일 뿐 결혼하는 해가 아니다. 준비 기간(보통 6개월 이상)을 생각해 가까운 석 달 날짜는 "서두른다면"으로만 덧붙인다. 피할 날(일지충·양인)도 함께 말한다.');
  return out.join('\n');
}

/** 궁합 화면을 열었을 때 자동으로 받는 요청문 */
export const COMPAT_PROMPT =
  '위 결과를 바탕으로 두 사람의 궁합을 풀어 주세요. ' +
  '궁합 리포트와 같은 순서·같은 제목으로 소제목을 넣어 정리해 주세요 — 위 "두 사람의 해석"에 적힌 제목을 그대로 씁니다' +
  '(부부면 "두 사람은 어떤 부부인가 / 두 사람 사이의 설렘과 대화 / 함께 사는 일 / 함께 살며 — 재산·육아·일", ' +
  '아니면 "연애 궁합인가, 결혼 궁합인가 / 연애할 때 / 결혼하면 / 함께 산다면 — 재산·육아·일"), 이어서 서로 배려할 점, 각자 고쳐야 할 점, ' +
  '자녀와 함께라면, 앞으로 두 사람이 마주할 중요한 일 순서입니다. ' +
  '재산·육아·일은 리포트의 권하는 말을 바탕으로 누가 무엇을 맡으면 좋은지 구체적으로 풀어 주세요. ' +
  '자녀는 리포트의 권하는 말을 바탕으로 말하고, "몇 명을 낳게 된다"처럼 예측하지는 마세요. ' +
  '마주할 중요한 일은 목록에서 가장 큰 두세 가지를 골라 무슨 일이, 어떤 모양으로 오고, 어떻게 대비할지로 풀어 주세요. ' +
  '첫 소제목에서는 두 사람이 잘 맞기 쉬운 순간 하나와 엇갈리기 쉬운 순간 하나를 생활 장면으로 보여 주세요. 두 사람을 바꿔도 같은 결과면 한쪽에 성향을 붙이지 마세요. ' +
  '행동 조언은 꼭 필요한 소제목에만 하나씩 붙이고, 모든 소제목을 행동으로 끝내지는 마세요. ' +
  '신호가 엇갈리는 지점이 있으면 무엇이 다른지만 덧붙여 주세요.';

/**
 * 구성학 월반 — 이사·여행 방위는 연반과 월반이 **둘 다** 열려야 쓴다.
 * 연반만 주면 모델이 "다음 달 이사 방향"을 연반으로 확정해 버린다(외부 검증 6번 대비).
 * 지금 절월부터 석 달을 싣는다.
 */
export function monthBoardSection(input) {
  const out = [`## 구성학 월반 — 달마다 바뀌는 방위 (출발지 ${input.home.name}${input.homeGiven ? '' : ' — 거주지를 입력하지 않아 출생지로 대신했다'})`];
  let jd = input.atJD;
  for (let k = 0; k < 3; k++) {
    const sec = solarTermSector(jd);
    const a = fromJD(sec.startJD + 9 / 24), b = fromJD(sec.endJD + 9 / 24);
    const year = sec.index === 11 ? a.y - 1 : a.y;   // 丑월(소한~)만 양력 새해에 들지만 입춘 전이라 앞 해다
    const yd = yearDirections(input.sajuYear, year);
    const md = monthDirections(input.sajuYear, year, sec.index);
    const yBad = new Set(yd.bad.map((x) => x.dir)), mBad = new Set(md.bad.map((x) => x.dir));
    const yGood = new Set(yd.good.map((x) => x.dir).filter((d) => !yBad.has(d)));
    const both = md.good.map((x) => x.dir).filter((d) => !mBad.has(d) && yGood.has(d));
    const monthOnly = md.good.map((x) => x.dir).filter((d) => !mBad.has(d) && !yGood.has(d));
    out.push(`${a.m}/${a.d}~${b.m}/${b.d} (월반 중궁 ${md.center})`
      + ` · 연반·월반 모두 열림: ${both.length ? both.join('·') : '없음'}`
      + (monthOnly.length ? ` · 월반만 열림(연반은 아님): ${monthOnly.join('·')}` : '')
      + ` · 월반 흉방: ${md.bad.map((x) => `${x.dir}(${x.kind})`).join(', ')}`);
    jd = sec.endJD + 1;
  }
  out.push('이사 방위를 물으면 **연반·월반이 둘 다 열린 방위만** 길방으로 말한다. 둘 다 열린 방위가 없는 달은 "그 달은 맞는 방위가 없다"고 말할 것.');
  out.push('이사·출발 **날짜**까지 고를 때는 그날의 판(일반)도 열린 날이어야 한다 — 일자별 표의 "이사길방"에 그 방향이 있는 날을 고르고, "팔방색" 날은 피할 것. 하루짜리 외출·미팅 방향은 그날 운 구획의 "그날 움직이기 좋은 방향"(일반)으로 말할 것.');
  out.push('방위는 출발지 기준이다. 거주지를 입력하지 않았으면 출생지 기준이라는 것을 밝히고 실제 출발지를 확인하라고 할 것. 이사 날짜(절입일 전후)에 따라 월반이 바뀐다.');
  return out.join('\n') + '\n';
}
