/**
 * jichimReading.js — 고정 명반 풀이(AI 없음)를 '지침식' 연간 리딩으로 쓴다(2026-12-07 사용자 요청)
 *
 * AI 지침(app/fortune-ai/prompt.ts JICHIM)과 같은 꼴:
 *   ## 총론 / ## 재물운 / ## 직장·사업운 / ## 가정·건강운 / ## 이성·대인관계 / ## 월별 세운(### 달마다) / ## 근거
 * - 기간: 기준일이 든 절기월부터 12개월 뒤 달까지(jichim.js periodLines 와 같은 창)
 * - 길·흉을 함께 적고, 흉 신호 뒤에는 피할 행동 한 줄
 * - 강도: 같은 분야·같은 방향을 서로 다른 체계 둘 이상이 가리키면 [강], 하나면 [중],
 *   상징 대응(업종·성씨 등)이나 저신뢰(라그나 경계·출생 시각 모름) 하우스 해석만 [상징]
 * - 본문에는 용어를 쓰지 않고, 계산 용어는 ## 근거 칸에만
 *
 * 계산은 엔진 함수(yearlyTiming 등)를 그대로 부르고, 글은 정해진 규칙표로만 만든다(호출 비용 0).
 */

import { yearlyTiming } from './hires/yearly.js';
import { stemPair, branchPair, STEMS, BRANCHES } from './hires/relations.js';
import { natalPack } from './hires/western.js';
import { yearDirections } from './systems/gujeong.js';
import { baseDateOf } from './jichim.js';
import { renderAnswer } from './answerView.js';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const safe = (fn, fb = null) => { try { return fn(); } catch { return fb; } };
const sys = (r, id) => r.results?.find((x) => x.id === id) ?? null;
const fact = (s, label) => s?.facts?.find((f) => f.label === label) ?? null;
const p2 = (n) => String(n).padStart(2, '0');
const addDays = (iso, n) => new Date(Date.parse(iso) + n * 86400000).toISOString().slice(0, 10);
const ym = (iso) => iso.slice(0, 7);

export const DOMAINS = ['재물', '직장', '가정', '이성'];
const DOMAIN_TITLE = { 재물: '재물운', 직장: '직장·사업운', 가정: '가정·건강운', 이성: '이성·대인관계' };

// ─── 규칙표 ───────────────────────────────────────────────
/** 사주 십신(세운·월운 천간) → [분야, 길?, 본문, 피할 것] */
const GOD = {
  정재: ['재물', true, '고정 수입이 안정되고 꾸준히 모으기 좋습니다'],
  편재: ['재물', true, '부수입·거래 기회가 눈에 띄기 쉽습니다'],
  정관: ['직장', true, '일에서 인정받거나 맡은 자리가 분명해지기 쉽습니다'],
  편관: ['직장', false, '책임이 갑자기 늘고 일정 압박이 커지기 쉽습니다', '새 일을 더 받기 전에 지금 마감부터 정리하세요'],
  식신: ['직장', true, '손에 익은 일로 성과를 내거나 새 일을 꾸리기 좋습니다'],
  상관: ['직장', false, '윗사람·규정과 말이 부딪치기 쉽습니다', '불만은 하루 묵힌 뒤 말보다 글로 전하세요'],
  정인: ['가정', true, '계약·서류·공부 일이 순조롭고 집안의 도움을 받기 쉽습니다'],
  편인: ['가정', true, '혼자 공부하거나 몸과 마음을 쉬게 하기 좋습니다'],
  비견: ['재물', false, '함께 쓰는 돈이 늘고 경쟁자가 보이기 쉽습니다', '큰 지출과 돈 빌려주기는 미루세요'],
  겁재: ['재물', false, '예상 밖 지출이나 돈 문제로 사람과 얽히기 쉽습니다', '보증·공동 투자는 하지 마세요'],
};
/** 성별에 따라 이성 신호가 되는 십신 — 여성은 관성, 남성은 재성 */
const LOVE_GOD = {
  female: { 정관: [true, '진지한 인연이 들어오거나 관계가 한 단계 나아가기 쉽습니다'], 편관: [false, '끌리지만 피곤한 인연이 다가오기 쉽습니다', '처음 만난 사람과 서둘러 약속하지 마세요'] },
  male: { 정재: [true, '진지한 인연이 들어오거나 관계가 한 단계 나아가기 쉽습니다'], 편재: [true, '새로운 만남이 자주 생기기 쉽습니다'] },
};
/** 사주 지지 관계 — 원국 자리 → 분야와 문장 */
const SEAT = [
  [/^일지/, '이성', '배우자·연인과 가까워지거나 새 인연이 이어지기 쉽습니다', '배우자·연인과 생활 리듬이 어긋나 말다툼이 생기기 쉽습니다', '관계를 정리하거나 약속하는 큰 결정은 한 달 미루세요'],
  [/^월지/, '직장', '일터에서 손발이 맞는 사람이 생기기 쉽습니다', '직장이나 하는 일에 변동(부서 이동·이직 이야기)이 생기기 쉽습니다', '홧김에 그만두겠다는 말은 하지 마세요'],
  [/^년지/, '가정', '집안 분위기가 부드러워지기 쉽습니다', '부모·집안 쪽 일로 신경 쓸 일이 생기기 쉽습니다', '집안 큰돈 결정은 가족과 함께 정하세요'],
  [/^시지/, '가정', '자녀·아랫사람 일이 순조롭기 쉽습니다', '몸이 지치거나 자녀·아랫사람 일로 신경 쓸 일이 생기기 쉽습니다', '잠과 식사 시간을 먼저 지키세요'],
];
const BAD_REL = /^(충|형|삼형|자형|해|파|원진)/;
const GOOD_REL = /^(육합|반합|삼합|방합)/;

