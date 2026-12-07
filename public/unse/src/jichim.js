/**
 * jichim.js — '지침식' AI 문맥: 고정 명반 + 기간 계산값을 짧은 줄로
 *
 * 예전 문맥(aiContext.js buildContext)은 체계별 해석 문장·분야 구획·방위 도시 후보까지 실어 3만 자 안팎이었고,
 * 질문마다 고해상도 계산(최대 4만 자, 캐시 밖)이 더 붙었다. 여기서는 **계산값만** 사람이 쓰는 명반 메모 꼴로
 * 적는다(사주 간지·오행·십신 / 자미 12궁·사화·대한 / 서양·베딕 행성 / 보조 체계 한 줄씩 / 기준일부터 12개월 뒤 달 말일까지의
 * 시기 계산값). 해석은 AI 지시문(app/fortune-ai/prompt.ts JICHIM)이 맡는다.
 *
 * 이름·생년월일시·출생지는 싣지 않는다(성별·나이·거주지만). 계산은 모두 엔진 함수를 그대로 부른다.
 */

import { buildBoard, decadeLimits, decadeAt, sihwaOn, palaceMap } from './hires/ziwei.js';
import { branchPair, stemPair, STEMS, BRANCHES } from './hires/relations.js';
import { yearlyTiming, yearlyRecords } from './hires/yearly.js';
import { dashaTree, dashaAt } from './hires/vedic.js';
import { yearDirections } from './systems/gujeong.js';
import { RASHI } from './systems/vedic.js';
import { fromJD } from './core/astro.js';
import { readFortune } from './engine.js';
import { natalPack } from './hires/western.js';

const KST = 9 / 24;
const PALACE_SHORT = ['명', '형제', '부처', '자녀', '재백', '질액', '천이', '노복', '관록', '전택', '복덕', '부모'];
const SIHWA_SHORT = ['록', '권', '과', '기'];
const PILLAR_NAMES = ['년', '월', '일', '시'];

const fact = (res, label) => res?.facts?.find((f) => f.label === label) ?? null;
const sys = (r, id) => r.results.find((x) => x.id === id) ?? null;
const safe = (fn, fallback = '') => { try { return fn(); } catch { return fallback; } };
const p2 = (n) => String(n).padStart(2, '0');

/** 기준일(한국 시각) — 엔진이 '지금'으로 쓴 시점 */
export function baseDateOf(input) {
  const t = fromJD((input.nowJD ?? input.atJD) + KST);
  return { y: t.y, m: t.m, d: t.d, iso: `${t.y}-${p2(t.m)}-${p2(t.d)}` };
}

// ─────────────────────────────────────────────────────────────
// 사주
// ─────────────────────────────────────────────────────────────
function sajuLines(r) {
  const I = r.input;
  const s = sys(r, 'saju');
  const stems = [I.yearStem, I.monthStem, I.dayStem, I.hourStem];
  const branches = [I.yearBranch, I.monthBranch, I.dayBranch, I.hourBranch];
  const n = I.timeKnown === false || I.hourStem == null ? 3 : 4;
  const pillars = [];
  for (let i = 0; i < n; i++) pillars.push(STEMS[stems[i]] + BRANCHES[branches[i]]);

  // 원국 안의 합충형파해 — 자리 이름과 함께
  const rel = [];
  for (let i = 0; i < n; i++) for (let k = i + 1; k < n; k++) {
    const sp = stemPair(stems[i], stems[k]);
    if (sp) rel.push(`${PILLAR_NAMES[i]}${PILLAR_NAMES[k]}간 ${STEMS[stems[i]]}${STEMS[stems[k]]}${sp.kind.replace('천간', '')}`);
    for (const b of branchPair(branches[i], branches[k])) rel.push(`${BRANCHES[branches[i]]}${BRANCHES[branches[k]]}${b.kind}`);
  }
  const el = fact(s, '오행')?.value.replace(/ · /g, ' ').replace(/(목|화|토|금|수) /g, '$1') ?? '';
  const gods = fact(s, '십신')?.value.replace(/ · /g, ' ') ?? '';
  const hidden = fact(s, '지장간')?.value ?? '';
  const dw = fact(s, '대운');
  return [
    `사주 ${pillars.join(' ')}${n === 3 ? ' (시주 없음)' : ''}. 오행 ${el}. 십신 ${gods}.`,
    `지장간 ${hidden}.`,
    `원국 관계 ${rel.join(' · ') || '없음'}. 대운 ${dw ? `${dw.value} · ${dw.note}` : '미확인'}.`,
  ];
}

