/**
 * forecast.js — 시기 운세
 *
 * 지금까지의 두 기능과 보는 것이 다르다.
 *   개인 운세 — 타고난 명반. 평생 바뀌지 않는다.
 *   궁합      — 두 명반을 겹친 것.
 *   시기 운세 — 명반에 "지금"을 얹은 것. 날마다 달마다 바뀐다.
 *
 * 동양 명리에서는 이걸 대운·세운·월운·일운이라 부르고,
 * 서양 점성술에서는 트랜싯이라 부른다. 이름은 달라도 방식은 같다.
 * 고정된 원국에 움직이는 지금을 대보고, 어디가 맞물리고 어디가 부딪치는지 본다.
 *
 * 각 체계는 `forecast(input, chart, period)` 로 그 시기에 대한 점수를 낸다.
 * 여기서는 그걸 여섯 영역으로 모은다.
 */

import { toJD, toJDN, fromJD, prevSolarTermJD, solarTermSector, solarTermJD } from './core/astro.js';
import { j } from './core/josa.js';
import { ganzhiName, yearPillar, STEMS_KR, BRANCHES_KR } from './core/ganzhi.js';
import { prepareInput, SYSTEMS } from './engine.js';
import { AREA_BASELINE } from './data/areaBaseline.js';
import { haeyo } from './core/haeyo.js';
import { domainWeight } from './systems/_base.js';

/** 여섯 영역. 총운은 나머지를 아우르는 자리다 */
export const AREAS = ['총운', '애정운', '금전운', '직장운', '학업운', '건강운'];

export const AREA_DESC = {
  총운: '그 시기 전체의 기운',
  애정운: '인연과 관계',
  금전운: '돈이 들고 나는 흐름',
  직장운: '일과 자리',
  학업운: '배움과 시험',
  건강운: '몸과 체력',
};

export const zeroAreas = () => ({ 총운: null, 애정운: null, 금전운: null, 직장운: null, 학업운: null, 건강운: null });

// ─────────────────────────────────────────────────────────────
// 시기 만들기
// ─────────────────────────────────────────────────────────────

const KST = 9 / 24;

/** 한국 시각 기준 오늘 */
export function todayKST(now = new Date()) {
  const k = new Date(now.getTime() + 9 * 3600000);
  return { y: k.getUTCFullYear(), m: k.getUTCMonth() + 1, d: k.getUTCDate() };
}

/**
 * 시기 하나를 만든다.
 *
 * 날짜는 그날 정오(한국 시각)를 대표 시각으로 잡는다.
 * 달과 해는 절기를 기준으로 삼는다 — 명리에서 한 해는 입춘에,
 * 한 달은 절기에 바뀌지 달력 1일에 바뀌지 않기 때문이다.
 *
 * @param {'day'|'month'|'year'} kind
 * @param {{y:number,m:number,d:number}} on
 */
export function makePeriod(kind, on, atJD = null) {
  // 절기 경계를 다룰 때는 정오가 아니라 절입 직후 시각을 받아야 한다.
  // 절입이 그날 오후면 정오는 아직 이전 달이라 한 칸씩 밀린다.
  const jd = atJD ?? (toJD(on.y, on.m, on.d ?? 15, 12) - KST);
  const jdn = toJDN(on.y, on.m, on.d ?? 15);

  // 그 시점이 속한 사주 연도 (입춘 기준)
  const sajuYear = fromJD(prevSolarTermJD(315, jd) + KST).y;
  const sector = solarTermSector(jd);

  const yearGZ = yearPillar(sajuYear);
  const monthBranch = (sector.index + 2) % 12;
  const monthStem = (((yearGZ.stem % 5) * 2 + 2) % 10 + sector.index) % 10;
  const monthGZ = ganzhiName(monthStem, monthBranch);
  const dayGZ = ganzhiName((jdn + 9) % 10, (jdn + 1) % 12);

  const WD = ['일', '월', '화', '수', '목', '금', '토'][(jdn + 1) % 7];

  const label =
    kind === 'day' ? `${on.y}년 ${on.m}월 ${on.d}일 (${WD})`
    : kind === 'month' ? `${on.y}년 ${on.m}월`
    : `${on.y}년`;

  return {
    kind, label, on, jd, jdn, weekday: WD,
    sajuYear, sectorIndex: sector.index,
    gz: { year: yearGZ, month: monthGZ, day: dayGZ },
    // 그 시기를 대표하는 간지 — 일운은 일진, 월운은 월건, 연운은 세운
    ruling: kind === 'day' ? dayGZ : kind === 'month' ? monthGZ : yearGZ,
  };
}