/** 자미 유년궁 → [분야, 쉬운 이름] */
const PALACE = {
  명궁: ['가정', '내 몸과 마음'], 형제궁: ['이성', '형제·동료'], 부처궁: ['이성', '배우자·연애'], 자녀궁: ['가정', '자녀·아랫사람'],
  재백궁: ['재물', '돈'], 질액궁: ['가정', '건강'], 천이궁: ['직장', '바깥 활동·이동'], 노복궁: ['이성', '친구·인맥'],
  관록궁: ['직장', '일·직업'], 전택궁: ['가정', '집·부동산'], 복덕궁: ['가정', '마음의 여유'], 부모궁: ['가정', '부모·윗사람·문서'],
};
const SIHWA = {
  화록: [true, '좋은 기회와 돈이 들어오기 쉽습니다'],
  화권: [true, '주도권을 잡고 일을 밀고 나가기 좋습니다'],
  화과: [true, '평판이 좋아지고 도와주는 사람이 생기기 쉽습니다'],
  화기: [false, '일이 막히거나 한 가지에 매달리게 되기 쉽습니다', '결과를 서두르지 말고 한 번 물러서서 보세요'],
};

/** 서양 출생점 → [분야, 쉬운 이름] */
const NATAL = {
  태양: ['직장', '일과 자기 자리'], 중천: ['직장', '일과 사회적 위치'], 수성: ['직장', '말·문서·연락'], 토성: ['직장', '맡은 책임'],
  달: ['가정', '집과 마음'], 상승점: ['가정', '몸과 첫인상'], 화성: ['가정', '체력'], 천저: ['가정', '집과 가족'],
  금성: ['이성', '연애와 사람 관계'], 하강점: ['이성', '배우자·동업자 관계'], 목성: ['재물', '돈과 기회'],
};
const SOFT = new Set(['육각', '삼각', '합']);
const HARD = new Set(['합', '사각', '대각']);
const SLOW = {
  토성: ['책임과 압박이 커지는 시기입니다', '일을 늘리기보다 줄이고 약속한 마감을 지키세요'],
  천왕성: ['갑작스러운 변화가 생기기 쉽습니다', '큰 결정은 바로 하지 말고 일주일 두고 보세요'],
  해왕성: ['판단이 흐려지거나 기대가 어긋나기 쉽습니다', '계약서·조건은 두 번 확인하세요'],
  명왕성: ['크게 바뀌거나 끝나는 일이 생기기 쉽습니다', '무리하게 붙잡기보다 정리할 것을 먼저 고르세요'],
};