// ─────────────────────────────────────────────────────────────
// 자미두수 — 원국 12궁·생년 사화·현재 대한
// ─────────────────────────────────────────────────────────────
function ziweiLines(r) {
  const I = r.input;
  if (I.timeKnown === false) return ['자미 출생 시각을 몰라 판을 세우지 않음.'];
  const b = buildBoard(I);
  const map = palaceMap(b.myeong);
  const cells = [];
  for (let i = 0; i < 12; i++) {
    const br = (b.myeong - i + 12) % 12;
    const name = PALACE_SHORT[i];
    const stars = b.board[br].join('·') || '공궁';
    cells.push(`${name}${BRANCHES[br]}${br === b.sin ? '(신궁)' : ''} ${stars}`);
  }
  const sh = (list) => list.map((x, i) => `${x.star}${SIHWA_SHORT[i]}${x.branch == null ? '(판에 없음)' : `@${BRANCHES[x.branch]}`}`).join('·');
  const born = sh(sihwaOn(b.board, b.yearStem));
  const limits = decadeLimits(I, b);
  const d = decadeAt(limits, I.currentYear);
  const dLine = d
    ? `현 대한 ${STEMS[d.stem]}${BRANCHES[d.branch]}(${d.fromAge}~${d.toAge}세, ${d.fromYear}~${d.toYear}) = 원국 ${d.palaceOfNatal}, 대한사화 ${sh(sihwaOn(b.board, d.stem))}.`
    : '';
  const next = d ? limits.find((x) => x.n === d.n + 1) : null;
  return [
    `자미 ${b.guk.name}. ${cells.join(' / ')}.`,
    `생년사화 ${born}. ${dLine}${next ? ` 다음 대한 ${STEMS[next.stem]}${BRANCHES[next.branch]}(${next.fromYear}~, 원국 ${map[next.branch]}).` : ''}`,
  ];
}

// ─────────────────────────────────────────────────────────────
// 서양·베딕
// ─────────────────────────────────────────────────────────────
const PLANETS = ['태양', '달', '수성', '금성', '화성', '목성', '토성', '천왕성', '해왕성', '명왕성', '라후', '케투'];
const shortSign = (v) => String(v).replace(/자리\s*/, '').replace(/°/g, '').replace(/\s+/g, '');
const houseOfNote = (note) => note?.match(/(\d+)하우스/)?.[1] ?? null;

function westernLine(r) {
  const s = sys(r, 'astrology');
  const parts = [];
  const asc = fact(s, '상승점'); const mc = fact(s, '중천');
  if (asc && r.input.timeKnown !== false) parts.push(`ASC ${shortSign(asc.value)}`);
  if (mc && r.input.timeKnown !== false) parts.push(`MC ${shortSign(mc.value)}`);
  for (const p of PLANETS) {
    const f = fact(s, p);
    if (!f) continue;
    const h = houseOfNote(f.note);
    parts.push(`${p === '라후' ? '노드' : p} ${shortSign(f.value)}${h && r.input.timeKnown !== false ? ` ${h}H` : ''}`);
  }
  const elem = fact(s, '원소 (7행성+상승점)')?.value;
  return `서양(Placidus·노드 Mean) ${parts.filter((x) => !x.startsWith('케투')).join(' · ')}${elem ? `. 원소 ${elem}` : ''}.`;
}

