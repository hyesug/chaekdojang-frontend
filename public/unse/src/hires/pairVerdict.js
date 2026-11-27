/**
 * pairVerdict.js — 두 사람의 결혼 시기(hires/pair.js marriageWindow)에 1인 명반과 같은 판정 지표를 붙인다
 *
 * marriageWindow 는 "두 사람이 같은 체계에서 켜진 해"를 센다. 그런데 무작위 두 사람 300쌍 × 6년에서 99%의 해가
 * '양쪽 켜짐'이었다(scripts/build-pair-baseline.mjs) — 켜졌다는 사실은 어느 해도 가르지 못한다. 그래서 1인 명반의
 * 판정 지표(verdict.js)와 같은 방식으로, 그 해의 겹친 점수(joint)를 무작위 쌍 평균·표준편차 대비로 바꿔 읽는다.
 *
 *   신호 강도   — 기간에서 가장 높은 해의 점수가 무작위 쌍의 같은 길이 기간에서 얼마나 드문가(20% 안 강함 · 50% 안 보통)
 *   후보 구분도 — 후보는 해다. 1위 해가 평균보다 1 표준편차 넘게 높고 2위 해보다 0.5 앞서야 "있음"(verdict.js Z_CLEAR)
 *   시기 정밀도 — 해 단위 계산이라 늘 '해'
 *   체계 일치   — 1위 해에 두 사람이 같이 켜진 체계 / 두 사람 모두 값을 낸 체계, 무작위 쌍의 해가 그만큼 겹치는 비율
 *
 * 사건 종류(새 만남·굳어짐·정리 …)는 두 사람 계산이 가르지 않는다 — 구분도는 "어느 해"에 대한 것이다.
 * 이미 거의 지난 해(올해 11·12월)는 앞으로의 시기에서 뺀다(1인 명반 verdict.js 의 지난 구간과 같은 까닭).
 * 실제 사건으로 검증하기 전의 값이다. 화면·서버가 함께 쓰는 순수 함수만 둔다(DOM 없음).
 */
import { PAIR_BASELINE } from './data/pairBaseline.js';
import { Z_CLEAR, Z_SLIGHT } from './verdict.js';

/** 신호 강도 — 무작위 쌍 가운데 이 비율 안에 드는 높이면 강함·보통 */
const STRONG_SHARE = 0.2, MID_SHARE = 0.5;
/** 이 달부터는 올해를 앞으로의 시기로 쓰지 않는다(남은 달이 두 달 이하) */
const LATE_MONTH = 11;
const SYSTEM_NAME = { 점성술: '서양 점성술' };
const shown = (n) => SYSTEM_NAME[n] ?? n;
const pct = (x) => `${Math.round(x * 100)}%`;
const z1 = (x) => Math.round(x * 10) / 10;
/** 부호를 붙인 높이 — "평균보다 -0.7"처럼 읽히지 않게 */
export const signed = (z) => `평균 대비 ${z > 0 ? '+' : ''}${z} 표준편차`;

/** 한국 시각의 연·월 */
function kstYM(now) {
  const t = new Date((now instanceof Date ? now.getTime() : now) + 9 * 3600000);
  return { y: t.getUTCFullYear(), m: t.getUTCMonth() + 1 };
}

/**
 * 무작위 쌍의 n해 기간에서 가장 높은 해가 x 를 넘은 비율 — 같은 값은 반만 센다(점수가 띄엄띄엄이라 '이상'으로 세면
 * 같은 값에 몰린 쌍이 모두 들어가 한쪽으로 쏠린다: 6해 기간에서 '약함' 69%)
 */
function shareAtLeast(baseline, n, x) {
  const hist = baseline.bestOf[Math.max(1, Math.min(baseline.years, n))] ?? [];
  const total = hist.reduce((t, [, c]) => t + c, 0);
  if (!total) return 1;
  const above = hist.filter(([v]) => v > x + 1e-9).reduce((t, [, c]) => t + c, 0);
  const same = hist.filter(([v]) => Math.abs(v - x) <= 1e-9).reduce((t, [, c]) => t + c, 0);
  return (above + same / 2) / total;
}