/** 한 해의 열두 절기월을 만든다. 달력 달이 아니라 절기 기준이다 */
export function monthsOfYear(year) {
  const out = [];
  // 입춘 직전에서 출발해 절기를 차례로 밟아 나간다.
  // 마지막 축월(소한)은 이듬해 1월로 넘어가는데, 이렇게 걸어가면 저절로 맞는다.
  let from = toJD(year, 1, 20) - KST;
  for (let i = 0; i < 12; i++) {
    const lon = (315 + i * 30) % 360;
    const start = solarTermJD(lon, from);
    const t = fromJD(start + KST);
    // 절입 시각 바로 뒤를 대표 시각으로 삼는다
    const p = makePeriod('month', { y: t.y, m: t.m, d: t.d }, start + 0.02);
    p.termStart = { y: t.y, m: t.m, d: t.d, h: t.h, mi: t.mi };
    p.branchName = BRANCHES_KR[(i + 2) % 12];
    out.push(p);
    from = start + 1;
  }
  return out;
}

// ─────────────────────────────────────────────────────────────
// 돌리기
// ─────────────────────────────────────────────────────────────

/**
 * 한 시기에 대해 열다섯 체계를 돌린다.
 */
export function forecastPeriod(input, chart, period) {
  const results = [];
  const errors = [];
  for (const sys of SYSTEMS) {
    if (!sys.forecast) continue;
    if (sys.meta.requiresTime && !input.timeKnown) continue;
    try {
      const r = sys.forecast(input, chart, period);
      if (r) results.push(r);
    } catch (e) {
      errors.push({ system: sys.meta.name, message: e.message });
    }
  }
  return { period, results, errors, ...synthesizeAreas(results, period) };
}

/**
 * 이레 운세 — 오늘부터 일곱 날
 *
 * 명리에 주(週)라는 단위는 없다. 년·월·일·시가 전부이고, 주건(週建)에
 * 해당하는 간지가 아예 없다. 그래서 없는 간지를 지어내지 않고 이레치
 * 일운을 실제로 계산해서 묶는다. 한 주는 결국 일곱 날이기 때문이다.
 *
 * 그래서 이 화면의 알맹이는 평균이 아니라 '어느 날이 좋은가'다.
 */
