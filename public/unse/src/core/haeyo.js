/**
 * haeyo.js — 합니다체 문장 끝을 해요체로 바꾼다 ("강합니다" → "강해요", "있습니다" → "있어요")
 *
 * 화면 풀이의 카드 제목·한 줄 답은 해요체인데 사전 문장은 합니다체라 한 카드 안에서 말투가 섞였다(2026-11-28).
 * 사전을 한 번 바꾸는 데 쓰고(scripts/unse-haeyo.mjs), 관리자 피드백 화면은 예전 합니다체로 저장된 문장을
 * 지금 사전과 맞댈 때 이 함수로 양쪽을 같은 말투로 맞춘다(semantic/sourceTrace.js).
 * import 없음 — 관리자 번들이 끌어와도 가볍다.
 */

const BASE = 0xac00;
const isHangul = (c) => c >= '가' && c <= '힣';
const parts = (c) => { const n = c.charCodeAt(0) - BASE; return { cho: Math.floor(n / 588), jung: Math.floor((n % 588) / 28), jong: n % 28 }; };
const make = (cho, jung, jong = 0) => String.fromCharCode(BASE + cho * 588 + jung * 28 + jong);
const hasJong = (c) => isHangul(c) && parts(c).jong !== 0;

// 받침 번호
const J_RIEUL = 8; const J_BIEUP = 17;
// 모음 번호
const V = { a: 0, ae: 1, eo: 4, e: 5, yeo: 6, ye: 7, o: 8, wa: 9, oe: 11, u: 13, wo: 14, wi: 16, eu: 18, ui: 19, i: 20 };

/** 'ㅂ니다' 앞에서 ㄹ이 빠진 줄기 — 어절 끝으로 찾는다(긴 것부터) */
const RIEUL_STEM = [
  ['만듭', '만들'], ['힘듭', '힘들'], ['드뭅', '드물'], ['이끕', '이끌'], ['듭', '들'], ['법', '벌'], ['압', '알'],
  ['엽', '열'], ['늡', '늘'], ['끕', '끌'], ['팝', '팔'], ['풉', '풀'], ['놉', '놀'], ['붑', '불'],
  ['멉', '멀'], ['둥급', '둥글'], ['흔듭', '흔들'], ['밉', '밀'],
  // '삽니다'는 '오해를 삽니다'(사다)가 많아 넣지 않는다. '깁니다'는 어절 전체일 때만 '길다'(word 안에서 따로)
];
/** 'ㄹ'이 빠진 것처럼 보여도 아닌 것 — RIEUL_STEM 보다 먼저 본다 */
const NOT_RIEUL = ['생깁', '맡깁', '남깁', '옮깁', '즐깁', '여깁', '숨깁', '굶깁', '빼앗깁', '씻깁', '반깁', '신깁', '바랍', '자랍', '모자랍', '바답', '배웁', '키웁', '채웁', '세웁', '비웁', '태웁', '지웁', '띄웁', '깨웁', '피웁', '외웁', '도웁', '돕', '눕', '줍'];

/** '습니다' 앞 불규칙 — 줄기 끝 → 바뀐 꼴(요 앞까지) */
const IRREG = [
  ['그렇', '그래'], ['이렇', '이래'], ['저렇', '저래'], ['어떻', '어때'], ['빨갛', '빨개'], ['파랗', '파래'], ['노랗', '노래'], ['하얗', '하얘'], ['까맣', '까매'],
  ['듣', '들어'], ['깨닫', '깨달아'], ['걷', '걸어'], ['싣', '실어'], ['묻', '물어'],
  ['낫', '나아'], ['짓', '지어'], ['붓', '부어'], ['잇', '이어'], ['젓', '저어'],
  ['돕', '도와'], ['곱', '고와'],
];
/** ㅂ 받침이지만 규칙 활용 */
const BIEUP_REGULAR = ['좁', '잡', '입', '씹', '뽑', '접', '업', '굽', '집', '넓', '밟', '짧', '얇', '엷', '수줍', '헙'];
/** ㄷ·ㅅ 받침 규칙 활용(위 불규칙보다 긴 꼴이 먼저 맞으면 이쪽) */
const REGULAR_FIRST = ['받', '믿', '닫', '얻', '쏟', '씻', '벗', '웃', '솟', '빼앗', '앗', '뜯', '묻어'];

/** 줄기 끝 글자의 모음이 ㅏ·ㅗ 이면 '아', 아니면 '어' */
const yang = (c) => { if (!isHangul(c)) return false; const v = parts(c).jung; return v === V.a || v === V.o || v === V.wa; };

/** 받침 있는 줄기 + 어요/아요 */
function closedStem(stem) {
  if (/(았|었|였|겠|했)$/.test(stem)) return `${stem}어`;
  if (REGULAR_FIRST.some((s) => stem.endsWith(s))) return stem + (yang(stem.at(-1)) ? '아' : '어');
  for (const [a, b] of IRREG) if (stem.endsWith(a)) return stem.slice(0, -a.length) + b;
  const last = stem.at(-1);
  const p = parts(last);
  if (p.jong === J_BIEUP && !BIEUP_REGULAR.some((s) => stem.endsWith(s))) {
    return `${stem.slice(0, -1)}${make(p.cho, p.jung)}워`;   // 어렵 → 어려워, 가볍 → 가벼워
  }
  return stem + (yang(last) ? '아' : '어');
}

