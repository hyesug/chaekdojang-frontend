/**
 * verdict.js — 분야마다 판정 지표를 코드가 정한다 (신호 강도 · 후보 구분도 · 시기 정밀도 · 체계 일치)
 *
 * "직업 쪽이 강하게 켜진다"(신호 강도)와 "이직한다"(사건 판별)는 다른 말이다. 예전에는 지시문이 1위 후보를
 * 반드시 고르게 해, 엔진이 가르지 못하는 사건까지 답이 단정했다. 게다가 사건 추론이 날 결을 쓰던 때는 1위 후보와
 * 성향 축이 명반과 상관없이 같은 쪽으로 나왔다 — 무작위 명반 300개에서 직업 1위가 외부 이직 쪽 81%('현 직장 유지'는 0),
 * 결혼 1위 '결혼 논의' 94%, 조직규모 '더 제도화된 곳' 100%. 그 원인(결 낱말마다 기본량이 열 배 넘게 다름)은
 * 사건 추론이 결을 명반 평균 대비로 바꾸게 해 고쳤고(events.js normalizeTend), 구분도는 그 점수로 매긴다.
 *
 * 이름을 '후보 구분도'로 둔 까닭 — 실제 사건으로 검증하기 전이라 "이 명반에서 후보가 갈린다"는 뜻이지
 * 그 일이 일어난다는 뜻이 아니다(scripts/validate-verdict.mjs 가 라벨이 붙은 사례로 잰다).
 * 같은 명반·같은 질문이면 늘 같은 지표가 나오므로, 결론의 갈래를 모델이 아니라 코드가 정한다.
 * 화면·서버가 함께 쓰는 순수 함수만 둔다(DOM 없음).
 */
import { EVENT_BASELINE } from './data/eventBaseline.js';
import { groupedCandidates } from './eventGroups.js';
import { baselineFor } from './events.js';

/** 이 비율보다 흔한 1위·기울기는 이 사람을 가르지 못한다(표본의 30% 이상이 같은 값) */
export const COMMON_SHARE = 0.3;

/**
 * 후보 구분도(예전 이름 '사건 판별력')를 매기는 방식. 실제 사건으로 검증하기 전이라 "맞힌다"가 아니라 "이 명반에서 후보가 갈린다"는 값이다.
 *   share — 1위가 명반들 사이에서 드문가. 사건 추론이 날 결을 쓰던 때의 안전장치였다 — 그때는 모든 분야에서 96~100%가 '없음'이었다.
 *   z     — 후보 점수(정규화한 결로 매긴 것)를 명반 평균·표준편차로 나눠 1위와 구분도를 정한다. 지금은 이쪽이다(2026-11-27, 사용자 결정).
 *           사건 추론이 결을 정규화하므로(events.js normalizeTend) 흔한 1위를 따로 거를 필요가 없다.
 *           실제 사건 종류로 검증(scripts/validate-verdict.mjs)한 것은 아니다 — 사례 파일에 종류 라벨이 붙으면 잰다.
 */
export const DISCRIMINATION_MODE = 'z';
/** z 방식의 문턱 — 1위가 명반 평균보다 몇 표준편차 높고, 2위보다 몇 표준편차 앞서야 하는가(두 사람 판정 pairVerdict.js 도 같은 잣대) */
export const Z_CLEAR = { top: 1, gap: 0.5 }, Z_SLIGHT = { top: 0.5, gap: 0.25 };
/** 1·2위 차이 — 성향 축(events.js lean)과 같은 비율 잣대. 0.35 이상 뚜렷 · 0.12 이상 약간 · 그 밑은 팽팽 */
const CLEAR = 0.35, SLIGHT = 0.12;
const STRENGTH = { S: '강함', A: '강함', B: '보통', C: '약함' };
const pct = (x) => `${Math.round(x * 100)}%`;
const marginOf = (a, b) => (a <= 0 ? 0 : (a - Math.max(b, 0)) / (a + Math.max(b, 0)));

/**
 * 한 분야의 판정 지표.
 * @param {object} inf  events.js inferEvents 결과
 * @param {object} [tier] context.js tiers 의 그 분야 행
 * @param {object} [baseline] 기준표(시험용으로 바꿔 끼울 수 있다)
 * @param {'share'|'z'} [mode] 구분도를 매기는 방식(DISCRIMINATION_MODE)
 * @param {[number, number]} [asked] 질문이 짚은 해(router.js spanFromQuestion asked) — 가장 센 구간을 이 안에서 고른다
 * @param {number} [now] 지금(밀리초, Date.getTime) — 이미 끝난 구간은 가장 센 구간에서 뺀다
 */
