/**
 * haeyo.js — 사전 문장(합니다체)을 화면에서 해요체로 읽히게 바꾼다
 *
 * 사전(dict/*.json)은 "~합니다·~습니다"로 쓰여 있고, 새로 쓴 문장·AI 답은 해요체라 한 카드 안에서 말투가 섞였다.
 * 사전 수천 줄을 고쳐 쓰는 대신 화면에 나가는 문장의 끝만 바꾼다. 활용이 확실한 꼴만 바꾸고,
 * 불규칙이 겹쳐 확신할 수 없는 꼴(예: 길다/생기다가 같은 "깁니다")은 표에 적힌 것만 바꾸고 나머지는 그대로 둔다.
 * 문장 가운데의 "~입니다만" 같은 꼴은 건드리지 않는다 — 마침표·물음표 앞의 끝만 본다.
 */

const BASE = 0xac00;
const JUNG = ['ㅏ', 'ㅐ', 'ㅑ', 'ㅒ', 'ㅓ', 'ㅔ', 'ㅕ', 'ㅖ', 'ㅗ', 'ㅘ', 'ㅙ', 'ㅚ', 'ㅛ', 'ㅜ', 'ㅝ', 'ㅞ', 'ㅟ', 'ㅠ', 'ㅡ', 'ㅢ', 'ㅣ'];
const split = (ch) => {
  const c = ch.charCodeAt(0) - BASE;
  if (c < 0 || c > 11171) return null;
  return { cho: Math.floor(c / 588), jung: Math.floor((c % 588) / 28), jong: c % 28 };
};
const join = (cho, jung, jong = 0) => String.fromCharCode(BASE + cho * 588 + jung * 28 + jong);
const J = (v) => JUNG.indexOf(v);
const JONG_B = 17; // ㅂ 받침

/** 표로만 바꾸는 꼴 — ㄹ 탈락·르·ㅂ·ㄷ·ㅅ 불규칙처럼 규칙으로 가리기 어려운 것 */
const EXACT = {
  삽니다: '살아요', 압니다: '알아요', 만듭니다: '만들어요', 엽니다: '열어요', 놉니다: '놀아요', 돕니다: '돌아요',
  듭니다: '들어요', 붑니다: '불어요', 팝니다: '팔아요', 끕니다: '끌어요', 법니다: '벌어요', 웁니다: '울어요', 풉니다: '풀어요',
  // '~할 겁니다'(것입니다)가 걸다보다 훨씬 흔하다
  겁니다: '거예요', 것입니다: '거예요', 집니다: '져요', 칩니다: '쳐요', 핍니다: '펴요',
  다릅니다: '달라요', 빠릅니다: '빨라요', 모릅니다: '몰라요', 고릅니다: '골라요', 오릅니다: '올라요', 흐릅니다: '흘러요',
  부릅니다: '불러요', 이릅니다: '일러요', 기릅니다: '길러요', 누릅니다: '눌러요', 서두릅니다: '서둘러요',
  바쁩니다: '바빠요', 기쁩니다: '기뻐요', 아픕니다: '아파요', 슬픕니다: '슬퍼요', 고픕니다: '고파요',
  큽니다: '커요', 씁니다: '써요', 끕니다_: '꺼요', 뜹니다: '떠요', 틉니다: '터요',
  깁니다: null, // 길다/생기다가 겹친다 — 바꾸지 않는다(생깁니다·맡깁니다 등은 아래 ㅣ 규칙이 앞 글자로 판단)
  듣습니다: '들어요', 묻습니다: '물어요', 깨닫습니다: '깨달아요', 싣습니다: '실어요',
  낫습니다: '나아요', 짓습니다: '지어요', 잇습니다: '이어요', 붓습니다: '부어요',
  그렇습니다: '그래요', 이렇습니다: '이래요', 저렇습니다: '저래요', 어떻습니다: '어때요',
  돕습니다: '도와요', 곱습니다: '고와요',
};
/** ㅂ 불규칙 형용사 끝 — "쉽습니다 → 쉬워요" */
const B_IRREG = /(쉽|어렵|가볍|무겁|즐겁|반갑|고맙|아름답|덥|춥|맵|귀엽|부럽|시끄럽|더럽|부드럽|까다롭|날카롭|새롭|외롭|괴롭|자유롭|평화롭|지혜롭|여유롭|해롭|이롭|번거롭|안타깝|아깝|가깝|두렵|무섭|어둡|뜨겁|차갑|싱겁|사납|미덥|너그럽|부끄럽|자연스럽|조심스럽|만족스럽|부담스럽|걱정스럽|사랑스럽|고통스럽|혼란스럽|당황스럽|자랑스럽|번잡스럽|갑작스럽|새삼스럽|스럽)습니다$/;