const rashiKr = (v) => {
  const m = String(v).match(/^(\S+)\s*([\d.]+)?/);
  const R = RASHI.find((x) => x.name === m?.[1]);
  return `${R ? R.kr : m?.[1] ?? v}${m?.[2] ?? ''}`.replace('°', '');
};

function vedicLines(r) {
  const s = sys(r, 'vedic');
  const I = r.input;
  const out = [];
  const lagna = fact(s, '라그나');
  const nak = fact(s, '나크샤트라');
  let lagnaText = '';
  let lowConf = I.timeKnown === false;
  if (lagna && I.timeKnown !== false) {
    const kr = lagna.value.match(/\((\S+)\)/)?.[1] ?? lagna.value;
    const deg = Number(lagna.note.match(/([\d.]+)°/)?.[1]);
    lagnaText = `라그나 ${kr}${Number.isFinite(deg) ? deg.toFixed(1) : ''}`;
    // 별자리 경계 1° 안이면 출생 시각 몇 분 오차로 라그나가 바뀐다 — 하우스 해석은 저신뢰
    if (Number.isFinite(deg) && (deg < 1 || deg > 29)) lowConf = true;
  }
  const planets = [];
  for (const p of ['태양', '달', '수성', '금성', '화성', '목성', '토성']) {
    const f = fact(s, p);
    if (!f) continue;
    const h = houseOfNote(f.note);
    planets.push(`${p} ${rashiKr(f.value)}${f.value.includes('℞') ? 'R' : ''}${h && I.timeKnown !== false ? ` ${h}H` : ''}`);
  }
  const moonNak = nak ? `달 나크샤트라 ${nak.value}(${nak.note.match(/제(\d)파다/)?.[1] ?? '?'}파다)` : '';
  out.push(`베딕(Lahiri) ${[lagnaText, ...planets].filter(Boolean).join(' · ')}. ${moonNak}.`);
  const dasha = safe(() => {
    const t = dashaTree(I, 3);
    const d = dashaAt(I, t, I.nowJD ?? I.atJD);
    const fmt = (x) => x ? `${x.lord}(${x.from.y}.${p2(x.from.m)}~${x.to.y}.${p2(x.to.m)})` : '';
    return `현재 다샤 ${[d.md, d.ad].filter(Boolean).map(fmt).join(' / ')}.`;
  });
  if (dasha) out.push(dasha);
  if (lowConf) {
    out.push(I.timeKnown === false
      ? '※ 출생 시각 모름 — 라그나·하우스·하우스 로드 해석은 [근거]에 저신뢰로 표시하고 체계 간 일치 개수에 넣지 않는다. 달 기준 다샤는 그대로 쓴다.'
      : `※ 라그나 ${lagnaText.replace('라그나 ', '')}°는 별자리 경계(출생 시각 몇 분 오차로 바뀜) — 하우스·하우스 로드에 기댄 해석(D1·D9·D10)은 [근거]에 저신뢰로 표시하고 체계 간 일치 개수에 넣지 않는다. 달 기준 다샤는 그대로 쓴다.`);
  }
  return out;
}

// ─────────────────────────────────────────────────────────────
// 보조 체계 — 한 줄씩
// ─────────────────────────────────────────────────────────────
function auxLine(r) {
  const g = sys(r, 'gujeong');
  const bits = [];
  if (g) bits.push(`구성 본명${fact(g, '본명성')?.value ?? ''}·월명${fact(g, '월명성')?.value ?? ''}`);
  const k = sys(r, 'kabbalah');
  if (k) bits.push(`수비 라이프패스${fact(k, '라이프 패스')?.value ?? ''}·생일수${fact(k, '생일수')?.value ?? ''}`);
  const sk = sys(r, 'sukyo');
  if (sk) bits.push(`숙요 ${fact(sk, '본명숙')?.value ?? ''}${fact(sk, '월숙방통력 기준') ? `(월숙방통 ${fact(sk, '월숙방통력 기준').value})` : ''}`);
  for (const [id, name] of [['juyeok', '주역'], ['yukim', '육임'], ['hongguk', '홍국'], ['taeeul', '태을'], ['tojeong', '토정'], ['mahabote', 'Mahabote'], ['thai', '태국'], ['tarot', '타로']]) {
    const x = sys(r, id);
    if (x?.headline) bits.push(`${name} ${x.headline}`);
  }
  return `보조: ${bits.join(' / ')}.`;
}

