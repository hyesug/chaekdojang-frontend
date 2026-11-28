/**
 * sajuReport.js — 명반 풀이(질문 카드)
 *
 * 사주 결과지 PDF의 형식을 빌렸다(사용자 요청 2026-11): 번호 붙은 질문 → 한 줄 답 → 짧은 풀이 → 근거.
 * 예전 '핵심 요약·발견'과 '상세 분석'을 이 카드들로 바꿨다 — 길게 늘어놓은 글은 읽히지 않았다.
 *
 * report.js 와 같은 원칙이다.
 *   · 문장은 엔진이 이미 쓴 것을 고르고 배열한다(futureDigest · seasonNow · careerRoles · periodFlow · lifeEventItems).
 *   · 새로 짓는 말은 계산값(용신 방위·천을귀인 자리·달 순위)을 옮기는 짧은 틀뿐이다.
 *   · 결혼·출산 연도, 이직 '가능성 몇 %' 같은 단정은 싣지 않는다 — 사례 검증을 통과하지 못했다.
 *   · 한자·십신 같은 계산 용어는 카드 맨 아래 '근거' 칸에만 둔다. 본문은 쉬운 말로만.
 */
import {
  STEMS, STEMS_KR, BRANCHES, BRANCHES_KR, ELEMENTS, ELEMENT_HANJA, STEM_ELEMENT, BRANCH_ELEMENT, MAIN_HIDDEN,
  TEN_GOD_GROUP, ZODIAC, tenGod, tenGodDistribution, computeDaeun, currentDaeun, branchRelations, yearPillar,
} from './core/ganzhi.js';
const ZODIAC_OF = (b) => ZODIAC[b];
import { CHEONEUL } from './core/sinsal.js';
import { usefulGod, colorAdvice } from './semantic/structure/yongsin.js';
import { monthsOfYear, forecastPeriod } from './forecast.js';
import { futureDigest, careerRoles, periodFlow, lifeEventItems, ELEM_FILL, ELEM_KEYS } from './report.js';
import { j } from './core/josa.js';
import { haeyo } from './core/haeyo.js';
import { themesOf, OPPOSITE } from './semantic/dict.js';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
/** 엔진 문장의 첫 문장만 — 한 줄 답으로 쓴다 */
const first = (t) => String(t ?? '').split(/(?<=[.!?])\s+/)[0];

const GROUP_HANJA = { 비겁: '比劫', 식상: '食傷', 재성: '財星', 관성: '官星', 인성: '印星' };
const POS_KR = { 년: '연', 월: '월', 일: '일', 시: '시' };
/** 오행 방위 — 목 동, 화 남, 토 가운데, 금 서, 수 북 */
const ELEM_DIR = ['동쪽', '남쪽', '가운데', '서쪽', '북쪽'];
/** 천을귀인이 앉은 자리마다 도움이 들어오는 쪽 */
const NOBLE_SCENE = {
  year: '윗사람·집안 어른, 오래 알고 지낸 사람', month: '직장 동료·같은 업계 사람',
  day: '배우자·가장 가까운 사람', hour: '후배·아랫사람, 내가 해 온 결과물',
};
const PILLAR_KR = { year: '연지', month: '월지', day: '일지', hour: '시지' };

// ─── 근거 칸 ─────────────────────────────────────────────
const stemChip = (s) => `<span class="sz-hz el-${STEM_ELEMENT[s]}">${STEMS[s]}</span>`;
const branchChip = (b) => `<span class="sz-hz el-${BRANCH_ELEMENT[b]}">${BRANCHES[b]}</span>`;
const elemChip = (e) => `<span class="sz-hz el-${e}">${ELEMENT_HANJA[e]}</span>`;
/**
 * 근거 칸. from — 이 카드의 문장을 실제로 낸 체계(사전 이름표·시기 체계). 예전 근거 칸은 사주 글자만 보여,
 * 자미두수·숙요가 낸 문장에도 사주가 근거처럼 붙었다(2026-11-28 사용자 지적). 사주 글자는 그 카드가 사주 계산을 쓸 때만.
 */
function basis(chips, title, sub = '', from = []) {
  const f = [...new Set(from.filter(Boolean))];
  return `<div class="sz-basis"><span class="sz-basis-l">근거</span><span class="sz-chips">${chips}</span>`
    + `<span class="sz-basis-t"><b>${esc(title)}</b>${sub ? `<small>${esc(sub)}</small>` : ''}`
    + `${f.length ? `<small class="sz-from">문장을 낸 체계 · ${esc(f.join(' · '))}</small>` : ''}</span></div>`;
}
/** 카드에 실린 사전 문장들을 낸 체계 이름 */
function fromOf(d, texts) {
  const out = [];
  for (const t of texts.flat().filter(Boolean)) for (const l of d?.src?.get(t) ?? []) out.push(l);
  return [...new Set(out)];
}
/** 천간·지지가 나에게 무엇인지 — "천간 정재 · 지지 정관 · 일지와 육합" */
function godLine(r, stem, branch) {
  const ds = r.chart.dayStem;
  const rel = branchRelations(r.chart.pillars.day.branch, branch).find((x) => !x.minor);
  return [`천간 ${tenGod(ds, stem)}`, `지지 ${tenGod(ds, MAIN_HIDDEN[branch])}`, rel ? `일지와 ${rel.kind}` : '']
    .filter(Boolean).join(' · ');
}
/** 십신 무리가 앉은 자리 — "연간 辛 · 월간 辛 · 시지 申" */
function groupSeats(r, group) {
  const P = r.chart.pillars;
  const key = { 년: 'year', 월: 'month', 일: 'day', 시: 'hour' };
  return tenGodDistribution(P, r.chart.dayStem).detail
    .filter((x) => TEN_GOD_GROUP[x.god] === group)
    .map((x) => {
      const p = P[key[x.pos[0]]];
      const isStem = x.pos[1] === '간';
      return { label: `${POS_KR[x.pos[0]]}${x.pos[1]} ${isStem ? STEMS[p.stem] : BRANCHES[p.branch]}`, chip: isStem ? stemChip(p.stem) : branchChip(p.branch) };
    });
}
function groupBasis(r, group, from = []) {
  const seats = groupSeats(r, group);
  if (!seats.length) return basis('', `사주 ${group}(${GROUP_HANJA[group]}) 0개`, '여덟 글자 겉에는 드러나지 않음', from);
  return basis(seats.map((x) => x.chip).join(''), `사주 ${group}(${GROUP_HANJA[group]}) ${seats.length}개`, seats.map((x) => x.label).join(' · '), from);
}