export function forecastWeek(input, chart, t, span = 7) {
  const startJD = toJD(t.y, t.m, t.d, 12);
  const days = [];

  for (let i = 0; i < span; i++) {
    const on = fromJD(startJD + i);
    const period = makePeriod('day', { y: on.y, m: on.m, d: on.d });
    const f = forecastPeriod(input, chart, period);
    days.push({
      on: { y: on.y, m: on.m, d: on.d },
      weekday: period.weekday, gz: period.gz.day,
      score: f.overall, areas: f.areas,
      today: i === 0,
    });
  }

  // 영역별로 이레치를 모은다. 벌리기 전 원점수를 평균 내고 다시 벌린다.
  const areas = {};
  for (const a of AREAS) {
    const raws = days.map((d) => d.areas[a]?.raw).filter((v) => v != null);
    const scores = days.map((d) => d.areas[a]?.score).filter((v) => v != null);
    if (!raws.length) { areas[a] = { score: null, raw: null, lo: null, hi: null, days: 0 }; continue; }
    const raw = raws.reduce((x, y) => x + y, 0) / raws.length;
    areas[a] = {
      score: amplify(raw, WEEK_SPREAD, WEEK_CENTER),
      raw: Math.round(raw * 10) / 10,
      lo: Math.min(...scores), hi: Math.max(...scores),
      days: raws.length,
      // 가중치는 날마다 같으므로 첫날 것을 그대로 쓴다 (근거 표시용)
      voices: days[0].areas[a]?.voices ?? [],
    };
  }

  const scored = AREAS.map((a) => ({ area: a, ...areas[a] })).filter((x) => x.score != null);
  const best = [...scored].sort((x, y) => y.score - x.score)[0] ?? null;
  const worst = [...scored].sort((x, y) => x.score - y.score)[0] ?? null;

  const bestDay = days.reduce((x, y) => (y.score > x.score ? y : x));
  const worstDay = days.reduce((x, y) => (y.score < x.score ? y : x));

  const first = days[0].on, lastD = days[days.length - 1].on;
  return {
    kind: 'week',
    label: `${first.m}월 ${first.d}일 ~ ${lastD.m}월 ${lastD.d}일`,
    days, areas, best, worst, bestDay, worstDay,
    overall: areas.총운.score,
    span,
  };
}

/**
 * 열다섯을 그냥 평균 내면 점수가 전부 50 언저리로 뭉개진다.
 * 서로 다른 신호를 많이 더할수록 가운데로 몰리는 건 당연한 일이라,
 * 그대로 보여주면 여섯 영역이 다 55쯤 나와 아무 정보가 없다.
 *
 * 그래서 평균에서 50만큼 떨어진 거리를 일정 비율로 벌린다.
 * 순위는 그대로 두고 눈금만 늘리는 것이라 없는 차이를 만들어내지는 않는다.
 * 벌리기 전 원점수와 체계별 점수 범위도 함께 들고 다닌다.
 */
// 중심과 배율은 손으로 고른 값이 아니라 실측해서 맞춘 것이다.
// 1950~2005년생 여러 명을 여러 날짜로 돌려 원점수를 1,152건 모아 보니
// 평균 52.3, 표준편차 2.65 였다. 효과 표들이 조금씩 후한 쪽으로 기울어
// 중심이 50이 아니라 52.3 이었던 것이다.
//   중심을 52.3 으로 옮기고 4.5배로 벌리면 50 중심에 표준편차 12쯤이 된다.
// 순위는 그대로 두고 눈금만 바꾸는 일이라 없는 차이를 만들지는 않는다.
// 표를 고칠 때는 scripts/calibrate.mjs 를 다시 돌려 이 값을 갱신할 것.
const CENTER = 52.2;
const SPREAD = 4.4;
const amplify = (v, spread = SPREAD, center = CENTER) =>
  Math.max(5, Math.min(95, Math.round(50 + (v - center) * spread)));

// 이레는 일곱 날을 평균 낸 값이라 좋은 날과 나쁜 날이 상쇄돼 퍼짐이 좁다.
// 날짜용 배율을 그대로 쓰면 주간 화면이 전부 50 언저리로 뭉개진다.
// 실측하니 표준편차가 날짜의 63%였다 (1/√7 = 38% 가 아닌 것은 이레 안의
// 날들이 같은 월건·세운을 써서 서로 독립이 아니기 때문이다).
const WEEK_CENTER = 52.5;
const WEEK_SPREAD = 6.9;