export function verdictOf(inf, tier = null, baseline = EVENT_BASELINE, mode = DISCRIMINATION_MODE, asked = null, now = null) {
  const domain = inf.domain;
  // 사건 추론과 같은 기간 길이의 기준표로 견준다(1·2·3·5년 — events.js baselineFor)
  const base = baselineFor(domain, inf.years, baseline);
  const raw = groupedCandidates(domain, inf.candidates ?? []);
  const grouped = raw.some((c) => c.from);
  // z 방식은 1위를 "명반 평균보다 얼마나 높은가"로 다시 정한다 — 기준표에 평균·표준편차가 있는 후보만
  const zList = mode === 'z' && base?.stats
    ? raw.filter((c) => base.stats[c.name]?.sd > 0)
      .map((c) => ({ ...c, z: (c.score - base.stats[c.name].mean) / base.stats[c.name].sd }))
      .sort((x, y) => y.z - x.z)
    : null;
  const list = zList ?? raw;
  const [a, b] = list;

  // ── 후보 구분도 ──
  let discrimination;
  if (mode === 'z') {
    if (!zList?.length) {
      discrimination = { level: '없음', why: '명반들 사이의 기준선이 없어 이 사람에게서 두드러진다고 볼 수 없다' };
    } else {
      const gap = b ? a.z - b.z : a.z;
      const level = a.z >= Z_CLEAR.top && gap >= Z_CLEAR.gap ? '있음' : a.z >= Z_SLIGHT.top && gap >= Z_SLIGHT.gap ? '약함' : '없음';
      const zs = (x) => Math.round(x * 10) / 10;
      discrimination = { level, top: a.name, second: b?.name, z: zs(a.z), gap: zs(gap),
        why: level === '없음'
          ? `가장 두드러진 '${a.name}'도 명반 평균보다 ${zs(a.z)} 표준편차라 가를 만큼 벌어지지 않았다`
          : `1위 '${a.name}'가 명반 평균보다 ${zs(a.z)} 표준편차 높고 2위 '${b?.name}'보다 ${zs(gap)} 앞선다` };
    }
  } else if (!a || a.score <= 0) {
    discrimination = { level: '없음', why: '후보를 받치는 신호가 없다' };
  } else {
    const common = (grouped ? base?.groupTop : base?.top)?.[a.name];
    const margin = marginOf(a.score, b?.score ?? 0);
    if (common == null) {
      // 기준표에 없는 분야는 드문지 알 수 없다 — 두드러진다고 말하지 않는다
      discrimination = { level: '없음', why: '명반들 사이의 기준선이 없어 이 사람에게서 두드러진다고 볼 수 없다' };
    } else if (common >= COMMON_SHARE) {
      discrimination = { level: '없음', top: a.name, common,
        why: `1위 '${a.name}'가 명반 ${pct(common)}의 1위와 같다` };
    } else if (margin < SLIGHT) {
      discrimination = { level: '없음', top: a.name, second: b?.name, common,
        why: `1위 '${a.name}'와 2위 '${b?.name}'가 거의 같다` };
    } else {
      discrimination = { level: margin >= CLEAR ? '있음' : '약함', top: a.name, second: b?.name, common,
        why: `1위 '${a.name}'는 명반 ${pct(common)}에서만 1위, 2위 '${b?.name}'와 ${margin >= CLEAR ? '뚜렷이' : '조금'} 벌어진다` };
    }
  }

  // ── 이 사람에게서 두드러진 성향 축 ──
  // 정규화한 결로 읽은 축(inf.normalized)은 이미 "보통보다 어느 쪽으로 더한가"라 뚜렷·약간이면 남긴다.
  // 날 결로 읽은 축은 명반 대부분이 같은 쪽인 기울기를 기준표로 걸러 낸다(예전 방식)
  const distinct = (inf.attributes ?? []).filter((x) => x.lean && (x.strength === '뚜렷' || x.strength === '약간')
    && (inf.normalized || (base?.axes?.[x.key]?.[x.lean] ?? 1) < COMMON_SHARE))
    .map((x) => ({ key: x.key, lean: x.lean, strength: x.strength, s: x.s ?? null, common: base?.axes?.[x.key]?.[x.lean] ?? null }));

  // ── 시기 정밀도 — 달 순위는 검증에서 기준선을 넘지 못했다(aiContext.js formatMonths). 해·반기까지만 ──
  // 질문이 해를 짚었으면(asked) 가장 센 구간을 그 해 안에서 고른다. 라우터가 앞 한 해를 준비기로 붙여 계산하므로
  // 그냥 고르면 "2027년" 질문에 2026년 구간이 나온다 — 물은 해에 없을 때만 그렇다고 적고 앞 해 구간을 보인다
  const flat = new Set(inf.flatEvents ?? []);
  const engineTop = grouped ? a?.from : a?.name;
  const peakRow = (x) => (inf.rows ?? []).find((r) => r.key === x.peakKey);
  const rank = (x) => (inf.focusEvent ? (peakRow(x)?.fit ?? 0) : (peakRow(x)?.total ?? 0));
  const best = (ws) => ws.slice().sort((x, y) => (rank(y) - rank(x)) || ((peakRow(y)?.total ?? 0) - (peakRow(x)?.total ?? 0)))[0] ?? null;
  const inAsked = (x) => !asked || (x.fromYear >= asked[0] && x.fromYear <= asked[1]);
  // 이미 끝난 구간은 "가장 센 구간"이 아니다 — 계산 기간이 올해 초부터라 11월에 물어도 3월 구간이 뽑혔다(2026-11-27 검토)
  const notOver = (x) => now == null || endOf(x, inf.rows) > now;
  const all = (inf.windows?.length ? inf.windows : (inf.bestWindow ? [inf.bestWindow] : [])).filter(notOver);
  const passed = now != null && (inf.windows ?? []).some((x) => !notOver(x));
  const w = best(all.filter(inAsked)) ?? null;
  const before = !w && asked ? best(all) : null;
  const timing = !w
    ? (before
      ? { level: '해', why: `물은 해(${asked[0] === asked[1] ? asked[0] : asked.join('~')})에는 두드러진 구간이 없다 — 가장 센 구간은 그 앞 ${spanLabel(before)}(준비기)` }
      : { level: '해', why: passed ? '이 기간의 센 구간은 이미 지났고, 남은 기간에는 두드러진 구간이 없다' : '두드러진 구간이 없다' })
    : (discrimination.level !== '없음' && engineTop && flat.has(engineTop))
      ? { level: '해', why: `1위 사건(${engineTop})은 어느 달에나 비슷하게 나온다` }
      : { level: '해·반기', why: `가장 센 구간 ${spanLabel(w)}`, window: spanLabel(w) };

  // ── 체계 일치 — 정점 달에 실제로 지지한 체계 / 이 분야에 값을 낸 체계(출생 시각이 없으면 줄어든다) ──
  const names = Object.keys(inf.rows?.[0]?.bySystem ?? {});
  const active = names.filter((n) => (inf.rows ?? []).some((r) => r.bySystem[n]?.score > 0));
  const peak = ((w ?? before)?.peak?.systems ?? []).filter((n) => active.includes(n));
  const shown = (n) => SYSTEM_NAME[n] ?? n;

  return {
    domain,
    strength: { level: STRENGTH[tier?.tier] ?? '약함', tier: tier?.tier ?? null },
    discrimination,
    distinct,
    timing,
    agreement: { n: peak.length, m: active.length, systems: peak.map(shown), of: active.map(shown) },
  };
}