// ─── 카드 틀 ─────────────────────────────────────────────
/**
 * 한 줄 답이 없으면 카드를 내지 않는다. 번호는 실린 카드끼리 붙인다.
 * 근거 칸(한자·십신·일간)과 more(엔진이 고른 원문 등)는 기본 화면에서 접고 '풀이 근거 보기'에서 펼친다 —
 * 처음 보는 사람에게는 제목과 장면이 먼저다(2026-11-28 사용자 요청). 사전 문장은 해요체로 읽히게 끝을 바꾼다(core/haeyo.js).
 */
function card({ q, a, body = '', key = '', tag = '', more = '', basis: b = '' }) {
  if (!a) return null;
  a = haeyo(String(a)).replace(/[.]$/, '');
  const fold = b || more ? `<details class="sz-more"><summary>풀이 근거 보기</summary>${more}${b}</details>` : '';
  return (n) => `
    <section class="sz-card">
      <p class="sz-q"><span class="sz-n">${n}</span>${esc(q)}</p>
      ${tag ? `<p class="sz-tag">${esc(tag)}</p>` : ''}
      <h3 class="sz-a">${esc(a)}</h3>
      ${body}
      ${key ? `<p class="sz-key">${esc(haeyo(key))}</p>` : ''}
      ${fold}
    </section>`;
}
const para = (xs) => xs.filter(Boolean).map((t) => `<p class="rp-t">${esc(haeyo(t))}</p>`).join('');
const items = (rows) => {
  const li = rows.filter(([, t]) => t).map(([label, t]) =>
    `<li>${label ? `<b>${esc(label)}</b>` : ''}<p>${esc(haeyo(t))}</p></li>`).join('');
  return li ? `<ul class="sz-list">${li}</ul>` : '';
};

// ─── 첫 카드 문장 — 결과의 결(semantic/dict.js THEMES)에 맞는 생활 장면 ─────────
/**
 * 개인 첫 카드. 결은 엔진이 고른 성향 문장(futureDigest know.p)의 결이다 — 무작위 150명에서 fast 20% · slow 19% · free 17% ·
 * out 16% · 없음 11% · care 8% · in 7% · firm 2%로 고르게 갈린다. 제목만 읽어도 뜻이 통하게, 본문은 그 결이 드러나는 장면.
 */
const NATURE_SCENE = {
  fast: ['할 일이 보이면 고민보다 손이 먼저 가는 편이에요',
    '여러 사람이 의견을 모으는 동안 먼저 초안을 만들어 두거나, 미뤄 둔 연락을 그 자리에서 끝내는 쪽이에요. 속도가 필요한 일에서 이 점이 강점으로 드러나기 쉬워요.'],
  slow: ['결정하기 전에 한 번 더 따져 보는 편이에요',
    '물건 하나를 살 때도 조건을 견줘 보고, 확신이 선 뒤에 움직이는 쪽이에요. 다들 서두르는 자리에서 놓친 부분을 먼저 짚어 내는 역할이 돌아오기 쉬워요.'],
  free: ['정해진 틀보다 내 방식대로 해 볼 수 있을 때 힘이 나는 편이에요',
    '순서와 방법을 하나하나 정해 주면 답답해하고, 목표만 정해지면 길은 스스로 찾는 쪽이에요. 재량이 넓은 일을 맡을 때 이 점이 잘 드러나요.'],
  out: ['사람들 사이에 있을 때 생각이 잘 풀리는 편이에요',
    '혼자 붙잡고 있던 고민도 누군가에게 말로 꺼내다 보면 답이 보이는 쪽이에요. 모임이나 회의에서 말문을 여는 역할이 자연스럽게 돌아오기 쉬워요.'],
  in: ['혼자 정리할 시간이 있어야 제 속도가 나는 편이에요',
    '사람을 많이 만난 날에는 조용히 쉬는 시간이 꼭 필요하고, 중요한 생각은 혼자 있을 때 정리되는 쪽이에요.'],
  care: ['주변 사람이 불편해 보이면 먼저 챙기게 되는 편이에요',
    '모임에서 누가 겉돌고 있는지, 누가 지쳤는지를 먼저 알아채는 쪽이에요. 다만 챙기는 일이 쌓이면 정작 내 일정이 뒤로 밀리기 쉬워요.'],
  firm: ['한번 정한 방향은 쉽게 바꾸지 않는 편이에요',
    '중간에 반대 의견이 나와도 이유가 납득되기 전까지는 처음 계획을 지키는 쪽이에요. 오래 버텨야 하는 일에서 이 끈기가 드러나기 쉬워요.'],
  soft: ['상황이 바뀌면 거기에 맞춰 방법을 바꾸는 편이에요',
    '계획이 틀어져도 오래 붙잡고 있지 않고, 지금 할 수 있는 다른 길부터 찾는 쪽이에요.'],
  none: ['자리에 따라 앞에 서기도, 한발 물러서기도 하는 편이에요',
    '어떤 모임에서는 먼저 나서고, 어떤 자리에서는 지켜보다가 필요할 때 움직이는 쪽이에요. 한 가지 모습으로 정해지기보다 맡은 역할에 맞춰 움직이기 쉬워요.'],
};
/**
 * 결 읽기 — 엔진의 THEMES 에서 돌봄(care)은 '챙기'에 걸려, "실속을 챙기고 손해 보는 일을 싫어합니다"가 남을 챙기는 결로 읽혔다.
 * 자기 몫·실속을 챙기는 말이면 돌봄에서 뺀다
 */
const SELF_CARE = /(실속|이익|잇속|손익|몫|자기 것|제 것|내 것|돈|이득)[을를은는이가도만]?\s*(잘\s*)?챙기/;
export const themesIn = (t) => themesOf(t).filter((k) => !(k === 'care' && SELF_CARE.test(t) && !/배려|돌봄|보살|헌신/.test(t)));