/** 여섯 영역으로 모은다 */
function synthesizeAreas(results, period) {
  const areas = {};
  for (const a of AREAS) {
    let sum = 0, w = 0;
    const voices = [];
    for (const r of results) {
      const v = r.areas?.[a];
      if (v == null) continue;
      // 축이 둘이다. r.weight 는 산법을 얼마나 믿느냐, domainWeight 는
      // 이 질문에 이 체계가 맞느냐. 곱해야 둘 다 반영된다.
      const weight = (r.weight ?? 1) * domainWeight(r.id, a);
      sum += v * weight; w += weight;
      voices.push({ name: r.name, score: v, weight: Math.round(weight * 100) / 100 });
    }
    voices.sort((x, y) => y.score - x.score);
    const raw = w ? sum / w : null;
    areas[a] = raw == null
      ? { score: null, raw: null, voices: [], count: 0, range: null }
      : {
          score: amplify(raw),
          raw: Math.round(raw * 10) / 10,
          voices,
          count: voices.length,
          range: [voices[voices.length - 1].score, voices[0].score],
        };
  }

  // 총운은 따로 말한 체계가 적으면 나머지 다섯의 평균으로 메운다
  const others = AREAS.slice(1).map((a) => areas[a].raw).filter((v) => v != null);
  if (areas.총운.count < 3 && others.length) {
    const raw = others.reduce((a, b) => a + b, 0) / others.length;
    areas.총운 = { ...areas.총운, raw: Math.round(raw * 10) / 10, score: amplify(raw), derived: true };
  }

  const scored = AREAS.map((a) => ({ area: a, ...areas[a] })).filter((x) => x.score != null);
  const best = [...scored].sort((a, b) => b.score - a.score)[0];
  const worst = [...scored].sort((a, b) => a.score - b.score)[0];

  // 이 시기를 좋게 본 체계와 그렇지 않은 체계
  const votes = results
    .map((r) => ({ name: r.name, score: r.areas?.총운 ?? null }))
    .filter((v) => v.score != null);
  const good = votes.filter((v) => v.score >= 60).length;
  const bad = votes.filter((v) => v.score < 45).length;

  return {
    areas, best, worst,
    agreement: { good, bad, total: votes.length },
    overall: areas.총운.score,
  };
}

// ─────────────────────────────────────────────────────────────
// 영역별 문장
// ─────────────────────────────────────────────────────────────

