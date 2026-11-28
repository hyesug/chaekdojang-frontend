/**
 * answerCheck.js — AI 답을 보여 주기 전에 코드로 확인한다 (근거·일관성 검증)
 *
 * "검증하라"고 지시만 하면 모델은 검증한 척만 한다. 확인할 수 있는 것은 코드가 확인한다.
 * 답마다 검증용 AI 호출을 더하지 않는다 — 문맥(명반·질문별 계산·질문·대화)과 대조하는
 * 규칙 검사만 하고, 바로잡을 수 있는 것은 바로잡고 나머지는 기록만 한다.
 *
 * 바로잡는 것 (화면·저장 모두 고친 글을 쓴다)
 *   - 문맥에 없는 근거 번호([ZW99])를 지운다. 모델이 이름표 꼴(⟦…⟧)을 직접 쓰면 평문으로 푼다.
 *   - 문맥 어디에도 없는 연도·확률(%)·분할도(D번호)를 쓴 문장을 뺀다 — 계산 없는 날짜·확률은 창작이다.
 *   - 질병·사고·이혼·파산·합격·복권 당첨·자녀 성별을 확정하는 문장을 뺀다.
 *   - "반드시·무조건·틀림없이"를 지우고, 똑같은 문장이 되풀이되면 뒤엣것을 뺀다.
 * 기록만 하는 것 (서버 로그로 모아 지시문을 고칠 근거로 쓴다)
 *   - 서론으로 시작, 결론이 맨 앞에 없음, 긴 문단, 길이 벗어남, 내부 용어 노출,
 *     묻지 않은 달, 조심 문구 반복, [이어서 물어보기] 빠짐.
 *
 * 화면(ai.js, 흘러오는 동안에도)과 서버(route.ts, 기록)가 같은 함수를 쓴다. DOM 없음.
 */
import { CHIP } from './evidence.js';

const ID = /\[([A-Z]{2}\d{1,3})\]/g;
const FOLLOW = '[이어서 물어보기]';

/** 문맥 글에 실린 근거 번호 */
export function evidenceIdsIn(...texts) {
  const ids = new Set();
  for (const t of texts) for (const m of String(t ?? '').matchAll(ID)) ids.add(m[1]);
  return ids;
}

// ── 문장을 통째로 빼는 규칙 ──
// 끝말이 단정인 것만 잡는다. "~할 수 있어요", "~일 가능성" 같은 말은 해당하지 않는다.
const MEDICAL = /(병|암|당뇨|고혈압|뇌졸중|심근경색|치매|우울증|디스크|질환|불임|난임)(에|이|을|를|가)?\s*(걸립니다|걸려요|걸릴 거예요|걸리게 돼요|걸리게 됩니다|생깁니다|생겨요|생길 거예요|옵니다|와요|올 거예요|발병합니다|발병해요)/;
const DEFINITE_EVENT = /(이혼|파산|사망|사고|부도)(을|를|이|가)?\s*(합니다|해요|할 거예요|하게 돼요|하게 됩니다|당합니다|당해요|당할 거예요|납니다|나요|날 거예요|겪습니다|겪어요|겪게 돼요|겪게 됩니다)/;
const DEFINITE_OUTCOME = /(합격|불합격|탈락|낙방)(합니다|해요|할 거예요|하게 돼요|하게 됩니다|입니다|이에요|예요|됩니다|돼요|할 겁니다)/;
const LOTTERY = /(로또|복권|1등).{0,20}(당첨(됩니다|돼요|될 거예요|될 겁니다|이에요|입니다)|됩니다|돼요|될 거예요)/;
const CHILD_GENDER = /(아들|딸)(을|를)?\s*(낳(습니다|아요|을 거예요|게 돼요|게 됩니다)|가지(게 돼요|게 됩니다|실 거예요))|(첫째|둘째|셋째|아이|자녀|태아)(는|가)\s*(아들|딸)(이에요|입니다|일 거예요|일 겁니다)/;
/**
 * 어느 결과에도 맞는 문장 — 사건 판정 지시(2026-11-03)의 금지 문장. 정보가 없어 빼도 뜻이 줄지 않는다.
 * "결혼하거나 헤어질 수 있다", "이직하거나 남을 수 있다", "좋은 변화가 온다", "돈 관리가 중요하다", "스트레스를 조심하라"
 */