/** 두 번째 결 — 첫 결과 다르고 반대도 아닐 때 한 문장 덧붙인다(같은 결의 사람끼리도 첫 카드가 갈리게) */
const NATURE_SECOND = {
  fast: '결정이 필요한 순간에는 오래 끌지 않는 면도 있어요.',
  slow: '중요한 일만큼은 한 번 더 확인하고 움직이는 면도 있어요.',
  free: '남이 정해 준 방식보다 스스로 고른 방법에 더 오래 마음이 가요.',
  out: '생각을 말로 꺼내 나누는 자리에서 힘을 얻기도 해요.',
  in: '결론은 혼자 정리한 뒤에 내는 편이기도 해요.',
  care: '가까운 사람의 사정을 먼저 살피는 마음도 커요.',
  firm: '한번 시작한 일은 끝까지 가져가려는 면도 있어요.',
  soft: '막히면 고집하기보다 방법을 바꿔 보는 면도 있어요.',
};

/** 궁합 — 두 사람에게 같은 결이 있을 때 잘 맞는 순간 [제목 조각, 장면] (두 사람을 뒤집어도 같은 말) */
const PAIR_SAME = {
  fast: ['정할 일이 생기면 둘 다 빨리 움직이고', '여행지나 데이트 장소를 정할 때 오래 끌지 않고, 정하면 바로 예약까지 해 두기 쉬워요.'],
  slow: ['중요한 일은 둘 다 차근차근 확인하고', '큰돈이 드는 일이나 일정은 둘 다 한 번 더 따져 보는 편이라, 급하게 정했다가 후회하는 일이 적기 쉬워요.'],
  firm: ['같이 정한 일은 끝까지 지키고', '함께 세운 계획이나 약속을 둘 다 쉽게 바꾸지 않아서, 오래 걸리는 계획도 같이 끌고 가기 쉬워요.'],
  soft: ['계획이 틀어져도 둘 다 금방 다른 길을 찾고', '일정이 바뀌어도 서로 탓하기보다 그 자리에서 다른 방법을 같이 찾기 쉬워요.'],
  out: ['사람 많은 자리를 둘 다 즐기고', '모임이나 여행에서 둘 다 새 사람과 쉽게 어울려, 함께 다니는 시간이 활기차기 쉬워요.'],
  in: ['조용한 시간을 둘 다 편하게 여기고', '말없이 각자 할 일을 해도 어색하지 않아, 함께 있는 시간이 편안하기 쉬워요.'],
  care: ['힘들 때 서로 먼저 알아채고', '상대가 지쳐 보이면 둘 다 먼저 알아채고 챙기는 편이라, 힘든 시기에 서로 기대기 쉬워요.'],
  free: ['서로의 시간을 존중하고', '각자 혼자 하고 싶은 일이 있다는 걸 둘 다 알아서, 서로의 시간을 간섭하지 않기 쉬워요.'],
};
/** 궁합 — 반대 결(사람마다 자기 문장의 결이 있어 이름을 붙여도 근거가 있다) [제목 조각, (이 결의 사람, 반대 결의 사람) => 장면] */
const PAIR_CLASH = {
  fast: ['결정하는 속도가 다를 때 엇갈리기 쉬워요',
    (x, y) => `약속이나 계획이 갑자기 바뀌면 ${x}님은 바로 새 방법을 정하고 싶고, ${y}님은 왜 바뀌었는지부터 짚고 싶어 해 마음이 엇갈리기 쉬워요.`],
  firm: ['의견이 갈릴 때 누가 맞출지에서 엇갈리기 쉬워요',
    (x, y) => `의견이 갈리면 ${x}님은 처음 생각을 지키려 하고, ${y}님은 맞춰 주다가 지치기 쉬워요.`],
  out: ['쉬는 방식이 다를 때 엇갈리기 쉬워요',
    (x, y) => `주말을 보낼 때 ${x}님은 사람을 만나거나 밖에 나가고 싶고, ${y}님은 집에서 쉬고 싶어 해 계획이 엇갈리기 쉬워요.`],
};
/** 같은 결·반대 결이 없을 때 — 두 일간의 오행 관계(같음·생·극). 생·극은 방향이 있어 이름을 붙인다 */
const PAIR_ELEMENT = {
  same: [['같은 목표가 생기면 함께 달리기 쉽고', '새 일을 함께 시작하거나 같이 배우는 일에서 손발이 잘 맞기 쉬워요.'],
    ['갈 길이 갈릴 때 둘 다 물러서지 않아 엇갈리기 쉬워요', '둘 다 자기 방식을 쉽게 굽히지 않아, 갈 길이 갈리면 누구도 먼저 양보하지 않기 쉬워요.']],
  feeds: [['한쪽이 앞에 서고 다른 쪽이 받쳐 줄 때 잘 굴러가고', (x, y) => `${y}님이 앞에 나서고 ${x}님이 뒤에서 받쳐 줄 때 둘 다 편하기 쉬워요.`],
    ['주고받는 몫이 한쪽으로 쏠릴 때 엇갈리기 쉬워요', (x) => `${x}님만 계속 챙기는 쪽이 되면, 어느 날 서운함이 한꺼번에 올라오기 쉬워요.`]],
  rules: [['역할이 분명할 때 일이 빨리 정리되고', (x, y) => `${x}님이 방향을 잡고 ${y}님이 그 안에서 움직일 때 일이 빠르게 정리되기 쉬워요.`],
    ['한쪽 말이 지적처럼 들릴 때 엇갈리기 쉬워요', (x, y) => `${x}님의 말이 조언이 아니라 지적으로 들리면, ${y}님이 말없이 거리를 두기 쉬워요.`]],
};

// ─── 계산 ────────────────────────────────────────────────
/** 지금 지나는 10년 */
function daeunNow(r) {
  try {
    return currentDaeun(computeDaeun(r.chart, r.input.isMale, r.input.jdUT), r.input.elapsedYears ?? r.input.age);
  } catch { return null; }
}

/** 이번 달부터 열두 달 — 절기 기준 달마다 열다섯 체계의 흐름 점수와 그달의 결 */
export function nextMonths(r, today) {
  const all = [today.y - 1, today.y, today.y + 1].flatMap((y) => monthsOfYear(y))
    .sort((a, b) => a.jd - b.jd);
  const key = (t) => t.y * 10000 + t.m * 100 + t.d;
  const now = key(today);
  let i = all.findIndex((p, k) => key(p.termStart) <= now && (!all[k + 1] || key(all[k + 1].termStart) > now));
  if (i < 0) i = 0;
  return all.slice(i, i + 12).map((p) => {
    const block = forecastPeriod(r.input, r.chart, p);
    let fl = null;
    try { fl = periodFlow(r, block, 'month'); } catch { /* */ }
    return {
      y: p.termStart.y, m: p.termStart.m, d: p.termStart.d,
      gz: p.ruling, score: block.areas?.총운?.score ?? null, theme: fl?.theme ?? '', seat: fl?.seat ?? '', god: fl?.god ?? '',
      // 그달을 좋게 본 체계 수 / 값을 낸 체계 수(forecast.js synthesizeAreas) — 근거 칸이 "체계 종합"을 보여 준다
      agree: block.agreement ?? null,
    };
  }).filter((x) => x.score != null);
}