/** 점수 구간마다 다른 문장을 쓴다. 시기(오늘·달·해)에 따라 말투도 바뀐다 */
const AREA_TEXT = {
  // 총운·애정운 — 하루(날)·한 달(달)·한 해(해)·이레(주) 안에서 알아볼 수 있는 상황으로(2026-11-28 사용자 요청).
  // 운세가 선택을 대신하지 않게 "결정을 미루세요" 대신 확인할 것을 말한다
  총운: {
    high: ['미뤄 둔 연락이나 부탁이 생각보다 쉽게 풀리기 쉬운 날이에요. 망설이던 일 하나를 오늘 꺼내 보세요.',
           '하는 일마다 손이 잘 붙는 달이에요. 새로 벌인 일을 한 달 동안 꾸준히 이어 가면 결과가 쌓이기 쉬워요.',
           '한 해 동안 하는 일에 힘이 실리기 쉬운 해예요. 미뤄 둔 계획이 있다면 올해 안에 시작해 보기 좋아요.',
           '이번 주는 일정이 대체로 순조롭게 굴러가기 쉬워요. 벌일 일이 있으면 이번 주에 꺼내 보세요.'],
    mid: ['크게 튀는 일 없이 평소대로 흘러가는 날이에요.',
          '큰 사건 없이 지나가기 쉬운 달이에요. 밀린 정리나 다음 계획을 세우는 데 쓰기 좋아요.',
          // 한 해의 '무난'은 좋고 나쁨의 정도다. "다지라"는 행동 조언까지 붙이면
          // 같은 해의 이동·변화 테마(토정비결 등)와 정면으로 부딪친다(피드백)
          '좋고 나쁨이 한쪽으로 크게 치우치지 않는 해예요. 무엇을 고르고 움직이느냐에 따라 결과가 갈리기 쉬워요.',
          '날마다 기복은 있어도 한 주로 보면 평탄한 주예요.'],
    low: ['손대는 일마다 조금씩 어긋나기 쉬운 날이에요. 새로 시작하기보다 하던 일을 마무리하는 데 쓰면 덜 지쳐요.',
          '일정이 자꾸 밀리거나 기운이 처지는 날이 반복되기 쉬운 달이에요. 할 일을 줄여 두면 버티기 수월해요.',
          '한 해 동안 애써도 결과가 더디게 느껴지기 쉬운 해예요. 새로 넓히기보다 지금 가진 것을 지키는 쪽이 편해요.',
          '이번 주는 몸도 일정도 무겁게 느껴지기 쉬워요. 새로 벌이기보다 밀린 일을 정리하는 데 쓰세요.'],
  },
  애정운: {
    high: ['평소보다 연락이 반갑게 오가기 쉬운 날이에요. 마음 가는 사람에게 먼저 말을 걸어 보세요.',
           '만나고 싶은 사람과 시간이 잘 맞는 달이에요. 그동안 미뤄 둔 약속을 이번 달에 잡아 보세요.',
           '사람이 오가는 일이 잦은 해예요. 새로 가까워지는 사람도, 정리되는 관계도 생기기 쉬워요.',
           '이번 주는 약속이 잘 잡히고 대화가 부드럽게 흘러가기 쉬워요.'],
    mid: ['관계에 큰 변화 없이 평소처럼 지나가는 날이에요.',
          '관계가 조용히 이어지는 달이에요. 새 사람을 찾기보다 가까운 사람과의 약속을 챙기기 좋아요.',
          '관계의 좋고 나쁨이 크게 기울지 않는 해예요.',
          '관계가 조용한 한 주예요. 있는 사이를 챙기는 정도면 충분해요.'],
    low: ['평소라면 넘길 짧은 답장이 오늘은 신경 쓰일 수 있어요. 마음에 걸리면 다음 통화에서 가볍게 물어보세요.',
          '보고 싶은 마음은 있는데 서로 시간이 안 맞아 약속이 밀리기 쉬워요. 각자 비워 둘 수 있는 날을 먼저 꺼내 보세요.',
          '관계에서 서운한 일이 쌓이기 쉬운 해예요. 마음에 걸리는 일은 그때그때 짧게 말해 두면 덜 다쳐요.',
          '이번 주는 말이 엇갈리기 쉬워요. 예민한 이야기는 얼굴을 보고 할 수 있는 날을 골라 꺼내 보세요.'],
  },
  금전운: {
    high: ['돈이 들어오는 쪽으로 기울어 있습니다. 미뤄둔 청구나 정산을 오늘 챙기세요.',
           '수입이 늘거나 묶인 돈이 풀리는 달입니다.',
           '재물이 붙는 해입니다. 다만 들어오는 만큼 나가는 돈도 함께 커집니다.',
           '돈이 들어오는 쪽으로 기운 한 주입니다. 정산과 청구를 이번 주에 끝내세요.'],
    mid: ['특별한 변동이 없습니다. 들어오고 나가는 것이 평소대로입니다.',
          '큰 지출도 큰 수입도 없는 달입니다.',
          '돈이 크게 불지도 줄지도 않는 해입니다. 들고 나는 흐름을 정리해 두기 좋습니다.',
          '들고 나는 것이 평소만 한 한 주입니다.'],
    low: ['돈이 새기 쉬운 날이에요. 큰 결제는 금액과 조건을 한 번 더 확인해 보세요.',
          '지출이 앞서는 달입니다. 보증이나 빌려주는 일은 특히 조심하세요.',
          '돈이 잘 붙지 않는 해입니다. 벌이기보다 지키는 쪽으로 방향을 잡으세요.',
          '돈이 새기 쉬운 한 주예요. 큰 결제는 금액과 조건을 한 번 더 확인해 보세요.'],
  },
  직장운: {
    high: ['일이 손에 붙는 날입니다. 어려운 안건을 오늘 꺼내세요.',
           '인정과 기회가 오는 달입니다. 드러내는 쪽으로 힘을 쓰세요.',
           '직급이 오르거나 일하는 환경이 바뀌는 해입니다. 책임이 커지는 만큼 소모도 큽니다.',
           '일이 손에 붙는 한 주입니다. 어려운 안건을 이번 주에 처리하세요.'],
    mid: ['평소대로 흘러가는 날입니다.',
          '큰 변화 없이 지나가는 달입니다. 실무를 다지기 좋습니다.',
          '일에서 좋고 나쁨이 크게 기울지 않는 해입니다.',
          '평소대로 흘러가는 한 주입니다.'],
    low: ['윗선과 부딪치기 쉬운 날입니다. 보고는 짧고 명확하게 하세요.',
          '압박이 커지는 달입니다. 혼자 떠안지 말고 나누세요.',
          '일이 유난히 무겁게 느껴지는 해입니다. 버티는 것이 곧 성과입니다.',
          '부딪치기 쉬운 한 주입니다. 중요한 보고는 아래에서 좋은 날을 골라 잡으세요.'],
  },
  학업운: {
    high: ['머리가 맑은 날입니다. 어려운 것부터 손대세요.',
           '집중이 붙는 달입니다. 시험이나 자격 준비에 좋습니다.',
           '배움이 쌓이는 해입니다. 자격·시험·문서에 힘이 실립니다.',
           '집중이 붙는 한 주입니다. 어려운 단원을 이번 주에 넘기세요.'],
    mid: ['평소만큼 됩니다. 무리하지 않아도 유지는 됩니다.',
          '꾸준히 하면 유지되는 달입니다.',
          '학업에 큰 기복이 없는 해입니다.',
          '평소만큼 되는 한 주입니다. 분량만 지키면 유지됩니다.'],
    low: ['집중이 흩어지는 날입니다. 새 내용보다 복습이 낫습니다.',
          '진도가 안 나가는 달입니다. 분량을 줄이고 반복하세요.',
          '성과가 늦게 나오는 해입니다. 조급해지면 더 안 됩니다.',
          '집중이 흩어지는 한 주입니다. 새 내용보다 복습으로 채우세요.'],
  },
  건강운: {
    high: ['몸 상태가 좋은 날입니다. 미뤄둔 운동이나 검진에 어울립니다.',
           '회복이 잘 되는 달입니다.',
           '체력이 받쳐주는 해입니다.',
           '몸이 가벼운 한 주입니다. 운동이나 검진을 이번 주에 잡으세요.'],
    mid: ['특별한 이상 없이 지나갑니다. 평소 리듬을 지키세요.',
          '큰 문제 없는 달입니다.',
          '건강에 큰 기복이 없는 해입니다.',
          '큰 이상 없이 지나가는 한 주입니다.'],
    low: ['무리가 가기 쉬운 날입니다. 잠과 끼니를 먼저 챙기세요.',
          '몸이 신호를 보내는 달입니다. 미루던 검진을 잡으세요.',
          '소모가 큰 해입니다. 쉬는 것을 일정에 넣어야 버팁니다.',
          '무리가 쌓이는 한 주입니다. 잠부터 확보하세요.'],
  },
};

