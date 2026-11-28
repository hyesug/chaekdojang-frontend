/**
 * compat.js — 궁합
 *
 * 개인 운세가 한 사람의 판을 세우는 일이라면, 궁합은 두 판을 겹쳐 놓고
 * 어디가 맞물리고 어디가 어긋나는지를 보는 일이다.
 *
 * 체계마다 궁합 보는 법이 따로 있다. 베딕은 여덟 항목 36점짜리 표가 있고,
 * 숙요는 스물일곱 자리 사이의 거리로 열한 가지 관계를 나누며,
 * 사주는 천간이 손을 잡는지 지지가 부딪치는지를 본다.
 * 그래서 각 모듈이 자기 방식대로 `compare(a, b)`를 내놓고,
 * 여기서는 그 점수와 판정만 모아 겹쳐 본다.
 *
 * 중요한 건 평균이 아니라 **갈리는 지점**이다.
 * 열다섯이 다 좋다고 하면 그냥 좋은 것이고,
 * 절반은 좋다 하고 절반은 어렵다 하면 그 이유가 진짜 정보다.
 */

import { prepareInput, SYSTEMS } from './engine.js';
import { j } from './core/josa.js';
import { COMPAT_BASELINE } from './data/compatBaseline.js';

/**
 * 체계 점수를 무작위 두 사람 대비(표준편차, 소수 한 자리)로. 기준표가 없으면 null.
 * 체계마다 잣대가 후하고 박한 정도가 달라 날 점수로 좋음·어려움을 세면 늘 좋다는 체계(토정비결 97% · 타로 100%)가
 * 개수를 부풀렸다(scripts/build-compat-baseline.mjs). 체계 자신의 판정(verdict)은 그대로 두고, 셀 때만 이 값을 쓴다
 */
export function compatZ(id, score) {
  const b = COMPAT_BASELINE.systems[id];
  return b?.sd > 0 && score != null ? Math.round(((score - b.mean) / b.sd) * 10) / 10 : null;
}
/** 좋음·어려움으로 셀 문턱 — 무작위 두 사람 대비 ±1 표준편차 */
const COMPAT_CLEAR = 1;
/** 갈림·쏠림이라고 말할 최소 개수 — 무작위 두 사람 400쌍에서 넷이면 갈림 12% · 좋은 쪽 쏠림 22% · 어려운 쪽 10% */
export const LEAN_MIN = 4;

/** 점수를 다섯 단계로 나눈다 */
export function toVerdict(score) {
  if (score >= 78) return { label: '아주 좋음', tone: 2 };
  if (score >= 62) return { label: '좋음', tone: 1 };
  if (score >= 45) return { label: '무난', tone: 0 };
  if (score >= 30) return { label: '주의', tone: -1 };
  return { label: '어려움', tone: -2 };
}

/**
 * 두 사람의 궁합을 본다.
 * @param {object} formA 첫 번째 사람 (engine.readFortune과 같은 형식)
 * @param {object} formB 두 번째 사람
 */
export function compareFortune(formA, formB) {
  const A = prepareInput(formA);
  const B = prepareInput(formB);
  const bothTimed = A.input.timeKnown && B.input.timeKnown;

  const results = [];
  const skipped = [];
  const errors = [];

  for (const sys of SYSTEMS) {
    if (!sys.compare) {
      skipped.push({ system: sys.meta.name, reason: '이 체계에는 두 사람을 견주는 산법이 없어요' });
      continue;
    }
    if (sys.meta.requiresTime && !bothTimed) {
      skipped.push({ system: sys.meta.name, reason: '두 사람 모두의 출생 시각이 필요해요' });
      continue;
    }
    try {
      const r = sys.compare(A.input, B.input);
      r.verdict = r.verdict ?? toVerdict(r.score).label;
      r.tone = toVerdict(r.score).tone;
      r.z = compatZ(r.id, r.score);
      results.push(r);
    } catch (e) {
      errors.push({ system: sys.meta.name, message: e.message });
    }
  }

  return {
    A, B,
    results,
    synthesis: synthesizeCompat(results, A.input.name, B.input.name),
    skipped,
    errors,
  };
}

/**
 * 명반을 통째로 세우는 네 체계.
 *
 * 열다섯을 한 표씩 세면 여덟 항목을 따지는 아쉬타쿠타와 요일 하나로 보는
 * 잣대가 같은 무게가 된다. 그건 셈이 아니라 착시다. 점수 합산에는 이미
 * weight 가 걸려 있지만, 화면에 보이는 것은 개수라 그쪽도 갈라 보여준다.
 */
const CORE = new Set(['saju', 'jamidusu', 'astrology', 'vedic']);