// ─── 카드들 ──────────────────────────────────────────────
function cardNature(r, d) {
  const ds = r.chart.dayStem;
  const level = usefulGod(r.chart).strength.level;
  const LV = { 신약: '돕는 기운보다 쓰는 기운이 많음', 신강: '쓰는 기운보다 돕는 기운이 많음', 중화: '돕는 기운과 쓰는 기운이 비슷함' };
  // 결 — 엔진이 고른 성향 문장(드물고 여러 체계가 겹치는 순)의 결. 첫 결이 제목·장면을, 다른 결 하나가 덧붙는 문장을 정한다
  const lines = [...d.know.p.slice(0, 3), ...d.know.work.slice(0, 1)].filter(Boolean);
  const themes = lines.flatMap(themesIn);
  const main = themes[0] ?? 'none';
  const second = themes.find((k) => k !== main && OPPOSITE[main] !== k && OPPOSITE[k] !== main && NATURE_SECOND[k]);
  const [title, scene] = NATURE_SCENE[main] ?? NATURE_SCENE.none;
  return card({
    q: '내 사주는 어떤 방식으로 풀리는가',
    a: title,
    body: para([scene, second ? NATURE_SECOND[second] : '']),
    // 엔진이 고른 원문은 펼쳐 보는 칸에 — 제목·장면이 그 문장의 결에서 나왔다
    more: lines.length ? `<div class="sz-src"><b>엔진이 고른 풀이</b>${para(lines.slice(0, 3))}</div>` : '',
    basis: basis(stemChip(ds), `사주 일간 ${STEMS[ds]}(${STEMS_KR[ds]}) · ${level}`, `나를 뜻하는 글자 · ${LV[level] ?? ''}`,
      fromOf(d, [lines])),
  });
}

function cardSeason(r, d) {
  const sn = d.season;
  if (!sn) return null;
  const dae = daeunNow(r);
  return card({
    q: '지금 나는 어떤 시기를 지나고 있나',
    a: first(sn.cur.e.h),
    body: items([
      ['', sn.cur.e.h.slice(first(sn.cur.e.h).length).trim()],
      ['지금 힘을 쓸 곳', sn.cur.e.g],
      [sn.next ? `${sn.next.from}년(${sn.next.age}세)부터` : '', sn.next?.e?.h],
    ]),
    key: `${sn.cur.from}~${sn.cur.to}년의 흐름이에요.`,
    basis: dae ? basis(stemChip(dae.stem) + branchChip(dae.branch), `사주 ${dae.kr}대운 · ${dae.fromAge}~${dae.toAge}세`, godLine(r, dae.stem, dae.branch)) : '',
  });
}

function cardMonths(r, months) {
  if (months.length < 6) return null;
  const ranked = [...months].sort((a, b) => b.score - a.score);
  const good = ranked.slice(0, 3);
  const bad = ranked.slice(-2).filter((x) => !good.includes(x));
  const byTime = (xs) => xs.sort((a, b) => a.y * 12 + a.m - (b.y * 12 + b.m));
  const label = (x) => `${x.y}년 ${x.m}월`;
  const top = good[0];
  return card({
    q: '앞으로 열두 달, 움직일 달과 멈춰야 할 달',
    a: `${label(top)}에 흐름이 가장 강하게 움직여요`,
    body: `<h4 class="sz-h">움직일 달</h4>${items(grouped(byTime(good), (x) => x.theme))}`
      + (bad.length ? `<h4 class="sz-h">숨 고를 달</h4>${items(grouped(byTime(bad), (x) => x.theme))}` : ''),
    key: '달의 기운은 달력의 1일이 아니라 절기가 바뀌는 날(대개 5~8일)부터 움직여요.',
    // 달 고르기는 체계 종합 점수다 — 사주 월주는 그달의 결(문장)만 정한다
    basis: basis(stemChip(top.gz.stem) + branchChip(top.gz.branch), `${label(top)} · 체계 종합 점수가 가장 높은 달`,
      [top.agree?.total ? `체계 ${top.agree.total}개 가운데 ${top.agree.good}개가 좋게 봄` : '',
        `그달의 결은 사주 ${top.gz.kr}월(${top.gz.hanja}月) · ${godLine(r, top.gz.stem, top.gz.branch)}`].filter(Boolean).join(' · ')),
  });
}

/**
 * 달 목록 — 같은 설명이 붙는 달은 한 줄로 묶는다("2027년 3월 · 5월"). 같은 십신이 든 달은 같은 문장이라 되풀이됐다
 * @returns {Array<[label, text]>}
 */
function grouped(months, textOf) {
  const out = [];
  for (const x of months) {
    const t = textOf(x);
    const label = `${x.y}년 ${x.m}월 · ${x.d}일부터`;
    const hit = t && out.find((o) => o[1] === t);
    if (hit) hit[0] += `, ${x.y}년 ${x.m}월`;
    else out.push([label, t]);
  }
  return out.map(([l, t]) => [l.replace(/ · \d+일부터, /, ', '), t]);
}

/** 그달 두드러지는 쪽 — 그달 천간이 그 사람에게 어떤 기운인지(periodFlow god)를 생활 말로 */
const MONTH_TOPIC = {
  비견: '각자 자기 일에 힘이 실리는', 겁재: '돈이 나가거나 서로 견주기 쉬운', 식신: '같이 먹고 놀며 쉬기 좋은',
  상관: '하고 싶은 말이 많아지는', 편재: '밖으로 다니며 돈이 움직이는', 정재: '차근차근 정리하고 계산하기 좋은',
  편관: '바깥일 압박이 커지는', 정관: '약속과 규칙을 챙기게 되는', 편인: '혼자 생각할 시간이 필요한', 정인: '배우고 돌보기 좋은',
};