/** 베딕 하우스(배치 기준) → [분야, 길?, 본문, 피할 것] */
const HOUSE = {
  1: ['가정', true, '나 자신에게 힘이 실리는 시기입니다'],
  2: ['재물', true, '모아 둔 돈과 수입이 늘기 쉽습니다'],
  3: ['직장', true, '직접 뛰는 만큼 성과가 나는 시기입니다'],
  4: ['가정', true, '집·가족 일이 안정되기 쉽습니다'],
  5: ['이성', true, '연애·자녀·취미에서 기쁨이 생기기 쉽습니다'],
  6: ['가정', false, '잔병이나 다툼이 생기기 쉽습니다', '무리한 일정과 말싸움을 피하세요'],
  7: ['이성', true, '배우자·동업자 관계가 중요해지는 시기입니다'],
  8: ['가정', false, '예상 밖 일이 터지거나 몸이 약해지기 쉽습니다', '건강 검진을 미루지 말고 위험한 투자는 피하세요'],
  9: ['직장', true, '윗사람·스승의 도움과 운이 따르기 쉽습니다'],
  10: ['직장', true, '일과 직업에서 성과가 드러나기 쉽습니다'],
  11: ['재물', true, '수입과 인맥이 함께 늘기 쉽습니다'],
  12: ['재물', false, '지출이 늘고 기운이 빠지기 쉽습니다', '충동구매와 큰 지출을 줄이세요'],
};
/** 수비 개인년 → 총론 한 줄 */
const PYEAR = {
  1: '새로 시작하는 해입니다 — 미뤄 둔 계획을 꺼내기 좋습니다', 2: '함께 맞춰 가는 해입니다 — 혼자 밀기보다 협력이 낫습니다',
  3: '표현하고 알리는 해입니다 — 사람을 만나고 말하는 일이 잘 풀립니다', 4: '기초를 다지는 해입니다 — 성과보다 준비에 힘을 쓰세요',
  5: '변화가 많은 해입니다 — 이동·변경이 자주 생깁니다', 6: '집과 책임의 해입니다 — 가족·돌봄 일이 늘어납니다',
  7: '돌아보고 배우는 해입니다 — 공부와 정리에 좋습니다', 8: '성과와 돈의 해입니다 — 일과 재정에서 결과를 챙기기 좋습니다',
  9: '마무리하는 해입니다 — 끝낼 것을 끝내야 다음이 열립니다',
};
/** 오행 상징 — 부족한 기운을 채우는 쪽([상징]) */
const ELEM = {
  목: { job: '교육·출판·기획·식물', body: '간·눈·근육', init: 'ㄱ·ㅋ' },
  화: { job: '방송·디자인·조명·요식', body: '심장·혈압', init: 'ㄴ·ㄷ·ㄹ·ㅌ' },
  토: { job: '부동산·중개·농업·관리', body: '위장·소화', init: 'ㅇ·ㅎ' },
  금: { job: '금융·법률·기계·의료기기', body: '폐·호흡기·피부', init: 'ㅅ·ㅈ·ㅊ' },
  수: { job: '유통·무역·물류·연구', body: '신장·방광·수면', init: 'ㅁ·ㅂ·ㅍ' },
};

// ─── 신호 모으기 ──────────────────────────────────────────
/** 저신뢰 — 출생 시각 모름 또는 라그나가 별자리 경계 1° 안 */
export function lowConfidence(r) {
  if (r.input.timeKnown === false) return true;
  const lag = fact(sys(r, 'vedic'), '라그나');
  const deg = Number(lag?.note?.match(/([\d.]+)°/)?.[1]);
  return Number.isFinite(deg) && (deg < 1 || deg > 29);
}

/** 기간 — 기준일이 든 절기월부터 12개월 뒤 달 말일까지 */
export function readingWindow(r) {
  const b = baseDateOf(r.input);
  const endY = b.y + Math.floor((b.m - 1 + 12) / 12);
  const endM = ((b.m - 1 + 12) % 12) + 1;
  return { start: b.iso, end: `${endY}-${p2(endM)}-31`, years: [b.y, endY].filter((y, i, a) => a.indexOf(y) === i) };
}

const sajuDomains = (god, gender) => {
  const out = [];
  const g = GOD[god];
  if (g) out.push({ d: g[0], good: g[1], text: g[2], avoid: g[3] });
  const l = LOVE_GOD[gender]?.[god];
  if (l) out.push({ d: '이성', good: l[0], text: l[1], avoid: l[2] });
  return out;
};
const relSignals = (rels, sysName, when, basisHead) => {
  const out = [];
  const seen = new Set();
  for (const x of rels ?? []) {
    if (/대운|세운|월운/.test(x.with)) continue;
    if (/일간/.test(x.with) && /천간충/.test(x.kind)) {
      if (!seen.has('health')) { seen.add('health'); out.push({ d: '가정', good: false, sys: sysName, when, text: '컨디션이 흔들리기 쉽습니다', avoid: '무리한 일정과 과음을 피하세요', basis: `${basisHead} × ${x.with} 천간충` }); }
      continue;
    }
    const seat = SEAT.find(([re]) => re.test(x.with));
    if (!seat) continue;
    const bad = BAD_REL.test(x.kind), good = GOOD_REL.test(x.kind);
    if (!bad && !good) continue;
    const key = `${seat[1]}${bad}`;
    if (seen.has(key + x.with)) continue;
    seen.add(key + x.with);
    out.push({ d: seat[1], good, sys: sysName, when, text: good ? seat[2] : seat[3], avoid: good ? undefined : seat[4], basis: `${basisHead} × ${x.with} ${x.kind}` });
  }
  return out;
};

/**
 * 한 사람의 기간 신호 — { periodSignals, months[{key,label,from,signals}] }
 * 신호: { d 분야, good, sys 체계, text 본문, avoid?, basis 근거, when? 'YYYY-MM', symbol? }
 */
