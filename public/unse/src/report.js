/**
 * report.js — **AI 없이 쓰는 통합 해석 문서**
 *
 * AI 질문 한 번에 수백 원이 나갔는데, 모델이 하던 일의 대부분은 **엔진이
 * 이미 써 둔 문장 가운데 그 주제에 맞는 것을 골라 배열하는 것**이었다.
 * 그 고르기와 배열을 코드로 옮기면 값이 들지 않는다.
 *
 * ── 한 번 크게 틀렸던 것 ───────────────────────────────────
 * 처음에는 각 체계의 `readings` 를 통째로 주제별 제목 아래에 붙였다. 그래서
 * "1-1. 직장 이동과 재물" 밑에 "하고 싶은 말과 재주가 밖으로 나오는 해"가
 * 실렸다. **제목이 약속한 주제와 내용이 따로 놀았다.**
 *
 * 지금은 `semantic/` 의 분야 모듈에서 가져온다 — `timingFor('직업')` 은 그
 * 해에 관성이 들어오는지를 말하고, `natureOf(관록궁)` 은 일할 때의 결을
 * 말한다. **제목이 묻는 것에 답하는 값**이라야 그 자리에 놓는다.
 *
 * ── 여기서 문장을 새로 짓지 않는다 ─────────────────────────
 * 고르고 배열만 한다. 새로 지으면 어느 계산에서 나온 말인지 추적할 수 없다.
 */
import { areaText, areaBand } from './forecast.js';
import { PAIR_REPORT_BASELINE } from './data/pairReportBaseline.js';
import { currentDaeun, computeDaeun, TEN_GOD_GROUP, elementDistribution, tenGod, tenGodDistribution, branchRelations } from './core/ganzhi.js';
import { buildBoard, decadeLimits, palaceMap, sihwaOn, stackAt } from './hires/ziwei.js';
import { readAll, auxReads, bestRead } from './hires/interpret.js';
import { yearTimeline } from './reading.js';
import { j } from './core/josa.js';
import { haeyo } from './core/haeyo.js';
import { timingFor } from './semantic/compose/timing.js';
import { reportTimingPolicy } from './semantic/timing/policy.js';
/** 체계 id → 화면 이름(근거 칸) */
export const SYSTEM_KR = {
  saju: '사주', jamidusu: '자미두수', astrology: '서양 점성술', astrology_modern: '서양 점성술', astrology_classic: '서양 점성술',
  vedic: '베딕', juyeok: '주역', yukim: '육임', hongguk: '홍국기문', taeeul: '태을신수', gujeong: '구성학',
  sukyo: '숙요', tojeong: '토정비결', kabbalah: '수비학', mahabote: '마하보테', thai: '태국 점성술', tarot: '타로',
};
import { selectedWindows, selectedSpan, pastWindows, isMarried, PAST_DOMAINS } from './semantic/timing/selected.js';
import { palaceStars, natureOf, STAR_NATURE } from './semantic/structure/stars.js';
import { readSpouse, spousePalaceStars, spouseVerdict } from './semantic/structure/spouse.js';
import { readChildren, childPalaceStars, childrenVerdict } from './semantic/structure/children.js';
import { childrenPack, marriagePack } from './hires/vedicExt.js';
import { consensusOf } from './semantic/compose/consensus.js';
import { verifiedCareer } from './semantic/index.js';
import { distinctReadings, ownSentences } from './semantic/distinct.js';
import { dictEntries, dictField, coreField, daeunEntry, ziweiPalaceEntry, pairReading, themeContrast, eventEntry, dictLoaded, bigrams } from './semantic/dict.js';

/**
 * 사건 설명에서 제목을 되풀이하는 문장을 뺀다 — 제목 '아이가 찾아오거나 함께 아이를 키우는 일' 밑에
 * '두 사람 사이에 아이가 생기거나, 아이를 키우는 일이…'가 다시 나오던 것.
 * 남는 문장이 없으면 keepAll 이면 원문 그대로(본문 칸이 비지 않게), 아니면 빈 문자열.
 */
export function eventWhat(title, what, { keepAll = true } = {}) {
  const a = bigrams(String(title ?? ''));
  const repeats = (s) => { const b = bigrams(s); let n = 0; for (const x of a) if (b.has(x)) n++; return a.size && n / a.size >= 0.3; };
  const ss = String(what ?? '').split(/(?<=[.!?])\s+/).filter((s) => s.trim());
  const rest = ss.filter((s) => !repeats(s));
  return rest.length ? rest.join(' ') : keepAll ? String(what ?? '') : '';
}

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

/* ── 쉬운 말 거르개 ─────────────────────────────────────────
   이 문서는 처음 보는 사람이 읽는다. 체계 모듈의 풀이에는 근거로 붙은 간지·궁·하우스·다샤
   같은 말이 섞여 있는데, 그 근거는 계산 화면과 AI 문맥에 이미 있다. 여기서는
   ① 강조 표시(**) 를 지우고 ② 용어가 든 괄호를 걷어내고 ③ 그래도 용어가 남은 문장은 뺀다.
   문장을 새로 짓지 않고 덜어내기만 하므로 뜻이 바뀌지 않는다. */
const PALACE = '(?:명|형제|부처|자녀|재백|질액|천이|노복|관록|전택|복덕|부모|신)궁';
const JARGON = new RegExp([
  // 흔한 낱말과 겹치는 용어는 뒤를 좁혀 둔다: 상관없다·이에 대한·세운 계획·지지해·사과·화기애애
  '[\\u4E00-\\u9FFF]', PALACE, '\\d+궁', '기궁', '하우스', '사화', '화록', '화권', '화과', '화기(?!애)',
  '대운', '대한 ?[\\d(]', '유년 ?사화', '원국', '월지', '일지', '년지', '시지', '일간', '천간', '지장간',
  '다샤', '라그나', '삽탐샤', '분할도', '나박샤', '아스타쿠타', '\\bD\\d+\\b', '\\bAD\\b', '\\bMD\\b',
  '세피라', '천반', '지반', '상신', '초전', '중전', '말전', '삼전', '본괘', '동효', '지배성', '상승점', 'MC',
  '본명성', '월명성', '본명숙', '연반', '월반', '세파', '오황살', '암검살', '본명살', '본명적살', 'p=',
  '정관', '편관', '정재', '편재', '식신', '상관(?!없|이 없)', '정인', '편인', '비견', '겁재', '관성', '재성', '식상',
  '인성이', '비겁', '십신', '자평', '판본', '전서', '묘왕', '명식',
  '숙요', '구성학', '기문', '육임', '태을', '베딕', '자미두수', '점성술', '카발라', '수비학', '마하보테', '토정',
  '라이프 패스', '개인년', '삼방', '공궁', '좌보', '우필', '문창', '문곡', '천동', '천기', '태음', '세차',
  '찬드라', '수르야', '득표', '표\\)', '오행', '사주', '자미', '천부', '별이 \\d', '별들', '한 곳에서만', '이 궁',
  '못의 자리', '이자 [가-힣]+입니다', '제\\d효', '초효',
  // 정의만 하는 문장 — "처음 만난 사람이 보는 얼굴입니다" 같은 것은 제목과 겹친다
  '^처음 만난 사람이 보는 얼굴', '^평생 되어 가려는 방향', '^태양이 속이라면',
  // 궁합 쪽 용어: 별자리 각도·지지 관계·인도 궁합 항목·생명나무
  '사각', '삼각', '육각', '°', '시너스트리', '각을 이루', '삼형', '육합', '반합', '원진',
  '(^|\\s)(해|파|충|형): ', '아쉬타쿠타', '바르나', '요니', '나디', '생명나무', '네차흐', '케테르',
  '[목화토금수]극[목화토금수]', '[일이삼사오육칠팔구][백흑벽록황적자][수토목화금]성',
].join('|'));
/** 앞 문장을 빼고 나면 뜻이 끊기는 이음말 */
const DANGLING = /^(그런데|그런데도|그래서|그러니|그러나|하지만|이런|이 때문|그 때문|따라서|오히려)/;
/** 오행 한 글자는 일상어로 — "금이 강합니다" → "쇠 기운이 강합니다" */
const ELEM = { 목: '나무', 화: '불', 토: '흙', 금: '쇠', 수: '물' };
function plain(text) {
  if (text == null) return '';
  // 원문은 문단(빈 줄)과 줄(한 줄짜리 항목)로 나뉘어 있다. 문단 단위로 판단해야
  // 용어 문장을 뺀 뒤에도 앞뒤가 이어지는지 볼 수 있다.
  const paras = String(text).replace(/\*\*/g, '').split(/\n{2,}/);
  const out = [];
  let prevDropped = false;
  for (const raw of paras) {
    // 용어나 한자가 든 괄호는 통째로 걷는다 — "(사주·자미두수)", "(태음)", "(心宿)" 같은 근거 표시
    const p = raw.replace(/[ \t]+/g, ' ').replace(/\s*\(([^()]*)\)/g, (m, inner) => (JARGON.test(inner) ? '' : m)).trim();
    const all = p.split(/(?<=[.!?。])\s+|\n+/).map((x) => x.trim()).filter(Boolean);
    if (!all.length) continue;
    // 용어가 든 문장, 뜻 없이 짧은 상징 문장("절뚝입니다.")은 뺀다
    const ok = all.map((x) => !(x.length < 8 && /[.!?]$/.test(x)) && !JARGON.test(x));
    const keptCount = ok.filter(Boolean).length;
    // 문단의 절반 이상이 걸러지면 남은 문장끼리 이어지지 않는다 — 문단째 뺀다
    if (keptCount === 0 || (all.length >= 3 && keptCount * 2 <= all.length)) { prevDropped = true; continue; }
    const kept = [];
    all.forEach((x, i) => {
      if (!ok[i]) return;
      const cutBefore = i === 0 ? prevDropped : !ok[i - 1];
      // 바로 앞이 빠졌는데 "그런데도…", "드문 일이 아닙니다." 처럼 앞에 기대는 문장이면 같이 뺀다
      // 마침표 없는 꼬리표('기본 기질이 닮았는가')도 앞 줄이 빠지면 혼자 뜻이 없다
      if (cutBefore && (DANGLING.test(x) || x.length < 15 || !/[.!?]$/.test(x))) { ok[i] = false; return; }
      kept.push(x);
    });
    prevDropped = kept.length === 0;
    if (kept.length) out.push(kept.join(' '));
  }
  return out.join(' ')
    // 번역투 다듬기: "~한 결입니다" → "~한 편입니다", "~하는 자리입니다" → "~하는 편입니다"
    // 흐리는 말("~편입니다")보다 단정하는 말로(사용자 요청) — 성질을 말하는 "결"은 사람·성향으로
    .replace(/결입니다/g, '사람입니다').replace(/결이에요/g, '사람이에요').replace(/결(이라|이고)/g, '성향$1')
    .replace(/([가-힣]+[는은운한]) 자리입니다/g, '$1 편입니다')
    .replace(/되는 자리는/g, '되는 경우는')
    .replace(/자녀 자리는 열리는 쪽/g, '자녀 인연이 넉넉한 쪽')
    .replace(/자녀 자리는 눌리는 쪽/g, '자녀 인연이 적은 쪽')
    .replace(/(^|\s)([목화토금수])(이|가) (강|약)합니다/g, (m, sp, e, _j, w) => `${sp}${ELEM[e]} 기운이 ${w}합니다`)
    .replace(/약한 ([목화토금수])(를|을)/g, (m, e) => `약한 ${ELEM[e]} 기운을`)
    .trim();
}
/** 제목: "일간 을목 — 덩굴과 화초" 처럼 앞이 용어면 뒤쪽 쉬운 말만, 다 용어면 버린다 */
function plainTitle(title) {
  const t = String(title ?? '').replace(/\*\*/g, '').replace(/의 결$/, '의 흐름').trim();
  if (!t || !JARGON.test(t)) return t;
  // "아쉬타쿠타 23.5 / 36점 — 무난" 처럼 점수가 든 제목은 앞의 용어 한 낱말만 뗀다
  if (/\d+(\.\d+)? \/ \d+점/.test(t)) {
    const rest = t.replace(/^\S+\s+/, '');
    if (!JARGON.test(rest)) return rest;
  }
  const tail = t.split(/\s+—\s+/).slice(1).join(' — ');
  return tail && !JARGON.test(tail) ? tail : '';
}


/** 풀이 목록 — 제목을 한 줄 위에 두고 본문을 아래에. 긴 문단이 이어 붙지 않게 항목마다 끊는다 */
const readItems = (items) => {
  const rows = items.map(([title, text]) => [plainTitle(title), plain(text)]).filter(([, text]) => text);
  return !rows.length ? '' : `<ul class="rp-reads">${rows.map(([title, text]) =>
    `<li>${title ? `<strong>${esc(title)}</strong>` : ''}<span>${esc(text)}</span></li>`).join('')}</ul>`;
};

/** viewmodel 은 칸마다 모양이 다르다 — 그냥 글이거나 `{text, sources}` 다 */
function withSrc(x) {
  if (!x) return null;
  if (typeof x === 'string') return x;
  if (typeof x.text !== 'string') return null;
  return x.sources?.length ? `${x.text} (${x.sources.join('·')})` : x.text;
}

/** 시기 목록 — 연도 표 대신 세로 타임라인 */
const timeline = (rows) => {
  const kept = rows.map(([when, what]) => [when, plain(what)]).filter(([, what]) => what);
  return !kept.length ? '' : `<ol class="rp-tl">${kept.map(([when, what]) =>
    `<li><span class="rp-tl-k">${esc(when)}</span><p>${esc(what)}</p></li>`).join('')}</ol>`;
};

const para = (t) => { const x = plain(t); return x ? `<p class="rp-t">${esc(x)}</p>` : ''; };

/** 장 — 제목과 한 줄 안내만 보이고 누르면 펼친다. 문서 전체가 한 덩어리로 이어지지 않게 한다 */
const sec = (n, title, body, lead = '') => !body ? '' : `
  <details class="rp-ch">
    <summary><span class="rp-no" aria-hidden="true">${esc(n)}</span><span class="rp-ch-t">${esc(title)}${lead ? `<small>${esc(lead)}</small>` : ''}</span></summary>
    <div class="rp-ch-body">${body}</div>
  </details>`;
/** 장 안의 소제목. 번호는 문서 안 참조용이라 작게 남긴다 */
const sub = (n, title, body) => !body ? '' :
  `<div class="rp-sub"><h4 class="rp-h4">${n ? `<span>${esc(n)}</span>` : ''}${esc(title)}</h4>${body}</div>`;

/**
 * 한 분야의 시기 — **그 분야의 근거로만** 만든 연도표.
 *
 * 문서의 "2027 丁未 | 丑未冲으로 직장·조직 변화" 가 이 모양이다. 주제와
 * 무관한 연운 문구를 쓰면 제목과 내용이 따로 논다.
 */
const TIMING_LABEL = { 결혼: '결혼식·인연', 자녀: '출산·가족 확장', 이사: '이사·이동', 직업: '일의 변화', 재물: '목돈' };

/** 사례 검증에서 떨어진 분야 — 연도를 내지 않고, 따로 안내 문구도 달지 않는다 (docs/unse/rebuild-result.md) */
const UNVERIFIED_TIMING = new Set(['결혼', '자녀']);
/** 한 사람 이력·사전 후보로만 고른 시기 — 연도 옆에 그렇다고 적는다 */

function timingOf(r, domain, span = 10) {
  if (UNVERIFIED_TIMING.has(domain)) return '';
  // 이미 결혼한 사람에게 "결혼 시기는 ○년이 유력"은 틀린 말이다 — 지나온 신호를 보여 준다
  if (domain === '결혼' && isMarried(r)) {
    const past = pastWindows(r, '결혼').map((w) => selectedSpan(r, w));
    if (!past.length) {
      return '<p class="rp-t rp-when">이미 결혼하셨다고 입력하셔서 앞으로의 결혼 시기는 따로 짚지 않았습니다. 위 풀이는 배우자와의 관계를 읽는 데 참고하세요.</p>';
    }
    const rest = past.length > 1 ? `가장 높았고, 그다음은 ${esc(past.slice(1).join(', '))}입니다` : '가장 높았습니다';
    return `<p class="rp-t rp-when">지나온 때 중 결혼·인연 신호는 <strong>${esc(past[0])}</strong>에 ${rest}. 실제로 결혼하신 때와 견주어 보세요.</p>`;
  }
  const policy = reportTimingPolicy(domain);
  const label = TIMING_LABEL[domain] ?? domain;
  // 실제 사례에서 기존 방식보다 나은 규칙을 아직 확인하지 못한 분야에는
  // 그럴듯한 연도를 찍지 않는다. 구조 해석을 흐리지 않되, 맞는 척하는 시기
  // 문장만 멈춘다. 검증을 통과한 정책이 생기면 아래 계산이 다시 열린다.
  if (!policy) {
    return '';
  }
  const windows = selectedWindows(r, domain, span);
  const spans = windows.map((w) => selectedSpan(r, w));
  if (!spans.length) return '';
  const rest = spans.length > 1 ? `가장 높고, 그다음은 ${esc(spans.slice(1).join(', '))}입니다` : '가장 높습니다';
  // 결혼·자녀는 지나온 신호도 함께 — 실제로 겪은 때와 견주어 보면 앞의 신호를 읽기 쉽다
  const past = PAST_DOMAINS.has(domain) && policy.scope !== 'prior'
    ? pastWindows(r, domain, 2).map((w) => selectedSpan(r, w)) : [];
  const pastLine = past.length ? ` 지나온 때 중에서는 ${esc(past.join(', '))}에 신호가 높았습니다.` : '';
  return `<p class="rp-t rp-when">${esc(label)} 신호는 <strong>${esc(spans[0])}</strong>에 ${rest}.${pastLine}</p>`;
}

/* ═══════════════════════════════════════════════════════════
   통합 해석 보고서의 형식

   참고 보고서에서 가져온 것은 차례·제목·표 머리글 같은 편집 형식뿐이다.
   특정인의 결론, 날짜, 관계 평가는 복사하지 않는다. 각 절은 지금 계산한
   명반의 facts·readings·viewmodel만 재배열하므로 대상이 달라지면 내용도
   달라진다. 엔진에 없는 지표(서비스 실적, 추첨 번호, 질문 시각 점시)는
   그럴듯한 답으로 채우지 않고 계산 범위를 적는다.
   ═══════════════════════════════════════════════════════════ */


/** 십성 무리가 그 해에 건드리는 것 — 고정표 */
export const GOD_FIELD = {
  관성: '자리와 역할', 재성: '돈과 조건', 식상: '드러냄과 표현',
  인성: '배움과 문서', 비겁: '경쟁과 동료',
};