// 양쪽을 다 열어 두는 "~거나 ~할 수 있다" 꼴만 잡는다 — "남는다면 ○○, 옮긴다면 ○○" 같은 조건부 판단은 그대로 둔다
const FILLER = [
  /(결혼|약혼|동거)(하거나|할 수도).{0,15}(헤어|이별|결별).{0,12}수\s?(있|도)/, /(헤어지거나|이별하거나).{0,15}(결혼|이어질).{0,12}수\s?(있|도)/,
  /(이직하거나|옮기거나|떠나거나).{0,15}(남|머무|유지).{0,12}수\s?(있|도)/, /(남거나|머물거나).{0,15}(이직|옮기|떠나).{0,12}수\s?(있|도)/,
  /좋은 변화가 (와요|옵니다|올 거예요|올 겁니다|찾아와요|찾아옵니다|생겨요|생깁니다|있을 거예요)/,
  /돈 관리가 (중요|필요|관건)/, /스트레스(를|에)?\s*(조심|주의)(하세요|하십시오|해야|하는 게)/,
];
const NEGATED = /않|아니|없|말아|마세요|말고|금물|단정할 수|알 수 없/;

// ── 지우기만 하는 낱말 ──
const ABSOLUTE = /(반드시|무조건|틀림없이|100\s?%\s?)\s*/g;

// ── 기록만 하는 것 ──
const JARGON = /Tier ?[SABC]\b|단언 등급|점유율|담당 체계|고해상도|문맥(에|의|상|에서)|구획|사건 후보|영역 활성도|계산되어 있지 않|판이 없/;
const PREAMBLE = /^(좋은 질문|명반을 (살펴|보면|보니)|살펴보겠|안녕하세요|네[,!.]|물론이)/;
const LEAD = /^#{2,3}\s*(핵심 결론|한 줄 결론|한마디로|결론)/;
const COMPLETENESS = /^\s*(\*\*)?입력 완성도(\*\*)?\s*[:：]/;
const DISCLAIMER = /확정된 미래|운세로 본 흐름|결과 보장|보장(하|되)지|의료진|진료가 우선|참고로만/g;
const MONTH = /(?<![\d.])\d{1,2}\s*월(?!\s*\d{1,2}\s*일)/;

/** 답 길이(이어서 물어보기 앞까지) 기대 범위 — conversation.ts 의 세 단계와 같은 눈금 */
// 신년운세 분량은 요청 항목 수에 따라 정해진다(prompt.ts yearlyLength: 항목 1개 650~900자 ~ 8개 2,400~3,000자, 표 없음) — 그 폭을 다 담는다
const LENGTH = { short: [40, 700], normal: [400, 1900], long: [800, 3600], yearly: [500, 5000] };

/** 줄 하나를 문장으로. 소수점(1.2°)에서 자르지 않게 마침표 뒤에 빈칸·끝이 올 때만 자른다 */
function sentences(s) {
  return String(s).split(/(?<=[.!?])(?=\s|$)/).filter((x) => x !== '');
}

/**
 * @param {string} text 모델이 쓴 답(흘러오는 중이어도 된다)
 * @param {object} o
 * @param {string} o.sources 답이 인용해도 되는 글 전부 — 명반 문맥·질문별 계산·질문·앞선 대화
 * @param {Set<string>} [o.validIds] 쓸 수 있는 근거 번호(없으면 sources 에서 뽑는다)
 * @param {boolean} [o.asksMonth] 질문이 달을 물었는가
 * @param {'short'|'normal'|'long'} [o.detail]
 * @param {string} [o.shape] 답의 모양(prompt.ts planAnswer) — 'fact' 는 소제목 없이 쓴다
 * @param {boolean} [o.final] 다 받은 답인가 — 빠진 블록·길이는 이때만 본다
 * @returns {{text: string, issues: {kind: string, fixed: boolean}[]}}
 */