function strongestGroup(r) {
  const g = tenGodDistribution(r.chart.pillars, r.chart.dayStem).groups;
  return Object.entries(g).sort((a, b) => b[1] - a[1])[0][0];
}

function cardCareer(r, d) {
  let roles = null;
  try { roles = careerRoles(r); } catch { /* */ }
  const a = roles?.lead || d.know.work[0];
  return card({
    q: '결국 나는 어떤 일로 자리를 잡는가',
    a: a ? a.replace(/[.]$/, '') : '',
    // roles.basis(어느 체계의 어느 자리로 골랐는지)는 AI 문맥·근거용이라 길다 — 화면에는 뜻만 한 줄로
    // 일하는 모습(d.know.work[0])은 첫 카드에 이미 나왔다 — 직업을 답으로 쓸 때는 되풀이하지 않는다
    body: para([roles?.lead ? '' : d.know.work[1]])
      + (roles?.basis ? '<p class="sz-note">타고난 성향에 맞는 쪽이라는 뜻이에요. 실제로 얼마나 잘 해낼지는 경력과 실력이 정해요.</p>' : ''),
    // 직업 이름은 사례로 검증된 체계(자미두수·육임·숙요 등)가 낸 것 — 그 체계를 근거로. 없으면 사주 십신 무리
    basis: d.careerSource
      ? basis('', `잘 맞는 직업을 짚은 체계 · ${d.careerSource.split('·').join(' · ')}`, '여러 체계가 함께 짚은 직업을 앞에', fromOf(d, [roles?.lead ? '' : d.know.work[1]]))
      : groupBasis(r, strongestGroup(r), fromOf(d, [roles?.lead ? '' : d.know.work[1]])),
  });
}

function cardMoney(r, d) {
  return card({
    q: '돈은 어떻게 들어오고, 어디서 새는가',
    a: first(d.direction.earn[0]).replace(/[.]$/, ''),
    body: items([
      ['', d.direction.earn.slice(1).join(' ') || d.direction.earn[0].slice(first(d.direction.earn[0]).length).trim()],
      ['돈을 쓰는 습관', d.know.spend[0]],
    ]),
    basis: groupBasis(r, '재성', fromOf(d, [d.direction.earn, d.know.spend[0]])),
  });
}

function cardNoble(r, d, months) {
  const set = CHEONEUL[r.chart.dayStem] ?? [];
  const P = r.chart.pillars;
  const seats = ['year', 'month', 'day', 'hour'].filter((k) => P[k] && set.includes(P[k].branch));
  const now = Number(r.input.currentYear);
  const years = [];
  for (let y = now; y < now + 13 && years.length < 2; y++) if (set.includes(yearPillar(y).branch)) years.push(y);
  const soon = months.filter((x) => set.includes(x.gz.branch)).map((x) => `${x.y}년 ${x.m}월`);
  const a = seats.length
    ? `도움은 ${NOBLE_SCENE[seats[0]]} 쪽에서 들어와요`
    : '도움은 정해진 해와 달에 사람을 통해 들어와요';
  return card({
    q: '좋은 운은 어떤 모습으로 내 앞에 나타나는가',
    a,
    body: items([
      ['곁에 두면 좋은 사람', d.direction.drawn[0]],
      seats.length > 1 ? ['도움이 들어오는 또 다른 쪽', seats.slice(1).map((k) => NOBLE_SCENE[k]).join(', ')] : ['', ''],
      ['사람의 도움이 붙기 쉬운 해', years.length ? `${years.map((y) => `${y}년`).join(', ')} — 막힐 때 혼자 풀지 말고 아는 사람에게 먼저 물어보세요.` : ''],
      ['가까이는', soon.length ? `${soon.slice(0, 2).join(', ')}에 소개·연결이 붙기 쉬워요.` : ''],
    ]),
    basis: basis(set.map(branchChip).join(''), `사주 천을귀인 · 일간 ${STEMS[r.chart.dayStem]} 기준 ${set.map((b) => BRANCHES[b]).join('·')}`,
      seats.length ? `명반 안 ${seats.map((k) => `${PILLAR_KR[k]} ${BRANCHES[P[k].branch]}`).join(' · ')}` : '명반 안에는 없고 해와 달로 들어옴',
      fromOf(d, [d.direction.drawn[0]])),
  });
}

function cardLuck(r, d) {
  let u = null; let ca = null;
  try { u = usefulGod(r.chart); ca = colorAdvice(r.chart); } catch { return null; }
  if (u?.yong == null) return null;
  const colors = (ca?.colors ?? []).join('·');
  const weak = ELEM_KEYS[u.weak ?? 0];
  const fill = ELEM_FILL[weak];
  return card({
    q: '운을 내 편으로 만드는 구체적인 행동',
    a: colors ? `${ELEM_DIR[u.yong]} 자리와 ${j(colors, '이')} 흐름을 받쳐 줘요` : `${ELEM_DIR[u.yong]} 자리가 흐름을 받쳐 줘요`,
    body: items([
      [fill ? `가장 옅은 ${fill.name} 기운 채우기` : '', fill?.how],
      ['지켜야 할 원칙', d.caution.principles.slice(0, 2).join(' ')],
      [ca?.avoid?.length ? '덜 쓰면 좋은 색' : '', ca?.avoid?.join('·')],
    ]),
    key: u.settled ? '' : '억부와 계절이 가리키는 기운이 갈려, 평생의 색이 아니라 지금 기준의 후보예요.',
    basis: basis(elemChip(u.yong) + (u.hee != null ? elemChip(u.hee) : ''),
      `사주 용신 ${ELEMENTS[u.yong]}(${ELEMENT_HANJA[u.yong]})${u.hee != null ? ` · 희신 ${ELEMENTS[u.hee]}(${ELEMENT_HANJA[u.hee]})` : ''}`,
      u.settled ? '억부와 조후가 같은 쪽' : '억부와 조후가 갈려 지금 기준 후보'),
  });
}

function cardDont(r, d) {
  const xs = d.caution.careful;
  if (!xs.length) return null;
  const sn = d.season;
  let u = null;
  try { u = usefulGod(r.chart); } catch { /* */ }
  return card({
    // 내용이 금지 목록이 아니라 '빠지기 쉬운 버릇'이라 제목도 그에 맞춘다
    q: '이런 버릇은 조심하세요',
    a: first(xs[0]).replace(/[.]$/, ''),
    body: items([
      ['', xs[0].slice(first(xs[0]).length).trim()],
      ...xs.slice(1, 3).map((t) => ['', t]),
      [sn?.cur?.e?.c ? `${sn.cur.from}~${sn.cur.to}년에는` : '', sn?.cur?.e?.c],
    ]),
    basis: u?.gi != null ? basis(elemChip(u.gi), `사주 기신 ${ELEMENTS[u.gi]}(${ELEMENT_HANJA[u.gi]})`, '넘치면 흐름을 막는 기운', fromOf(d, [xs.slice(0, 3)])) : '',
  });
}