/* ── 1. 일과 돈 ─────────────────────────────────────────── */

/** 커리어 무기와 자산 스타일 */
const AREA = {
  명궁: '나 자신', 형제궁: '형제·동료', 부처궁: '배우자·관계', 자녀궁: '자녀', 재백궁: '돈',
  질액궁: '건강', 천이궁: '바깥 활동과 이동', 노복궁: '주변 사람', 관록궁: '일과 명예',
  전택궁: '집과 재산', 복덕궁: '마음의 여유', 부모궁: '부모·윗사람',
};




// '사회에서 보이는 나'(점성술 태양·중천·상승 풀이)는 뺐다 — 같은 내용이 사전으로 위 카드에 들어가 있다
/**
 * 일과 돈 — 자세히(피드백: 사랑과 가족은 많은데 일과 돈은 간단하다).
 * 맨 위 "앞으로 가야 할 방향"이 이미 쓴 문장은 건너뛰고(coreField skip) 그다음 문장을 쓴다.
 *   어떤 일이 맞는가 · 일하는 방식(조직형/독립형) · 일에서 앞으로 올 변화
 *   돈을 버는 방식 · 쓰는 습관과 모으는 법 · 돈이 크게 움직이는 때 · 일과 돈에서 조심할 것
 */
/**
 * 성격·일·돈·관계 칸의 문장 — 여러 체계가 같은 뜻을 말한 문장을 먼저, 한 체계만 말한 문장은 칸마다 하나까지.
 * 한 체계만의 문장을 셋씩 늘어놓으니 누구에게나 맞을 것 같은 말이 되고, 직업 역할과도 엇갈렸다(사용자 지적).
 * AI 대화 지침("같은 뜻이 모인 것만 세게, 하나뿐이면 덜")과 같은 원칙이다.
 */
function strongField(es, field, n, keep = null) {
  const all = coreField(es, field, 30, 0, keep);
  // 같은 뜻으로 겹친 문장끼리는 하나만 — 겹침이 근거이지 문장을 두 번 쓸 이유는 아니다
  const agreed = [];
  for (const x of all.filter((c) => c.agree >= 1)) {
    if (agreed.some((o) => o.themes.some((k) => x.themes.includes(k)))) continue;
    agreed.push(x);
    if (agreed.length >= n) break;
  }
  const solo = all.filter((x) => x.agree < 1).slice(0, agreed.length >= n ? 0 : 1);
  return [...agreed, ...solo].map((x) => x.text);
}

function careerLife(v, r) {
  let es = [];
  try { es = dictEntries(r); } catch { /* */ }
  const pick = (f, n, keep, skip = 0) => coreField(es, f, n, skip, keep).map((x) => x.text);
  const focus = careerFocus(r);
  const work = ziweiPalaceEntry(r, 'career'), money = ziweiPalaceEntry(r, 'money');
  let events = [];
  try { events = lifeEventItems(r); } catch { /* */ }
  const evOf = (domain) => events.filter((e) => e.domain === domain);

  // 어떤 일이 맞는가 — AI 대화와 같은 직업 정책(careerRoles)
  const roles = careerRoles(r);
  const fit = [roles.lead, roles.basis].filter(Boolean).join(' ');

  // 일하는 방식 — 내 힘·표현(비겁·식상)과 책임·배움(관성·인성)의 견줌으로 조직형인지 독립형인지
  let style = '';
  try {
    const g = tenGodDistribution(r.chart.pillars, r.chart.dayStem).groups;
    const own = (g.비겁 ?? 0) + (g.식상 ?? 0), org = (g.관성 ?? 0) + (g.인성 ?? 0);
    // 맞는 일이 "조직을 이끌고 관리하는 일"이면 독립형이라도 프리랜서·창업이 아니라 판을 짜는 자리로 — 같은 장 안에서 말이 엇갈리지 않게
    const leads = focus.name === '조직을 이끌고 관리하는 일';
    style = own - org >= 2
      ? (leads
        ? '남이 짠 틀을 따르기보다 내가 판을 짤 때 힘이 나는 편입니다. 조직 안에서도 지시를 받는 자리보다 책임자·리더처럼 결정권이 있는 자리가 맞습니다.'
        : '조직의 틀보다 내 방식대로 일할 때 힘이 나는 편입니다. 프리랜서·창업·전문직처럼 재량이 큰 자리가 맞고, 조직에 있다면 내 이름으로 맡는 일을 늘려 가세요.')
      : org - own >= 2
        ? '정해진 틀과 역할이 있는 조직에서 힘을 내는 편입니다. 혼자 판을 벌이기보다 조직 안에서 자리와 책임을 키워 가는 쪽이 맞습니다.'
        : '조직 안에서 일하면서도 나만의 전문 영역을 하나 갖는 방식이 맞습니다. 회사 일과 내 이름으로 하는 일을 함께 키워 가세요.';
  } catch { /* */ }
  // 맨 위 '일할 때의 나'가 쓴 문장은 건너뛰고 그다음 문장을
  const shownWork = new Set(strongField(es, 'w', 3, (t) => !FIELD_FIT.test(t)));
  const manner = coreField(es, 'w', 30, 0, (t) => !FIELD_FIT.test(t) && !shownWork.has(t)).slice(0, 2).map((x) => x.text).join(' ');

  // 일에서 앞으로 올 변화 — 사건(직업)과 다음 10년의 자미 대한
  let nextArea = '';
  try {
    const lim = decadeLimits(r.input, buildBoard(r.input));
    const cur = lim.find((d) => r.input.currentYear >= d.fromYear && r.input.currentYear <= d.toYear);
    const nxt = cur ? lim.find((d) => d.fromYear > cur.toYear) : null;
    if (nxt && AREA[nxt.palaceOfNatal]) nextArea = `${nxt.fromAge}~${nxt.toAge}세(${nxt.fromYear}~${nxt.toYear}년)에는 '${AREA[nxt.palaceOfNatal]}' 쪽이 삶의 앞으로 나옵니다.`;
  } catch { /* */ }
  const ahead = [...evOf('직업').map((e) => `${e.when} — ${e.title}. ${e.what}`), nextArea].filter(Boolean).join(' ');

  // 돈 — 버는 방식(위 카드 다음 문장 + 자미 재백궁), 쓰는 습관과 모으는 법(모으는 쪽인지 불리는 쪽인지)
  // 체계마다 돈 버는 결이 갈리면("안정적으로 번다" / "빠르게 벌고 빠르게 쓴다") 자미 재백궁 쪽을 따르고 반대 결 문장은 뺀다
  const moneyBase = money ? `${money.h} ${money.g}` : '';
  const steady = /안정|꾸준|무리하지|지키/.test(moneyBase), bold = /빠르게|크게|과감|투자로/.test(moneyBase);
  const earnMore = pick('m', 3, (t) => EARN.test(t) && !IMPERATIVE.test(t), 2)
    .filter((t) => !(steady && /빠르게|크게 쓰|과감/.test(t)) && !(bold && /안정적으로|무리하지/.test(t)))
    .slice(0, 2).join(' ');
  const earn = [moneyBase, earnMore].filter(Boolean).join(' ');
  const moneyLines = [...pick('m', 6), ...(money ? [money.h, money.g] : [])];
  const lean = moneyLines.filter((x) => SAVE.test(x)).length - moneyLines.filter((x) => GROW.test(x)).length;
  const keep = lean > 0
    ? '모으고 지키는 힘이 강합니다. 저축은 잘 되니, 집·연금처럼 오래 묵히는 자산으로 불리는 계획을 하나 정해 두면 재산이 커집니다.'
    : lean < 0
      ? '벌고 불리는 쪽에 강합니다. 수입이 들어오는 날 일정 몫을 자동으로 떼어 두는 장치를 만들어야 재산이 남습니다.'
      : '돈 성향이 한쪽으로 치우치지 않습니다. 매달 같은 날 들어오고 나간 돈을 한 번 점검하는 습관이 재산을 쌓는 가장 확실한 방법입니다.';
  const spend = pick('m', 2, (t) => !EARN.test(t) && !IMPERATIVE.test(t), 2).join(' ');
  const bigMoney = evOf('재물').map((e) => `${e.when} — ${e.title}. ${e.what} ${e.prep}`).join(' ');
  const careful = [focus.workFits ? work?.c : '', money?.c, ...pick('m', 1, (t) => IMPERATIVE.test(t))].filter(Boolean).join(' ');

  return sub('', '어떤 일이 맞는가', para(fit))
    + sub('', '일하는 방식', para([style, manner].filter(Boolean).join(' ')))
    + sub('', '일에서 앞으로 올 변화', para(ahead))
    + sub('', '돈을 버는 방식', para(earn))
    + sub('', '쓰는 습관과 모으는 법', para([spend, keep].filter(Boolean).join(' ')))
    + sub('', '돈이 크게 움직이는 때', para(bigMoney))
    + sub('', '일과 돈에서 조심할 것', para(careful));
}

/**
 * 건강 — 간단히. 가장 옅은 기운과 가장 넘치는 기운을 전통적으로 이어 보는 몸의 자리,
 * 그 기운을 채우는 생활 습관, 몸을 챙겨야 할 때(사건). 진단이 아니라 생활 관리로만 쓴다.
 */
// 증상("붓는다·뻐근해진다")은 예고하지 않는다 — AI 대화 지침과 같게, 전통적으로 이어 보는 자리만 단정한다
const ELEM_BODY = {
  목: '간·눈·근육과 힘줄을 먼저 챙길 자리로 봅니다.',
  화: '심장·혈관과 잠을 먼저 챙길 자리로 봅니다.',
  토: '위장과 소화를 먼저 챙길 자리로 봅니다.',
  금: '폐·호흡기와 피부를 먼저 챙길 자리로 봅니다.',
  수: '신장·방광과 허리·뼈를 먼저 챙길 자리로 봅니다.',
};
export const ELEM_PART = { 목: '간·눈·근육', 화: '심장·혈관', 토: '위장·소화', 금: '폐·호흡기·피부', 수: '신장·허리' };
function healthChapter(r) {
  let weak = null, strong = null;
  try {
    const c = elementDistribution(r.chart.pillars).count;
    weak = ELEM_KEYS[[0, 1, 2, 3, 4].reduce((x, i) => (c[i] < c[x] ? i : x), 0)];
    strong = ELEM_KEYS[[0, 1, 2, 3, 4].reduce((x, i) => (c[i] > c[x] ? i : x), 0)];
  } catch { return ''; }
  let events = [];
  try { events = lifeEventItems(r).filter((e) => e.domain === '건강'); } catch { /* */ }
  const body = [
    `타고난 구성에서 가장 옅은 것은 ${ELEM_FILL[weak].name} 기운이라, 전통적으로 ${ELEM_BODY[weak]}`,
    strong !== weak ? `가장 넘치는 ${ELEM_FILL[strong].name} 기운 쪽(${ELEM_PART[strong]})은 많이 쓰는 만큼 무리가 가기 쉬우니, 몰아 쓰지 말고 쉬어 가며 쓰세요.` : '',
  ].filter(Boolean).join(' ');
  // 사건의 대비 문장에는 생활 습관이 붙어 있다 — 바로 위 칸과 겹치지 않게 그 앞까지만
  return sub('', '타고난 몸의 결', para(body))
    + sub('', '챙기면 좋은 생활 습관', para(ELEM_FILL[weak].how))
    + sub('', '몸을 챙겨야 할 때', para(events.map((e) => `${e.when} — ${e.what} ${e.prep.split(' 이 명반에서')[0]}`).join(' ')))
    + para('전통 해석을 생활 관리로 옮긴 것입니다. 몸에 이상이 느껴지면 진료를 먼저 받으세요.');
}

/* ── 2. 사랑과 가족 ─────────────────────────────────────── */

/**
 * 판정 줄(직업·나이·수·성별)에 주어를 붙이고 결론 문장만 남긴다.
 * 원문은 "직업은 …", "나이는 연하 쪽입니다. 자미두수·사주 2갈래가…"처럼 주어가 빠져 있고
 * 뒤에 계산 방식 설명이 붙어, 걸러내고 나면 누구 이야기인지 알 수 없었다.
 */
function verdictLines(lines, who) {
  return (lines ?? []).map((line) => {
    let t = String(line).replace(/\*\*/g, '').split(/(?<=[.!?])\s/)[0];
    if (/\s—\s.*(표|>)/.test(t)) t = t.replace(/\s—\s.*$/, '');
    t = t.replace(/\s*\([^)]*\)/g, '').replace(/[.]?$/, '.');
    return t
      .replace(/^직업은 /, `${who}의 직업은 `)
      .replace(/^나이는 (\S+) 쪽/, `${who} 나이는 나보다 $1 쪽`)
      .replace(/^수는 /, `${who} 수는 `)
      .replace(/^성별은 /, `${who} 성별은 `);
  });
}

/** 별 풀이에서 그 사람의 성격 목록과 아쉬운 점만 뽑는다 (앞 문장은 별 이름 설명이라 걸러진다) */
function personOf(reads, who) {
  const raw = (reads ?? []).map((x) => String(x?.text ?? '')).join('\n');
  const traits = raw.match(/구체적으로는\s*\*\*([^*]+)\*\*/)?.[1];
  const weak = raw.match(/걸림돌이 되는 자리는\s*\*\*([^*]+)\*\*/)?.[1];
  return readItems([
    [`${who}는 이런 사람`, traits ? `${traits.split(/\s+·\s+/).join(', ')}.` : ''],
    [`${who}의 아쉬운 점`, weak ? `${weak.replace(/\s*\/\s*/g, ', ').replace(/다$/, '다.')}` : ''],
  ]);
}

/**
 * 자미 궁 하나에 든 별로 그 대상이 어떤 사람인지 — 별 조합이라 사람마다 갈린다.
 * 출생 시각이 없으면 궁을 세우지 못해 빈 문자열을 낸다(호출부가 대신할 글을 고른다).
 */
function palaceLine(r, palace, who) {
  let nat = null;
  try { nat = natureOf(palaceStars(r.input, palace), who); } catch { /* */ }
  if (!nat?.traits?.length) return '';
  return para(`${j(who, '과')}의 관계에서는 ${nat.traits.slice(0, 4).join(', ')} 같은 모습이 두드러집니다.`)
    + (nat.risk?.[0] ? para(`부딪치는 지점은 ${nat.risk[0].replace(/다$/, '다는 것')}입니다.`) : '');
}

/** 자미 부처궁·자녀궁 사전 — 어떤 인연인지 · 잘 되는 것 · 조심할 것 */
function palaceDict(r, which) {
  const e = ziweiPalaceEntry(r, which);
  return e ? para(e.h) + bullets(bullet('🟢', '잘 되는 것', e.g), bullet('⚠️', '조심할 것', e.c)) : '';
}

function relations(v, r) {
  const chart = { ...r.chart, gender: r.input.gender };
  let sp = [], spv = { lines: [] }, ch = [], chv = { lines: [] };
  try {
    sp = readSpouse(chart, spousePalaceStars(r.input), marriagePack(r.input), palaceStars(r.input, '부처궁'));
    spv = spouseVerdict(sp);
  } catch { /* */ }
  try {
    ch = readChildren(chart, childPalaceStars(r.input), childrenPack(r.input), palaceStars(r.input, '자녀궁'));
    chv = childrenVerdict(ch);
  } catch { /* */ }

  // 자미 궁 사전이 있으면 일반 요약 문단(v.life)은 쓰지 않는다 — 그 문단은 또래끼리 거의 같았다
  const spouseDict = palaceDict(r, 'spouse'), childDict = palaceDict(r, 'children');
  return sub('', '앞으로 함께할 사람',
      (spouseDict || para(withSrc(v.life?.spouse))) + verdictLines(spv.lines, '배우자').map(para).join('') + personOf(sp, '배우자') + timingOf(r, '결혼'))
    + sub('', '자녀와의 관계',
      (childDict || para(withSrc(v.life?.child))) + verdictLines(chv.lines, '자녀').map(para).join('') + personOf(ch, '자녀') + timingOf(r, '자녀'))
    + sub('', '형제·동료', palaceLine(r, '형제궁', '형제·동료'))
    + sub('', '주변 사람', palaceLine(r, '노복궁', '주변 사람'));
}

/* ── 실행 원칙 — 사람마다 다르게 ───────────────────────────
   예전에는 모든 사람에게 같은 여섯 줄을 보였다(피드백: "다 똑같이 나온다").
   타고난 십신 구성에서 가장 강한 쪽·가장 빈 쪽, 지금 대운의 십신으로 고른다. */
export const STRONG_RULE = {
  비겁: '내 방식이 강한 만큼, 큰 결정 전에는 반대 의견을 한 사람에게 꼭 들어 봅니다.',
  식상: '아이디어를 늘리기보다 하나를 끝까지 완성해 밖에 내놓습니다.',
  재성: '일을 벌이는 속도보다 정리하는 속도를 먼저 맞춥니다. 새 일을 하나 받으면 기존 일 하나를 닫습니다.',
  관성: '책임을 다 떠안지 말고, 맡을 일과 거절할 일의 기준을 미리 정해 둡니다.',
  인성: '배우고 준비하는 기간에 기한을 두고, 정한 날이 오면 부족해도 실행합니다.',
};
const EMPTY_RULE = {
  비겁: '혼자 버티지 말고 같은 편이 되어 줄 사람을 일부러 곁에 둡니다.',
  식상: '생각을 결과물로 꺼내는 연습을 합니다. 작게라도 정기적으로 밖에 보여 줍니다.',
  재성: '돈 흐름을 감으로 두지 말고 숫자로 적어 둡니다. 한 달에 한 번은 들어오고 나간 돈을 확인합니다.',
  관성: '스스로 마감과 규칙을 정해 두어야 흐트러지지 않습니다.',
  인성: '실전으로 배우는 만큼, 배운 것을 기록으로 남겨 쌓습니다.',
};
const SEASON_RULE = {
  비겁: '지금 시기에는 동업·공동 투자처럼 몫을 나누는 약속을 반드시 문서로 남깁니다.',
  식상: '지금 시기에는 말과 결과물이 곧 실력입니다. 만든 것을 꾸준히 공개합니다.',
  재성: '지금 시기에는 들어오는 만큼 나가기 쉽습니다. 수입의 일정 몫을 먼저 떼어 둡니다.',
  관성: '지금 시기에는 책임과 평가가 커집니다. 맡은 일의 기준과 기한부터 확인합니다.',
  인성: '지금 시기에는 자격·공부·문서가 힘이 됩니다. 증빙이 남는 방식으로 쌓습니다.',
};
function personalPrinciples(r) {
  const out = [];
  try {
    const g = tenGodDistribution(r.chart.pillars, r.chart.dayStem).groups;
    const order = Object.keys(g).sort((a, b) => g[b] - g[a]);
    out.push(STRONG_RULE[order[0]]);
    const empty = order.at(-1);
    if (empty !== order[0]) out.push(EMPTY_RULE[empty]);
  } catch { /* */ }
  try {
    const dae = currentDaeun(computeDaeun(r.chart, r.input.isMale, r.input.jdUT), r.input.elapsedYears ?? r.input.age);
    const rule = dae ? SEASON_RULE[TEN_GOD_GROUP[dae.god]] : null;
    if (rule) out.push(rule);
  } catch { /* */ }
  try {
    const nat = natureOf(palaceStars(r.input, '명궁'), '나');
    if (nat?.risk?.[0]) out.unshift(`${nat.risk[0].replace(/다$/, '다')} — 이 버릇이 나오는 순간을 알아차리는 것이 첫 번째 원칙입니다.`);
  } catch { /* */ }
  return [...new Set(out.filter(Boolean))];
}