/** 사건 추론의 체계 이름 → 답에 쓰는 이름. 엔진의 '점성술'은 서양 점성술이다(베딕은 달 순위에서 빠졌다 — events.js) */
const SYSTEM_NAME = { 점성술: '서양 점성술' };

/** 날짜 {y,m,d,h?,mi?} → 밀리초(한국 시각을 그대로 UTC 칸에 담는다 — 끝났는가만 견주므로 9시간 차이는 상관없다) */
const msOf = (t) => Date.UTC(t.y, t.m - 1, t.d, t.h ?? 0, t.mi ?? 0);

/** 구간이 지금보다 앞서 끝났는가 — 판정 지표·단언 등급·고해상도 계산의 구간 목록·근거 번호표가 함께 쓴다 */
export function windowEnded(x, rows, now) {
  return now != null && endOf(x, rows) <= now;
}

/**
 * 아직 끝나지 않은 구간 가운데 가장 센 것 — events.js bestWindow 와 같은 잣대(정점 달의 점수, 사건을 짚었으면 그 사건 점유율).
 * 다 끝났으면 null. 단언 등급(context.js tiers)이 쓴다 — 지난 봉우리로 지금의 세기를 매기지 않게
 */
export function bestLiveWindow(inf, now) {
  const peakRow = (x) => (inf.rows ?? []).find((r) => r.key === x.peakKey);
  const rank = (x) => (inf.focusEvent ? (peakRow(x)?.fit ?? 0) : (peakRow(x)?.total ?? 0));
  const live = (inf.windows ?? []).filter((x) => !windowEnded(x, inf.rows, now));
  return live.sort((x, y) => (rank(y) - rank(x)) || ((peakRow(y)?.total ?? 0) - (peakRow(x)?.total ?? 0)))[0] ?? null;
}