function synthesizeCompat(results, nameA, nameB) {
  if (!results.length) {
    return { score: 0, verdict: '판정 불가', text: '견줄 수 있는 체계가 없어요.', buckets: {}, split: null, best: [], worst: [] };
  }

  const weights = results.map((r) => r.weight ?? 1);
  const total = weights.reduce((a, b) => a + b, 0);
  const score = Math.round(results.reduce((a, r, i) => a + r.score * weights[i], 0) / total);
  const v = toVerdict(score);

  const buckets = { 좋음: [], 무난: [], 어려움: [] };
  const coreBuckets = { 좋음: [], 무난: [], 어려움: [] };
  // 좋음·어려움은 무작위 두 사람과 견줘 센다 — 이 두 사람을 그 체계가 보통의 두 사람보다 좋게(박하게) 보는가.
  // 기준표가 없는 체계는 예전처럼 체계 판정(tone)으로
  const lean = (r) => (r.z != null ? (r.z >= COMPAT_CLEAR ? 1 : r.z <= -COMPAT_CLEAR ? -1 : 0) : Math.sign(r.tone));
  for (const r of results) {
    const key = lean(r) > 0 ? '좋음' : lean(r) < 0 ? '어려움' : '무난';
    buckets[key].push(r.name);
    if (CORE.has(r.id)) coreBuckets[key].push(r.name);
  }

  // 가장 후하게·박하게 본 쪽도 무작위 두 사람 대비로 — 날 점수로 줄 세우면 잣대가 후한 체계가 늘 위에 선다
  const rel = (r) => r.z ?? (r.score - 50) / 15;
  const sorted = [...results].sort((a, b) => rel(b) - rel(a));
  const best = sorted.slice(0, 3).filter((r) => lean(r) > 0);
  const worst = sorted.slice(-3).reverse().filter((r) => lean(r) < 0);

  // 의견이 갈리는가 — 좋다는 쪽과 어렵다는 쪽이 둘 다 두툼하면 그 자체가 결론이다
  const good = buckets['좋음'].length;
  const bad = buckets['어려움'].length;
  // 체계들은 서로 독립에 가까워 우연히도 갈린다 — 셋씩이면 무작위 두 사람의 42%가 '갈림'이었다. 넷씩부터(12%)
  const split = good >= LEAN_MIN && bad >= LEAN_MIN;

  const sentences = [];

  // 좋음·어려움은 "보통의 두 사람보다"다(위 lean). 몇 개로는 쏠렸다고 하지 않는다 — LEAN_MIN 이상일 때만
  sentences.push(
    split
      ? `열다섯 체계의 의견이 갈려요. ${good}개는 보통의 두 사람보다 잘 맞는다 하고 ${bad}개는 더 어렵다고 해요. ` +
        '이런 조합은 "애매하다"가 아니라 "어떤 면은 아주 잘 맞고 어떤 면은 계속 부딪친다"는 뜻에 가까워요. ' +
        '아래에서 어느 쪽이 무엇을 보고 그렇게 말하는지 확인하는 편이 나아요.'
      : good >= LEAN_MIN && good > bad * 2
      ? `견준 ${results.length}개 체계 가운데 ${good}개가 보통의 두 사람보다 잘 맞는 조합이라고 봐요. 크게 어긋나는 지점 없이 서로를 편하게 하는 관계예요.`
      : bad >= LEAN_MIN && bad > good * 2
      ? `견준 ${results.length}개 체계 가운데 ${bad}개가 보통의 두 사람보다 쉽지 않다고 봐요. 맞지 않는다기보다 서로 신경 써야 할 지점이 많다는 쪽으로 읽으시는 편이 맞아요.`
      : `보통의 두 사람보다 잘 맞는다는 쪽이 ${good}개, 더 어렵다는 쪽이 ${bad}개이고 나머지 ${buckets['무난'].length}개는 보통 수준이에요. 한쪽으로 쏠리지 않은 평범한 분포예요.`
  );

  // 명반을 통째로 보는 넷만 따로 센다. 개수만 보면 잣대가 굵은 체계와
  // 가는 체계가 한 표씩이라 실제보다 평평해 보인다.
  const coreTotal = Object.values(coreBuckets).flat().length;
  if (coreTotal) {
    sentences.push(
      `이 가운데 명반을 통째로 세우는 네 체계(사주·자미두수·점성술·베딕)만 따로 보면 ` +
      `보통보다 잘 맞는다 ${coreBuckets['좋음'].length}, 보통 ${coreBuckets['무난'].length}, ` +
      `보통보다 쉽지 않다 ${coreBuckets['어려움'].length}개예요. ` +
      `잣대가 굵은 쪽이라 개수보다 이쪽을 먼저 보시는 편이 나아요.`
    );
  }

  if (best.length) {
    sentences.push(
      `보통의 두 사람보다 이 관계를 가장 후하게 본 쪽은 ${j(best.map((r) => r.name).join(', '), '이에요')}.`
    );
  }
  if (worst.length) {
    sentences.push(
      `보통의 두 사람보다 이 관계를 가장 박하게 본 쪽은 ${j(worst.map((r) => r.name).join(', '), '이에요')}. 여기서 지적하는 부분이 실제로 부딪칠 지점일 가능성이 커요.`
    );
  }

  return {
    score, verdict: v.label, tone: v.tone,
    buckets, coreBuckets, split, best, worst,
    summary: sentences,
    count: results.length,
    names: [nameA, nameB],
  };
}