/** 한 낱말(…니다)을 해요체로. 모르면 null */
function word(w) {
  if (w in EXACT) return EXACT[w];
  if (/합니다$/.test(w)) return w.replace(/합니다$/, '해요');
  if (/됩니다$/.test(w)) return w.replace(/됩니다$/, '돼요');
  if (/십시오$/.test(w)) return w.replace(/십시오$/, '세요');
  // '~이다' 동사(보이다·움직이다·줄이다…)의 '입니다'는 서술격 조사가 아니다 — 보여요·움직여요
  const V = w.match(/(보|움직|기울|줄|높|붙|쌓|놓|쓰|모|받아들|먹|숙|녹|늘|섞|묶|덮|끓|뒤집|깎|속|기대|드러내 보)입니다$/);
  if (V) return w.replace(/입니다$/, '').replace(/.$/, (c) => c) + '여요';
  if (/것입니다$/.test(w)) return w.replace(/것입니다$/, '거예요');
  if (/입니다$/.test(w)) {
    const prev = w.slice(-4, -3);
    const p = prev ? split(prev) : null;
    if (!p) return null;
    return w.replace(/입니다$/, p.jong ? '이에요' : '예요');
  }
  if (B_IRREG.test(w)) {
    const stem = w.replace(/습니다$/, '');
    const last = split(stem.slice(-1));
    return stem.slice(0, -1) + join(last.cho, last.jung, 0) + '워요';
  }
  if (/습니다$/.test(w)) {
    const stem = w.replace(/습니다$/, '');
    const last = stem.slice(-1);
    const s = split(last);
    if (!s || !s.jong) return null;
    const bright = s.jung === J('ㅏ') || s.jung === J('ㅗ') || s.jung === J('ㅑ');
    return `${stem}${bright ? '아요' : '어요'}`;
  }
  // 받침 없는 줄기 + ㅂ니다 — 마지막 글자 받침이 ㅂ
  if (/니다$/.test(w)) {
    const stem = w.replace(/니다$/, '');
    const s = split(stem.slice(-1));
    if (!s || s.jong !== JONG_B) return null;
    const head = stem.slice(0, -1);
    const v = JUNG[s.jung];
    if (v === 'ㅏ' || v === 'ㅐ' || v === 'ㅓ' || v === 'ㅔ' || v === 'ㅕ' || v === 'ㅖ') return `${head}${join(s.cho, s.jung)}요`;
    if (v === 'ㅗ') return `${head}${join(s.cho, J('ㅘ'))}요`;
    if (v === 'ㅜ') return `${head}${join(s.cho, J('ㅝ'))}요`;
    if (v === 'ㅚ') return `${head}${join(s.cho, J('ㅙ'))}요`;
    if (v === 'ㅟ') return `${head}${join(s.cho, J('ㅟ'))}어요`;
    // ㅣ 줄기는 ㅕ로 줄어든다 — 지킵→지켜, 내립→내려, 생깁→생겨, 마십→마셔. 한 글자짜리(깁니다)는 위 표에서 걸렀다
    if (v === 'ㅣ' && head) return `${head}${join(s.cho, J('ㅕ'))}요`;
    if (v === 'ㅢ') return `${head}${join(s.cho, J('ㅢ'))}어요`;
    return null;
  }
  return null;
}

/**
 * 문장들의 끝(…니다. / …니다? / …시오.)을 해요체로. 바꿀 수 없는 끝은 그대로 둔다.
 * @param {string} text
 */
export function haeyo(text) {
  return String(text ?? '').replace(/([가-힣]+)(니다|십시오)(?=[.!?…]|$|\s*["'’”)])/g, (all, stem, end) => {
    const out = word(stem + end);
    return out ?? all;
  }).replace(/([가-힣]+)니까\?/g, (all) => all); // 물음꼴은 드물어 그대로
}