export function collectSignals(r) {
  const I = r.input;
  const gender = I.isMale ? 'male' : 'female';
  const W = readingWindow(r);
  const low = lowConfidence(r);
  const Ys = W.years.map((y) => [y, safe(() => yearlyTiming(r, y))]).filter(([, Y]) => Y);
  const period = [];
  const months = [];

  for (const [y, Y] of Ys) {
    const from = y === W.years[0] ? W.start : `${y}-01-01`;
    const to = y === W.years[W.years.length - 1] ? W.end : `${y}-12-31`;
    const longYear = (Date.parse(to) - Date.parse(from)) / 86400000 >= 60;

    // 사주 세운 — 그해가 기간에 두 달 이상 걸릴 때만
    const sy = Y.saju?.year;
    if (sy && longYear) {
      const head = `사주 ${y} 세운 ${sy.pillar}(${sy.god})`;
      for (const s of sajuDomains(sy.god, gender)) period.push({ ...s, sys: '사주', when: `${y}`, basis: head });
      period.push(...relSignals(sy.rel, '사주', `${y}`, head));
    }
    // 사주 월운 — 월별 세운 칸
    for (const m of Y.saju?.months ?? []) {
      const d0 = m.from.slice(0, 10);
      if (addDays(d0, 31) < W.start || d0 > W.end) continue;
      if (months.some((x) => x.from === d0)) continue;
      const head = `사주 ${d0}~ ${m.term} 월운 ${m.pillar}(${m.god})`;
      const sig = sajuDomains(m.god, gender).map((s) => ({ ...s, sys: '사주', basis: head, when: ym(d0) }));
      sig.push(...relSignals(m.rel, '사주', ym(d0), head));
      months.push({ from: d0, term: m.term, signals: sig });
    }
    // 자미 유년 사화
    if (longYear && I.timeKnown !== false) {
      for (const h of Y.ziwei?.annualSihwa ?? []) {
        const P = PALACE[h.유년궁]; const S = SIHWA[h.kind];
        if (!P || !S) continue;
        const strong = (h.overlap ?? []).length > 0;
        period.push({ d: P[0], good: S[0], sys: '자미', when: `${y}`, text: `${P[1]} 쪽에서 ${S[1]}`, avoid: S[2],
          basis: `자미 ${y} 유년 ${h.star}${h.kind} ${h.유년궁}${h.원국궁 ? `·원국 ${h.원국궁}` : ''}${strong ? ` · 겹침 ${h.overlap.join('·')}` : ''}`, weight: strong ? 2 : 1 });
      }
    }
    // 서양 트랜짓(정확한 날짜가 기간 안)
    for (const a of Y.aspects ?? []) {
      const ex = (a.exact ?? []).find((d) => d >= W.start && d <= W.end);
      if (!ex) continue;
      const N = NATAL[a.natal];
      if (!N) continue;
      if (a.mover === '목성' && SOFT.has(a.aspect)) {
        period.push({ d: N[0], good: true, sys: '서양', when: ym(ex), text: `${N[1]}에서 도움과 기회가 커지는 시기입니다`, basis: `서양 트랜짓 목성 ${a.aspect} 출생 ${a.natal} (정확 ${ex})` });
      } else if (SLOW[a.mover] && HARD.has(a.aspect)) {
        period.push({ d: N[0], good: false, sys: '서양', when: ym(ex), text: `${N[1]}에 ${SLOW[a.mover][0]}`, avoid: SLOW[a.mover][1], basis: `서양 트랜짓 ${a.mover} ${a.aspect} 출생 ${a.natal} (정확 ${ex})` });
      }
    }
    // 서양 일식·월식 — 출생점에 닿을 때만
    for (const e of Y.eclipses ?? []) {
      if (!e.personalHit || e.date < W.start || e.date > W.end) continue;
      const hit = e.hits?.[0];
      const N = NATAL[hit?.natal] ?? ['가정', '생활'];
      period.push({ d: N[0], good: false, sys: '서양', when: ym(e.date), strong: true, text: `${N[1]}에 방향이 바뀌는 일이 생기기 쉽습니다`, avoid: '이 무렵에는 새로 시작하기보다 정리부터 하세요',
        basis: `서양 ${e.date} ${e.eclipseType ?? ''}${e.kind} ${e.point} × 출생 ${(e.hits ?? []).map((x) => `${x.natal} ${x.aspect} ${x.orb}°`).join('·')}` });
    }
    // 베딕 안타르다샤(기간 안에 걸친 것)
    const ads = [...(Y.vedic?.now ?? []), ...(Y.vedic?.changes ?? [])].filter((x) => x.level === 'AD' && x.to >= W.start && x.from <= W.end);
    for (const a of ads) {
      if (period.some((p) => p.adKey === `${a.lord}${a.from}`)) continue;
      const H = HOUSE[a.placed];
      if (!H) continue;
      period.push({ d: H[0], good: H[1], sys: '베딕', when: ym(a.from < W.start ? W.start : a.from), text: H[2], avoid: H[3], symbol: low, adKey: `${a.lord}${a.from}`,
        basis: `베딕 AD ${a.lord} ${a.from}~${a.to} · ${a.placed}하우스 배치${a.owns?.length ? `·${a.owns.join('·')}하우스 주인` : ''}${low ? ' (저신뢰)' : ''}` });
    }
    // 베딕 목성·토성 이동 — 달 기준 하우스(라그나와 무관)
    for (const g of Y.vedic?.ingress ?? []) {
      if (!g.date || g.date < W.start || g.date > W.end || g.kind === '1월 1일 위치') continue;
      const h = g.house_moon;
      if (g.planet === '목성' && [2, 5, 7, 9, 11].includes(h)) {
        const H = HOUSE[h];
        period.push({ d: H[0], good: true, sys: '베딕', when: ym(g.date), text: H[2], basis: `베딕 목성 ${g.sign} 진입 ${g.date} · 달에서 ${h}번째` });
      } else if (g.planet === '토성' && [12, 1, 8].includes(h)) {
        period.push({ d: '가정', good: false, sys: '베딕', when: ym(g.date), text: '몸과 마음이 무거워지기 쉬운 시기에 들어섭니다', avoid: '일을 늘리지 말고 쉬는 시간을 일정에 먼저 넣으세요', basis: `베딕 토성 ${g.sign} 진입 ${g.date} · 달에서 ${h}번째` });
      }
    }
    // 구성 — 연반
    if (longYear && Y.gujeong) {
      if (Y.gujeong.centerPalace) {
        period.push({ d: '가정', good: false, sys: '구성', when: `${y}`, text: '이사·이직처럼 자리를 옮기는 일은 결과가 흔들리기 쉽습니다', avoid: '꼭 옮겨야 하면 길한 방향을 고르고 날짜를 넉넉히 잡으세요', basis: `구성 ${y} 본명성 중궁` });
      }
      const dirs = safe(() => yearDirections(I.sajuYear, y));
      if (dirs?.good?.length) {
        period.push({ d: '가정', good: true, sys: '구성', when: `${y}`, text: `이사·여행 방향은 ${dirs.good.map((x) => x.dir).join('·')}쪽이 낫습니다`,
          avoid: dirs.bad?.length ? `${dirs.bad.map((x) => x.dir).join('·')}쪽으로 옮기는 일은 피하세요` : undefined,
          basis: `구성 ${y} 연반 길방 ${dirs.good.map((x) => `${x.dir}(${x.star})`).join('·')} / 흉방 ${(dirs.bad ?? []).map((x) => `${x.dir}(${x.kind})`).join('·') || '없음'}` });
      }
    }
  }
  // 수비 개인년 — 기준일이 든 해
  const pY = Ys[0]?.[1]?.numerology?.personalYear;
  const pyear = PYEAR[pY] ? { text: PYEAR[pY], basis: `수비 개인년 ${pY}` } : null;

  // 상징 — 가장 약한 오행
  const el = fact(sys(r, 'saju'), '오행')?.value ?? '';
  const counts = [...el.matchAll(/(목|화|토|금|수)\s*([\d.]+)/g)].map((m) => [m[1], Number(m[2])]).sort((a, b) => a[1] - b[1]);
  const weak = counts[0]?.[0];
  if (weak && ELEM[weak]) {
    const E = ELEM[weak];
    period.push({ d: '직장', good: true, sys: '상징', symbol: true, text: `${E.job} 쪽 일이 부족한 기운을 채워 줍니다`, basis: `사주 오행 ${weak} 가장 적음(${counts[0][1]}) → 업종 대응` });
    period.push({ d: '가정', good: false, sys: '상징', symbol: true, text: `${E.body} 쪽을 먼저 챙기는 편이 좋습니다`, avoid: '피곤하다 싶으면 미루지 말고 검진을 받으세요', basis: `사주 오행 ${weak} 가장 적음 → 장부 대응` });
    period.push({ d: '이성', good: true, sys: '상징', symbol: true, text: `성씨 첫소리가 ${E.init}인 사람과 말이 잘 통하기 쉽습니다`, basis: `발음오행 ${weak} → ${E.init}` });
  }

  months.sort((a, b) => (a.from < b.from ? -1 : 1));
  // 기준일 전에 끝난 절기월은 뺀다(다음 절기가 기준일 이전·당일에 시작)
  while (months.length > 1 && months[1].from <= W.start) months.shift();
  for (const m of months) m.when = ym(m.from);
  // 달 단위 사건(트랜짓·식·다샤)을 그 달 칸에도 붙인다
  for (const s of period) {
    if (!s.when || s.when.length !== 7) continue;
    const m = [...months].reverse().find((x) => ym(x.from) <= s.when);
    if (m) m.signals.push({ ...s, when: m.when, event: true });
  }
  return { window: W, low, pyear, period, months };
}