/* ── 문서 전체 ──────────────────────────────────────────── */

/* ═══════════════════════════════════════════════════════════
   인생 데이터 분석 리포트 — 문서 맨 위의 네 장
   점술 용어를 일상·커리어 말로 옮겨 [이모지 + 핵심 한 줄 + 요약 + 실행] 모양으로 보여준다.
   여기서도 새 판단을 짓지 않는다. 엔진이 이미 쓴 문장 가운데 그 칸에 맞는 것을 골라
   쉬운 말 거르개(plain)를 거쳐 앞 한두 문장만 싣는다.
   용어 번역: 십 년 흐름 → 라이프 시즌, 충·형·파 → 성장통, 관록궁 → 커리어 무기, 재백궁 → 자산 스타일
   ═══════════════════════════════════════════════════════════ */

const sentencesOf = (text) => plain(text).split(/(?<=[.!?])\s+/).filter(Boolean);
const firstOf = (text, n = 1) => sentencesOf(text).slice(0, n).join(' ');

const bullet = (icon, label, text) => !text ? '' :
  `<li><span class="rp-ic" aria-hidden="true">${icon}</span><div><b>${esc(label)}</b><p>${esc(text)}</p></div></li>`;
const card = (icon, title, body) => !body ? '' :
  `<section class="rp-card"><h3 class="rp-card-h"><span aria-hidden="true">${icon}</span> ${esc(title)}</h3>${body}</section>`;
const bullets = (...items) => { const x = items.join(''); return x ? `<ul class="rp-bul">${x}</ul>` : ''; };

/**
 * 라이프 시즌(십 년 흐름)마다 실제로 어떤 시기인지.
 * 십성 무리의 뜻을 생활 언어로 옮긴 고정표다 — '경쟁과 동료' 같은 이름만으로는
 * 무슨 일이 생기는지 알 수 없다는 피드백을 받아 붙였다.
 */
export const SEASON = {
  비겁: {
    what: '주변에 비슷한 목표를 가진 사람이 많아지는 시기입니다. 동료·친구·경쟁자와 얽히는 일이 늘고, 내 힘으로 버티고 스스로 결정하는 힘이 커집니다.',
    good: '마음 맞는 사람과 힘을 합치면 혼자일 때보다 판이 커집니다.',
    watch: '같은 자리나 같은 돈을 두고 겨루면 사람을 잃기 쉽습니다. 동업·공동 투자는 몫과 역할을 문서로 정해 두세요.',
    act: '함께할 사람을 고르고 역할을 나누세요',
  },
  식상: {
    what: '내 재주와 생각을 밖으로 꺼내는 시기입니다. 만든 것·말한 것·쓴 것이 평가를 받고, 이름이 알려지기 쉽습니다.',
    good: '결과물을 꾸준히 보여줄수록 기회가 따라옵니다.',
    watch: '말이 앞서면 윗사람이나 조직과 부딪칩니다. 옳은 말도 전하는 순서와 자리를 고르세요.',
    act: '만든 것을 밖에 보여주세요',
  },
  재성: {
    what: '돈과 현실 조건이 삶의 중심에 오는 시기입니다. 벌 기회가 늘고, 수입 구조나 거래·계약이 바뀌기 쉽습니다.',
    good: '실제로 손에 남는 돈을 기준으로 움직이면 자산이 쌓입니다.',
    watch: '들어오는 만큼 나가는 돈도 커집니다. 큰 지출·투자는 한 번에 몰지 말고 나눠서 결정하세요.',
    act: '수입 구조를 하나 더 만드세요',
  },
  관성: {
    what: '직함·책임·조직 안의 자리가 주제가 되는 시기입니다. 승진·이동·역할 변경처럼 맡는 일이 바뀌기 쉽습니다.',
    good: '맡은 자리에서 믿음을 쌓으면 그것이 그대로 다음 자리로 이어집니다.',
    watch: '책임이 커지는 만큼 압박도 커집니다. 성과보다 소진으로 무너지지 않게 쉬는 시간을 일정에 넣으세요.',
    act: '맡은 자리에서 책임의 크기를 키우세요',
  },
  인성: {
    what: '배우고 자격을 갖추고 기반을 다지는 시기입니다. 공부·자격·문서·집과 관련된 일이 앞으로 나오고, 도와주는 사람이 붙기 쉽습니다.',
    good: '당장의 성과보다 실력과 자격에 시간을 쓰면 다음 시즌에 크게 돌아옵니다.',
    watch: '준비만 길어지고 실행이 늦어지기 쉽습니다. 배운 것은 기한을 정해 써먹으세요.',
    act: '자격·공부에 시간을 투자하세요',
  },
};

/**
 * 그 해에 겹치는 일(합·충 등)을 생활 언어로 — **어느 영역에서** 무엇이 일어나기 쉬운가 + 어떻게 하면 좋은가.
 * 영역을 빼고 종류만 말하면 같은 종류가 든 해마다 똑같은 문장이 되풀이된다(피드백).
 * 영역은 세운이 부딪친 원국 기둥으로 정한다: 년주=집안·윗사람, 월주=직장·일, 일주=나와 배우자, 시주=자녀·결과물.
 */
const HIT_AREA = { year: '집안·윗사람', month: '직장·일', day: '나 자신과 배우자·가까운 사이', hour: '자녀·아랫사람·내 결과물' };
const HIT_TIP = {
  육합: (a) => `${a} 쪽에서 협업·계약·새 만남을 시작하기 좋습니다. 함께할 사람을 정하기 좋은 해입니다.`,
  반합: (a) => `${a} 쪽에서 도움이나 제안이 들어오기 쉽습니다. 조건을 한 번 더 확인하고 잡으세요.`,
  충: (a) => `${a} 쪽에 자리 변동(이직·이사·역할 변경)이 생기기 쉽습니다. 떠밀려 바뀌기 전에 계획을 세워 두세요.`,
  삼형: (a) => `${a} 쪽에서 같은 문제로 말이 반복해서 오가기 쉽습니다. 중요한 합의는 문서로 남기세요.`,
  상형: (a) => `${a} 쪽에서 같은 문제로 말이 반복해서 오가기 쉽습니다. 중요한 합의는 문서로 남기세요.`,
  자형: (a) => `${a} 일을 혼자 떠안고 지치기 쉽습니다. 나눠 맡기고 도움을 요청하세요.`,
  해: (a) => `${a} 쪽에서 겉은 조용해도 속으로 서운함이 쌓이기 쉽습니다. 불만은 작을 때 말로 풀어 두세요.`,
  파: (a) => `${a} 쪽 계획이나 약속이 틀어지기 쉽습니다. 조건을 한 번 더 확인하세요.`,
};

/** 약한 기운을 생활에서 채우는 법 — 오행표를 행동으로 옮긴 고정표 */
export const ELEM_FILL = {
  목: { name: '나무', means: '시작하고 성장하는 힘', how: '새로운 것을 배우거나 작은 일을 먼저 시작해 보세요. 아침 운동·산책처럼 몸을 깨우는 습관과 장기 계획 세우기가 도움이 됩니다.' },
  화: { name: '불', means: '표현하고 드러내는 힘', how: '생각을 글이나 말로 밖에 꺼내는 연습을 해 보세요. 사람을 만나는 자리, 햇볕 아래 활동, 결과물을 공개하는 일이 도움이 됩니다.' },
  토: { name: '흙', means: '중심을 잡고 버티는 힘', how: '규칙적인 생활 리듬을 만들고, 저축처럼 꾸준히 쌓는 일을 하나 정해 두세요. 한 곳에 오래 머무르며 신뢰를 쌓는 것이 도움이 됩니다.' },
  금: { name: '쇠', means: '결단하고 정리하는 힘', how: '마감과 기준을 먼저 정하고 움직이세요. 주변 정리정돈, 버릴 것 버리기, 할 일 목록 줄이기가 도움이 됩니다.' },
  수: { name: '물', means: '쉬고 생각하고 유연하게 흘려보내는 힘', how: '잠과 휴식을 일정에 먼저 넣고, 혼자 생각하는 시간을 따로 확보하세요. 독서·기록·물가 산책처럼 속도를 늦추는 습관이 도움이 됩니다.' },
};
export const ELEM_KEYS = ['목', '화', '토', '금', '수'];

function lifeSeasons(r) {
  let ds = null, dae = null;
  // 대운 경계는 소수 나이로 떨어진다 — 정수 만 나이로 고르면 지난 시즌이 '지금'으로 잡힌다
  try { ds = computeDaeun(r.chart, r.input.isMale, r.input.jdUT); dae = currentDaeun(ds, r.input.elapsedYears ?? r.input.age); } catch { /* */ }
  let years = [];
  try { years = yearTimeline(r.input, r.chart, r.input.currentYear, r.input.currentYear + 9); } catch { /* */ }
  const ageOf = (year) => year - r.input.year;
  const group = dae ? TEN_GOD_GROUP[dae.god] : null;
  const info = group ? SEASON[group] : null;
  // 시즌의 연도는 실제 경계(출생 순간 + 소수 나이)로 센다. '만 나이 + 9'로 세면 끝 해가 한 해 앞당겨졌다
  const yearAt = (exact) => new Date((r.input.jdUT - 2440587.5 + exact * 365.2425) * 864e5).getUTCFullYear();
  const fromYear = dae ? yearAt(dae.fromExact) : null;
  const toYear = dae ? yearAt(dae.toExact) : null;
  const next = dae && ds?.list ? ds.list.find((x) => x.fromAge > dae.fromAge) : null;
  const nextInfo = next ? SEASON[TEN_GOD_GROUP[next.god]] : null;

  // 한 해씩 — 그 해의 흐름 한두 문장 + 겹치는 일과 대처법
  const yearLine = (y) => {
    // 그 해의 십성 풀이는 두 문장까지 — 첫 문장만 쓰면 '책임이 들어오는 해'처럼 제목만 남는다
    const head = firstOf(y.text, 2);
    const tip = y.hit?.kind && HIT_TIP[y.hit.kind] ? HIT_TIP[y.hit.kind](HIT_AREA[y.hit.at] ?? '주변') : '';
    // 인연(결혼)이 움직이는 해는 말하지 않는다 — 결혼 연도는 사례 검증에서 떨어졌다
    return [head, tip].filter(Boolean).join(' ');
  };
  const good = years.filter((y) => y.hit?.good).slice(0, 3);
  const check = years.filter((y) => y.hit && !y.hit.good).slice(0, 3);
  return {
    season: info
      ? `${dae.fromAge}~${dae.toAge}세(${fromYear}~${toYear}년)는 '${GOD_FIELD[group]}'의 라이프 시즌입니다. ${info.what}`
      : '',
    seasonTips: info ? [['👍', '이 시즌을 잘 쓰는 법', info.good], ['🧭', '이 시즌에 조심할 점', info.watch]] : [],
    next: next && nextInfo ? `${next.fromAge}세부터는 '${GOD_FIELD[TEN_GOD_GROUP[next.god]]}'의 시즌으로 넘어갑니다. ${firstOf(nextInfo.what)}` : '',
    act: info?.act ?? '',
    good: good.map((y) => [`${y.year}년 (${ageOf(y.year)}세)`, yearLine(y)]),
    check: check.map((y) => [`${y.year}년 (${ageOf(y.year)}세)`, yearLine(y)]),
  };
}

/**
 * 실행 3가지 — 한 줄 제목 + 왜 그런지 두세 문장.
 * 세 칸이 같은 문장을 되풀이하지 않게 이미 쓴 문장은 건너뛴다.
 */
/**
 * 나만의 특징 — 열다섯 체계의 풀이 가운데 **사람들 사이에서 드물게 나오는 것**부터.
 * 같은 유형표에서 문장을 꺼내 쓰면 결과지가 서로 비슷해진다(scripts/report-sameness.mjs).
 * 드문 정도는 무작위 2천 명으로 미리 잰 표를 쓴다(semantic/distinct.js).
 */
const DISTINCT_LABEL = {
  사주: '타고난 기질', 자미두수: '타고난 별자리판', 점성술: '태어난 날의 하늘', 베딕: '인도식 별자리',
  주역: '타고난 괘', 육임: '태어난 순간의 판', 홍국기문: '타고난 자리', 태을신수: '큰 주기 속 자리',
  구성학: '타고난 별', 숙요: '달이 머문 자리', 토정비결: '타고난 수', 수비학: '생명의 숫자',
  마하보테: '태어난 요일의 자리', '태국 점성술': '태어난 요일', 타로: '생일 카드',
};
function distinctCard(r) {
  let rows = [];
  try { rows = distinctReadings(r, { max: 6 }); } catch { /* */ }
  const items = rows.map((x) => {
    // 체계의 정의처럼 누구에게나 붙는 문장은 빼고 그 사람 몫의 문장만
    const text = firstOf(plain(ownSentences(x.text).join(' ')), 3);
    if (!text) return '';
    const head = DISTINCT_LABEL[x.system] ?? '타고난 자리';
    // 드문 정도는 계산 사실이다 — 백 명 중 몇 명꼴인지로만 적는다
    const per = Math.max(1, Math.round(x.share * 100));
    return `<article class="rp-signature"><h4 class="rp-h4">${esc(head)} <small>· 100명 중 ${per}명꼴</small></h4><p>${esc(text)}</p></article>`;
  }).filter(Boolean);
  return items.join('');
}


/**
 * 지켜야 할 원칙 — 조심할 점 칸의 다음 문장(드문 순서 5~8번째). 없으면 예전 원칙표로.
 * 고르는 방식은 그대로 둔다 — "의외로 맞는다"는 반응이 있었다. 위 칸에 이미 나온 문장만 뺀다.
 */
function dictPrinciples(r, shownTexts = []) {
  let es = [];
  try { es = dictEntries(r); } catch { /* */ }
  const shown = new Set(shownTexts);
  const more = dictField(es, 'c', 8, 4).map((x) => x.text).filter((t) => !shown.has(t)).slice(0, 4);
  return more.length ? more : personalPrinciples(r);
}

/* ── 문서 맨 위 — "어떤 사람인가"보다 "앞으로 어디로 가고 무엇을 알고 무엇을 조심할까" ──
   사전 문장을 갈래로 나눠 쓴다. 일할 때 칸에는 "어떤 분야에 맞는가"와 "일할 때 어떤가"가 섞여 있고,
   돈 칸에는 "버는 방향"과 "쓰는 습관"과 "하지 말라는 말"이 섞여 있다(피드백: 수익 스타일에 지출 습관이 나옴). */
const FIELD_FIT = /맞습니다|맞는 일|분야|어울립니다|일에서/;
const EARN = /벌|수입|수익|들어오|들어옵|모으|모읍|재산|자산|투자|돈이 됩|돈이 따|부자|불어|늘어/;
const IMPERATIVE = /세요\.?$|마세요|말고|두세요/;
const DRAWN_TO = /끌리|끌립|원합|원하고|만나|맞는 사람|곁에/;
const lineList = (xs) => (xs.length ? `<ul class="rp-ul">${xs.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>` : '');
const h4 = (icon, t) => `<h4 class="rp-h4">${icon} ${esc(t)}</h4>`;

/** 지금 내가 서 있는 10년의 반쪽(앞 다섯 해·뒤 다섯 해)과 바로 다음 반쪽 — 일간 × 10년 운 사전 */
/**
 * 오늘·이달의 흐름 (화면·AI 공용) — 분야마다 점수 구간으로 정해진 한 줄("특별히 좋지도 나쁘지도 않은
 * 날입니다")만 내던 것을 걷고(피드백: 의미가 없다), 그날·그달의 기운이 **이 사람에게 무엇인가**(일간 기준
 * 십신, dict/flow.json)와 그날·그달의 지지가 **내 일지와 맺는 관계**로 쓴다. 같은 날이라도 사람마다 갈린다.
 * @param {'day'|'month'} kind
 * @returns {{god, theme, seat, areas: Array<[area, text]>}|null}
 */
// 운세가 중요한 선택을 대신하지 않게 — "큰 결정은 미루세요" 대신 확인할 것을 말한다(2026-11-28 사용자 요청)
const SEAT_FLOW = {
  충: (u) => `${u} 생활의 중심이 흔들리기 쉬워요. 가까운 사람과 말이 엇갈리거나 계획이 틀어질 수 있으니, 중요한 일정은 한 번 더 확인해 보세요.`,
  합: (u) => `${u} 내 자리와 잘 맞물려요. 만남·협력·부탁이 잘 풀리기 쉬우니 미뤄 둔 연락을 해 보세요.`,
  형: (u) => `${u} 지난 문제가 다시 불거지기 쉬워요. 끝난 이야기를 다시 꺼내기 전에 꼭 필요한지 한 번 생각해 보세요.`,
  원진: (u) => `${u} 까닭 없이 거슬리는 일이 생기기 쉬워요. 말투를 한 번 더 부드럽게 해 보세요.`,
};
export function periodFlow(r, block, kind) {
  const flow = dictLoaded()?.flow;
  if (!block) return null;
  const god = String(block.results?.find((x) => x.id === 'saju')?.headline ?? '').split('·').at(-1).trim();
  const e = flow?.[god];
  const unit = kind === 'day' ? '오늘은' : '이번 달은';
  let seat = '';
  try {
    const b = kind === 'day' ? block.period.gz.day.branch : block.period.gz.month.branch;
    const rels = branchRelations(r.chart.pillars.day.branch, b);
    const k = rels.find((x) => x.kind === '충') ? '충' : rels.find((x) => /형/.test(x.kind)) ? '형'
      : rels.find((x) => /합/.test(x.kind)) ? '합' : rels.find((x) => x.kind === '원진') ? '원진' : null;
    if (k) seat = SEAT_FLOW[k](unit);
  } catch { /* */ }
  const areas = ['총운', '애정운', '금전운', '직장운', '건강운'].map((a) => {
    const s = block.areas?.[a]?.score;
    if (s == null) return null;
    // 총운·애정운은 오늘(day)·이달(month) 문장이 따로 있다 — 하루 안에 알아볼 상황 / 한 달 동안 되풀이될 상황(dict/flow.json)
    const line = typeof e?.[a] === 'object' ? e[a][kind] ?? e[a].month : e?.[a];
    if (!line) return [a, areaText(a, s, kind)];
    // 점수는 같은 결 안에서의 세기로만 덧붙인다 — 분야마다 기준선 대비(areaBand, 고정 구간은 건강이 늘 '약한 편'이었다)
    const band = areaBand(a, s, kind);
    const tail = band === 'high' ? ' 이 분야는 흐름도 좋은 편이에요.' : band === 'low' ? ' 이 분야는 흐름이 약한 편이라, 일정과 조건을 한 번 더 확인해 보세요.' : '';
    return [a, haeyo(`${line}${tail}`)];
  }).filter(Boolean);
  // 십신 이름은 화면에 쓰지 않는다(용어) — 뜻만
  return { god, theme: e?.h ? haeyo(`${unit} ${e.h}`) : '', seat: haeyo(seat), areas };
}