/**
 * 구간이 끝나는 때 — 마지막 절기월(to)의 다음 달 시작일. 그 달 줄(rows)이 없으면 마지막 달 시작일에 31일을 더한다.
 */
function endOf(x, rows = []) {
  const to = x.to ?? x.from;
  if (!to?.y) return Infinity;
  const i = rows.findIndex((r) => r.from?.y === to.y && r.from?.m === to.m && r.from?.d === to.d);
  const next = i >= 0 ? rows[i + 1]?.from : null;
  return next?.y ? msOf(next) : msOf(to) + 31 * 86400000;
}

/**
 * 구간 표기 — 시작일과 절기월 수. 엔진 라벨 "2028년 2/4~2월"은 시작일과 절기월 이름이 섞여 "2/4~2/말"로 옮겨지기 쉽다.
 * 절기월은 그달 절입일부터 다음 절입일 전까지다.
 */
function spanLabel(x) {
  const f = x.from;
  if (!f?.y || !f.m || !f.d) return x.label;
  return `${f.y}년 ${f.m}/${f.d}부터 절기월 ${x.months ?? 1}개`;
}

/** 판정 지표 구획 — 문맥(formatHiRes)의 앞쪽에 싣는다. 단순 답에서도 빠지지 않는 자리다 */
export function formatVerdicts(verdicts) {
  if (!verdicts?.length) return '';
  // 쓰는 법(없음·약함·있음에 따라 무엇을 쓰는가)은 공통 지시(캐시됨) 4단계와 [근거가 없거나 약할 때 쓰는 말]에 있다 — 여기서는 값만
  const L = ['### 판정 지표 — 코드가 정했다 (쓰는 법은 공통 지시 4단계)',
    `후보 구분도 기준선: 무작위 명반 ${EVENT_BASELINE.sample}개 — ${DISCRIMINATION_MODE === 'z'
      ? `결 낱말과 후보 점수를 명반 평균 대비로 바꿔, 1위가 평균보다 ${Z_CLEAR.top} 표준편차 이상 높고 2위보다 ${Z_CLEAR.gap} 앞서야 "있음"`
      : `${pct(COMMON_SHARE)} 이상이 같은 1위면 가르지 못한다`}. 실제 사건으로 검증하기 전의 값이다.`,
    '두드러진 기울기: 성향 축이 명반 평균보다 1 표준편차 넘게 기운 것만 싣는다("명반 x%" = 무작위 명반 가운데 같은 쪽으로 그만큼 기운 비율). ' +
    '실려 있어도 "그 쪽으로 기운다"까지만 쓰고 사건의 모양(거리·규모·자발성)을 확정하지 않는다. 실리지 않은 축은 말하지 않는다.'];
  for (const v of verdicts) {
    const d = v.discrimination, a = v.agreement;
    L.push(`[${v.domain}] 신호 강도 ${v.strength.level}${v.strength.tier ? `(단언 등급 ${v.strength.tier})` : ''}`
      + ` · 후보 구분도 ${d.level}(${d.why})`
      + ` · 시기 정밀도 ${v.timing.level}(${v.timing.why})`
      + ` · 체계 일치 ${a.n}/${a.m}${a.m ? `(${a.systems.join('·') || '없음'} / 값을 낸 체계 ${a.of.join('·')})` : ''}`);
    // 두드러진 기울기가 있을 때만 — 없다는 말은 아래 한 줄로 모은다
    if (v.distinct.length) {
      L.push(`  이 사람에게서 두드러진 기울기: ${v.distinct.map((x) => `${x.key}=${x.lean}(${x.s != null ? `평균보다 ${Math.abs(x.s)} 표준편차` : x.strength}`
        + `${x.common != null ? ` · 명반 ${pct(x.common)}` : ''})`).join(' · ')}`);
    }
  }
  return L.join('\n');
}