// ─── 강도 ─────────────────────────────────────────────────
/** 같은 분야·같은 방향을 가리키는 서로 다른 체계 수(상징·저신뢰 제외) */
function near(a, b) {
  if (!a || !b) return a === b;
  if (a.length === 4 || b.length === 4) return a.slice(0, 4) === b.slice(0, 4);
  const n = (w) => Number(w.slice(0, 4)) * 12 + Number(w.slice(5, 7));
  return Math.abs(n(a) - n(b)) <= 1;
}
/** 같은 시기(같은 해 · 앞뒤 한 달) 안에서 같은 분야·같은 방향을 가리키는 서로 다른 체계 수 */
function agree(all, s) {
  return new Set(all.filter((x) => x.d === s.d && x.good === s.good && !x.symbol && near(x.when, s.when)).map((x) => x.sys)).size;
}
export function strengthOf(all, s) {
  if (s.symbol) return '상징';
  return agree(all, s) >= 2 || s.strong || s.weight >= 2 ? '강' : '중';
}

// ─── 글 ───────────────────────────────────────────────────
const whenText = (w) => (!w ? '' : w.length === 4 ? `${w}년` : `${Number(w.slice(0, 4))}년 ${Number(w.slice(5, 7))}월 무렵`);
const line = (all, s, { when = true } = {}) => {
  const t = `- [${strengthOf(all, s)}] ${when && s.when ? `${whenText(s.when)} — ` : ''}${s.text}.`;
  return s.good || !s.avoid ? t : `${t}\n  피할 것: ${s.avoid}.`;
};
const RANK = { 강: 0, 중: 1, 상징: 2 };
const byRank = (all) => (a, b) => RANK[strengthOf(all, a)] - RANK[strengthOf(all, b)];
/** 같은 문장은 한 번만 — 해가 바뀌어 되풀이된 것은 첫 줄만 */
const uniq = (xs) => xs.filter((x, i) => xs.findIndex((y) => y.text === x.text && y.good === x.good) === i);