/**
 * @param {object} mw marriageWindow 결과
 * @param {{baseline?: object, asked?: [number, number]|null, now?: Date|number|null}} [opts]
 *   asked — 질문이 짚은 해(router.js spanFromQuestion). 신호 강도는 그 해들 안에서, 구분도는 남은 해 전체에서 견준다
 */
export function pairVerdict(mw, { baseline = PAIR_BASELINE, asked = null, now = null } = {}) {
  const { mean, sd } = baseline.row;
  const z = (x) => (sd > 0 ? (x - mean) / sd : 0);
  const ym = now != null ? kstYM(now) : null;
  const over = (y) => ym != null && (y < ym.y || (y === ym.y && ym.m >= LATE_MONTH));
  const years = (mw?.rows ?? []).map((r) => ({
    year: r.year, joint: r.joint, z: z1(z(r.joint)), shared: r.sharedSystems ?? [], past: over(r.year),
  }));
  const live = years.filter((r) => !r.past);
  const byScore = (xs) => xs.slice().sort((a, b) => (b.joint - a.joint) || (a.year - b.year));
  const ranked = byScore(live);
  const rankOf = new Map(ranked.map((r, i) => [r.year, i + 1]));

  // ── 물은 해 ── 계산 기간 밖이면 그렇다고 적고 기간 전체로 본다
  const askedRows = asked ? live.filter((r) => r.year >= asked[0] && r.year <= asked[1]) : [];
  const askedLabel = asked ? (asked[0] === asked[1] ? `${asked[0]}` : `${asked[0]}~${asked[1]}`) : null;
  const pool = askedRows.length ? askedRows : live;

  // ── 신호 강도 ── 기간이 길수록 가장 높은 해가 높아지므로 같은 길이의 무작위 기간과 견준다
  const top = byScore(pool)[0] ?? null;
  let strength;
  if (!top) strength = { level: '약함', why: '앞으로 남은 해가 계산 기간에 없다' };
  else if (top.joint <= 0) strength = { level: '약함', why: '두 사람이 같은 체계에서 켜진 해가 없다' };
  else {
    const share = shareAtLeast(baseline, pool.length, top.joint);
    const where = pool.length === 1 ? `${top.year}년이` : `${askedRows.length ? `물은 해 ${askedLabel}` : `남은 ${pool.length}해`} 가운데 가장 높은 ${top.year}년이`;
    strength = { level: share <= STRONG_SHARE ? '강함' : share <= MID_SHARE ? '보통' : '약함', share,
      why: `${where} ${signed(top.z)} — 무작위 두 사람의 ${pct(share)}가 ${pool.length === 1 ? '한 해에' : '같은 길이 기간에'} 이만큼 높다` };
  }

  // ── 후보 구분도 ── 후보는 남은 해들이다
  const [a, b] = ranked;
  let discrimination;
  if (!a) discrimination = { level: '없음', why: '앞으로 남은 해가 없다' };
  else {
    const gap = z1(b ? a.z - b.z : a.z);
    const level = a.z >= Z_CLEAR.top && gap >= Z_CLEAR.gap ? '있음' : a.z >= Z_SLIGHT.top && gap >= Z_SLIGHT.gap ? '약함' : '없음';
    discrimination = { level, top: a.year, second: b?.year ?? null, z: a.z, gap,
      why: level === '없음'
        ? `가장 높은 ${a.year}년도 ${signed(a.z)}${b ? `, ${b.year}년과 ${gap} 차이` : ''}라 해끼리 가를 만큼 벌어지지 않았다`
        : `1위 ${a.year}년이 ${signed(a.z)}, 2위 ${b?.year ?? '—'}년보다 ${gap} 앞선다` };
  }

  // ── 시기 정밀도 ── 해 단위 계산이다(달은 세지 않는다)
  const passed = years.filter((r) => r.past).map((r) => r.year);
  const timing = { level: '해',
    why: [
      asked && !askedRows.length ? `물은 해 ${askedLabel}는 계산 기간(${live[0]?.year ?? '—'}~${live.at(-1)?.year ?? '—'})에 없다` : null,
      askedRows.length ? askedRows.map((r) => `물은 ${r.year}년은 남은 ${live.length}해 가운데 ${rankOf.get(r.year)}위`).join(' · ') : null,
      passed.length ? `${passed.join('·')}년은 거의 지나 앞으로의 시기로 쓰지 않는다` : null,
      '두 사람 계산은 해 단위라 달·반기는 가르지 않는다',
    ].filter(Boolean).join(' · ') };

  // ── 체계 일치 ── 1위 해(물은 해가 있으면 그 해들 가운데 1위)의 같이 켜진 체계
  const of = [...new Set((mw?.rows ?? []).flatMap((r) => (r.a?.systems ?? []).filter((s) => (r.b?.systems ?? []).includes(s))))];
  const pick = top ?? a;
  const n = pick?.shared.length ?? 0;
  const commonShared = n > 0 ? baseline.sharedAtLeast[n - 1] ?? null : null;
  const agreement = { n, m: of.length, systems: (pick?.shared ?? []).map(shown), of: of.map(shown), year: pick?.year ?? null, common: commonShared };

  return {
    domain: '두 사람·관계 시기', strength, discrimination, timing, agreement,
    years,
    standout: live.filter((r) => r.z >= Z_CLEAR.top).map((r) => r.year),
    asked: askedRows.map((r) => r.year),
  };
}