const KIND_IDX = { day: 0, month: 1, year: 2, week: 3 };

/**
 * 분야 점수 → 높음·보통·낮음. 분야마다 명반·날짜 사이의 평균·표준편차(data/areaBaseline.js)와 견줘 ±1 표준편차 밖이면 높음·낮음.
 * 고정 구간(62·42)은 분야마다 계산식이 기우는 쪽을 그대로 옮겼다 — 무작위 명반의 올해 건강운이 높음 3% · 낮음 47%,
 * 학업운이 높음 27% · 낮음 10%(scripts/build-area-baseline.mjs). 점수는 그대로 두고 문장을 고를 때만 견준다.
 * 기준표에 없는 꼴(이레)은 예전 고정 구간으로.
 */
export function areaBand(area, score, kind) {
  const b = AREA_BASELINE.kinds[kind]?.[area];
  if (!b?.sd) return score >= 62 ? 'high' : score >= 42 ? 'mid' : 'low';
  const z = (score - b.mean) / b.sd;
  return z >= 1 ? 'high' : z < -1 ? 'low' : 'mid';
}

/** 점수를 문장으로 */
export function areaText(area, score, kind) {
  // 총운·애정운 밖의 분야 문장은 아직 합니다체라 끝만 해요체로(core/haeyo.js)
  return haeyo(AREA_TEXT[area][areaBand(area, score, kind)][KIND_IDX[kind] ?? 0]);
}