// ─────────────────────────────────────────────────────────────
// 기간 계산값 — 기준일부터 12개월 뒤 달 말일까지
// ─────────────────────────────────────────────────────────────
/** 해 단위 줄(날짜가 없는 것) */
const YEAR_TYPES = new Set(['saju_year', 'annual_sihwa', 'sihwa_overlap', 'annual_sanbang', 'annual_palaces', 'solar_return',
  'profection', 'solar_arc', 'progressed_moon', 'year_board', 'personal_year', 'slow_signs']);
/** 싣지 않는 줄 — 다샤는 기준일 다샤·AD 전환만, 행성 주인 하우스는 원국 줄에서 계산 가능 */
const SKIP_TYPES = new Set(['dasha_now', 'dasha_lords']);
const SYS_SHORT = { 점성술: '서양', 사주: '사주', 자미두수: '자미', 베딕: '베딕', 구성학: '구성', 수비학: '수비' };

/**
 * @param {object} r readFortune 결과
 * @param {number} months 기준일이 든 달부터 몇 달 뒤 달의 말일까지
 */
export function periodLines(r, months = 12) {
  const I = r.input;
  const base = baseDateOf(I);
  const start = base.iso;
  const endY = base.y + Math.floor((base.m - 1 + months) / 12);
  const endM = ((base.m - 1 + months) % 12) + 1;
  const end = `${endY}-${p2(endM)}-31`; // 그달 말일까지(문자열 비교라 31로 충분)
  const years = [];
  for (let y = base.y; y <= endY; y++) years.push(y);

  const out = [];
  for (const y of years) {
    const Y = safe(() => yearlyTiming(r, y), null);
    if (!Y) continue;
    // 그해가 기간에 두 달 이상 걸릴 때만 해 단위 줄을 싣는다(세운은 늘)
    const from = y === base.y ? start : `${y}-01-01`;
    const to = y === endY ? end : `${y}-12-31`;
    const span = (Date.parse(to) - Date.parse(from)) / 86400000;
    for (const row of yearlyRecords(Y)) {
      if (SKIP_TYPES.has(row.type)) continue;
      if (row.type === 'dasha_change' && row.json.level === 'PD') continue;
      const text = `${row.field} ${row.value}`;
      if (YEAR_TYPES.has(row.type)) {
        // 세운은 기준일에 걸린 해면 짧아도 싣는다
        if (span < 60 && !(row.type === 'saju_year' && y === base.y)) continue;
      } else {
        const dates = [...text.matchAll(/(\d{4}-\d{2}-\d{2})/g)].map((m) => m[1]).sort();
        if (!dates.length) continue;
        // 월운은 시작일부터 한 달 — 기준일이 그 달 안이면 싣는다
        const last = row.type === 'saju_month' ? addDays(dates[0], 31) : dates[dates.length - 1];
        if (last < start || dates[0] > end) continue;
      }
      out.push(`${SYS_SHORT[row.system] ?? row.system} ${text.replace(/ · /g, '·')}`);
    }
  }
  // 구성 연반 방위 — 이사 판정용(월반은 미계산)
  for (const y of years) {
    if (y === endY && endM < 3 && y !== base.y) continue;
    const d = safe(() => yearDirections(I.sajuYear, y), null);
    if (!d) continue;
    out.push(`구성 ${y}(입춘~) 연반 길방 ${d.good.map((x) => `${x.dir}(${x.star})`).join('·') || '없음'} / 흉방 ${d.bad.map((x) => `${x.dir}(${x.kind})`).join('·') || '없음'}`);
  }
  return { start, end, lines: out };
}