/** 한 사람의 지침식 연간 리딩(마크다운) */
export function jichimReadingText(r) {
  const S = collectSignals(r);
  const all = S.period;
  const W = S.window;
  const out = [];

  // 총론
  const goods = uniq(all.filter((s) => s.good && !s.symbol)).sort(byRank(all));
  const bads = uniq(all.filter((s) => !s.good && !s.symbol)).sort(byRank(all));
  out.push('## 총론');
  out.push(`${W.start}부터 ${W.end.slice(0, 7).replace('-', '년 ')}월까지 열두 달을 봅니다.${S.low ? ' 출생 시각이 불확실하거나 별자리 경계에 걸려, 시각에 기대는 풀이는 [상징]으로 낮춰 적었습니다.' : ''}`);
  if (S.pyear) out.push(`- [중] 올해는 ${S.pyear.text}.`);
  const tally = (good) => DOMAINS.map((d) => [d, all.filter((s) => s.d === d && s.good === good && !s.symbol).length]).sort((a, b) => b[1] - a[1]);
  const [bestD] = tally(true); const [worstD] = tally(false);
  if (bestD?.[1]) out.push(`- 가장 힘이 실리는 쪽은 **${DOMAIN_TITLE[bestD[0]].replace('운', '')}** 입니다. ${goods.find((s) => s.d === bestD[0])?.text ?? ''}.`);
  if (worstD?.[1]) {
    const b = bads.find((s) => s.d === worstD[0]);
    out.push(`- 가장 조심할 쪽은 **${DOMAIN_TITLE[worstD[0]].replace('운', '')}** 입니다. ${b?.text ?? ''}.${b?.avoid ? `\n  피할 것: ${b.avoid}.` : ''}`);
  }

  // 분야별
  for (const d of DOMAINS) {
    out.push('', `## ${DOMAIN_TITLE[d]}`);
    const g = uniq(all.filter((s) => s.d === d && s.good)).sort(byRank(all)).slice(0, 4);
    const b = uniq(all.filter((s) => s.d === d && !s.good)).sort(byRank(all)).slice(0, 3);
    if (!g.length && !b.length) { out.push('이 기간에 두드러진 신호가 없습니다. 지금 하던 대로 이어 가도 됩니다.'); continue; }
    if (g.length) out.push('**좋은 흐름**', ...g.map((s) => line(all, s)));
    if (b.length) out.push('', '**조심할 흐름**', ...b.map((s) => line(all, s)));
  }

  // 월별 세운
  out.push('', '## 월별 세운');
  for (const m of S.months) {
    const [yy, mm, dd] = m.from.split('-').map(Number);
    out.push(`### ${yy}년 ${mm}월 (${mm}월 ${dd}일 ${m.term}부터)`);
    const sig = uniq(m.signals);
    if (!sig.length) { out.push('큰 신호 없이 지나가는 달입니다.'); continue; }
    const mAll = m.signals;
    for (const s of sig.filter((x) => x.good).concat(sig.filter((x) => !x.good)).slice(0, 4)) out.push(line(mAll, s, { when: false }));
  }

  // 근거
  out.push('', '## 근거 — 분야별');
  if (S.pyear) out.push(`- 총론: ${S.pyear.basis}`);
  for (const d of DOMAINS) {
    const b = [...new Set(all.filter((s) => s.d === d).map((s) => s.basis))];
    if (b.length) out.push(`- ${DOMAIN_TITLE[d]}: ${b.join(' / ')}`);
  }
  out.push('', '## 근거 — 월별');
  for (const m of S.months) {
    const b = [...new Set(m.signals.map((s) => s.basis))];
    out.push(`- ${m.from.slice(0, 7)}: ${b.join(' / ') || '신호 없음'}`);
  }
  out.push('', '[강] 서로 다른 체계 둘 이상이 같은 쪽을 가리킴 · [중] 한 체계 · [상징] 상징 대응이거나 출생 시각에 민감한 풀이');
  return out.join('\n');
}