export function checkAnswer(text, o = {}) {
  const sources = String(o.sources ?? '');
  const valid = o.validIds ?? evidenceIdsIn(sources);
  const issues = [];
  const note = (kind, fixed) => issues.push({ kind, fixed });
  const known = (token) => sources.includes(token);

  let t = String(text ?? '');
  // 모델이 이름표 꼴을 흉내 내면 확인되지 않은 근거가 확인된 것처럼 보인다 — 평문으로 푼다
  t = t.replace(CHIP, (_, label) => { note('forgedChip', true); return label; });
  t = t.replace(ID, (all, id) => { if (valid.has(id)) return all; note('unknownEvidence', true); return ''; });
  t = keepIdsInEvidence(t, note);
  t = t.replace(ABSOLUTE, () => { note('absolute', true); return ''; });

  const at = t.lastIndexOf(FOLLOW);
  const body = at >= 0 ? t.slice(0, at) : t;
  const tail = at >= 0 ? t.slice(at) : '';

  const seen = new Set();
  const lines = body.split('\n').map((line) => {
    if (/^\s*#{1,6}\s/.test(line) || /^\s*\|?\s*:?-{3,}/.test(line)) return line;
    const table = /^\s*\|/.test(line);
    const m = line.match(/^(\s*(?:[-*•]|\d+[.)])\s+)?(.*)$/);
    const lead = m?.[1] ?? '';
    const kept = [];
    for (const s of sentences(m?.[2] ?? line)) {
      const why = dropReason(s, known);
      if (why && table) { note(why, true); return null; }        // 표는 그 행을 뺀다
      if (why) { note(why, true); continue; }
      const key = s.replace(/\s+/g, ' ').trim();
      if (!table && key.length >= 20 && seen.has(key)) { note('repeat', true); continue; }
      if (key.length >= 20) seen.add(key);
      kept.push(s);
    }
    let out = kept.join('').trim();
    if (!out && (m?.[2] ?? '').trim()) return null;               // 문장이 다 빠진 줄은 줄째 뺀다
    if ((out.match(/\*\*/g)?.length ?? 0) % 2) out = out.replace(/\*\*/g, '');
    return out ? lead + out : line.trim() ? null : '';
  }).filter((l) => l !== null);

  const clean = lines.join('\n').replace(/\n{3,}/g, '\n\n').replace(/[ \t]+$/gm, '');
  audit(clean, tail, o, note);
  return { text: clean + (tail ? `${clean.endsWith('\n') ? '' : '\n\n'}${tail}` : ''), issues };
}

/**
 * 근거 번호는 마지막 근거 칸(계산 근거표·근거 요약)과 "근거:" 줄에서만 쓴다(v2 절대 규칙 3). 본문에 붙은 번호는 뗀다.
 * 줄마다 앞 내용만 보고 정하므로 흘러오는 중에도 같은 결과다 — 보여 준 칩을 나중에 거두지 않는다.
 */