function addDays(iso, n) {
  const t = new Date(Date.parse(iso) + n * 86400000);
  return t.toISOString().slice(0, 10);
}

// ─────────────────────────────────────────────────────────────
// 한 사람 블록 · 문맥 전체
// ─────────────────────────────────────────────────────────────
export function personBlock(label, r) {
  const I = r.input;
  const sex = I.isMale ? '남' : '여';
  return [
    `■ ${label} ${sex} 만${Math.max(0, (I.currentYear ?? 0) - (I.sajuYear ?? 0) - 1)}~${(I.currentYear ?? 0) - (I.sajuYear ?? 0)}세${I.homeGiven ? ` · 거주지(출발지) ${r.input.home?.name ?? ''}` : ''}${I.timeKnown === false ? ' · 출생 시각 모름' : ''}`,
    ...safe(() => sajuLines(r), ['사주 미계산.']),
    ...safe(() => ziweiLines(r), ['자미 미계산.']),
    safe(() => westernLine(r), '서양 미계산.'),
    ...safe(() => vedicLines(r), ['베딕 미계산.']),
    safe(() => auxLine(r), ''),
  ].filter(Boolean).join('\n');
}

export function periodBlock(label, r) {
  const p = periodLines(r);
  return [`■ ${label} 기간 계산값 (${p.start} ~ ${p.end}, 날짜는 한국 시각)`, ...p.lines].join('\n');
}

/** 개인 문맥 */
export function buildJichimContext(r) {
  const base = baseDateOf(r.input);
  return [
    `[요청 기본값] 기준일 ${base.iso} / 기간 기준일~12개월 뒤 달 말일 / 관계·주거·직업·재정 핵심 사건과 흐름${r.input.homeGiven ? ` / 출발지 ${r.input.home?.name ?? ''}` : ''}`,
    personBlock('본인', r),
    periodBlock('본인', r),
  ].join('\n\n');
}

// ─────────────────────────────────────────────────────────────
// 궁합
// ─────────────────────────────────────────────────────────────
function crossSaju(A, B) {
  const a = A.input, b = B.input;
  const stA = [a.yearStem, a.monthStem, a.dayStem, a.hourStem], brA = [a.yearBranch, a.monthBranch, a.dayBranch, a.hourBranch];
  const stB = [b.yearStem, b.monthStem, b.dayStem, b.hourStem], brB = [b.yearBranch, b.monthBranch, b.dayBranch, b.hourBranch];
  const seen = new Set();
  const out = [];
  for (let i = 0; i < 4; i++) for (let k = 0; k < 4; k++) {
    if (stA[i] != null && stB[k] != null) {
      const sp = stemPair(stA[i], stB[k]);
      const key = `${STEMS[stA[i]]}${STEMS[stB[k]]}${sp?.kind}`;
      if (sp && !seen.has(key)) { seen.add(key); out.push(`${STEMS[stA[i]]}${STEMS[stB[k]]}${sp.kind.replace('천간', '')}`); }
    }
    if (brA[i] != null && brB[k] != null) {
      for (const x of branchPair(brA[i], brB[k])) {
        const key = `${BRANCHES[brA[i]]}${BRANCHES[brB[k]]}${x.kind}`;
        if (!seen.has(key)) { seen.add(key); out.push(key); }
      }
    }
  }
  return out;
}

function crossZiwei(A, B) {
  if (A.input.timeKnown === false || B.input.timeKnown === false) return '';
  const a = buildBoard(A.input), b = buildBoard(B.input);
  const out = [];
  for (let i = 0; i < 12; i++) {
    const ba = (a.myeong - i + 12) % 12, bb = (b.myeong - i + 12) % 12;
    const rel = branchPair(ba, bb).map((x) => x.kind);
    if (ba === bb) rel.push('같은 자리');
    if (rel.length) out.push(`${PALACE_SHORT[i]}(${BRANCHES[ba]}/${BRANCHES[bb]}) ${rel.join('·')}`);
  }
  return out.join(' · ');
}