/** 두 사람의 다음 시기가 두 해 안쪽으로 함께 바뀌면, 생활의 틀을 같이 다시 짤 때다 (궁합 리포트·AI 공용) */
export function togetherTurn(snA, snB) {
  // 두 해까지 넓히면 40쌍 중 33쌍, 한 해까지도 24쌍에 붙어 누구에게나 하는 말이 됐다 — 같은 해에 바뀔 때만
  if (!snA?.next || !snB?.next || snA.next.from !== snB.next.from) return '';
  const a = Math.min(snA.next.from, snB.next.from), b = Math.max(snA.next.from, snB.next.from);
  return `${a === b ? a : `${a}~${b}`}년 무렵 두 사람의 흐름이 함께 바뀝니다. 사는 곳·일·돈 계획처럼 생활의 큰 틀을 같이 다시 짜기 좋은 때입니다.`;
}

export function seasonNow(r) {
  try {
    const ds = computeDaeun(r.chart, r.input.isMale, r.input.jdUT);
    const now = Number(r.input.currentYear);
    const yearAt = (exact) => new Date((r.input.jdUT - 2440587.5 + exact * 365.2425) * 864e5).getUTCFullYear();
    const list = (ds?.list ?? []).map((d) => ({ d, from: yearAt(d.fromExact), to: yearAt(d.toExact) - 1 }));
    const i = list.findIndex((x) => x.from <= now && now <= x.to);
    if (i < 0) return null;
    const halves = [];
    for (const x of list.slice(i, i + 2)) {
      const de = daeunEntry(r.chart.dayStem, x.d.stem, x.d.branch);
      halves.push({ from: x.from, to: x.from + 4, age: x.d.fromAge, e: de.front },
        { from: x.from + 5, to: x.to, age: x.d.fromAge + 5, e: de.back });
    }
    const k = halves.findIndex((h) => h.from <= now && now <= h.to);
    if (k < 0 || !halves[k].e) return null;
    return { cur: halves[k], next: halves[k + 1]?.e ? halves[k + 1] : null };
  } catch { return null; }
}

/**
 * 잘 맞는 일 — 여러 체계가 **가장 많이 함께 가리키는 분야 하나**로 모은다.
 * 체계마다 "맞는 분야" 문장을 하나씩 가져오면 실무·디자인·강의처럼 서로 다른 말이 한 칸에
 * 나란히 놓였다(피드백). 각 문장·자미 관록궁·검증된 직업 범주가 분야 갈래에 표를 던지고,
 * 가장 많은 표를 받은 갈래의 문장만 쓴다. 검증된 직업 범주는 두 표.
 */
const CAREER_CATS = [
  ['돈과 숫자를 다루는 일', /금융|재무|회계|숫자|돈과 실무|투자|보험|은행|자산/],
  ['깊이 파는 전문 분야', /연구|전문|분석|조사|법률|정확|기술직|엔지니어/],
  ['말과 가르침으로 하는 일', /강의|교육|가르치|상담|컨설팅|말과|글|출판|언론/],
  ['감각과 표현을 쓰는 일', /디자인|예술|창작|감각|미디어|콘텐츠|무대|방송|홍보/],
  ['사람을 돕고 돌보는 일', /서비스|복지|돌봄|사람을 돕|의료|치유|간호|건강|요식/],
  ['조직을 이끌고 관리하는 일', /관리|운영|조직|행정|공공|총괄|리더|대표|직책|공무/],
  ['새 길을 여는 일', /IT|기획|새로운 방식|개척|창업|사업|무역|해외/],
  ['몸과 현장을 쓰는 일', /체육|운동|제조|건설|현장|생산|농업|운송|군|경찰|몸을 쓰/],
];
const catsOf = (t) => CAREER_CATS.map(([, re], i) => (re.test(t) ? i : -1)).filter((i) => i >= 0);
/**
 * 직업 — AI 대화와 같은 정책(사례집으로 정한 담당 넷: 자미두수·점성술·사주·베딕을 나란히).
 * 예전 결과지는 다른 정책(자미·육임·숙요로 고른 분야)을 써서 "금융·보험이 가능성이 높다"처럼
 * 한 분야를 단정했고, AI 대화와 말이 엇갈렸다(사용자 지적).
 * 네 체계의 답을 역할로 묶어 **둘 이상이 같은 역할이면 그 역할을 단정**하고, 갈리면 갈린다고 말한다.
 */
const CAREER_ROLE = [
  ['조직 안에서 책임과 관리를 맡는 역할', /공직|관리|행정|조직|직책|제도|공공/],
  ['가르치고 판단해 주는 역할', /교육|법률|강의|상담|금융|컨설팅/],
  ['기술과 분석으로 문제를 푸는 역할', /기술|IT|공학|분석|연구|네트워크/],
  ['앞장서 개척하고 겨루는 역할', /개척|경쟁|체육|군경/],
  ['사람을 돌보고 서비스하는 역할', /돌봄|서비스|복지|요식|접객/],
  ['표현하고 만드는 역할', /예술|디자인|글|예능|창작|출판/],
  ['자기 판을 꾸리는 역할', /자기 사업|독립|자기 판/],
];
/**
 * 체계가 낸 직업 말(분야 낱말)을 실제 직업 이름으로 옮긴다.
 * "조직 안에서 책임과 관리를 맡는 역할"처럼 역할로만 말하면 어느 직업에나 맞는 말이 됐다(사용자 지적).
 * 여러 체계가 함께 짚은 직업을 앞에 두고, 같으면 표를 많이 받은 역할에 드는 직업을 앞에 둔다.
 */
const CAREER_JOB = [
  ['공무원', /공직|공공|제도권|행정/],
  ['사무·관리직(총무·경리)', /관리|행정|실무|문서|직책|보좌|조율|조직에서 자리/],
  ['경찰·군인', /군경/],
  ['운동선수·트레이너', /체육/],
  ['교사·강사', /교육|가르치|아동|말과/],
  ['변호사·법무사', /법률/],
  ['금융·보험·회계직', /금융|재무|남의 돈|돈과 기술|돈을 직접/],
  ['상담사', /상담|중재/],
  ['개발자', /IT|네트워크/],
  ['엔지니어·기술자', /기술|공학|제조/],
  ['연구원', /연구|학술|분석|조사/],
  ['기획자', /기획/],
  ['간호사·의료인', /의료/],
  ['사회복지사', /돌봄|돌보/],
  ['서비스·접객직', /서비스|접객|사교/],
  ['요리사·외식업', /요식|먹이|농식품/],
  ['영업·판매직', /영업|상업|유통/],
  ['디자이너', /디자인/],
  ['작가·편집자', /글|출판/],
  ['예술가·방송인', /예술|창작|예능/],
  ['미용사', /미용/],
  ['공인중개사', /부동산/],
  ['건설 현장직', /건설|현장/],
  ['무역·해외 영업', /외국|무역/],
  ['자영업·창업', /사업|독립|판을 갈아/],
];
/** 담당 체계들이 직업에 대해 한 말([{ system, value }]) */
export function careerSaid(r) {
  try {
    const st = r.input.timeKnown ? stackAt(r.input, r.input.currentYear, null) : null;
    return bestRead([...readAll(r.input, r.chart, st), ...auxReads(r.results ?? r.systems ?? [])])?.직업?.said ?? [];
  } catch { return []; /* 읽지 못하면 직업 칸을 비운다 */ }
}
/** 한 체계의 말에서 나온 직업 — 말 안에서 먼저 나온 낱말의 직업이 앞(그 체계가 가장 먼저 꼽은 분야) */
const jobsIn = (value) => CAREER_JOB.map(([name, re]) => ({ name, at: value.search(re) })).filter((j) => j.at >= 0)
  .sort((a, b) => a.at - b.at).map((j) => j.name);
/**
 * 사례로 검증된 직업 범주(verifiedCareer: 자미두수·육임·숙요 합산 상위 3범주)를 실제 직업 이름으로.
 * 2026-10-18 사례집: 이 범주에서 뽑은 직업이 실제 직업과 맞은 사람 5/9(시각 없는 2명 제외, 찍기 기대 약 1.8명).
 * 네 담당 체계(자미·점성·사주·베딕) 말에서 뽑은 직업은 3/11 로 찍기 수준이라, 출생 시각이 없을 때만 쓴다.
 */
const CATEGORY_JOBS = {
  it_software: ['개발자', '데이터 분석가'], engineering: ['엔지니어', '기계·설비 기술자'], research_analysis: ['연구원', '데이터 분석가'],
  planning_management: ['기획자', '사무·관리직'], finance_insurance: ['회계사·경리', '은행원·보험설계사'], sales_commerce: ['영업직', '판매·유통업'],
  education_counsel: ['교사·강사', '상담사'], medical_health: ['간호사·의료인', '물리치료사'], sports: ['헬스트레이너', '운동선수'],
  beauty_design: ['미용사', '디자이너'], arts_content: ['작가·예술가', '콘텐츠 제작자'], food_service: ['요리사·외식업', '서비스·접객직'],
  public_admin: ['공무원', '경찰·소방관'], manufacturing_construction: ['생산·제조직', '건설 기술자'], transport_machine: ['기관사·운전직', '기계 정비사'],
};
/**
 * 리포트에 싣는 직업 수. 예전엔 상위 3범주에서 하나씩 + 1위 범주 하나 더(최대 4개)를 실어
 * "다 된다는 말 같다"는 지적을 받았다(2026-11-03). 같은 사례집 9명(시각 있는 사람)으로 재 보니
 * 실제 직업 범주 적중이 1위만 2/9 · 1~2위 4/9 · 1~3위 5/9 — 1·2위 점수 차는 대개 0.02 안쪽이라
 * 하나만 고를 근거는 약하고, 둘이면 목록은 절반으로 줄고 적중은 한 명만 준다. 그래서 2개.
 */
export const CAREER_JOB_LIMIT = 2;
function verifiedJobs(r) {
  let vc = null;
  try { vc = verifiedCareer(r.input); } catch { /* */ }
  if (!vc?.available) return { jobs: [], vc: null };
  // 상위 범주에서 대표 직업 하나씩, 앞선 범주부터 — 가장 유력한 것이 맨 앞
  const jobs = [];
  for (const x of vc.top) {
    const js = (CATEGORY_JOBS[x.key] ?? [])[0];
    if (js && !jobs.includes(js) && jobs.length < CAREER_JOB_LIMIT) jobs.push(js);
  }
  return { jobs, vc };
}
/**
 * 직업을 권할 때 함께 밝히는 근거 — 어느 체계의 어느 명반 요소에서 나왔는지(진로·이직 해석 규칙 6),
 * 그리고 기질에 맞는 쪽일 뿐 실제 능력·성과가 아니라는 것(규칙 5). 리포트 화면 글이라 궁 이름·한자 대신 쉬운 이름으로.
 */
const PLAIN_ELEMENT = {
  자미두수: '직업을 보는 자리의 별', 육임: '타고난 판의 흐름', 숙요: '타고난 별자리',
  점성술: '사회적 위치를 보는 영역', 사주: '타고난 기운의 배합', 베딕: '직업을 따로 보는 차트',
};
function careerBasis(vc, systems) {
  const parts = systems.map((s) => {
    if (s !== '자미두수') return `${s} ${PLAIN_ELEMENT[s] ?? '배치'}`;
    // 자미두수는 직업을 보는 자리에 든 별 이름까지 — 별 이름은 한글이라 화면에 그대로 써도 된다.
    // 자리가 비어 있으면(공궁) 맞은편 자리의 별을 빌려 읽은 것이다("관록궁 공궁 → 대궁 염정")
    const items = vc?.basis?.find((b) => b.system === s)?.items ?? [];
    const stars = [...new Set(items.map((t) => /관록궁 (?:공궁 → 대궁 )?([가-힣]+)/.exec(t)?.[1]).filter((x) => x && x !== '공궁'))];
    if (!stars.length) return `${s} ${PLAIN_ELEMENT[s]}`;
    return items.some((t) => /공궁/.test(t))
      ? `${s} 직업을 보는 자리(비어 있어 맞은편 별을 빌려 읽음: ${stars.join('·')})`
      : `${s} ${PLAIN_ELEMENT[s]}(${stars.join('·')})`;
  });
  if (!parts.length) return '';
  return `${parts.join(', ')}에서 읽은 직업 성향으로 고른 직업이에요. 명반으로 본 성향에 맞는 쪽이라는 뜻이고, 그 일을 실제로 얼마나 잘 해낼지는 경력과 실력이 정해요.`;
}
export function careerRoles(r) {
  const { jobs: verified, vc } = verifiedJobs(r);
  const said = verified.length ? [] : careerSaid(r);
  // 둘 이상의 체계가 함께 짚은 직업을 먼저, 그다음은 체계마다 앞선 직업을 하나씩 돌아가며 — 낱말이 많은 체계 하나가
  // 칸을 다 채우지 않게 한다(예전엔 베딕 "교육·법률·금융·상담" 넷이 칸을 독차지했다)
  const per = said.map((x) => jobsIn(x.value));
  const count = new Map(); per.forEach((js) => new Set(js).forEach((j) => count.set(j, (count.get(j) ?? 0) + 1)));
  // 시각이 없어 검증된 범주를 못 세울 때도 같은 개수(CAREER_JOB_LIMIT)까지만
  const max = CAREER_JOB_LIMIT;
  const jobs = verified.length ? verified : [...count].filter(([, c]) => c >= 2).sort((a, b) => b[1] - a[1]).map(([j]) => j).slice(0, max);
  for (let k = 0; jobs.length < max && per.some((js) => js.length > k); k++) for (const js of per) if (js[k] && !jobs.includes(js[k]) && jobs.length < max) jobs.push(js[k]);
  // 받침에 따라 "이에요/예요" — 괄호로 끝나면 괄호 앞 글자를 본다
  const last = jobs.length ? jobs[jobs.length - 1].replace(/\([^)]*\)$/, '').slice(-1).charCodeAt(0) - 0xac00 : -1;
  const lead = jobs.length ? `잘 맞는 직업은 ${jobs.join(', ')}${last >= 0 && last % 28 ? '이에요' : '예요'}.` : '';
  // 근거는 실제로 직업을 낸 체계만 — 검증된 세 체계(자미두수·육임·숙요)거나, 시각이 없을 때 직업 이름을 낸 담당 체계
  const from = verified.length ? (vc?.systems ?? []) : said.filter((_, i) => per[i].some((j) => jobs.includes(j))).map((x) => x.system);
  const basis = jobs.length ? careerBasis(vc, [...new Set(from)]) : '';
  return { jobs, lead, basis, source: [...new Set(from)].join('·'), each: [] };
}

export function careerFocus(r) {
  let es = [];
  try { es = dictEntries(r); } catch { /* */ }
  const lines = coreField(es, 'w', 30, 0, (t) => FIELD_FIT.test(t)).map((x) => x.text);
  const work = ziweiPalaceEntry(r, 'career');
  let vc = null;
  try { vc = verifiedCareer(r.input); } catch { /* */ }
  const votes = CAREER_CATS.map(() => 0);
  for (const t of lines) for (const i of catsOf(t)) votes[i] += 1;
  if (work) for (const i of catsOf(`${work.h} ${work.g}`)) votes[i] += 1;
  // 사례로 확인한 직업 범주가 가장 무겁다(세 표) — 이것과 다른 갈래를 내세우면 같은 카드 안에서 말이 엇갈린다
  if (vc?.available) for (const x of vc.top) for (const i of catsOf(x.label)) votes[i] += 3;
  const best = votes.reduce((b, v, i) => (v > votes[b] ? i : b), 0);
  // 여러 분야를 늘어놓으면 "잘 맞는 일이 너무 여러 개"가 된다(피드백) — 고른 갈래에 드는 것만 남긴다
  const verifiedAll = vc?.available ? vc.top.map((x) => x.label) : [];
  if (!votes[best]) return { name: '', verified: verifiedAll.slice(0, 1), lines: lines.slice(0, 1), workFits: !!work };
  const verified = verifiedAll.filter((l) => catsOf(l).includes(best));
  // 문장도 하나만 — 그 갈래에만 드는(다른 갈래와 덜 섞인) 문장을 고른다
  // 그 갈래에만 드는 문장만 — "연구·법률·강의"처럼 두 갈래에 걸친 문장을 섞으면 말이 엇갈려 보였다(피드백)
  const own = lines.filter((t) => catsOf(t).length === 1 && catsOf(t)[0] === best);
  return {
    name: CAREER_CATS[best][0],
    verified,
    lines: own.slice(0, 1),
    // 자미 관록궁 문장이 같은 갈래일 때만 "일을 키우려면"에 싣는다 — 다르면 리포트 안에서 직업 말이 엇갈린다
    // 자미 관록궁 문장도 다른 갈래가 섞여 있으면(서비스·복지·관리·교육…) 싣지 않는다
    workFits: !!work && catsOf(`${work.h} ${work.g}`).length === 1 && catsOf(`${work.h} ${work.g}`)[0] === best,
  };
}