/** 그 시기 전체를 한 줄로 */
export function periodSummary(f) {
  const { best, worst, agreement, period } = f;
  const n = agreement.total;
  const parts = [];
  if (best && worst && best.area !== worst.area) {
    parts.push(`${j(best.area, '이')} 가장 높고 ${j(worst.area, '이')} 가장 낮습니다.`);
  }
  parts.push(
    agreement.good > agreement.bad * 2
      ? `${n}개 체계 가운데 ${agreement.good}개가 이 시기를 좋게 봅니다.`
      : agreement.bad > agreement.good * 2
      ? `${n}개 체계 가운데 ${agreement.bad}개가 이 시기를 조심스럽게 봅니다.`
      : `좋게 본 체계 ${agreement.good}개, 조심스럽게 본 체계 ${agreement.bad}개로 갈립니다.`
  );
  return parts.join(' ');
}

// ─────────────────────────────────────────────────────────────
// 바깥에서 쓰는 입구
// ─────────────────────────────────────────────────────────────

/**
 * 오늘·이번 달·올해를 한 번에 본다.
 * @param {object} form 개인 운세와 같은 형식
 */
/**
 * 하루 운 하나만 본다 — AI 대화에서 "내일 수술", "다음 주 금요일 면접"처럼 질문이 날을 짚었을 때 그날 값을 싣는다.
 * readForecast 는 올해 열두 달까지 다 계산해서 하루 하나에 쓰기엔 무겁다.
 * @param {{y:number,m:number,d:number}} day 한국 날짜
 */
export function readDay(form, day) {
  const { input, chart } = prepareInput(form);
  return forecastPeriod(input, chart, makePeriod('day', { y: day.y, m: day.m, d: day.d }));
}

export function readForecast(form, now = new Date()) {
  const { input, chart, birth, lunar } = prepareInput(form);
  const t = todayKST(now);

  const day = forecastPeriod(input, chart, makePeriod('day', t));
  const week = forecastWeek(input, chart, t);
  const month = forecastPeriod(input, chart, makePeriod('month', t));
  const year = forecastPeriod(input, chart, makePeriod('year', { y: t.y, m: t.m, d: t.d }));

  // 올해 열두 달의 흐름
  const timeline = monthsOfYear(day.period.sajuYear).map((p) => {
    const f = forecastPeriod(input, chart, p);
    return {
      branch: p.branchName,
      gz: p.gz.month,
      from: p.termStart,
      score: f.overall,
      areas: f.areas,
      best: f.best?.area ?? null,
      worst: f.worst?.area ?? null,
    };
  });

  return { input, chart, birth, lunar, today: t, day, week, month, year, timeline };
}

/**
 * 이 영역을 실제로 끈 체계들 — 문장 뒤 괄호에 넣을 근거
 *
 * 점수를 보여주지 않기로 했으니 "왜 그렇게 보는가"는 이걸로 대신한다.
 * 주제 적합도(DOMAIN_WEIGHT)와 산법 신뢰도를 곱한 값이 큰 순서라,
 * 금전운이면 사주 재성·자미 재백궁·홍국 생문이 앞에 온다.
 */
export function areaSources(block, area, n = 3) {
  const v = block?.areas?.[area]?.voices ?? [];
  return v.slice()
    .sort((a, b) => (b.weight ?? 1) - (a.weight ?? 1))
    .slice(0, n)
    .map((x) => x.name);
}