/** 받침 없는(또는 ㄹ이 빠진) 줄기 + 어요/아요 — 모음끼리 줄인다 */
function openStem(stem) {
  const last = stem.at(-1);
  const head = stem.slice(0, -1);
  const p = parts(last);
  if (last === '하') return `${head}해`;
  if (last === '되') return `${head}돼`;
  if (p.jong) return stem + (yang(last) ? '아' : '어');                       // ㄹ 줄기(살 → 살아)
  if (stem.endsWith('따르')) return `${stem.slice(0, -2)}따라`;
  if (stem.endsWith('치르')) return `${stem.slice(0, -2)}치러`;
  if (stem.endsWith('들르')) return `${stem.slice(0, -2)}들러`;
  if (last === '르' && head) {                                                   // 르 불규칙: 다르 → 달라
    const q = parts(head.at(-1));
    return `${head.slice(0, -1)}${make(q.cho, q.jung, J_RIEUL)}${yang(head.at(-1)) ? '라' : '러'}`;
  }
  switch (p.jung) {
    case V.a: case V.eo: case V.ae: case V.e: case V.yeo: case V.ye: case V.wa: case V.wo: return stem;
    case V.o: return head + make(p.cho, V.wa);
    case V.u: return head + make(p.cho, V.wo);
    case V.i: return head + make(p.cho, V.yeo);
    case V.eu: return head + make(p.cho, V.eo + (head && yang(head.at(-1)) ? -4 : 0));  // 쓰 → 써, 바쁘 → 바빠
    case V.oe: return head + make(p.cho, 10);                                    // ㅙ
    default: return `${stem}어`;                                                 // 바뀌 → 바뀌어, 띄 → 띄어
  }
}

/** 이름씨 + 이다 — 받침이 있으면 '이에요', 없으면 '예요' */
const copula = (noun) => (hasJong(noun.at(-1)) ? `${noun}이에요` : `${noun}예요`);
/** '~이다' 꼴 움직씨 줄기 — 이름씨 + 입니다 와 헷갈리는 것 */
const I_VERB = /^(놓|출렁|망설|머뭇|글썽|반짝|끄덕|속삭|보|줄|높|먹|붙|기울|들|늘|낮|섞|녹|속|죽|끓|움직|받아들|숙|드러|붙잡|덮|깎|꺾|모|끼|쓰|쌓|벌|몰아붙|내보|엿보|되보|흔들|돋보|녹아들|빨아들|끌어들|먹|줄|맞|숨죽|기울|부풀|불|쏟아붓)$/;

/**
 * 한 어절(공백으로 나뉜 덩어리)의 끝을 바꾼다. 바꿀 꼴이 아니면 그대로.
 * @param {string} w 어절(뒤 문장 부호는 뗀 것)
 */
function word(w) {
  let m = w.match(/^(.*?)(습니다|습니까)$/);
  if (m && m[1]) {
    const stem = m[1];
    return closedStem(stem) + '요';
  }
  m = w.match(/^(.*)([가-힣])니(다|까)$/);
  if (!m) return w;
  const [, before, syl] = m;
  const p = parts(syl);
  if (p.jong !== J_BIEUP) return w;
  const open = make(p.cho, p.jung);       // 'ㅂ' 뗀 글자
  const stemOpen = before + open;
  if (syl === '십' && before) return `${before}세요`;                             // 하십니다 → 하세요
  if (syl === '겁' && !before) return '거예요';                                    // 할 겁니다
  if (syl === '입') {
    if (!before) return w;
    if (before.endsWith('것')) return `${before.slice(0, -1)}거예요`;
    if (before.endsWith('아니') ) return w;
    if (I_VERB.test(before)) return `${openStem(stemOpen)}요`;                    // 보입니다 → 보여요
    return copula(before);
  }
  if (syl === '닙' && before.endsWith('아')) return `${before}니에요`;             // 아닙니다 → 아니에요
  const tail = w.slice(0, -2);            // '…ㅂ' 글자까지
  const SPECIAL = { 깁: '길어', 서툽: '서툴러', 꽃핍: '꽃피어' };
  for (const [a, b] of Object.entries(SPECIAL)) if (tail === a || (a.length > 1 && tail.endsWith(a))) return `${tail.slice(0, -a.length)}${b}요`;
  if (!NOT_RIEUL.some((s) => tail.endsWith(s))) {
    for (const [a, b] of RIEUL_STEM) {
      if (tail.endsWith(a)) return `${openStem(tail.slice(0, -a.length) + b)}요`;
    }
  }
  return `${openStem(stemOpen)}요`;
}

/** 문장 여럿이 든 글 — 어절마다 끝을 바꾼다. 뒤따르는 문장 부호·따옴표·괄호는 그대로 둔다 */
export function toHaeyo(text) {
  return String(text ?? '').replace(/[가-힣]+(?=[.!?,…:;'"’”)\]\s]|$)/g, (w) => word(w));
}

/** 화면 코드가 부르는 이름(sajuReport·report·forecast) — 사전을 바꾼 것과 같은 함수를 써서 두 말투 변환이 어긋나지 않게 */
export const haeyo = toHaeyo;