/** 앞 카드에 이미 나온 문장은 뺀다 — 사건 문장은 성향·돈·개운 문장을 덧붙여 만들어서 같은 말이 두 번 보였다 */
function unseen(text, shown) {
  const seen = (t) => t.length >= 15 && shown.includes(esc(t));
  return String(text ?? '').split(/(?<=[.!?])\s+/)
    .filter((s) => {
      const t = s.replace(/[.!?]$/, '').replace(/^이 명반은\s+/, '');
      // "이 명반에서 가장 옅은 것은 …이라, (앞 카드의 문장)"처럼 앞에 이음말만 붙인 것도 같은 말이다
      const last = t.split(/,\s+/).at(-1);
      // 직업 후보는 '어떤 일로 자리를 잡는가' 카드가 이미 말했다
      if (/^일을 바꾼다면 .+ 쪽이 맞아요$/.test(t) && shown.includes('어떤 일로 자리를 잡는가')) return false;
      return !seen(t) && !(last !== t && seen(last));
    })
    .join(' ').trim();
}

function cardEvents(r, shown = '') {
  let es = [];
  try { es = lifeEventItems(r); } catch { /* */ }
  es = es.map((e) => ({ ...e, what: unseen(e.what, shown), prep: unseen(e.prep, shown) }));
  const now = Number(r.input.currentYear);
  const up = es.filter((e) => e.y >= now).slice(0, 3);
  if (!up.length) return null;
  const e0 = up[0];
  const yp = yearPillar(e0.y);
  return card({
    q: '앞으로 마주할 중요한 일',
    a: `${e0.when}, ${e0.title.replace(/일$/, '일이 와요')}`,
    body: up.map((e) => `<div class="sz-ev"><p class="sz-ev-h"><b>${esc(e.when)}</b> ${esc(e.title)}</p>`
      + `${e.what ? `<p class="rp-t">${esc(haeyo(e.what))}</p>` : ''}${e.prep ? `<p class="rp-t"><b>대비</b> — ${esc(haeyo(e.prep))}</p>` : ''}</div>`).join(''),
    // 사건마다 계산이 다르다 — 사주 10년 운과 원국 기둥의 맞물림이면 사주, 분야 시기 창이면 그 분야를 사례로 고른 시기 체계
    // (semantic/timing/policy.js). 예전에는 늘 그해 세운 글자를 붙여, 다른 체계가 고른 해에도 사주가 근거처럼 보였다
    basis: (e0.src ?? []).join() === '사주'
      ? basis(stemChip(yp.stem) + branchChip(yp.branch), `${e0.y}년 · 사주 10년 운이 원국과 맞물리는 해`, `그해 ${yp.kr}년(${yp.hanja}年) · ${godLine(r, yp.stem, yp.branch)}`, up.flatMap((e) => e.src ?? []))
      : basis('', `${e0.y}년 · ${(e0.src ?? []).join('·') || '여러 체계'}의 시기 계산이 높은 구간`, '그 분야의 사례로 고른 시기 체계(검증 중)', up.flatMap((e) => e.src ?? [])),
  });
}

/**
 * 명반 풀이 카드 묶음.
 * @param {object} r readFortune 결과
 * @param {object} f readForecast 결과 — 오늘 날짜(f.today)로 열두 달을 잡는다
 */
export function renderSajuReport(r, f) {
  const d = futureDigest(r);
  let months = [];
  try { months = nextMonths(r, f.today); } catch (err) { console.warn('months', err); }
  const front = [
    cardNature(r, d), cardSeason(r, d), cardMonths(r, months), cardCareer(r, d), cardMoney(r, d),
    cardNoble(r, d, months), cardLuck(r, d), cardDont(r, d),
  ].filter(Boolean);
  const shown = front.map((c) => c(0)).join('');
  const cards = [...front, cardEvents(r, shown)].filter(Boolean).map((c, i) => c(i + 1)).join('');
  return `
    <section class="sz" aria-label="명반 풀이">
      ${cards}
      <p class="rp-note">여러 점술의 해석을 모은 기록이며 과학적으로 검증된 예측이 아니에요.
        이직·투자·건강·관계 결정에서는 현실 조건과 객관적 자료를 우선해 주세요.</p>
    </section>`;
}

// ═══════════════════════════════════════════════════════════
// 궁합 — 같은 질문 카드 형식(사용자 요청 2026-11)
// 문장은 pairLoveDigest 가 이미 쓴 것(판정·관계·연애·결혼·함께 살 때·마음·고칠 점·자녀·사건)을 고르고,
// 근거 칸에는 두 사람의 글자끼리의 관계(천간 십신·지지 합충)를 적는다.
// ═══════════════════════════════════════════════════════════

/** 두 지지 사이 관계 한 마디 — 없으면 '특별한 합·충 없음' */
const branchRel = (a, b) => branchRelations(a, b).filter((x) => !x.minor).map((x) => x.kind).join('·') || '특별한 합·충 없음';
/** 문장에서 ' — ' 뒤 결론만 (궁합 사전의 "A는 '…', B는 '…' — 이 점이 닮아 …" 꼴) */
const tail = (t) => {
  const s = String(t ?? ''); const i = s.lastIndexOf(' — ');
  return first(i >= 0 ? s.slice(i + 3) : s).replace(/^이 점이 닮아/, '닮은 점이 있어').replace(/^이 차이로/, '성향 차이로');
};
/** 첫 문장이 "역할이 이렇게 나뉘면 좋습니다"처럼 뒤 문장을 가리키기만 하면 그 뒤 문장을 답으로 */
const lead = (t) => { const f = first(t); return /이렇게|다음과 같/.test(f) ? first(String(t).slice(f.length).trim()) || f : f; };