/** 판정 지표 구획 — 두 사람 시기 문맥의 맨 앞에 싣는다(1인 명반 formatVerdicts 와 같은 꼴) */
export function formatPairVerdict(v, baseline = PAIR_BASELINE) {
  if (!v) return '';
  const d = v.discrimination, a = v.agreement;
  return [
    '### 판정 지표 — 두 사람의 관계 시기 (코드가 정했다 · 쓰는 법은 공통 지시 4단계)',
    `기준선: 무작위 두 사람 ${baseline.sample}쌍 — 해의 ${pct(baseline.both)}가 '양쪽 켜짐'이라 켜졌다는 것만으로는 근거가 아니다. `
      + `해마다 겹친 점수를 무작위 쌍 대비로 바꿔, 1위 해가 평균 대비 +${Z_CLEAR.top} 표준편차 이상이고 2위 해보다 ${Z_CLEAR.gap} 앞서야 "있음". 실제 사건으로 검증하기 전의 값이다.`,
    '여기서 후보는 사건이 아니라 "어느 해"이고, 후보 구분도는 해를 가르는 값이다. 가른 해는 두 사람의 관계 신호가 센 해일 뿐 결혼하는 해가 아니다(결혼·출산 연도는 예측하지 않는다). '
      + '사건 종류(새 만남·관계가 굳어짐·정리 등)는 두 사람 계산이 가르지 않는다 — 사건 종류는 구분도 "없음"으로 읽는다.',
    `[${v.domain}] 신호 강도 ${v.strength.level}(${v.strength.why})`
      + ` · 후보 구분도 ${d.level}(${d.why})`
      + ` · 시기 정밀도 ${v.timing.level}(${v.timing.why})`
      + ` · 체계 일치 ${a.n}/${a.m}${a.m ? `(${a.year ?? ''}년 ${a.systems.join('·') || '없음'} / 두 사람 모두 값을 낸 체계 ${a.of.join('·')}`
        + `${a.common != null ? ` · 무작위 쌍의 해 ${pct(a.common)}가 ${a.n}개 이상 겹친다` : ''})` : ''}`,
  ].join('\n');
}