/**
 * 앞으로 마주할 중요한 일 — 시기표 대신 **무슨 일이, 어떤 모양으로, 어떻게 대비할지**를 사건 단위로.
 *   · 앞으로의 10년 운이 타고난 기둥(집안·나와 배우자·자녀와 결과물)과 부딪치거나 맞물리는 것
 *   · 실제 사례로 고른 체계가 짚는 일의 변화·목돈·이사·건강 (나이 무렵으로만 적는다)
 * 결혼·출산 시기는 사례 검증에서 떨어져 쓰지 않는다.
 */
const SEAT_EVENT = {
  day: {
    충: ['생활의 중심이 크게 바뀌는 일', '배우자·연인과의 관계나 매일의 생활 방식이 크게 흔들리기 쉽습니다. 이사·동거·따로 살기·이직처럼 하루의 틀 자체가 바뀌는 모양으로 나타납니다.', '바뀌는 것을 한꺼번에 몰아 결정하지 말고 하나씩 차례로 정리하세요. 가장 가까운 사람과 먼저 계획을 맞춰 두면 흔들림이 작아집니다.'],
    형: ['가까운 사이에서 같은 갈등이 되풀이되는 일', '배우자나 가장 가까운 사람과 같은 문제로 거듭 부딪치기 쉽습니다. 크게 터지기보다 오래 끄는 모양입니다.', '반복되는 다툼 주제를 적어 두고 둘만의 규칙으로 정하세요. 참았다가 한 번에 터뜨리지 마세요.'],
    합: ['새 동반자·협력자가 생기는 일', '삶을 함께할 사람이나 오래 갈 파트너가 생기기 쉽습니다. 연애·결혼뿐 아니라 동업·협업의 형태로도 나타납니다.', '좋은 인연일수록 역할과 약속을 분명히 해 두세요. 들뜬 마음에 큰 결정을 서두르지 마세요.'],
  },
  year: {
    충: ['집안·윗사람 쪽의 큰 변화', '부모님의 건강이나 거처, 집안의 형편, 또는 직장 윗선이 바뀌는 일이 생기기 쉽습니다. 내가 책임을 나눠 져야 하는 자리에 서게 됩니다.', '부모님과 집안 일을 미리 의논해 두고, 혼자 떠안지 말고 형제·가족과 몫을 나누세요.'],
    형: ['집안 문제가 오래 끄는 일', '집안이나 윗사람과 얽힌 일이 크게 터지지 않은 채 오래 신경을 씁니다.', '선을 정해 두고, 감정이 아니라 사실과 문서로 정리하세요.'],
    합: ['윗사람·집안의 도움이 들어오는 일', '부모님이나 윗사람, 오래 알던 사람에게서 도움이나 기회가 들어오기 쉽습니다.', '도움을 받을 때 조건과 기대를 분명히 해 두면 나중에 서운함이 남지 않습니다.'],
  },
  hour: {
    충: ['자녀·아랫사람이나 내 결과물 쪽의 큰 변화', '자녀의 진학·독립, 함께 일하던 사람의 교체, 오래 붙든 일이나 작품의 정리처럼 내가 키워 온 것이 크게 바뀌기 쉽습니다.', '떠나보낼 것은 정리하고 새로 시작할 것을 고르는 계기로 삼으세요. 붙잡을수록 소모가 큽니다.'],
    형: ['아랫사람·결과물 쪽에서 같은 문제가 되풀이되는 일', '자녀나 후배, 내가 맡은 일에서 같은 문제가 거듭 생기기 쉽습니다.', '그때그때 넘기지 말고 원인을 한 번 제대로 짚어 고치세요.'],
    합: ['내가 키운 것이 결실을 맺는 일', '자녀·후배가 자리를 잡거나, 오래 공들인 일이 결과로 돌아오기 쉽습니다.', '결실을 다음 단계로 잇는 계획을 미리 세워 두세요.'],
  },
};
const DOMAIN_EVENT = {
  // 변화 신호는 가능성이다 — 지금 조직 안 이동·다른 곳으로 이직·맡은 일의 변화를 나눠 쓰고, 어느 쪽인지 정하지 않는다(진로·이직 해석 규칙 2·7)
  직업: ['일의 큰 변화', '하던 일의 방향이 바뀔 가능성이 큰 때입니다. 지금 조직 안에서 자리나 부서가 바뀔 수도, 다른 곳으로 옮길 수도, 같은 자리에서 맡는 일이 바뀔 수도 있습니다.', '남는 쪽과 옮기는 쪽을 연봉·조직의 안정성·일이 맞는지·성장할 수 있는지로 함께 견줘 두세요. 지금 눈앞의 좋은 기회를 뒷날의 운 때문에 미룰 필요는 없습니다.'],
  재물: ['목돈이 움직이는 일', '큰돈이 들어오거나, 집·투자·사업처럼 큰돈을 쓰는 결정이 생기기 쉽습니다.', '들어온 돈의 일부는 먼저 떼어 두고, 큰 지출은 한 번에 몰지 말고 나눠 결정하세요.'],
  이사: ['사는 곳을 옮기는 일', '이사·이주처럼 생활의 근거지가 바뀌기 쉽습니다.', '옮길 곳의 일·가족 사정을 함께 따져 미리 후보를 좁혀 두세요.'],
  건강: ['몸을 챙겨야 하는 일', '몸에 신호가 오거나 치료·관리가 필요한 일이 생기기 쉽습니다.', '그 무렵에는 검진을 미루지 말고 일정과 잠을 먼저 챙기세요.'],
};
function lifeEvents(r) {
  return lifeEventItems(r).map((it) =>
    `<article class="rp-event"><h4 class="rp-h4">${esc(it.title)} <small>· ${esc(it.when)}</small></h4>`
    + `<p>${esc(eventWhat(it.title, it.what))}</p><p class="rp-prep"><b>대비</b> — ${esc(it.prep)}</p></article>`).join('');
}

/** 앞으로 마주할 중요한 일의 목록 (리포트·AI 공용) — {y, when, title, what, prep} */
/**
 * 10년 운이 어떤 자리와 맺는 관계(충·형·합)가 그 10년 안에서 **그해의 기운으로 한 번 더** 맺어지는 첫 해.
 * 10년 전체를 "무렵"으로 쓰면 기간이 너무 길다(피드백) — 그 관계가 겹치는 해로 좁힌다. 없으면 null.
 */
function peakYear(from, to, branch, kind) {
  for (let y = from; y <= to; y++) {
    const yb = (((y - 4) % 12) + 12) % 12;
    const rels = branchRelations(yb, branch).filter((x) => !x.minor);
    const k = rels.some((x) => x.kind === '충') ? '충' : rels.some((x) => /형/.test(x.kind)) ? '형'
      : rels.some((x) => /합/.test(x.kind)) ? '합' : null;
    if (k === kind) return y;
  }
  return null;
}

const eventMemo = new WeakMap();
export function lifeEventItems(r) {
  if (eventMemo.has(r)) return eventMemo.get(r).map((x) => ({ ...x }));
  const items = lifeEventItemsRaw(r);
  eventMemo.set(r, items);
  return items.map((x) => ({ ...x }));
}
function lifeEventItemsRaw(r) {
  const items = [];
  const now = Number(r.input.currentYear);
  const ageOf = (y) => y - r.input.year;
  // 사건 사전(dict/event-*.json)이 있으면 그 사람의 10년 운 갈래(십신 무리)·가장 옅은 기운에 맞춘 글을, 없으면 기본 글을
  const pickEvent = (key, fallback) => { const e = eventEntry(key); return e ? [e.t, e.w, e.p] : fallback; };
  let decades = [];
  const yearAt = (exact) => new Date((r.input.jdUT - 2440587.5 + exact * 365.2425) * 864e5).getUTCFullYear();
  try {
    decades = (computeDaeun(r.chart, r.input.isMale, r.input.jdUT)?.list ?? [])
      .map((d) => ({ d, from: yearAt(d.fromExact), to: yearAt(d.toExact) - 1, group: TEN_GOD_GROUP[d.god] }));
  } catch { /* */ }
  const groupAt = (y) => decades.find((x) => x.from <= y && y <= x.to)?.group;
  try {
    const seen = new Set();
    for (const { d, from, to, group } of decades) {
      if (to < now || from > now + 30) continue;
      for (const key of ['day', 'year', 'hour']) {
        const p = r.chart.pillars[key];
        if (!p) continue;
        const rels = branchRelations(p.branch, d.branch).filter((x) => !x.minor);
        const rel = rels.find((x) => x.kind === '충') ?? rels.find((x) => /형/.test(x.kind)) ?? rels.find((x) => /합/.test(x.kind));
        if (!rel) continue;
        const kind = rel.kind === '충' ? '충' : /형/.test(rel.kind) ? '형' : '합';
        if (seen.has(key + kind)) continue;
        seen.add(key + kind);
        // 10년 전체(예: 36~45세) 대신 그 안에서 같은 관계가 한 번 더 맞물리는 해로 좁힌다
        const peak = peakYear(Math.max(from, now), to, p.branch, kind);
        const y = peak ?? Math.max(from, now);
        // 성별로 뜻이 갈리는 사건(식상 — 여자는 자녀, 남자는 재주·결과물)은 그 사람의 성별 글을 먼저.
        // 아이 이야기는 마흔다섯까지만 — 그 뒤에는 함께 일을 벌이는 쪽 글로
        const base = `seat|${key}|${kind}|${group}`;
        const sex = r.input.isMale || ageOf(y) > 45 ? 'male' : 'female';
        const [title, what, prep] = eventEntry(`${base}|${sex}`)
          ? pickEvent(`${base}|${sex}`, null) : pickEvent(base, SEAT_EVENT[key][kind]);
        items.push({ y, when: peak ? `${ageOf(y)}세 무렵` : `${ageOf(y)}~${ageOf(y) + 2}세 무렵`, title, what, prep, src: ['사주'] });
      }
    }
  } catch { /* */ }
  let weakKey = null;
  try {
    const c = elementDistribution(r.chart.pillars).count;
    weakKey = ELEM_KEYS[[0, 1, 2, 3, 4].reduce((x, i) => (c[i] < c[x] ? i : x), 0)];
  } catch { /* */ }
  for (const domain of ['직업', '재물', '이사', '건강']) {
    const w = selectedWindows(r, domain, 20, 1)[0];
    if (!w) continue;
    const y = Number(String(w.peakAt ?? w.from).slice(0, 4));
    if (y < now) continue;
    const key = domain === '건강' ? `health|${weakKey}` : `domain|${domain}|${groupAt(y)}`;
    const [title, what, prep] = pickEvent(key, DOMAIN_EVENT[domain]);
    // 시기는 그 분야의 시기 체계(semantic/timing/policy.js)가 정했다 — 근거 칸에 그 체계를 적는다
    items.push({ y, domain, group: groupAt(y), when: `${ageOf(y)}세 무렵`, title, what, prep,
      src: (reportTimingPolicy(domain)?.systems ?? []).map((id) => SYSTEM_KR[id] ?? id) });
  }
  // 사건마다 그 사람 몫의 말을 붙인다 — 일은 맞는 역할, 돈은 돈을 키우는 방향, 건강은 가장 옅은 기운을 채우는 법
  const roles = careerRoles(r);
  let es = [];
  try { es = dictEntries(r); } catch { /* */ }
  const earn = coreField(es, 'm', 1, 0, (t) => EARN.test(t) && !IMPERATIVE.test(t))[0]?.text;
  const weak = weakKey ? ELEM_FILL[weakKey] : null;
  for (const it of items) {
    if (it.domain === '직업' && roles.jobs.length) {
      it.prep += ` 일을 바꾼다면 ${roles.source ? `${roles.source}로 본 ` : ''}기질에는 ${roles.jobs.slice(0, 2).join('·')} 쪽이 맞습니다.`;
    }
    if (it.domain === '재물' && earn) it.what += ` 이 명반은 ${earn}`;
    if (it.domain === '건강' && weak) it.prep += ` 이 명반에서 가장 옅은 것은 ${weak.name} 기운(${weak.means})이라, ${weak.how}`;
  }
  items.sort((a, b) => a.y - b.y);
  return items.slice(0, 8);
}

/**
 * 두 사람이 앞으로 마주할 중요한 일 (궁합 리포트·AI 공용) — {y, when, title, what, prep}
 *   · 한 사람의 앞으로의 10년 운이 **상대의 배우자 자리(일지)**와 부딪치거나·되풀이되거나·맞물리는 일
 *     (그 10년의 갈래별 사전 pair|충·형·합|십신 무리)
 *   · 한 사람의 일 변화·목돈·이사가 두 사람 생활에 미치는 일 (pairlife|분야|십신 무리)
 *   · 두 사람의 흐름이 함께 바뀌는 때
 * 사전 문장의 {X}는 그 일을 겪는 사람, {Y}는 상대다. 결혼·출산 시기는 쓰지 않는다.
 */
export function pairEventItems(rA, rB, A, B, { withLife = true, married = false } = {}) {
  // married — 이미 결혼한 부부에게 "관계를 공식적으로 묶는 일(결혼·혼인신고)"은 지난 일이라 빼는 사건
  // withLife — 각자의 일·목돈·이사 사건까지. 한 사람당 2초 남짓 걸리는 시기 계산이 들어가므로
  // 첫 화면(연애·결혼·자녀 판정)은 이것 없이 그리고, 사건 장은 뒤이어 채운다(pairEventsHtml)
  const now = Number(rA.input.currentYear);
  const items = [];
  const fill = (e, X, Y) => [e.t, e.w, e.p].map((s) => s.replaceAll('{X}', X).replaceAll('{Y}', Y));
  for (const [rX, rY, X, Y] of [[rA, rB, A, B], [rB, rA, B, A]]) {
    try {
      const yearAt = (exact) => new Date((rX.input.jdUT - 2440587.5 + exact * 365.2425) * 864e5).getUTCFullYear();
      const seat = rY.chart.pillars.day.branch;
      const seen = new Set();
      for (const d of computeDaeun(rX.chart, rX.input.isMale, rX.input.jdUT)?.list ?? []) {
        const from = yearAt(d.fromExact), to = yearAt(d.toExact) - 1;
        if (to < now || from > now + 30) continue;
        const rels = branchRelations(d.branch, seat).filter((x) => !x.minor);
        const rel = rels.find((x) => x.kind === '충') ?? rels.find((x) => /형/.test(x.kind)) ?? rels.find((x) => /합/.test(x.kind));
        if (!rel) continue;
        const kind = rel.kind === '충' ? '충' : /형/.test(rel.kind) ? '형' : '합';
        if (seen.has(kind)) continue;
        seen.add(kind);
        const key = `pair|${kind}|${TEN_GOD_GROUP[d.god]}`;
        if (married && key === 'pair|합|관성') continue;
        // 10년 전체(예: 2033~2042년) 대신 그 안에서 같은 관계가 한 번 더 맞물리는 해로 좁힌다(피드백: 무렵이 너무 길다)
        const peak = peakYear(Math.max(from, now), to, seat, kind);
        const y = peak ?? Math.max(from, now);
        // 성별로 뜻이 갈리는 사건은 그 일을 겪는 사람(X)의 성별 글을 먼저 — "무언가를 낳고 키우는 일"이 모호했다(피드백).
        // 아이 이야기는 마흔다섯까지만 — 그 뒤에는 함께 일을 벌이는 쪽 글로
        const sex = rX.input.isMale || y - rX.input.year > 45 ? 'male' : 'female';
        const e = eventEntry(`${key}|${sex}`) ?? eventEntry(key);
        if (!e) continue;
        const [title, what, prep] = fill(e, X, Y);
        items.push({ y, when: peak ? `${y}년 무렵` : `${y}~${y + 2}년 무렵`, title, what, prep });
      }
    } catch { /* */ }
    for (const it of withLife ? lifeEventItems(rX) : []) {
      if (!['직업', '재물', '이사'].includes(it.domain)) continue;
      const e = eventEntry(`pairlife|${it.domain}|${it.group}`);
      if (!e) continue;
      const [title, what, prep] = fill(e, X, Y);
      items.push({ y: it.y, when: `${it.y}년 무렵`, title, what, prep });
    }
  }
  const snA = seasonNow(rA), snB = seasonNow(rB);
  const together = togetherTurn(snA, snB);
  if (together) {
    const y = Number(together.match(/^(\d{4})/)?.[1]);
    // 두 사람이 각각 어느 쪽으로 넘어가는지 — 이것이 쌍마다 갈린다
    const headOf = (sn) => String(sn.next.e.h).split(/(?<=[.])\s/)[0].replace(/[.]$/, '');
    items.push({ y, when: together.match(/^[\d~]+년/)?.[0] ?? '', title: '두 사람의 흐름이 함께 바뀌는 때',
      what: `${A}님은 '${headOf(snA)}'로, ${B}님은 '${headOf(snB)}'로 비슷한 무렵에 넘어갑니다. 둘 다 생활의 틀이 바뀌는 때라 같이 움직이기 좋은 만큼 서로의 변화에 흔들리기도 쉽습니다.`,
      prep: '사는 곳·일·돈 계획처럼 큰 틀을 이때 함께 다시 짜고, 각자 바라는 다음 10년을 미리 이야기해 두세요.' });
  }
  items.sort((a, b) => a.y - b.y);
  return items.slice(0, 8);
}

/* ── 책 추천 ─────────────────────────────────────────────────
   그 사람에게 지금 필요한 주제 셋을 리포트 계산에서 고르고(이유와 함께), 책은 책도장 서버가
   책 소개글로 붙여 둔 주제 태그로 찾는다(GET /api/books/recommend — chaekdojang-api BookTheme).
   카드는 자리만 그려 두고 화면이 뜬 뒤 ui.js(fillBooks)가 채운다. 서버가 답하지 않으면 카드를 숨긴다. */