/** 두 사람의 열두 달 — 둘의 흐름 점수 평균으로 함께 움직일 달을 고른다 */
function pairMonths(rA, rB, today) {
  const a = nextMonths(rA, today); const b = nextMonths(rB, today);
  return a.map((x) => {
    const y = b.find((z) => z.y === x.y && z.m === x.m);
    return y ? { ...x, score: (x.score + y.score) / 2, godA: x.god, godB: y.god } : null;
  }).filter(Boolean);
}

/**
 * 궁합 첫 카드의 두 순간 — 잘 맞는 순간은 두 사람 성향 문장의 같은 결, 엇갈리는 순간은 반대 결(report.js pairLoveDigest contrast).
 * 없으면 두 일간의 오행 관계(같음·생·극)로. 같은 결·같은 오행은 두 사람을 뒤집어도 같은 말이라 이름을 붙이지 않는다.
 * @returns {{good: [string, string], bad: [string, string], from: string}} [제목 조각, 장면]
 */
export function pairMoments({ A, B, rA, rB, d }) {
  const same = d?.contrast?.same ?? [], clash = d?.contrast?.clash ?? [];
  let good = null, bad = null, goodAxis = null;
  for (const [a, b] of same) {
    const k = themesIn(a).find((x) => themesIn(b).includes(x) && PAIR_SAME[x]);
    if (k) { good = PAIR_SAME[k]; goodAxis = [k, OPPOSITE[k]]; break; }
  }
  for (const [a, b] of clash) {
    const ta = themesIn(a), tb = themesIn(b);
    // 잘 맞는 순간과 같은 축(예: 둘 다 유연 ↔ 한 사람은 고집)은 한 제목에서 서로 부딪쳐 읽힌다 — 다른 축만
    const k = ta.find((x) => tb.includes(OPPOSITE[x]) && !goodAxis?.includes(x));
    if (!k) continue;
    // PAIR_CLASH 는 fast·firm·out 쪽 이름으로 적혀 있다 — 그 결을 가진 사람이 x
    const key = PAIR_CLASH[k] ? k : OPPOSITE[k];
    const [x, y] = key === k ? [A, B] : [B, A];
    bad = [PAIR_CLASH[key][0], PAIR_CLASH[key][1](x, y)];
    break;
  }
  const from = good || bad ? '두 사람 성향 문장(여러 체계)의 같은 결·반대 결' : '';
  if (good && bad) return { good, bad, from };
  // 오행 관계 — 생: x 가 y 를 키움, 극: x 가 y 를 다스림
  const ea = STEM_ELEMENT[rA.chart.dayStem], eb = STEM_ELEMENT[rB.chart.dayStem];
  const feeds = (p, q) => (p + 1) % 5 === q, rules = (p, q) => (p + 2) % 5 === q;
  let rel = 'same', x = A, y = B;
  if (ea !== eb) {
    if (feeds(ea, eb)) rel = 'feeds';
    else if (feeds(eb, ea)) { rel = 'feeds'; x = B; y = A; }
    else if (rules(ea, eb)) rel = 'rules';
    else { rel = 'rules'; x = B; y = A; }
  }
  const [g, c] = PAIR_ELEMENT[rel];
  const fill = (t) => (typeof t === 'function' ? t(x, y) : t);
  return {
    good: good ?? [g[0], fill(g[1])],
    bad: bad ?? [c[0], fill(c[1])],
    from: [from, '두 사람 일간의 오행 관계'].filter(Boolean).join(' · '),
  };
}

/**
 * @param {{A:string,B:string,rA:object,rB:object,d:object}} pd pairDigestFor 결과
 * @param {{ type?: string, today: {y,m,d} }} opt type 은 공유 카드의 궁합 이름
 */