/** 서양 시너스트리 — 두 사람 행성 사이 주요 각(오브 3° 안) */
const SYN_PLANETS = ['태양', '달', '수성', '금성', '화성', '목성', '토성'];
const ASPECTS = [[0, '합'], [60, '육각'], [90, '사각'], [120, '삼각'], [180, '대각']];
function crossAspects(A, B, labels) {
  const pa = natalPack(A.input).pos, pb = natalPack(B.input).pos;
  const out = [];
  for (const x of SYN_PLANETS) for (const y of SYN_PLANETS) {
    if (!pa[x] || !pb[y]) continue;
    const d = Math.abs(((pa[x].lon - pb[y].lon + 540) % 360) - 180);
    for (const [deg, name] of ASPECTS) {
      const orb = Math.abs(d - deg);
      if (orb <= 3) out.push({ t: `${labels[0]} ${x}–${labels[1]} ${y} ${name} ${orb.toFixed(1)}°`, orb });
    }
  }
  return out.sort((a, b) => a.orb - b.orb).slice(0, 12).map((x) => x.t);
}

/** compareFortune 의 체계별 사실을 한 줄씩 — 해석 문장(note)은 짧은 것만 */
function compatFacts(c) {
  const out = [];
  for (const s of c.results ?? []) {
    const fs = (s.facts ?? []).map((f) => `${f.label} ${f.value}${f.note && f.note.length <= 14 ? `(${f.note})` : ''}`);
    out.push(`${s.name ?? s.id}: ${s.headline ?? ''}${fs.length ? ` — ${fs.join(' · ')}` : ''}`);
  }
  return out;
}

/** 입력한 이름(두 글자 이상)을 순서 이름으로 — 궁합 사실 문장에 이름이 들어 있다 */
function redact(text, pairs) {
  let out = text;
  for (const [name, label] of pairs) {
    const n = String(name ?? '').trim();
    if (n.length >= 2) out = out.split(n).join(label);
  }
  return out;
}

/**
 * 궁합 문맥 — 두 사람 블록 + 궁합 계산값 + 두 사람의 기간 계산값.
 * compareFortune 의 c.A·c.B 는 입력 준비값뿐이라 두 사람 명반은 여기서 따로 세운다.
 * @param {object} formA 첫 번째 사람 입력
 * @param {object} formB 두 번째 사람 입력
 * @param {object} c compareFortune 결과(체계별 궁합 사실)
 * @param {string[]} labels AI 에 보내는 두 사람의 이름(입력한 이름은 보내지 않는다)
 * @param {Date} [now] 기준 시각(테스트용)
 */
export function buildJichimPairContext(formA, formB, c, labels = ['첫 번째 사람', '두 번째 사람'], now = undefined) {
  const A = readFortune(formA, now ? { now } : undefined);
  const B = readFortune(formB, now ? { now } : undefined);
  const base = baseDateOf(A.input);
  const text = [
    `[요청 기본값] 기준일 ${base.iso} / 기간 기준일~12개월 뒤 달 말일 / 관계·주거·직업·재정 핵심 사건과 흐름${A.input.homeGiven ? ` / 출발지 ${A.input.home?.name ?? ''}` : ''}`,
    personBlock(labels[0], A),
    personBlock(labels[1], B),
    [`■ 궁합`,
      `사주 교차: ${crossSaju(A, B).join('·') || '없음'}.`,
      ...safe(() => [`서양 시너스트리(오브 3° 안): ${crossAspects(A, B, labels).join(' · ') || '없음'}.`], []),
      ...(crossZiwei(A, B) ? [`자미 같은 이름 궁끼리: ${crossZiwei(A, B)}.`] : []),
      ...compatFacts(c)].join('\n'),
    periodBlock(labels[0], A),
    periodBlock(labels[1], B),
  ].join('\n\n');
  return redact(text, [[formA?.name, labels[0]], [formB?.name, labels[1]]]);
}