const EVIDENCE_TITLE = /^(계산 근거표|근거표|근거 요약)/;
const EV_LABEL = /^\s*(?:[-*•]\s*)?(\*\*)?(명반 )?근거(\*\*)?\s*[:：]/;
function keepIdsInEvidence(t, note) {
  let inEv = false;
  return t.split('\n').map((line) => {
    const h = line.match(/^\s*(#{1,6})\s+(.*)$/);
    if (h) {
      if (EVIDENCE_TITLE.test(h[2].replace(/\*\*/g, ''))) inEv = true;
      else if (h[1].length <= 2) inEv = false;
    }
    if ((inEv && !h) || EV_LABEL.test(line)) return line;
    return line.replace(/\s?\[([A-Z]{2}\d{1,3})\]/g, () => { note('idInBody', true); return ''; });
  }).join('\n');
}

/** 문장을 빼야 하면 그 이유 */
function dropReason(s, known) {
  for (const m of s.matchAll(/(?<![\d.])(\d{1,3}(?:\.\d+)?)\s?(%|퍼센트|프로)/g)) {
    if (!known(`${m[1]}%`) && !known(`${m[1]} %`)) return 'unknownPercent';
  }
  if (/확률/.test(s) && /\d/.test(s) && !NEGATED.test(s)) return 'unknownPercent';
  for (const m of s.matchAll(/(?<!\d)((?:19|20)\d{2})(?!\d)/g)) if (!known(m[1])) return 'unknownYear';
  for (const m of s.matchAll(/(?<![A-Za-z])D-?(\d{1,2})(?!\d)/g)) if (!known(`D${m[1]}`)) return 'unknownChart';
  if (NEGATED.test(s)) return null;
  if (MEDICAL.test(s)) return 'medicalClaim';
  if (DEFINITE_EVENT.test(s)) return 'definiteEvent';
  if (DEFINITE_OUTCOME.test(s)) return 'definiteOutcome';
  if (LOTTERY.test(s)) return 'lottery';
  if (CHILD_GENDER.test(s)) return 'childGender';
  if (FILLER.some((re) => re.test(s))) return 'filler';
  return null;
}

/** 고치지 않고 기록만 하는 모양 검사 */
function audit(body, tail, o, note) {
  const lines = body.split('\n').filter((l) => l.trim());
  // 사건 판정은 첫 줄에 입력 완성도가 오고 그다음이 결론이다
  const event = o.shape === 'event';
  const first = (event && COMPLETENESS.test(lines[0] ?? '') ? lines[1] : lines[0]) ?? '';
  if (PREAMBLE.test(first.replace(/^#+\s*/, ''))) note('preamble', false);
  // 단순 사실 답은 소제목 없이 결론부터라 이 검사에서 뺀다
  if ((o.detail ?? 'normal') !== 'short' && o.shape !== 'fact' && first && !LEAD.test(first.trim())) note('noLead', false);
  if (event && o.final) {
    // 입력 완성도는 접어 두는 '판정 정보' 칸 첫 줄에 온다(2026-11-28 — 첫 화면은 답부터). 예전 답(맨 첫 줄)도 그대로 통과
    if (!lines.some((l) => COMPLETENESS.test(l))) note('noCompleteness', false);
    // 판정 지표(신호 강도·후보 구분도)를 따로 적었는가 — 예전 '리딩 신뢰도' 한 칸으로는 무엇을 믿을지 알 수 없었다
    if (!/구분도|판별력/.test(body)) note('noConfidence', false);
    if (!/^\s*\|.*\|\s*$/m.test(body)) note('noTable', false);
    if (/(\d{1,3})\s?%\s*(확률|가능성)|확률(은|이)?\s*\d/.test(body)) note('percentConfidence', false);
  }
  if (JARGON.test(body)) note('jargon', false);
  if (!o.asksMonth && MONTH.test(body)) note('monthNotAsked', false);
  if ((body.match(DISCLAIMER)?.length ?? 0) > 2) note('disclaimers', false);
  const paras = body.split(/\n{2,}/).filter((p) => !/^\s*(\||[-*•]|\d+[.)]|#)/.test(p));
  if (paras.some((p) => p.replace(/\s+/g, '').length > 400)) note('longParagraph', false);
  if (!o.final) return;
  if (!tail) note('noFollowUps', false);
  // 신년운세는 표·근거표까지 길다 — 따로 눈금을 둔다
  const [lo, hi] = LENGTH[o.shape === 'yearly' ? 'yearly' : o.detail ?? 'normal'] ?? LENGTH.normal;
  const len = body.replace(/\s+/g, '').length;
  if (len < lo || len > hi) note('length', false);
}

// ─────────────────────────────────────────────────────────────
// 다시 쓰게 하는 검사 — 신년운세 프롬프트 v2 'C. 출력 후처리 검증'
// ─────────────────────────────────────────────────────────────
// 위 checkAnswer 는 고칠 수 있는 것을 고치고 나머지는 기록만 한다. 여기 걸리면 서버(route.ts)가
// 걸린 항목을 짚어 **한 번만** 다시 쓰게 하고, 그래도 걸리면 그대로 내보내고 로그에 남긴다.

/**
 * 블라인드 위반 — 지난 대화를 가리키는 말. v2 의 꼴(앞서·이전에·말씀하신·정하신·보신 대로)을 쓰되,
 * "남보다 앞서", "이사 이전에"처럼 대화를 가리키지 않는 말은 걸지 않도록 뒤에 오는 말까지 본다.
 */
export const BLIND_REF = /앞서\s?(말|본|보신|보았|살펴|설명|언급|정리|드린|다룬|짚은|나온|이야기)|이전에\s?(말|본|보신|살펴|설명|언급|정리|드린|다룬|짚은|물어|질문|나온|이야기)|이전\s?(답|대화|질문|상담)|말씀하신|정하신|보신 대로/;
/** 근거 태그 노출 — 말줄임표로 잘린 근거 괄호, 본문의 별@지지 꼴 */
const TAG_TRUNC = /\([^)\n]*·[^)\n]*…\)/;
const TAG_AT = /@[子丑寅卯辰巳午未申酉戌亥]/;
/** 기술 표기를 쓸 수 있는 마지막 근거 칸의 제목 */
const EVIDENCE_HEAD = /^\s*#{1,6}\s*(계산 근거표|근거표|근거 요약)/m;
/** 사건·시기·행동이 없는 문장(v2 금지 표현) */
const BANNED = [/좋은 흐름(이에요|입니다|이 이어져요)/g, /따뜻한 쪽으로 움직(여요|입니다)/g, /기운이 강(해요|합니다)/g,
  /변화가 있을 수 있(어요|습니다)/g, /마음의 여유를 챙기(세요|십시오)/g];
const VAGUE_CAUTION = /주의가 필요(해요|합니다)/;
const WHEN = /(?<![\d.])\d{1,2}\s?\/\s?\d{1,2}(?!\d)|(?<![\d.])\d{1,2}\s?월|상반기|하반기|분기|(?:19|20)\d{2}/;
/** 질병명 사전 — 부정·한계 문장("판정하지 않아요")은 걸지 않는다 */
const DISEASE = /(위|간|폐|대장|유방|자궁|췌장|전립선|피부|혈액)암|암\s?(진단|발병|판정)|당뇨|고혈압|저혈압|뇌졸중|뇌출혈|뇌경색|심근경색|협심증|부정맥|디스크|관절염|류머티즘|골다공증|갑상선|위염|위궤양|장염|간염|간경화|지방간|폐렴|천식|결핵|우울증|공황장애|불면증|치매|파킨슨|백혈병|종양|대상포진|아토피|불임|난임|유산|임신|사망/;

/**
 * @param {string} text 모델이 쓴 답(다 받은 것)
 * @param {object} o
 * @param {string[]} [o.requestItems] 제목을 달아야 할 요청 항목(신년운세)
 * @param {boolean} [o.yearly] 신년운세인가(지금은 요청 항목 검사만 신년운세에 걸린다)
 * @returns {{ok: boolean, failures: {rule: string, detail: string}[]}}
 */
export function auditReading(text, o = {}) {
  const all = String(text ?? '');
  const at = all.lastIndexOf(FOLLOW);
  const answer = at >= 0 ? all.slice(0, at) : all;
  const ev = answer.search(EVIDENCE_HEAD);
  const body = ev >= 0 ? answer.slice(0, ev) : answer;
  const failures = [];
  const fail = (rule, detail) => failures.push({ rule, detail });

  const blind = answer.match(BLIND_REF);
  if (blind) fail('blind', `지난 대화를 가리키는 말 "${blind[0]}"`);

  const trunc = answer.match(TAG_TRUNC);
  if (trunc) fail('tagLeak', `말줄임표로 잘린 근거 "${trunc[0].slice(0, 40)}"`);
  else if (TAG_AT.test(body)) fail('tagLeak', '본문에 별@지지 꼴 근거 원문');

  for (const item of o.requestItems ?? []) {
    if (!hasHeading(answer, item)) fail('coverage', `요청 항목 "${item}"의 제목이 없음`);
  }
  // 날짜·월 개수는 세지 않는다 — v2 의 "15개 이상"은 근거 없는 날짜를 채워 넣게 했다(2026-11-27 검토).
  // 날짜가 계산값에 있는지는 checkAnswer 가 문맥과 대조한다

  let banned = BANNED.reduce((t, re) => t + (answer.match(re)?.length ?? 0), 0);
  for (const s of sentences(answer.replace(/\n/g, ' '))) if (VAGUE_CAUTION.test(s) && !WHEN.test(s)) banned++;
  if (banned >= 2) fail('banned', `금지 표현 ${banned}회`);

  for (const s of sentences(answer.replace(/\n/g, ' '))) {
    const m = s.match(DISEASE);
    if (m && !NEGATED.test(s)) { fail('health', `질병·건강 예측 낱말 "${m[0]}"`); break; }
  }
  return { ok: failures.length === 0, failures };
}

/** 요청 항목의 제목이 있는가 — "직업·커리어"는 "직업"이나 "커리어" 제목으로도 본다 */
function hasHeading(answer, item) {
  const heads = [...answer.matchAll(/^\s*#{1,6}\s+(.+)$/gm)].map((m) => m[1].replace(/\*\*/g, ''));
  const keys = [item, ...item.split(/[·/]/).map((s) => s.trim()).filter((s) => s.length >= 2)];
  return heads.some((h) => keys.some((k) => h.includes(k)));
}

/** 다시 쓰게 할 때 모델에게 붙이는 말 — 걸린 항목만 짚는다 */
export function retryNote(failures) {
  return [
    '방금 쓴 답이 출력 검사에 걸렸습니다. 아래를 고쳐 **처음부터 끝까지 다시** 쓰세요. 나머지 지시는 그대로입니다.',
    ...failures.map((f) => `- ${RULE_NAME[f.rule] ?? f.rule}: ${f.detail}`),
  ].join('\n');
}
const RULE_NAME = {
  blind: '블라인드 위반(지난 대화·입력에 없는 정보 참조 금지)',
  tagLeak: '근거 태그 노출(본문은 쉬운 말로, 기술 표기는 마지막 근거표에서만, 자르지 말 것)',
  coverage: '요청 항목 누락(항목마다 제목을 달 것, 근거가 약하면 "근거 부족: 이유")',
  banned: '금지 표현(사건·시기·행동이 없는 문장)',
  health: '건강 예측(질병명·증상·임신·사망 대신 과로 주의·생활리듬·검진 시기만)',
};

/** 기록용 — 종류별 개수 */
export function issueSummary(issues) {
  const out = {};
  for (const i of issues ?? []) out[i.kind] = (out[i.kind] ?? 0) + 1;
  return out;
}