const NOTE = `<p class="rp-note">여러 점술의 계산을 정해진 규칙으로 모은 재미용 풀이이며 과학적으로 검증된 예측이 아니에요.
  이직·투자·건강·관계 결정에서는 현실 조건과 객관적 자료를 우선해 주세요.</p>`;

/** 개인 명반 풀이 HTML */
export function renderJichimReading(r) {
  let text = '';
  try { text = jichimReadingText(r); } catch (err) { console.warn('jichim reading', err); return ''; }
  return `<section class="sz sz-jichim" aria-label="명반 풀이"><div class="ai-answer">${renderAnswer(text)}</div>${NOTE}</section>`;
}

// ─── 궁합 ─────────────────────────────────────────────────
const SYN = ['태양', '달', '금성', '화성', '토성'];
const SYN_ASPECTS = [[0, '합'], [60, '육각'], [90, '사각'], [120, '삼각'], [180, '대각']];
const SYN_TEXT = {
  '금성화성': ['서로 끌리는 힘이 강합니다', '끌리는 만큼 부딪칠 때도 세게 부딪칩니다', '다툰 날에는 그날 안에 결론 내려 하지 마세요'],
  '태양달': ['한 사람이 이끌고 다른 사람이 편히 따르는 짝입니다', '생활 습관과 기분이 엇갈리기 쉽습니다', '집안일·생활 규칙은 말로 미리 정해 두세요'],
  '달달': ['마음이 편안하게 통하기 쉽습니다', '기분이 서로 엇갈리는 날이 잦기 쉽습니다', '기분 상한 날에는 큰 이야기를 미루세요'],
  '금성금성': ['좋아하는 것과 취향이 잘 맞습니다', '취향이 달라 데이트·소비에서 엇갈리기 쉽습니다', '돈 쓰는 기준은 미리 맞춰 두세요'],
  '토성': ['오래 가는 책임감 있는 관계가 되기 쉽습니다', '한쪽이 다른 쪽을 답답하게 느끼기 쉽습니다', '잔소리보다 부탁하는 말투를 쓰세요'],
};
function synastry(rA, rB) {
  const pa = natalPack(rA.input).pos, pb = natalPack(rB.input).pos;
  const out = [];
  for (const x of SYN) for (const y of SYN) {
    if (!pa[x] || !pb[y]) continue;
    const pair = [x, y].sort().join('');
    const key = SYN_TEXT[pair] ? pair : (x === '토성' || y === '토성') && x !== y ? '토성' : null;
    if (!key) continue;
    const d = Math.abs(((pa[x].lon - pb[y].lon + 540) % 360) - 180);
    for (const [deg, name] of SYN_ASPECTS) {
      const orb = Math.abs(d - deg);
      if (orb > 3) continue;
      const good = name === '육각' || name === '삼각' || (name === '합' && key !== '토성');
      const T = SYN_TEXT[key];
      out.push({ d: '이성', good, sys: '서양', text: good ? T[0] : T[1], avoid: good ? undefined : T[2], basis: `시너스트리 A ${x}–B ${y} ${name} ${orb.toFixed(1)}°`, orb });
    }
  }
  return out.sort((a, b) => a.orb - b.orb).slice(0, 4);
}
const SEAT_PAIR = [
  ['dayBranch', '일지', '함께 사는 생활의 호흡이 잘 맞습니다', '함께 지낼수록 생활 습관이 부딪치기 쉽습니다', '집안일·잠·식사 시간 같은 규칙을 먼저 정하세요'],
  ['yearBranch', '년지', '서로의 집안과 어울리기 쉽습니다', '집안끼리 생각이 달라 신경 쓸 일이 생기기 쉽습니다', '집안 문제는 각자 자기 집 쪽을 맡아 이야기하세요'],
  ['monthBranch', '월지', '일하는 방식과 사회생활 감각이 비슷합니다', '일·돈 쓰는 방식이 달라 부딪치기 쉽습니다', '공동 지출 기준을 숫자로 정해 두세요'],
];
function pairSignals(rA, rB) {
  const a = rA.input, b = rB.input;
  const out = [];
  const sp = stemPair(a.dayStem, b.dayStem);
  if (sp) out.push(sp.good
    ? { d: '이성', good: true, sys: '사주', text: '처음부터 서로 끌리고 마음을 맞추기 쉽습니다', basis: `일간 ${STEMS[a.dayStem]}${STEMS[b.dayStem]} 천간합` }
    : { d: '이성', good: false, sys: '사주', text: '생각의 방향이 정면으로 달라 부딪치기 쉽습니다', avoid: '의견이 갈리면 그 자리에서 결론 내지 마세요', basis: `일간 ${STEMS[a.dayStem]}${STEMS[b.dayStem]} 천간충` });
  for (const [k, name, gt, bt, av] of SEAT_PAIR) {
    if (a[k] == null || b[k] == null) continue;
    for (const x of branchPair(a[k], b[k])) {
      const bad = BAD_REL.test(x.kind), good = GOOD_REL.test(x.kind);
      if (!bad && !good) continue;
      out.push({ d: name === '일지' ? '이성' : name === '년지' ? '가정' : '재물', good, sys: '사주', text: good ? gt : bt, avoid: good ? undefined : av, basis: `${name} ${BRANCHES[a[k]]}${BRANCHES[b[k]]} ${x.kind}` });
    }
  }
  out.push(...safe(() => synastry(rA, rB), []));
  return out;
}