export function renderPairSajuReport(pd, { type = '', today } = {}) {
  const { A, B, rA, rB, d } = pd;
  const PA = rA.chart.pillars; const PB = rB.chart.pillars;
  const dsA = rA.chart.dayStem; const dsB = rB.chart.dayStem;
  const gb = (good, bad) => (good.length ? `<h4 class="sz-h">좋은 점</h4>${items(good.map((t) => ['', t]))}` : '')
    + (bad.length ? `<h4 class="sz-h">아쉬운 점</h4>${items(bad.map((t) => ['', t]))}` : '');
  const cards = [];

  // 1. 어떤 궁합인가 — 잘 맞기 쉬운 순간 하나와 엇갈리기 쉬운 순간 하나. 궁합 이름(연애형·결혼형·균형형)은 보조 라벨로
  const moments = pairMoments(pd);
  cards.push(card({
    q: '우리 두 사람은 어떤 궁합인가',
    tag: type,
    a: `${moments.good[0]}, ${moments.bad[0]}`,
    body: items([['잘 맞는 순간', moments.good[1]], ['엇갈리기 쉬운 순간', moments.bad[1]]]),
    key: d.verdict?.text,
    more: d.relation ? `<div class="sz-src"><b>엔진이 고른 풀이</b>${para([d.relation])}</div>` : '',
    basis: basis(stemChip(dsA) + stemChip(dsB), `사주 일간 ${STEMS[dsA]}(${A}) · ${STEMS[dsB]}(${B})`,
      `${A}님에게 ${B}님은 ${tenGod(dsA, dsB)} · ${B}님에게 ${A}님은 ${tenGod(dsB, dsA)}`,
      [moments.from]),
  }));

  // 2. 연애할 때 — 근거: 띠(연지)끼리
  cards.push(card({
    q: d.married ? '두 사람 사이의 설렘과 대화' : '연애할 때 우리는',
    a: tail(d.dating.good[0] ?? d.dating.bad[0]),
    body: gb(d.dating.good, d.dating.bad),
    basis: basis(branchChip(PA.year.branch) + branchChip(PB.year.branch),
      `연지 ${BRANCHES[PA.year.branch]} · ${BRANCHES[PB.year.branch]} (${ZODIAC_OF(PA.year.branch)}띠 · ${ZODIAC_OF(PB.year.branch)}띠)`, branchRel(PA.year.branch, PB.year.branch)),
  }));

  // 3. 결혼하면 — 근거: 배우자 자리(일지)끼리
  cards.push(card({
    q: d.married ? '함께 사는 일' : '결혼하면 우리는',
    a: lead(d.marriage.good[0] ?? d.marriage.bad[0]),
    body: gb(d.marriage.good, d.marriage.bad),
    basis: basis(branchChip(PA.day.branch) + branchChip(PB.day.branch), `배우자 자리(일지) ${BRANCHES[PA.day.branch]} · ${BRANCHES[PB.day.branch]}`,
      branchRel(PA.day.branch, PB.day.branch)),
  }));

  // 4. 함께 산다면 — 재산·육아·일. 근거: 두 사람의 재성 수
  const home = d.home ?? [];
  if (home.length) {
    const cnt = (r) => tenGodDistribution(r.chart.pillars, r.chart.dayStem).groups.재성;
    cards.push(card({
      q: d.married ? '함께 살며 — 재산·육아·일' : '함께 산다면 — 재산·육아·일',
      a: first(home[0][1]),
      body: items(home.map(([k, t], i) => [k, i ? t : t.slice(first(t).length).trim()])),
      basis: basis('', `재성(財星) ${A} ${cnt(rA)}개 · ${B} ${cnt(rB)}개`, '돈과 현실을 다루는 기운의 수'),
    }));
  }

  // 5. 서로 알아 둘 마음
  if (d.care?.length) {
    cards.push(card({
      q: '서로에게 바라는 것',
      a: `${B}님은 ${first(d.wants?.b ?? '')}`.replace(/님은 $/, ''),
      body: items(d.care),
    }));
  }

  // 6. 각자 고칠 점 — '이것만은 하지 마세요'
  if (d.fix?.length) {
    cards.push(card({
      q: '이것만은 하지 마세요',
      a: `${d.fix[0][0]}, ${first(d.fix[0][1])}`,
      body: items(d.fix.map(([who, t], i) => [who, i ? t : t.slice(first(t).length).trim()])),
    }));
  }

  // 7. 함께 움직일 달 — 둘의 흐름 평균
  let months = [];
  try { months = today ? pairMonths(rA, rB, today) : []; } catch (err) { console.warn('pair months', err); }
  if (months.length >= 6) {
    const ranked = [...months].sort((x, y) => y.score - x.score);
    const good = ranked.slice(0, 3); const bad = ranked.slice(-2).filter((x) => !good.includes(x));
    const byTime = (xs) => xs.sort((x, y) => x.y * 12 + x.m - (y.y * 12 + y.m));
    const label = (x) => `${x.y}년 ${x.m}월`;
    const top = good[0];
    const rel = (r) => branchRel(r.chart.pillars.day.branch, top.gz.branch);
    const monthPair = (x) => {
      const a = MONTH_TOPIC[x.godA], b = MONTH_TOPIC[x.godB];
      if (!a || !b) return '';
      return x.godA === x.godB ? `두 사람 모두 ${a} 달이에요.` : `${A}님은 ${a} 달, ${B}님은 ${b} 달이에요.`;
    };
    cards.push(card({
      q: '앞으로 열두 달, 둘이 함께 움직일 달',
      a: `${label(top)}에 두 사람의 흐름이 가장 잘 맞아요`,
      // 조언은 묶음마다 한 번만 — 예전에는 달마다 같은 문장("중요한 대화·여행·결정을…")이 되풀이됐다.
      // 달마다 다른 것은 그달 두 사람에게 두드러지는 쪽(각자의 그달 기운)이라 그것을 쓴다
      body: `<h4 class="sz-h">함께 움직일 달</h4><p class="rp-t">여행이나 중요한 대화처럼 둘이 함께 정할 일을 잡아 보기 좋은 달이에요.</p>`
        + items(grouped(byTime(good), monthPair))
        + (bad.length ? `<h4 class="sz-h">숨 고를 달</h4><p class="rp-t">큰 일정을 정하기 전에 서로의 일정과 생각을 한 번 더 확인해 보세요.</p>`
          + items(grouped(byTime(bad), monthPair)) : ''),
      key: '두 사람 각자의 달 흐름을 평균해 고른 달이에요.',
      basis: basis(stemChip(top.gz.stem) + branchChip(top.gz.branch), `${label(top)} · ${top.gz.kr}월(${top.gz.hanja}月)`,
        `${A}님 일지와 ${rel(rA)} · ${B}님 일지와 ${rel(rB)}`),
    }));
  }

  // 8. 자녀 — 몇 명을 낳는다는 예측이 아니라 권하는 말(report.js kidsAdvice)
  if (d.kids?.length) {
    cards.push(card({
      q: d.married ? '아이가 두 사람에게 주는 의미' : '자녀와 함께라면',
      a: first(d.kids[0][1]),
      body: items(d.kids.map(([k, t], i) => (i ? [k, t] : ['', t.slice(first(t).length).trim()]))),
      basis: (PA.hour && PB.hour) ? basis(branchChip(PA.hour.branch) + branchChip(PB.hour.branch),
        `자녀 자리(시지) ${BRANCHES[PA.hour.branch]} · ${BRANCHES[PB.hour.branch]}`, branchRel(PA.hour.branch, PB.hour.branch)) : '',
    }));
  }

  // 9. 앞으로 마주할 일
  const now = Number(rA.input.currentYear);
  const up = (d.events ?? []).filter((e) => e.y >= now).slice(0, 3);
  if (up.length) {
    const yp = yearPillar(up[0].y);
    cards.push(card({
      q: '앞으로 두 사람이 마주할 중요한 일',
      a: `${up[0].when}, ${up[0].title.replace(/일$/, '일이 와요')}`,
      body: up.map((e) => `<div class="sz-ev"><p class="sz-ev-h"><b>${esc(e.when)}</b> ${esc(e.title)}</p>`
        + `${e.what ? `<p class="rp-t">${esc(haeyo(e.what))}</p>` : ''}${e.prep ? `<p class="rp-t"><b>대비</b> — ${esc(haeyo(e.prep))}</p>` : ''}</div>`).join(''),
      basis: basis(stemChip(yp.stem) + branchChip(yp.branch), `${up[0].y}년 · ${yp.kr}년(${yp.hanja}年)`,
        `${A}님 일지와 ${branchRel(PA.day.branch, yp.branch)} · ${B}님 일지와 ${branchRel(PB.day.branch, yp.branch)}`),
    }));
  }

  return `
    <section class="sz" aria-label="궁합 풀이">
      ${cards.filter(Boolean).map((c, i) => c(i + 1)).join('')}
      <p class="rp-note">점술은 상징적 해석 도구이며 실제 미래를 확정하지 않아요.
        결혼·이별·임신·투자·건강과 관련된 결정은 두 사람의 대화와 전문가의 객관적 조언을 우선해 주세요.</p>
    </section>`;
}