const SEASON_BOOK = {
  비겁: ['INDEPENDENCE', '내 힘으로 서려는 시기라'],
  식상: ['EXPRESSION', '재주와 생각을 밖으로 꺼내는 시기라'],
  재성: ['MONEY', '돈과 현실 조건이 삶의 중심에 오는 시기라'],
  관성: ['LEADERSHIP', '책임과 자리가 커지는 시기라'],
  인성: ['STUDY', '배우고 기반을 다지는 시기라'],
};
const WEAK_BOOK = {
  목: ['CHALLENGE', '시작하고 성장하는 힘이 가장 옅어'],
  화: ['EXPRESSION', '나를 드러내고 표현하는 힘이 가장 옅어'],
  토: ['HABIT', '중심을 잡고 꾸준히 버티는 힘이 가장 옅어'],
  금: ['DECISION', '결단하고 정리하는 힘이 가장 옅어'],
  수: ['REST', '쉬고 회복하는 힘이 가장 옅어'],
};
const CAUTION_BOOK = [
  [/말|표현|오해|태도|고집|상대|관계/, 'RELATION'],
  [/걱정|불안|생각이 꼬리|잠을/, 'MIND'],
  [/지치|과로|건강|몸|검진/, 'HEALTH'],
  [/미루|실행이 늦|준비만/, 'HABIT'],
  [/돈|지출|결제/, 'MONEY'],
  [/혼자|떠안/, 'REST'],
];
const BOOK_LABEL = {
  DECISION: '결단·정리', REST: '쉼·회복', RELATION: '관계·대화', MONEY: '돈 관리', LEADERSHIP: '리더십·책임',
  CHALLENGE: '시작·도전', EXPRESSION: '표현·창작', STUDY: '공부·성장', INDEPENDENCE: '나답게 살기',
  LOVE: '연애·결혼', PARENTING: '육아·가족', HEALTH: '몸·건강', MIND: '마음·감정', CAREER: '일·커리어',
  HABIT: '습관·집중', WISDOM: '삶의 지혜', COMFORT: '위로·공감',
};

/** 한 사람에게 지금 필요한 책 주제 셋 — [{theme, reason}] */
/** 이번 달의 결(일간 기준 십신) → 이달에 읽으면 좋은 주제 */
const MONTH_BOOK = {
  비견: ['INDEPENDENCE', '내 고집이 세지고 홀로 서려는 달이라'],
  겁재: ['RELATION', '경쟁이 붙고 사람과 부딪히기 쉬운 달이라'],
  식신: ['EXPRESSION', '재주를 쓰고 즐기는 달이라'],
  상관: ['RELATION', '말이 날카로워지기 쉬운 달이라'],
  편재: ['CHALLENGE', '기회와 사람이 넓게 들어오는 달이라'],
  정재: ['MONEY', '차근차근 챙기면 그만큼 남는 달이라'],
  편관: ['REST', '압박과 긴장이 커지는 달이라'],
  정관: ['LEADERSHIP', '책임과 평가가 앞에 서는 달이라'],
  편인: ['MIND', '생각이 깊어지고 혼자 있고 싶어지는 달이라'],
  정인: ['STUDY', '배우고 정비하기 좋은 달이라'],
};

/**
 * 한 사람에게 지금 필요한 책 주제 셋 — [{theme, reason}]. 시기마다 바뀐다(피드백: 사람이 같아도 시기마다 달라야).
 *   1. 지금의 10년(대운) — 몇 년 단위로 바뀐다
 *   2. 이번 달의 결(월운) — 달마다 바뀐다
 *   3. 나에게 늘 필요한 것 — 가장 옅은 기운과 조심할 버릇을 달마다 번갈아
 * 책 자체도 달마다 다른 책이 나오도록 seed 에 이번 달을 섞는다(bookSeed).
 * @param {object} [f] readForecast 결과 — 없으면 이번 달 주제를 빼고 나머지로 채운다
 */
export function bookNeeds(r, d = futureDigest(r), f = null) {
  const out = [];
  const add = (theme, reason) => { if (theme && !out.some((x) => x.theme === theme)) out.push({ theme, reason }); };
  try {
    const dae = currentDaeun(computeDaeun(r.chart, r.input.isMale, r.input.jdUT), r.input.elapsedYears ?? r.input.age);
    const s = dae ? SEASON_BOOK[TEN_GOD_GROUP[dae.god]] : null;
    if (s) add(s[0], `지금은 ${s[1]} ${j(BOOK_LABEL[s[0]], '을')} 다룬 책이 힘이 됩니다.`);
  } catch { /* */ }
  try {
    const god = f?.month ? periodFlow(r, f.month, 'month')?.god : null;
    const m = god ? MONTH_BOOK[god] : null;
    if (m) add(m[0], `이번 달은 ${m[1]} 이달에 읽기 좋은 ${BOOK_LABEL[m[0]]} 책입니다.`);
  } catch { /* */ }
  const weak = () => {
    try {
      const c = elementDistribution(r.chart.pillars).count;
      const w = WEAK_BOOK[ELEM_KEYS[[0, 1, 2, 3, 4].reduce((x, i) => (c[i] < c[x] ? i : x), 0)]];
      if (w) add(w[0], `${w[1]}, 이 힘을 길러 주는 ${BOOK_LABEL[w[0]]} 책을 권합니다.`);
    } catch { /* */ }
  };
  const habit = () => {
    for (const t of d?.caution?.careful ?? []) {
      const hit = CAUTION_BOOK.find(([re, theme]) => re.test(t) && !out.some((x) => x.theme === theme));
      if (hit) { add(hit[1], `'${t.split(/(?<=[.])\s/)[0].replace(/[.]$/, '')}' — 이 버릇을 다루는 데 도움이 되는 책입니다.`); break; }
    }
  };
  // 늘 필요한 것은 달마다 번갈아 — 홀수 달은 옅은 기운, 짝수 달은 조심할 버릇(못 채우면 다른 쪽)
  if ((f?.today?.m ?? 1) % 2) { weak(); habit(); } else { habit(); weak(); }
  add('CAREER', '잘 맞는 일 쪽으로 나아갈 때 길잡이가 되는 책입니다.');
  return out.slice(0, 3);
}

/** 두 사람에게 필요한 책 주제 — 연애·결혼은 늘, 부딪치는 점·돈·아이가 있으면 그것을 */
function pairBookNeeds({ married, clash, money, rec }) {
  const out = [{ theme: 'LOVE', reason: married ? '부부로 오래 가는 법을 함께 이야기해 볼 수 있는 책입니다.' : '두 사람의 관계를 함께 들여다볼 수 있는 책입니다.' }];
  if (clash.length) out.push({ theme: 'RELATION', reason: '두 사람의 결이 엇갈리는 지점이 있어, 말하고 듣는 법을 다룬 책이 도움이 됩니다.' });
  if (money.clash.length) out.push({ theme: 'MONEY', reason: '돈 앞에서 두 사람의 생각이 갈려, 함께 읽고 기준을 맞추기 좋은 책입니다.' });
  if ((rec?.score ?? 0) >= 1 || married) out.push({ theme: 'PARENTING', reason: '아이와 가족에 대해 두 사람이 같은 그림을 그려 보는 데 도움이 되는 책입니다.' });
  if (out.length < 3) out.push({ theme: 'WISDOM', reason: '함께 읽고 서로의 생각을 나눠 보기 좋은 책입니다.' });
  return out.slice(0, 3);
}

/** 사람마다 다른 책을 고르게 하는 값 — 출생 순간(분 단위)에서 만든다 */
const bookSeed = (r) => Math.abs(Math.round((r?.input?.jdUT ?? 0) * 1440)) % 100003;
/** 이번 달 번호 — seed 에 더해 같은 사람이라도 달이 바뀌면 다른 책이 나오게(같은 달 안에서는 같은 책) */
const monthIndex = (now = new Date()) => now.getFullYear() * 12 + now.getMonth();

/** 책 카드의 자리 — 주제와 이유만 담아 두고 책은 화면이 뜬 뒤 채운다 */
function bookCard(icon, title, needs, seed = 0) {
  if (!needs?.length) return '';
  // seed — 같은 주제라도 사람마다 다른 책이 나오게(같은 사람은 늘 같은 책). 출생 순간(율리우스일)에서 만든다
  return `<section class="rp-card rp-books-card" hidden data-book-seed="${Number(seed) || 0}" data-book-needs="${esc(JSON.stringify(needs))}">`
    + `<h3 class="rp-card-h"><span aria-hidden="true">${icon}</span> ${esc(title)}</h3><div class="rp-books"></div></section>`;
}

/**
 * 리포트 맨 위 네 카드의 내용 — 지금 시기 · 앞으로 가야 할 방향 · 알아 두면 좋은 나 · 조심해야 할 것.
 * AI 상담 문맥(aiContext.js)도 이 함수를 그대로 써서, 리포트와 AI가 같은 말을 같은 순서로 한다.
 */
const digestMemo = new WeakMap();
/** 같은 사람의 계산은 한 번만 — 핵심 요약과 상세 리포트가 함께 쓴다 */
export function futureDigest(r) {
  if (!digestMemo.has(r)) digestMemo.set(r, futureDigestRaw(r));
  return digestMemo.get(r);
}
function futureDigestRaw(r) {
  let es = [];
  try { es = dictEntries(r); } catch { /* */ }
  const pick = (f, n, keep, skip = 0) => coreField(es, f, n, skip, keep).map((x) => x.text);
  const careful = pick('c', 3);
  const roles = careerRoles(r);
  // 문장 → 그 문장을 낸 체계(사전 이름표). 화면 카드의 근거 칸이 "이 문장을 누가 말했나"를 보여 주는 데 쓴다 —
  // 예전 근거 칸은 사주 글자만 보여, 자미두수·숙요가 낸 문장에도 사주가 근거처럼 붙었다(2026-11-28 사용자 지적)
  const src = new Map();
  for (const e of es) for (const f of ['p', 'w', 'm', 'r', 'c']) {
    const t = e.entry?.[f];
    if (t) (src.get(t) ?? src.set(t, new Set()).get(t)).add(e.label);
  }
  return {
    hasDict: es.length > 0,
    src,
    careerSource: roles.source,
    season: seasonNow(r),
    direction: {
      // 직업 분야와 맞는 일을 한 칸으로 — 두 칸으로 나눠 두니 서로 다른 말을 했다
      career: '',
      // "여러 점술이 함께 가리키는 쪽은 …" 머리말은 뺐다(사용자 요청) — 분야와 문장만
      // 직업은 체계들이 짚은 분야를 실제 직업 이름으로 옮겨 싣는다(careerRoles)
      fields: [roles.lead, roles.basis].filter(Boolean),
      earn: pick('m', 2, (t) => EARN.test(t) && !IMPERATIVE.test(t)),
      // 한 문장만 — 두 문장이면 "안정된 관계를 원합니다"처럼 같은 말이 되풀이되었다
      drawn: pick('r', 1, (t) => DRAWN_TO.test(t)),
    },
    know: {
      p: strongField(es, 'p', 3),
      work: strongField(es, 'w', 3, (t) => !FIELD_FIT.test(t)),
      spend: strongField(es, 'm', 2, (t) => !EARN.test(t) && !IMPERATIVE.test(t)),
      rel: strongField(es, 'r', 2, (t) => !DRAWN_TO.test(t)),
    },
    caution: {
      careful: [...careful, ...pick('m', 1, (t) => IMPERATIVE.test(t))],
      principles: dictPrinciples(r, careful),
    },
  };
}

/**
 * 올해 운세 자세히 — '인생의 큰 흐름'·'지금 바로 해 볼 것' 대신(사용자 요청).
 * 판 위에서 사람마다 갈리는 것만 싣는다. 태어난 해로만 정해져 또래가 같은 글을 받는
 * 토정비결·태을신수는 넣지 않는다. 달마다의 사건·몸 상태는 예고하지 않는다(AI 대화와 같은 원칙).
 */
// "'부모·윗사람' 쪽이 돈과 기회가 붙는 편"으로는 무슨 일인지 알 수 없었다(사용자 지적) —
// 자리마다 실제로 어떤 일이 그 자리에 드는지 적고, 표시마다 무엇이 생기고 어떻게 하면 되는지까지 쓴다
const PALACE_SCENE = {
  명궁: '나 자신의 결정과 새 출발', 형제궁: '형제·동료·동업자와의 일', 부처궁: '연애·배우자·동업 관계',
  자녀궁: '자녀·후배, 내가 만든 결과물(작품·프로젝트)', 재백궁: '수입·지출·돈 관리', 질액궁: '건강과 몸 관리',
  천이궁: '출장·이동·바깥 활동과 대외 관계', 노복궁: '친구·거래처·아랫사람', 관록궁: '직장 일·맡은 역할·평판',
  전택궁: '집·부동산·가족이 함께 사는 공간', 복덕궁: '취미·휴식·마음의 여유', 부모궁: '부모님·윗사람·상사, 문서와 계약',
};
const SIHWA_SAY = {
  화록: (x) => `${x} 쪽에서 기회와 이득이 생기기 쉬워요. 들어오는 제안이나 도움을 그냥 넘기지 말고 살펴보세요.`,
  화권: (x) => `${x} 쪽에서 내가 결정하고 맡는 몫이 커져요. 책임도 함께 늘어나니 어디까지 맡을지 분명히 해 두세요.`,
  화과: (x) => `${x} 쪽에서 평가·칭찬을 받거나 이름이 나기 쉬워요. 해 온 것을 드러내 보이기 좋은 해예요.`,
  화기: (x) => `${x} 쪽 일이 뜻대로 안 풀리거나 마음이 쓰이기 쉬워요. 이쪽 결정은 서두르지 말고 한 번 더 확인하세요.`,
};
// 건강 자리는 "이름이 난다·이득이 생긴다"가 어색하다 — 몸 관리 쪽 말로. 병이나 증상은 말하지 않는다
const SIHWA_BODY = {
  화록: '몸을 챙기는 데 쓰는 시간과 돈이 아깝지 않은 해예요. 미뤄 둔 관리를 시작하기 좋아요.',
  화권: '생활 리듬을 내가 정해 지키기 좋은 해예요. 운동·수면 같은 습관을 새로 잡아 보세요.',
  화과: '꾸준히 해 온 몸 관리의 보람이 드러나기 쉬운 해예요.',
  화기: '무리하면 몸이 먼저 신호를 보내기 쉬운 해예요. 일정에 여유를 두세요.',
};
const SIHWA_HEAD = { 화록: '기회가 붙는 곳', 화권: '내 몫이 커지는 곳', 화과: '인정받는 곳', 화기: '조심할 곳' };
const PILLAR_SCENE = {
  year: ['태어난 해', '부모님·집안 어른·회사 윗선'], month: ['태어난 달', '직장·일터의 동료와 형제'],
  day: ['태어난 날', '나 자신과 배우자·가까운 관계'], hour: ['태어난 시', '자녀·후배·내가 만든 결과물'],
};
const DASHA_THEME = {
  태양: '지위·명예·윗사람과의 관계', 달: '감정·가족·생활의 안정', 화성: '추진력·경쟁·몸을 쓰는 일',
  수성: '배움·거래·말과 글', 목성: '확장·배움·도와주는 사람', 금성: '관계·즐거움·재물',
  토성: '책임·인내·오래 걸리는 일의 정리', 라후: '욕망과 낯선 변화', 케투: '내려놓음과 정리',
};
const TARA_PLAIN = {
  '파라마 미트라': '도움이 붙는 때', 잔마: '몸과 마음을 살필 때', 삼파트: '얻는 것이 생기는 때', 비파트: '막힘과 손실을 조심할 때',
  크셰마: '무탈하게 지나는 때', 프라티아리: '부딪침을 조심할 때', 사다카: '애쓴 것이 이뤄지는 때', 바다: '무리하면 다치는 때', 미트라: '사람 덕을 보는 때',
};
/**
 * 올해 카드의 체계별 한 줄. 결과지는 용어가 든 문장을 걸러 내서 자미두수·베딕 줄이 통째로
 * 사라지거나 "그 별의 성질"처럼 비어 있었다(사용자 지적) — 이 둘은 머리글의 계산값으로 쉬운 문장을 새로 짓는다.
 */
function yearLineOf(x) {
  if (x.name === '자미두수') {
    const m = /^(\S+궁)에 얹힘 · (.+)$/.exec(x.headline ?? '');
    if (!m) return x.text;
    const where = PALACE_SCENE[m[1]] ? `${PALACE_SCENE[m[1]]} 쪽` : '';
    const main = m[2].split('·').filter((st) => STAR_NATURE[st]);
    if (!main.length) return `올해의 기운이 ${where}에 떨어집니다. 그 자리가 비어 있어 큰 사건 없이 지나가기 쉬운 해예요.`;
    const n = STAR_NATURE[main[0]];
    return `올해의 기운이 ${where}에 떨어집니다. 그 자리에 든 별은 ${n.nature.replace(/결$/, '성질')}이라, 올해는 ${n.toward} 일이 앞으로 나오기 쉬워요. 다만 ${n.risk}는 점을 조심하세요.`;
  }
  if (x.name === '베딕') {
    const m = /^(\S+) 다샤 · 타라 (.+)$/.exec(x.headline ?? '');
    if (!m) return x.text;
    const theme = DASHA_THEME[m[1]];
    return `인도식으로 보면 지금은 ${theme ? `${j(theme, '이')} 앞으로 나오는` : '한'} 큰 운 안에 있어요.` +
      (TARA_PLAIN[m[2]] ? ` 요즘 달의 흐름은 '${TARA_PLAIN[m[2]]}'에 해당합니다.` : '');
  }
  if (x.name === '점성술' && !/[一-鿿°]|하우스/.test(x.headline ?? '')) return `${x.headline} — ${x.text}`;
  return x.text;
}