/** 두 사람의 같은 달 — 둘 다 좋은 달 / 둘 다 조심할 달 */
function pairMonthsOf(SA, SB) {
  const score = (m) => m.signals.filter((s) => !s.symbol).reduce((n, s) => n + (s.good ? 1 : -1), 0);
  const rows = [];
  for (const m of SA.months) {
    const o = SB.months.find((x) => x.from === m.from);
    if (o) rows.push({ from: m.from, a: score(m), b: score(o) });
  }
  return { good: rows.filter((x) => x.a > 0 && x.b > 0).map((x) => x.from), bad: rows.filter((x) => x.a < 0 && x.b < 0).map((x) => x.from) };
}
const monthName = (iso) => `${Number(iso.slice(0, 4))}년 ${Number(iso.slice(5, 7))}월`;

/** 궁합 지침식 풀이(마크다운) — 이름은 화면에서만 쓴다 */
export function jichimPairText(rA, rB, names = ['첫 번째 사람', '두 번째 사람'], ashta = '') {
  const sig = pairSignals(rA, rB);
  const SA = collectSignals(rA), SB = collectSignals(rB);
  const pm = pairMonthsOf(SA, SB);
  const out = ['## 궁합 총론'];
  const g = uniq(sig.filter((s) => s.good)), b = uniq(sig.filter((s) => !s.good));
  if (!g.length && !b.length) out.push('두 사람 사이에 크게 끌어당기거나 부딪치는 자리가 없는, 무난한 짝입니다.');
  if (g.length) out.push('**잘 맞는 점**', ...g.map((s) => line(sig, s)));
  if (b.length) out.push('', '**엇갈리기 쉬운 점**', ...b.map((s) => line(sig, s)));
  out.push('', '## 함께 움직일 달');
  out.push(pm.good.length ? `- 둘 다 흐름이 좋은 달: ${pm.good.map(monthName).join(', ')}. 여행·이사·큰 약속은 이 달에 잡아 보세요.` : '- 두 사람 모두 흐름이 좋은 달이 겹치지 않습니다. 큰 일정은 한 사람이라도 흐름이 좋은 달에 잡으세요.');
  if (pm.bad.length) out.push(`- 둘 다 조심할 달: ${pm.bad.map(monthName).join(', ')}.\n  피할 것: 이 달에는 큰 결정과 예민한 이야기를 미루세요.`);
  out.push('', '## 근거 — 궁합');
  for (const s of sig) out.push(`- ${s.basis.replace(/\bA /, `${names[0]} `).replace(/\bB /, `${names[1]} `)}`);
  if (ashta) out.push(`- 베딕 ${ashta}`);
  out.push(`- 함께 움직일 달: 두 사람 월운·사건 신호의 길흉 합이 같은 방향인 달`);
  return out.join('\n');
}

/** 궁합 풀이 HTML — 궁합 + 두 사람 각자의 연간 리딩(펼쳐 보기) */
export function renderJichimPairReading(rA, rB, names = ['첫 번째 사람', '두 번째 사람'], compat = null) {
  try {
    const vedic = compat?.results?.find((x) => x.id === 'vedic');
    const ashta = [vedic?.headline, ...(vedic?.facts ?? []).map((f) => f.value)].find((t) => /아쉬타쿠타|\/\s*36/.test(String(t ?? ''))) ?? '';
    const pair = renderAnswer(jichimPairText(rA, rB, names, String(ashta)));
    const one = (r, n) => `<details class="sz-more"><summary>${esc(n)}님 연간 리딩</summary><div class="ai-answer">${renderAnswer(jichimReadingText(r))}</div></details>`;
    return `<section class="sz sz-jichim" aria-label="궁합 풀이"><div class="ai-answer">${pair}</div>${one(rA, names[0])}${one(rB, names[1])}${NOTE}</section>`;
  } catch (err) { console.warn('jichim pair reading', err); return ''; }
}