/** 결과지의 올해 칸(분야별로 한눈에 · 체계마다 본 올해 · 내 명반 위에서 올해 움직이는 자리) — 테스트가 부르려고 내보낸다 */
export function yearDetail(r, f) {
  const yr = f?.year?.period?.sajuYear ?? r.input.currentYear;
  const out = [];

  // 1. 영역 한눈에
  const areas = ['총운', '직장운', '금전운', '애정운', '학업운', '건강운']
    .map((a) => {
      const sc = f?.year?.areas?.[a]?.score;
      return sc == null ? null : [a === '총운' ? '전체' : a.replace('운', ''), areaText(a, sc, 'year')];
    }).filter(Boolean);
  if (areas.length) out.push(sub('', '분야별로 한눈에', timeline(areas)));

  // 2. 체계마다 올해를 어떻게 보는가 — 사람마다 갈리는 체계만
  const PER_PERSON = ['사주', '자미두수', '점성술', '베딕', '구성학', '수비학', '숙요'];
  const rows = (f?.year?.results ?? [])
    .filter((x) => PER_PERSON.includes(x.name) && x.text)
    .sort((a, b) => PER_PERSON.indexOf(a.name) - PER_PERSON.indexOf(b.name))
    // 머리글(간지·별 이름)은 결과지 원칙대로 싣지 않는다. 점성술만은 어떤 행성인지가 곧 내용이라 붙인다
    .map((x) => [x.name === '수비학' ? '수비학(숫자)' : x.name, yearLineOf(x)]);
  if (rows.length) out.push(sub('', '체계마다 본 올해', timeline(rows)));

  // 3. 내 판 위에서 올해 움직이는 자리 — 유년명궁·유년사화(원국 궁을 밝힌다)·세운 지지와 원국 기둥
  const placed = [];
  try {
    if (r.input.timeKnown) {
      const b = buildBoard(r.input);
      const map = palaceMap(b.myeong);
      const yb = ((Number(yr) - 4) % 12 + 12) % 12;
      const center = map[yb];
      if (PALACE_SCENE[center]) placed.push(['올해의 중심', `올해는 ${PALACE_SCENE[center]} 쪽 일이 한 해의 중심이 돼요. 이쪽에서 생기는 일이 올해 전체 흐름을 이끌기 쉬우니, 계획을 세울 때 이쪽부터 챙기세요.`]);
      const stem = ((Number(yr) - 4) % 10 + 10) % 10;
      for (const x of sihwaOn(b.board, stem)) {
        const pal = x.branch != null ? map[x.branch] : null;
        if (pal && PALACE_SCENE[pal] && SIHWA_SAY[x.kind]) placed.push([SIHWA_HEAD[x.kind], pal === '질액궁' ? SIHWA_BODY[x.kind] : SIHWA_SAY[x.kind](PALACE_SCENE[pal])]);
      }
    }
    const yb = ((Number(yr) - 4) % 12 + 12) % 12;
    const pillarHits = {};
    for (const key of ['day', 'month', 'year', 'hour']) {
      const pz = r.chart.pillars[key];
      if (!pz) continue;
      // 원진 같은 보조 관계는 넣지 않는다. 반합(삼합 셋 가운데 둘)도 — 기둥 넷 가운데 하나와만 맺혀도 되니 무작위 명반
      // 300개의 65~73%에게 '붙는 인연'이 나갔다(충 29~32%). 육합만 세면 27~33%로 충과 같은 무게가 된다(2026-11-28)
      const rel = branchRelations(pz.branch, yb).find((x) => !x.minor && x.kind !== '반합');
      if (!rel) continue;
      const kind = rel.kind === '충' ? '충' : /합/.test(rel.kind) ? '합' : /형/.test(rel.kind) ? '형' : null;
      if (kind) (pillarHits[kind] ??= []).push(PILLAR_SCENE[key][1]);
    }
    // 같은 종류는 한 줄로 — "붙는 인연"이 세 줄 나란히 나왔다
    const PILLAR_SAY = {
      충: ['크게 움직이는 곳', (x) => `${x} 쪽에 자리 이동·변화·의견 충돌이 생기기 쉬워요. 큰 결정은 충분히 따져 보고 내리세요.`],
      합: ['붙는 인연', (x) => `${x} 쪽에서 새 인연·협력·도움이 붙기 쉬워요. 소개나 제안이 오면 만나 보세요.`],
      형: ['되풀이되는 일', (x) => `${x} 쪽에서 같은 문제나 마찰이 되풀이되기 쉬워요. 반복되는 일은 규칙으로 정해 두세요.`],
    };
    for (const k of ['충', '합', '형']) {
      if (pillarHits[k]) placed.push([PILLAR_SAY[k][0], PILLAR_SAY[k][1](pillarHits[k].join(', '))]);
    }
  } catch { /* 판을 못 세우면 이 칸만 비운다 */ }
  if (placed.length) out.push(sub('', '내 명반 위에서 올해 움직이는 자리', timeline(placed)));

  return out.join('');
}

function lifeReport(form, r, f, memo = null) {
  const s = lifeSeasons(r);
  // 맨 위 핵심 요약·발견(highlights.js)이 이미 낸 문장은 아래 칸에서 다시 내지 않는다
  const fresh = (xs) => (memo ? xs.filter((t) => !memo.has(t) && memo.add(t)) : xs);
  // '명반을 가르는 핵심 구조' 카드는 뺐다 — 구조마다 정해진 문단 하나를 통째로 붙여, 같은 구조를 가진
  // 사람은 글자 하나 다르지 않은 글을 받았다(예: '어린 시절 집안 환경의 변화')
  const d = futureDigest(r);
  const sn = d.season;

  // 1. 지금 나는 어떤 시기에 있나
  const now = sn
    ? bullets(
      bullet('📍', `지금 (${sn.cur.from}~${sn.cur.to}년)`, sn.cur.e.h),
      bullet('👍', '지금 힘을 쓸 곳', sn.cur.e.g),
      sn.next ? bullet('⏭️', `${sn.next.from}년(${sn.next.age}세)부터`, sn.next.e.h) : '',
    )
    : bullets(bullet('📍', '지금', s.season), bullet('⏭️', '다음 시기', s.next));

  // 2. 앞으로 가야 할 방향
  const direction = bullets(
    bullet('💼', '가능성이 높은 직업 분야', d.direction.career),
    bullet('🛠️', '잘 맞는 일', d.direction.fields.join(' ')),
    bullet('💰', '돈을 키우는 방향', d.direction.earn.join(' ')),
    bullet('💞', '곁에 두면 좋은 사람', d.direction.drawn.join(' ')),
  );

  // 3. 알아 두면 좋은 나 — 결정할 때 기억할 내 모습
  const know = [
    ['🙂', '나의 성격', d.know.p],
    ['💼', '일할 때의 나', d.know.work],
    ['💳', '돈을 쓰는 습관', d.know.spend],
    ['💬', '관계 속의 나', d.know.rel],
  ].map(([icon, t, xs]) => [icon, t, fresh(xs)])
    .map(([icon, t, xs]) => (xs.length ? h4(icon, t) + lineList(xs) : '')).join('');

  // 4. 조심해야 할 것 — 지금 시기 · 늘 조심할 것 · 지켜야 할 원칙
  const nowC = sn?.cur?.e?.c ? fresh([sn.cur.e.c]) : [];
  const careful = fresh(d.caution.careful);
  const principles = fresh(d.caution.principles);
  const caution = (nowC.length ? h4('⏳', '지금 시기에') + lineList(nowC) : '')
    + (careful.length ? h4('🚧', '늘 조심할 것') + lineList(careful) : '')
    + (principles.length ? h4('📏', '지켜야 할 원칙') + lineList(principles) : '');

  // 맨 위 '현재 흐름'이 지금 시기를 이미 보여 주면 이 카드는 뺀다
  return (memo ? '' : card('🧭', '지금 나는 어떤 시기에 있나', now))
    + card('🚀', '앞으로 가야 할 방향', direction)
    + card('💡', '알아 두면 좋은 나', know || distinctCard(r))
    + card('⚠️', '조심해야 할 것', caution)
    + card('🗓️', `${f?.year?.period?.sajuYear ?? r.input.currentYear}년 운세 자세히`, yearDetail(r, f));
}

/** 책 추천 카드 — 결과 화면에서 오늘의 운세 바로 아래에 따로 놓는다(사용자 요청) */
export function renderBookCard(r, f) {
  return bookCard('📚', '내 명반에 어울리는 책', bookNeeds(r, futureDigest(r), f), bookSeed(r) + monthIndex());
}

export function renderReport(form, r, f, v, { memo = null } = {}) {
  const today = `${f.today.y}.${String(f.today.m).padStart(2, '0')}.${String(f.today.d).padStart(2, '0')}`;
  const name = v.who?.name ?? form.name ?? '';
  // 예전 문서에서 뺀 것: '프로젝트·사업·수익화'(모든 사람에게 같은 면책 문구), '전반 신수'(올해 장과 같은 표),
  // '질문별 답변 색인'(요약과 같은 내용). 계산이나 문장을 바꾼 것이 아니라 겹친 자리를 걷어낸 것이다.
  const chapters = [
    // '방향과 이동'은 뺐다 — 태어난 해 하나로 정해져 같은 해에 난 사람은 모두 같은 방향을 받았다
    sec(1, '일과 돈', careerLife(v, r), '앞으로 키워 갈 일과 돈'),
    sec(2, '사랑과 가족', relations(v, r), '배우자·자녀·형제'),
    sec(3, '건강', healthChapter(r), '타고난 몸의 결과 챙길 것'),
    // '올해'와 '일이 풀리고 막히는 흐름' 장은 뺐다(사용자 요청) — 앞으로의 방향은 위 카드와 시기 장이 맡는다
    // '시기 한눈에 보기'는 뺐다(사용자 요청) — 언제보다 무슨 일이 어떤 모양으로 오는지를 쓴다
    sec(4, '앞으로 마주할 중요한 일', lifeEvents(r), '무슨 일이, 어떤 모양으로 오고, 어떻게 대비할지'),
  ].filter(Boolean).join('');

  return `
    <section class="rp" aria-labelledby="rp-title">
      <header class="rp-cover">
        <p class="rp-kicker">인생 데이터 분석 · ${esc(today)}</p>
        <h2 class="rp-title" id="rp-title"><span aria-hidden="true">🔮</span> ${esc(name ? `${name}님의` : '나의')} 인생 데이터 분석 리포트</h2>
        <p class="rp-lead">열다섯 가지 동양·서양 점술이 함께 가리키는 것을 나만을 위한 결과지로 정리했습니다.</p>
      </header>
      ${lifeReport(form, r, f, memo)}
      <h3 class="rp-more">더 자세히 보기</h3>
      <div class="rp-chs">${chapters}</div>
      <p class="rp-note">여러 점술의 해석을 모은 기록이며 과학적으로 검증된 예측이 아닙니다.
        이직·투자·건강·관계 결정에서는 현실 조건과 객관적 자료를 우선해 주세요.</p>
    </section>`;
}

/* ═══════════════════════════════════════════════════════════
   궁합 — 통합 관계 해석 보고서
   개인 문서와 같은 원칙이다. 여기서 문장을 짓지 않고, 각 체계가 두 사람을
   맞대 보고 이미 써 둔 말을 절마다 골라 놓는다.
   ═══════════════════════════════════════════════════════════ */

/**
 * 궁합의 내용 (리포트·AI 공용) — 연애할 때 / 결혼하면 / 배려할 점 / 고쳐야 할 점 / 연애 궁합인지 결혼 궁합인지 / 자녀.
 * 개인 운세에 있어야 할 것(각자의 지금 시기, 지금 힘을 쓸 곳, 기운 비교표)은 궁합에서 뺐다(피드백).
 * 재료는 두 사람의 명반을 맞대야만 정해지는 것 — 일간의 기운 짝·일간 합·배우자 자리끼리의 관계·
 * 두 사람 문장의 같은 결과 반대 결·관계 축 점수·두 사람이 마주할 사건 — 과 각자의 사전(자미 부처궁·자녀궁).
 * 자녀를 낳는지·몇 명인지는 사례 검증을 통과하지 못해(children.js COUNT_VERIFIED) 쓰지 않는다.
 */
/**
 * 두 사람 궁합으로 본 자녀 — "몇 명을 낳게 된다"는 예측이 아니라 **이 두 사람에게 아이가 어떤 의미이고
 * 몇 명 정도가 잘 맞는지 권하는 말**이다(사용자 요청). 한 사람의 자녀 수 예측은 사례 검증을 통과하지
 * 못해 개인 리포트에서는 계속 쓰지 않는다(children.js COUNT_VERIFIED).
 *   · 각자의 자녀 인연 판정(여러 체계가 겹치면 ±2, 한 곳만이면 ±1, 갈리면 0)을 더하고
 *   · 두 사람의 자녀 자리(시주)가 맞물리면 +1, 부딪치면 −1, 두 사람이 함께 키울 일이 사건에 있으면 +1
 */
const STANCE_SCORE = { '겹침/많음': 2, '하나/많음': 1, '하나/적음': -1, '겹침/적음': -2 };
/** 한 사람의 자녀 인연 점수(−2~2). 계산하지 못하면 null */
function childStance(r) {
  try {
    const reads = readChildren({ ...r.chart, gender: r.input.gender }, childPalaceStars(r.input), childrenPack(r.input), palaceStars(r.input, '자녀궁'));
    const c = consensusOf(reads.filter((x) => x.topicKey === '열림'));
    return STANCE_SCORE[`${c.verdict}/${c.stance}`] ?? 0;
  } catch { return null; }
}
function kidsAdvice(rA, rB, sharedEvent) {
  let score = 0, n = 0;
  for (const r of [rA, rB]) {
    const s = childStance(r);
    if (s == null) continue;
    score += s;
    n += 1;
  }
  if (!n) return null;
  try {
    const ha = rA.chart.pillars.hour?.branch, hb = rB.chart.pillars.hour?.branch;
    if (ha != null && hb != null) {
      const rels = branchRelations(ha, hb).filter((x) => !x.minor);
      if (rels.some((x) => x.kind === '충')) score -= 1;
      else if (rels.some((x) => /합/.test(x.kind)) || ha === hb) score += 1;
    }
  } catch { /* */ }
  if (sharedEvent) score += 1;
  // 갈래는 무작위 두 사람의 점수와 견줘 자른다 — 0에 맞춰 자르면 평균(+1.5)이 이미 '힘이 되는' 쪽이라 79%가 아이 쪽 좋은 두 갈래를 받았다.
  // 평균보다 1 표준편차 위 / 평균 이상 / 평균 밑 / 1 표준편차 밑(scripts/build-pair-report-baseline.mjs). 기준표가 없으면 예전 구간
  const kb = PAIR_REPORT_BASELINE.kids;
  const band = kb?.sd > 0
    ? (() => { const z = (score - kb.mean) / kb.sd; return z >= 1 ? 3 : z >= 0 ? 1 : z > -1 ? 0 : -1; })()
    : score >= 3 ? 3 : score >= 1 ? 1 : score === 0 ? 0 : -1;
  if (band === 3) return { score, whether: '아이가 두 사람을 더 단단하게 묶어 주는 궁합입니다. 아이를 낳으면 관계에 힘이 되는 쪽입니다.', count: '둘 이상도 두 사람이 잘 감당하는 궁합입니다. 아이가 늘수록 집안에 활기가 돕니다.' };
  if (band === 1) return { score, whether: '아이가 관계에 힘이 되는 궁합입니다. 낳으면 두 사람이 한 팀으로 움직이게 됩니다.', count: '한두 명이 잘 맞습니다. 그 이상이면 두 사람의 시간과 여유가 먼저 줄어듭니다.' };
  if (band === 0) return { score, whether: '아이가 있어도 없어도 관계의 무게가 크게 달라지지 않는 궁합입니다. 두 사람이 원하는 삶을 기준으로 정해도 됩니다.', count: '낳는다면 한 명에게 정성을 모으는 쪽이 두 사람에게 편합니다.' };
  return { score, whether: '두 사람만의 시간이 먼저 단단해야 하는 궁합입니다. 아이는 서두르지 말고 둘의 생활이 자리 잡은 뒤에 생각하는 편이 좋습니다.', count: '낳는다면 한 명이 잘 맞습니다. 두 사람의 여유를 지키는 것이 아이에게도 좋습니다.' };
}

const SEAT_GOOD = new Set(['육합', '반합', '같음']);
// 원진은 보조 관계라 혼인 판정의 감점·'부딪침'에 넣지 않는다(외부 검증 19·20번)
const SEAT_BAD = new Set(['충', '형', '해', '파']);
const REL_CAUTION = /관계|상대|배우자|말|감정|고집|표현|마음|화|서운|통제|간섭|기대/;
export function pairLoveDigest(rA, rB, A, B, v, { married = false } = {}) {
  // married — 한 사람이라도 기혼을 골랐으면 부부용 말로(이미 결혼한 사람에게 "연애할 때 더 잘 맞는 궁합"은 아프다)
  let pr = null, esA = [], esB = [];
  try { pr = pairReading(rA, rB, A, B); } catch { /* */ }
  try { esA = dictEntries(rA); esB = dictEntries(rB); } catch { /* */ }
  const lines = (es, f, n, keep) => coreField(es, f, n, 0, keep).map((x) => x.text);
  const { same, clash } = themeContrast([...lines(esA, 'p', 6), ...lines(esA, 'r', 4)], [...lines(esB, 'p', 6), ...lines(esB, 'r', 4)]);
  const money = themeContrast(lines(esA, 'm', 4), lines(esB, 'm', 4));
  let events = [];
  // 판정에는 두 사람 사이의 사건만(빠르다) — 각자의 일·목돈·이사 사건은 사건 장에서 뒤이어 채운다
  try { events = pairEventItems(rA, rB, A, B, { withLife: false, married }); } catch { /* */ }
  const seatGood = SEAT_GOOD.has(pr?.seatKind), seatBad = SEAT_BAD.has(pr?.seatKind);

  // 연애 궁합인가 결혼 궁합인가 — 끌림·감정·대화 축과 생활·돈·역할·장기 유지 축의 점수를 견주고,
  // 일간끼리 끌어당기면 연애 쪽에, 배우자 자리끼리 맞물리면(부딪치면) 결혼 쪽에 더한다(뺀다)
  const av = (keys) => { const xs = keys.map((k) => v?.eightAxes?.find((x) => x.key === k)?.value).filter((x) => x != null); return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 50; };
  const love = av(['끌림', '감정', '대화']) + (pr?.hap ? 2 : 0);
  const wed = av(['생활', '돈', '역할분담', '장기유지']) + (seatGood ? 2 : seatBad ? -2 : 0);
  const lean = Math.round((love - wed) * 10) / 10;
  // 무작위 두 사람의 기울기 평균(+0.35)에 맞춰 자른다 — 0에 맞춰 자르면 연애형 24% · 결혼형 15%로 쏠렸다(scripts/build-pair-report-baseline.mjs)
  const tilt = love - wed - (PAIR_REPORT_BASELINE.lean?.mean ?? 0);
  const verdict = tilt >= 2
    ? { kind: '연애', text: married
      ? '설렘과 대화가 강한 부부입니다. 마음은 잘 통하니, 생활·돈·역할은 의식적으로 맞춰 가면 훨씬 편해집니다.'
      : '연애할 때 더 잘 맞는 궁합입니다. 끌림과 대화는 잘 통하지만, 같이 사는 일(생활·돈·역할)은 미리 맞춰 가야 합니다.' }
    : tilt <= -2
      ? { kind: '결혼', text: married
        ? '같이 살수록 손발이 맞는 부부입니다. 생활은 잘 굴러가니, 둘만의 대화와 설렘을 일부러 챙겨 주세요.'
        : '결혼해서 더 잘 맞는 궁합입니다. 처음의 설렘보다 같이 살수록 손발이 맞는 관계입니다.' }
      : { kind: '둘 다', text: married
        ? '설렘과 생활이 비슷한 무게로 가는 부부입니다. 어느 한쪽에 기울지 않아 오래 균형을 지키기 좋습니다.'
        : '연애와 결혼 어느 한쪽에 기울지 않는 궁합입니다. 설렘과 생활이 비슷한 무게로 갑니다.' };

  const both = ([a, b]) => `${A}님은 '${a.replace(/[.]$/, '')}', ${B}님은 '${b.replace(/[.]$/, '')}'`;
  const evOf = (re) => events.filter((e) => re.test(e.title)).slice(0, 2).map((e) => `${e.title}(${e.when})`);

  const dating = {
    // 두 사람의 관계(일간 짝) 문장은 맨 위 판정 카드가 쓴다 — 여기서는 끌림과 닮은 점만
    good: [pr?.hap?.h, ...same.slice(0, 2).map((p) => `${both(p)} — 이 점이 닮아 말하지 않아도 통합니다.`)].filter(Boolean),
    bad: [...clash.slice(0, 2).map((p) => `${both(p)} — 이 차이로 부딪치기 쉽습니다.`), pr?.stem?.c, pr?.hap?.c].filter(Boolean),
  };
  const goodEv = evOf(/묶는|아이|함께 일|키워 가는|커지는|기대고|한 팀/);
  const badEv = evOf(/흔들리는|되풀이|끼어드는|쌓이는|부딪치는/);
  const marriage = {
    good: [seatGood ? `${pr.seat.h} ${pr.seat.g}` : '', pr?.stem?.g ? `같이 살 때는 역할이 이렇게 나뉘면 좋습니다. ${pr.stem.g}` : '', money.same[0] ? `${both(money.same[0])} — 돈을 대하는 생각이 닮아 살림을 꾸리기 수월합니다.` : '',
      goodEv.length ? `같이 살며 이런 일이 함께 옵니다: ${goodEv.join(', ')}.` : ''].filter(Boolean),
    bad: [seatBad ? `${pr.seat.h} ${pr.seat.c}` : '', money.clash[0] ? `${both(money.clash[0])} — 돈 앞에서 엇갈리니 공동으로 쓰는 몫과 각자 쓰는 몫을 처음부터 나눠 두세요.` : '',
      badEv.length ? `같이 살며 조심할 일: ${badEv.join(', ')}.` : ''].filter(Boolean),
  };
  if (!marriage.good.length && !seatBad && pr?.seat) marriage.good.push(`${pr.seat.h} ${pr.seat.g}`);
  // 빈 칸이 생기지 않게 — 40쌍 중 14쌍이 "연애할 때 좋은 점", 10쌍이 "결혼하면 아쉬운 점"이 비었다
  if (!dating.good.length) {
    // 끌어당기는 짝도 닮은 점도 없으면, 서로가 연애에서 바라는 것을 채워 줄 수 있는지로
    const drawnA = lines(esA, 'r', 1, (t) => DRAWN_TO.test(t))[0], drawnB = lines(esB, 'r', 1, (t) => DRAWN_TO.test(t))[0];
    if (pr?.stem?.g) dating.good.push(`만날수록 역할이 자연스럽게 나뉩니다. ${pr.stem.g}`);
    if (drawnA && drawnB) dating.good.push(`${A}님은 '${drawnA.replace(/[.]$/, '')}', ${B}님은 '${drawnB.replace(/[.]$/, '')}' — 서로 바라는 것을 알면 설렘이 오래갑니다.`);
  }
  if (!marriage.bad.length && pr?.seat?.c) marriage.bad.push(pr.seat.c);

  // 배려할 점 — 상대가 바라는 것(상대의 끌리는 사람·관계 문장, 상대의 자미 부처궁 '잘 되는 것')
  const spA = ziweiPalaceEntry(rA, 'spouse'), spB = ziweiPalaceEntry(rB, 'spouse');
  const wants = (es, sp) => [lines(es, 'r', 1, (t) => DRAWN_TO.test(t))[0], sp?.g].filter(Boolean).join(' ');
  const careOf = (who, t) => (t ? `${who}님은 이런 사람입니다. ${t} 이 마음을 알아 주고 맞춰 주세요.` : '');
  const care = [[`${A}님이 알아 둘 ${B}님의 마음`, careOf(B, wants(esB, spB))], [`${B}님이 알아 둘 ${A}님의 마음`, careOf(A, wants(esA, spA))]].filter(([, t]) => t);
  // 고쳐야 할 점 — 각자의 관계 속 버릇(자미 부처궁 '조심할 것' + 관계에 걸린 조심 문장)
  const habit = (es, sp) => [sp?.c, lines(es, 'c', 1, (t) => REL_CAUTION.test(t))[0]].filter(Boolean).join(' ');
  const fix = [[`${A}님`, habit(esA, spA)], [`${B}님`, habit(esB, spB)]].filter(([, t]) => t);

  // 자녀 — 각자의 자미 자녀궁(어떤 아이와 인연인지, 잘 되는 것, 조심할 것)
  const chA = ziweiPalaceEntry(rA, 'children'), chB = ziweiPalaceEntry(rB, 'children');
  // 아이와 이어지는 사건만 — 남자 쪽 "함께 일이나 사업을 시작하는 일"은 자녀 칸에 넣지 않는다
  const kidsEv = evOf(/아이/);
  const rec = kidsAdvice(rA, rB, kidsEv.length > 0);
  // 부부는 이미 아이가 있을 수 있다 — "낳으면 / 몇 명"이 아니라 아이가 주는 의미와, 계획이 남아 있을 때의 말로
  const kids = [
    rec ? [married ? '아이가 두 사람에게 주는 의미' : '아이를 낳으면', rec.whether] : null,
    rec ? [married ? '아이 계획이 남아 있다면' : '몇 명이 좋을까', rec.count] : null,
    chA ? [`${A}님 쪽에서 보면`, `${chA.h} ${chA.g}`] : null,
    chB ? [`${B}님 쪽에서 보면`, `${chB.h} ${chB.g}`] : null,
    chA || chB ? ['아이를 키울 때 조심할 것', [chA?.c, chB?.c].filter(Boolean).join(' ')] : null,
    // 사건 이름은 흐름 카드·사건 장에 이미 있다 — 여기서는 때만
    kidsEv.length ? ['아이와 관련된 일이 생기기 쉬운 때', `${events.filter((e) => /아이/.test(e.title)).slice(0, 2).map((e) => e.when).join(', ')}. 자세한 내용은 아래 '앞으로 두 사람이 마주할 중요한 일'에 있습니다.`] : null,
  ].filter(Boolean);

  // contrast — 두 사람 성향 문장끼리 맞댄 닮은 결·반대 결(themeContrast 원문 짝). 궁합 첫 카드가 잘 맞는 순간·엇갈리는 순간을 고른다
  return { married, verdict: { ...verdict, lean }, kidsScore: rec?.score ?? null, relation: pr?.stem?.h ?? '', contrast: { same, clash }, dating, marriage, care, fix, kids, events,
    // 맨 위 발견 카드(highlights.js buildPairHighlights)가 쓰는 재료
    wants: { a: wants(esA, spA), b: wants(esB, spB) },
    home: homeAdvice(rA, rB, A, B, esA, esB),
    books: pairBookNeeds({ married, clash, money, rec }) };
}

/**
 * 함께 살 때 — 재산은 어떻게 모을까 · 육아는 누가 · 둘 다 일할까 (미혼에게도 보인다 — "함께 산다면")
 *   재산: 각자의 돈 문장(사전)과 자미 재백궁이 "모으고 지키는" 쪽인지 "벌고 불리는" 쪽인지
 *   육아: 각자의 자녀 인연 판정 + 성격·관계 문장의 돌보는 결
 *   일:   각자의 사주에서 일·책임 기운(관성)과 돈·현실 기운(재성)의 수 — 무작위 200명에서 4 이상이 약 4분의 1
 */
const SAVE = /모으|모읍|지키|계획|저축|아끼|안정|꾸준/;
const GROW = /투자|불리|과감|크게|기회|사업|벌|수입이 늘|확장/;
const CARE = /배려|돌봄|보살|챙기|헌신|공감|따뜻/;
export function homeAdvice(rA, rB, A, B, esA, esB) {
  const lines = (es, f, n) => coreField(es, f, n).map((x) => x.text);
  const moneyText = (r, es) => [...lines(es, 'm', 4), ...(() => { const e = ziweiPalaceEntry(r, 'money'); return e ? [e.h, e.g] : []; })()];
  const lean = (r, es) => { const t = moneyText(r, es); return t.filter((x) => SAVE.test(x)).length - t.filter((x) => GROW.test(x)).length; };
  const la = lean(rA, esA), lb = lean(rB, esB);
  let money;
  if (la > 0 && lb > 0) money = '두 사람 모두 모으고 지키는 힘이 강합니다. 저축은 잘 되니, 집·연금처럼 오래 묵히는 자산으로 불리는 계획을 하나 정해 두세요.';
  else if (la < 0 && lb < 0) money = '두 사람 모두 벌고 불리는 쪽에 강합니다. 수입의 일정 몫을 먼저 자동으로 떼어 두는 장치를 만들어야 재산이 남습니다.';
  else if (la !== lb) {
    const [saver, grower] = la > lb ? [A, B] : [B, A];
    money = `공동 자산과 저축은 ${saver}님이, 수입을 늘리고 기회를 찾는 일은 ${grower}님이 맡으면 재산이 가장 잘 쌓입니다. 큰 지출과 투자는 두 사람이 함께 정하세요.`;
  } else money = '두 사람의 돈 성향이 비슷해 한쪽이 끌고 가기 어렵습니다. 매달 같은 날 함께 가계를 점검하는 습관이 재산을 쌓는 가장 확실한 방법입니다.';

  const careOf = (r, es) => (childStance(r) ?? 0) + [...lines(es, 'p', 4), ...lines(es, 'r', 4)].filter((x) => CARE.test(x)).length;
  const ca = careOf(rA, esA), cb = careOf(rB, esB);
  const kids = Math.abs(ca - cb) >= 2
    ? `아이 곁을 주로 지키는 역할은 ${ca > cb ? A : B}님이 잘 맞고, ${ca > cb ? B : A}님은 놀이·바깥 활동과 생활비를 맡으면 두 사람 모두 편합니다. 다만 한쪽에만 몰리지 않게 주말 하루는 바꿔 맡으세요.`
    : '육아를 한쪽에 몰기보다 번갈아 맡는 쪽이 두 사람에게 맞습니다. 요일이나 시간대로 나눠 두면 서운함이 쌓이지 않습니다.';

  const drive = (r) => { try { const g = tenGodDistribution(r.chart.pillars, r.chart.dayStem).groups; return (g.관성 ?? 0) + (g.재성 ?? 0); } catch { return 2; } };
  const da = drive(rA), db = drive(rB);
  const [hi, lo, dh, dl] = da >= db ? [A, B, da, db] : [B, A, db, da];
  let work;
  if (dl >= 3) work = '둘 다 일하는 쪽이 맞는 두 사람입니다. 각자 일이 있어야 관계도 편해지니, 한쪽이 일을 그만두는 결정은 신중히 하세요.';
  else if (dh >= 4 && dl <= 2) work = `${hi}님은 바깥일에서 힘을 내고, ${lo}님은 집과 생활을 꾸리는 쪽에서 힘을 냅니다. 한 사람이 일에 더 집중해도 균형이 맞는 두 사람입니다. 다만 ${lo}님만의 일이나 수입원 하나는 남겨 두세요.`;
  else if (dh <= 2) work = '두 사람 모두 일을 크게 키우기보다 시간 여유를 중시합니다. 안정된 수입 하나와 여유 있는 일 하나로 나누면 편합니다.';
  else work = `둘 다 일하되, ${lo}님은 시간을 조절할 수 있는 일을 고르면 집안이 편합니다.`;

  return Object.assign([['재산은 이렇게 모으면 좋습니다', money], ['육아는 누가', kids], ['둘 다 일할까', work]], { stats: { la, lb, ca, cb, da, db } });
}

/** 궁합 사건 장의 본문 — 화면이 뜬 뒤 ui.js 가 채운다 */
export function pairEventsHtml(rA, rB, A, B, { married = false } = {}) {
  let events = [];
  try { events = pairEventItems(rA, rB, A, B, { married }); } catch { /* */ }
  if (!events.length) return '<p class="rp-t">앞으로 30년 안에 두 사람에게 크게 짚이는 일은 없습니다.</p>';
  return events.map((it) =>
    `<article class="rp-event"><h4 class="rp-h4">${esc(it.title)} <small>· ${esc(it.when)}</small></h4>`
    + `<p>${esc(eventWhat(it.title, it.what))}</p><p class="rp-prep"><b>대비</b> — ${esc(it.prep)}</p></article>`).join('');
}

/**
 * 궁합 리포트 — 연애할 때 · 결혼하면 · 배려할 점 · 고쳐야 할 점 · 자녀, 그리고 두 사람이 마주할 일.
 * (예전: 지금 두 사람은 / 앞으로 함께 가야 할 방향 / 알아 두면 좋은 서로 / 조심해야 할 것 / 기운 비교표 —
 *  개인 운세에 맞는 내용이 섞여 있었다)
 */
/** 궁합 리포트·맨 위 요약이 함께 쓰는 재료 — 한 번만 계산한다 */
export function pairDigestFor(formA, formB, c, v, people = {}) {
  const A = c.A?.input?.name ?? formA.name;
  const B = c.B?.input?.name ?? formB.name;
  const rA = people.a ?? c.A, rB = people.b ?? c.B;
  // 한 사람이라도 기혼을 골랐으면 부부용 리포트
  const married = [formA.marital, formB.marital, rA?.input?.marital, rB?.input?.marital].includes('married');
  return { A, B, rA, rB, d: pairLoveDigest(rA, rB, A, B, v, { married }) };
}

/**
 * 궁합 결과 화면에 남기는 칸 — 연애·결혼의 좋은 점과 아쉬운 점, 함께 읽을 책.
 * 나머지 칸(재산·육아·배려·고칠 점·자녀·사건 장)은 읽히지 않아 화면에서 뺐다(사용자 요청).
 */
export function renderPairEssentials(formA, formB, c, v, people = {}, { digest = null, memo = null } = {}) {
  const { rA, rB, d } = digest ?? pairDigestFor(formA, formB, c, v, people);
  const fresh = (xs) => (memo ? xs.filter((t) => !memo.has(t) && memo.add(t)) : xs);
  const goodBad = (g, b) => { g = fresh(g); b = fresh(b); return (g.length ? h4('🟢', '좋은 점') + lineList(g) : '') + (b.length ? h4('⚠️', '아쉬운 점') + lineList(b) : ''); };
  return card('💗', d.married ? '두 사람 사이의 설렘과 대화' : '연애할 때', goodBad(d.dating.good, d.dating.bad))
    + card('💍', d.married ? '함께 사는 일' : '결혼하면', goodBad(d.marriage.good, d.marriage.bad))
    + bookCard('📚', '두 사람이 함께 읽으면 좋은 책', d.books, bookSeed(rA) + bookSeed(rB) + monthIndex());
}

/** 궁합 화면의 책 카드 — 두 사람 명반 바로 아래에 둔다(ui.js) */
export function renderPairBookCard({ rA, rB, d }) {
  return bookCard('📚', '두 사람이 함께 읽으면 좋은 책', d.books, bookSeed(rA) + bookSeed(rB) + monthIndex());
}

export function renderPairReport(formA, formB, c, v, elementDist, people = {}, { digest = null, memo = null } = {}) {
  const { A, B, rA, rB, d } = digest ?? pairDigestFor(formA, formB, c, v, people);
  const today = new Date();
  const stamp = `${today.getFullYear()}년 ${today.getMonth() + 1}월 ${today.getDate()}일`;
  // 맨 위 요약·발견(highlights.js)이 이미 낸 문장은 아래 칸에서 다시 내지 않는다
  const fresh = (xs) => (memo ? xs.filter((t) => !memo.has(t) && memo.add(t)) : xs);
  const list = (xs) => lineList(xs);
  const goodBad = (g, b) => { g = fresh(g); b = fresh(b); return (g.length ? h4('🟢', '좋은 점') + list(g) : '') + (b.length ? h4('⚠️', '아쉬운 점') + list(b) : ''); };
  const pairs = (rows) => bullets(...rows.filter(([, t]) => !memo || (!memo.has(t) && memo.add(t))).map(([k, t]) => bullet('', k, t)));

  // 사건 장은 자리만 잡아 두고 화면이 뜬 뒤 채운다(fillPairEvents) — 각자의 시기 계산이 무거워 첫 화면이 늦었다
  const chapters = sec(1, '앞으로 두 사람이 마주할 중요한 일',
    '<div class="rp-pair-events"><p class="rp-t">두 사람의 앞날을 계산하고 있습니다…</p></div>',
    '무슨 일이, 어떤 모양으로 오고, 어떻게 대비할지');

  return `
    <section class="rp" aria-labelledby="rp-title">
      <header class="rp-cover">
        <p class="rp-kicker">관계 데이터 분석 · ${esc(stamp)}</p>
        <h2 class="rp-title" id="rp-title"><span aria-hidden="true">💞</span> ${esc(A)} · ${esc(B)} 관계 분석 리포트</h2>
        <p class="rp-lead">두 사람의 출생 정보를 맞대어 본 결과를 한 장으로 정리했습니다.</p>
      </header>
      ${memo ? '' : card('💞', d.married ? '두 사람은 어떤 부부인가' : '연애 궁합인가, 결혼 궁합인가', `<blockquote class="rp-quote">${esc(d.verdict.text)}</blockquote>${d.relation ? para(d.relation) : ''}`)}
      ${card('💗', d.married ? '두 사람 사이의 설렘과 대화' : '연애할 때', goodBad(d.dating.good, d.dating.bad))}
      ${card('💍', d.married ? '함께 사는 일' : '결혼하면', goodBad(d.marriage.good, d.marriage.bad))}
      ${card('🏡', d.married ? '함께 살며 — 재산·육아·일' : '함께 산다면 — 재산·육아·일', pairs(d.home))}
      ${card('🤝', '서로 배려할 점', pairs(d.care))}
      ${card('🔧', '각자 고쳐야 할 점', pairs(d.fix))}
      ${card('👶', '자녀와 함께라면', pairs(d.kids))}
      ${bookCard('📚', '두 사람이 함께 읽으면 좋은 책', d.books, bookSeed(rA) + bookSeed(rB) + monthIndex())}
      <h3 class="rp-more">더 자세히 보기</h3>
      <div class="rp-chs">${chapters}</div>
      <p class="rp-note">점술은 상징적 해석 도구이며 실제 미래를 확정하지 않습니다. 결혼·이별·임신·투자·건강과 관련된 결정은
        두 사람의 대화와 전문가의 객관적 조언을 우선해 주세요.</p>
    </section>`;
}

