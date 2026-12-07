/**
 * jichimReading.js — 고정 명반 풀이(AI 없음)를 '지침식' 연간 리딩으로 쓴다(2026-12-07 사용자 요청)
 *
 * 화면(사용자 요청 2026-12-07, 신년운세·궁합 리포트 꼴): 표지(제목·종합 점수·좋은 달·조심할 달·키워드)
 *   → 월별 물결과 행운 포인트 → 분야 카드(점수·좋은/조심할 흐름·이렇게 하세요) → 월별 카드 → 근거 부록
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
import { buildBoard } from './hires/ziwei.js';
import { usefulGod } from './semantic/structure/yongsin.js';
import { natalPack } from './hires/western.js';
import { yearDirections } from './systems/gujeong.js';
import { baseDateOf } from './jichim.js';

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
  [/^일지/, '이성', '배우자·연인과 가까워지거나 새 인연이 이어지기 쉽습니다', '배우자·연인과 {t} 생활 리듬이 어긋나 말다툼이 생기기 쉽습니다', '관계를 정리하거나 약속하는 큰 결정은 한 달 미루세요',
    '배우자·연인과 {t} 서운함이 쌓이기 쉽습니다', '서운한 점은 쌓아 두지 말고 그 주 안에 가볍게 말하세요'],
  [/^월지/, '직장', '일터에서 손발이 맞는 사람이 생기기 쉽습니다', '{t} 직장이나 하는 일에 변동(부서 이동·이직 이야기)이 생기기 쉽습니다', '홧김에 그만두겠다는 말은 하지 마세요',
    '일터에서 {t} 일이 꼬이거나 동료와 엇박자가 나기 쉽습니다', '맡은 일의 범위를 글로 정리해 두세요'],
  [/^년지/, '가정', '집안 분위기가 부드러워지기 쉽습니다', '부모·집안 쪽에서 {t} 신경 쓸 일이 생기기 쉽습니다', '집안 큰돈 결정은 가족과 함께 정하세요',
    '집안에서 {t} 오해가 생기거나 오래된 문제가 다시 불거지기 쉽습니다', '집안일은 한 사람에게 몰지 말고 나눠 맡으세요'],
  [/^시지/, '가정', '자녀·아랫사람 일이 순조롭기 쉽습니다', '{t} 몸이 지치거나 자녀·아랫사람 일로 신경 쓸 일이 생기기 쉽습니다', '잠과 식사 시간을 먼저 지키세요',
    '{t} 잔병치레나 아랫사람 일로 자잘한 걱정이 늘기 쉽습니다', '작은 증상도 그냥 넘기지 마세요'],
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

// ─── 그 사람에게만 해당하는 신호(2026-12-08) ─────────────────
// 세운·월운 십신은 일간 10가지로만 갈려 주변 사람 풀이가 비슷했다. 대운(월주·성별로 정해짐)과
// 자미 유년 명궁이 원국의 어느 궁에 떨어지는지(명궁 위치로 정해짐)를 앞에 세운다.
/** 대운 십신 → [분야, 길?, 본문, 피할 것] — 지금 지나는 10년의 바탕 */
const DAEUN = {
  정재: ['재물', true, '지금 지나는 10년은 버는 만큼 차곡차곡 남는 시기라, 올해도 저축과 살림이 받쳐 줍니다'],
  편재: ['재물', true, '지금 지나는 10년은 돈이 크게 들고 나는 시기라, 올해도 거래와 부수입 기회가 따라옵니다'],
  정관: ['직장', true, '지금 지나는 10년은 자리와 직함이 굳어지는 시기라, 올해도 맡은 일이 평가로 이어지기 쉽습니다'],
  편관: ['직장', false, '지금 지나는 10년은 책임이 무거운 시기라, 올해도 일의 압박이 쉽게 줄지 않습니다', '맡는 일의 양을 스스로 정하고 넘치면 거절하세요'],
  식신: ['직장', true, '지금 지나는 10년은 재주가 밥벌이가 되는 시기라, 올해도 손에 익은 일이 성과로 이어집니다'],
  상관: ['직장', false, '지금 지나는 10년은 틀을 벗어나고 싶은 시기라, 올해도 조직과 마찰이 생기기 쉽습니다', '바꾸고 싶은 것은 말보다 결과로 먼저 보여 주세요'],
  정인: ['가정', true, '지금 지나는 10년은 배우고 도움받는 시기라, 올해도 공부·자격·집안의 지원이 힘이 됩니다'],
  편인: ['가정', false, '지금 지나는 10년은 생각이 많아지는 시기라, 올해도 혼자 끙끙 앓기 쉽습니다', '고민은 한 사람에게라도 털어놓으세요'],
  비견: ['재물', false, '지금 지나는 10년은 내 힘으로 버티는 시기라, 올해도 돈을 나눠 써야 할 일이 생기기 쉽습니다', '돈 거래는 금액과 날짜를 글로 남기세요'],
  겁재: ['재물', false, '지금 지나는 10년은 경쟁이 센 시기라, 올해도 남 때문에 돈이 새기 쉽습니다', '보증·동업 제안은 받지 마세요'],
};
/** 자미 유년 명궁이 떨어진 원국 궁 → [분야, 길?, 본문, 제목 끝말] */
const YEAR_PALACE = {
  명궁: ['가정', true, '올해는 내 몸과 마음이 한 해의 한가운데에 섭니다 — 나를 돌보는 만큼 일이 풀립니다', '나를 다시 세우는 해'],
  형제궁: ['이성', true, '올해는 형제·동료가 한 해의 중심입니다 — 곁의 사람과 손잡을 때 길이 열립니다', '곁의 사람과 손잡는 해'],
  부처궁: ['이성', true, '올해는 배우자·연인 자리가 한 해의 중심입니다 — 관계에 들이는 시간이 결과를 바꿉니다', '짝과 함께 가는 해'],
  자녀궁: ['가정', true, '올해는 자녀·아랫사람과 새로 만드는 일이 한 해의 중심입니다', '새것을 키우는 해'],
  재백궁: ['재물', true, '올해는 돈 자리가 한 해의 중심입니다 — 벌고 쓰는 습관이 한 해를 가릅니다', '돈의 그릇을 키우는 해'],
  질액궁: ['가정', false, '올해는 건강 자리가 한 해의 중심입니다 — 몸이 보내는 신호를 먼저 들어야 합니다', '몸을 먼저 챙기는 해', '정기 검진 날짜부터 잡아 두세요'],
  천이궁: ['직장', true, '올해는 바깥 활동과 이동이 한 해의 중심입니다 — 밖으로 나갈수록 기회가 생깁니다', '밖으로 넓혀 가는 해'],
  노복궁: ['이성', true, '올해는 친구·인맥 자리가 한 해의 중심입니다 — 사람이 곧 기회가 됩니다', '사람을 넓히는 해'],
  관록궁: ['직장', true, '올해는 일·직업 자리가 한 해의 중심입니다 — 일의 결과가 이름으로 남습니다', '일로 이름을 남기는 해'],
  전택궁: ['가정', true, '올해는 집·부동산 자리가 한 해의 중심입니다 — 사는 곳을 손보면 마음도 자리를 잡습니다', '사는 터를 다지는 해'],
  복덕궁: ['가정', true, '올해는 마음의 여유 자리가 한 해의 중심입니다 — 즐거움을 챙기는 만큼 운이 붙습니다', '마음의 여유를 찾는 해'],
  부모궁: ['가정', true, '올해는 부모·윗사람·문서 자리가 한 해의 중심입니다 — 서류와 윗사람 일을 꼼꼼히 챙기세요', '윗사람 덕을 보는 해'],
};
/** 유년 명궁 궁의 분야가 약할 때 제목 끝말 */
const YEAR_PALACE_KEEP = {
  명궁: '나를 지켜 내는 해', 형제궁: '곁의 사람과 거리를 재는 해', 부처궁: '짝과의 틈을 메우는 해', 자녀궁: '아랫사람 일을 다독이는 해',
  재백궁: '돈이 새는 곳을 막는 해', 질액궁: '몸을 먼저 챙기는 해', 천이궁: '움직임을 아끼는 해', 노복궁: '사람을 가려 사귀는 해',
  관록궁: '일의 고비를 넘는 해', 전택궁: '집안을 다잡는 해', 복덕궁: '마음의 짐을 내려놓는 해', 부모궁: '윗사람 일을 챙기는 해',
};
/** 유년 명궁 주성 → 제목 앞말 */
const STAR_HOW = {
  자미: '중심에 서서', 천기: '머리를 써서', 태양: '앞에 나서서', 무곡: '실속을 챙겨', 천동: '느긋하게',
  염정: '원칙을 지켜', 천부: '차곡차곡 모아', 태음: '조용히 쌓아', 탐랑: '사람을 따라', 거문: '말과 분석으로',
  천상: '돕고 조율하며', 천량: '보살피고 바로잡으며', 칠살: '혼자 밀고 나가', 파군: '부수고 새로 지어',
};
/** 원국 자리 관계 → 달 제목 [길, 흉] */
const SEAT_TITLE = { 일지: ['인연이 가까워지는 달', '연인과 엇갈리는 달'], 월지: ['손발이 맞는 달', '일터가 흔들리는 달'],
  년지: ['집안이 편한 달', '집안일 챙길 달'], 시지: ['아랫사람 덕 보는 달', '몸 챙길 달'] };
const MERGE = /^(육합|반합|삼합|방합|천간합)/;
const CLASH = /^(충|천간충|형|삼형)/;

/** 서양 출생점 → [분야, 쉬운 이름] */
const NATAL = {
  태양: ['직장', '일과 자기 자리'], 중천: ['직장', '일과 사회적 위치'], 수성: ['직장', '말·문서·연락'], 토성: ['직장', '맡은 책임'],
  달: ['가정', '집과 마음'], 상승점: ['가정', '몸과 첫인상'], 화성: ['가정', '체력'], 천저: ['가정', '집과 가족'],
  금성: ['이성', '연애와 사람 관계'], 하강점: ['이성', '배우자·동업자 관계'], 목성: ['재물', '돈과 기회'],
};
const SOFT = new Set(['육각', '삼각', '합']);
/** 목성이 출생점에 닿는 모양 → 기회의 결 */
const JUP = { 합: '새 문이 열리고 기회가 커지는', 삼각: '애쓰지 않아도 일이 술술 풀리는', 육각: '작은 제안과 도움이 이어지는' };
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
/** 기간에 가장 많이 걸친 해 — 제목·표지 연도(끝나는 해를 쓰니 6월에 열면 기간 대부분이 올해인데 '내년'이 붙었다) */
export function mainYearOf(W) {
  const days = W.years.map((y) => {
    const a = Math.max(Date.parse(W.start), Date.parse(`${y}-01-01`));
    const b = Math.min(Date.parse(W.end.replace(/-31$/, '-28')) + 3 * 86400000, Date.parse(`${y + 1}-01-01`));
    return [y, b - a];
  });
  return days.sort((x, z) => z[1] - x[1] || z[0] - x[0])[0][0];
}
export function readingWindow(r) {
  const b = baseDateOf(r.input);
  const endY = b.y + Math.floor((b.m - 1 + 12) / 12);
  const endM = ((b.m - 1 + 12) % 12) + 1;
  return { start: b.iso, end: `${endY}-${p2(endM)}-31`, years: [b.y, endY].filter((y, i, a) => a.indexOf(y) === i) };
}

/** 지지(속 기운) 십신 → 문장 앞말. 천간 십신 문장과 짝지어 같은 십신 달도 사람마다 다르게 읽히게 한다 */
const BRANCH_LEAD = {
  비견: '주변과 나란히 가며', 겁재: '경쟁이 붙은 가운데', 식신: '마음의 여유를 찾으며', 상관: '하고 싶은 말이 많아지는 가운데',
  편재: '바깥 활동이 늘면서', 정재: '살림을 꼼꼼히 챙기는 가운데', 편관: '긴장이 이어지는 가운데', 정관: '정해진 규칙을 지키는 가운데',
  편인: '생각이 깊어지면서', 정인: '주변의 도움을 받으며',
};
const sajuDomains = (god, gender, branchGod) => {
  const out = [];
  const g = GOD[god];
  const lead = BRANCH_LEAD[branchGod] && branchGod !== god ? `${BRANCH_LEAD[branchGod]} ` : '';
  if (g) out.push({ d: g[0], good: g[1], text: `${lead}${g[2]}`, avoid: g[3], common: true });
  const l = LOVE_GOD[gender]?.[god];
  if (l) out.push({ d: '이성', good: l[0], text: l[1], avoid: l[2], common: true });
  return out;
};
/** 들어온 글자의 십신 → 다툼의 주제(관계 문장의 {t}) */
const TOPIC = {
  정재: '돈 문제로', 편재: '돈 문제로', 정관: '일과 책임 문제로', 편관: '일과 책임 문제로', 식신: '말 한마디로', 상관: '말 한마디로',
  정인: '집안·서류 문제로', 편인: '집안·서류 문제로', 비견: '주변 사람 문제로', 겁재: '주변 사람 문제로',
};
const fillTopic = (t, god) => t.replace('{t} ', TOPIC[god] ? `${TOPIC[god]} ` : '').replace('{t}', TOPIC[god] ?? '');
const relSignals = (rels, sysName, when, basisHead, branchGod) => {
  const out = [];
  const seen = new Set();
  for (const x of rels ?? []) {
    if (/대운|세운|월운/.test(x.with)) continue;
    if (/일간/.test(x.with) && /천간충/.test(x.kind)) {
      if (!seen.has('health')) { seen.add('health'); out.push({ d: '가정', good: false, sys: sysName, when, text: `${TOPIC[branchGod] ? `${TOPIC[branchGod].replace(/로$/, '로 ')}신경 쓰다 ` : ''}컨디션이 흔들리기 쉽습니다`, avoid: '무리한 일정과 과음을 피하세요', mt: '컨디션 조심', basis: `${basisHead} × ${x.with} 천간충` }); }
      continue;
    }
    const seat = SEAT.find(([re]) => re.test(x.with));
    if (!seat) continue;
    const bad = BAD_REL.test(x.kind), good = GOOD_REL.test(x.kind);
    if (!bad && !good) continue;
    const key = `${seat[1]}${bad}`;
    if (seen.has(key + x.with)) continue;
    seen.add(key + x.with);
    const clash = /^충/.test(x.kind);
    out.push({ d: seat[1], good, sys: sysName, when, text: good ? `${BRANCH_LEAD[branchGod] ? `${BRANCH_LEAD[branchGod]} ` : ''}${seat[2]}` : fillTopic(clash ? seat[3] : seat[5], branchGod), avoid: good ? undefined : clash ? seat[4] : seat[6], mt: SEAT_TITLE[x.with.slice(0, 2)]?.[good ? 0 : 1], basis: `${basisHead} × ${x.with} ${x.kind}` });
  }
  return out;
};

/** 자미 14주성 → 성향 한 마디 */
const STAR_TRAIT = {
  자미: '중심에 서서 이끄는', 천기: '머리를 쓰고 계획을 세우는', 태양: '앞에 드러나 베푸는', 무곡: '숫자와 실속에 밝은',
  천동: '편안함과 여유를 찾는', 염정: '원칙과 승부가 분명한', 천부: '차곡차곡 모으고 지키는', 태음: '조용히 쌓아 가는',
  탐랑: '사람과 재미를 따라가는', 거문: '말과 분석으로 움직이는', 천상: '돕고 조율하는', 천량: '보살피고 바로잡는',
  칠살: '혼자 밀고 나가는', 파군: '부수고 새로 짓는',
};
const NATAL_PALACE = [
  [4, '재백', '재물', (t, w) => `올해 돈은 ${w ? `${w} 쪽에서 돌고, ` : ''}${t} 방식으로 다룰 때 붙습니다`],
  [8, '관록', '직장', (t, w) => `올해 일은 ${w ? `${w} 쪽과 엮이고, ` : ''}${t} 역할을 맡을 때 힘이 실립니다`],
  [5, '질액', '가정', (t, w) => `올해 몸은 ${w ? `${w} 쪽 일에 흔들리기 쉬우니 ` : ''}${t} 생활 리듬을 지킬 때 편안합니다`],
  [2, '부처', '이성', (t, w) => `올해 인연은 ${w ? `${w} 쪽에서 닿고, ` : ''}${t} 사람과 이어집니다`],
];
/**
 * 올해 각 분야를 다루는 방식 — 자미 유년 재백·관록·질액·부처궁에 든 주성(빈 궁은 맞은편 궁을 빌린다). 점수에는 넣지 않는다.
 * 지침 6(원국 성격 설명 반복 금지)에 맞춰 원국 궁 대신 그해 유년 궁을 읽는다(2026-12-08).
 */
const OPP = { 재백궁: '복덕궁', 관록궁: '부처궁', 질액궁: '부모궁', 부처궁: '관록궁' };
function annualLeads(palaces, y, low) {
  const out = [];
  for (const [, name, d, say] of NATAL_PALACE) {
    const key = `${name}궁`;
    const at = palaces?.find((x) => x.유년궁 === key);
    let stars = (at?.stars ?? []).filter((x) => STAR_TRAIT[x]);
    let borrowed = false;
    if (!stars.length) { stars = (palaces?.find((x) => x.유년궁 === OPP[key])?.stars ?? []).filter((x) => STAR_TRAIT[x]); borrowed = true; }
    if (!stars.length) continue;
    const t = stars.slice(0, 2).map((x) => STAR_TRAIT[x]).join(' 동시에 ').replace(/는 동시에/, '고');
    // 그 궁이 원국의 어느 자리에 놓였는가(명궁 위치로 정해져 사람마다 다르다) — 같은 궁끼리면 말하지 않는다
    const w = at?.원국궁 && at.원국궁 !== key ? PALACE[at.원국궁]?.[1] : null;
    out.push({ d, good: true, sys: '자미', lead: true, noScore: true, symbol: low, when: `${y}`, text: say(t, w),
      basis: `자미 ${y} 유년 ${key} ${at?.branch ?? ''}(원국 ${at?.원국궁 ?? '—'}) ${stars.join('·')}${borrowed ? '(빈 궁이라 맞은편 궁 차용)' : ''}` });
  }
  return out;
}

/** 용신·기신 — 들어온 글자의 오행이 그 사람에게 필요한 기운인가(같은 십신 달도 사람마다 길흉이 갈린다) */
const EL_NAME = ['나무', '불', '흙', '쇠', '물'];
const BRANCH_EL = [4, 2, 0, 0, 2, 1, 1, 2, 3, 3, 2, 4];
const YONG_GOOD = [
  ['직장', '새 일을 시작하고 뻗어 나갈 힘이 붙습니다'], ['이성', '표정과 말에 생기가 돌고 사람이 모입니다'],
  ['가정', '마음이 안정되고 생활의 기반이 다져집니다'], ['직장', '판단이 또렷해지고 일 정리가 잘 됩니다'],
  ['가정', '머리가 맑아지고 쉬는 만큼 회복됩니다'],
];
const GI_BAD = [
  ['직장', '일을 벌이기만 하고 마무리가 약해지기 쉽습니다', '새로 시작하기보다 하던 일을 끝내세요'],
  ['이성', '마음이 급해지고 말이 앞서기 쉽습니다', '중요한 말은 한 번 더 생각하고 하세요'],
  ['가정', '몸이 무겁고 고집이 세지기 쉽습니다', '가볍게 걷는 시간을 일정에 넣으세요'],
  ['이성', '말이 날카로워져 사람과 부딪히기 쉽습니다', '지적은 하루 한 가지만 하세요'],
  ['가정', '걱정이 많아지고 잠이 얕아지기 쉽습니다', '밤늦은 고민은 다음 날로 미루세요'],
];
function yongSignals(u, pillar, when, head) {
  if (u?.yong == null || !pillar) return [];
  const st = STEMS.indexOf(pillar[0]), br = BRANCHES.indexOf(pillar[1]);
  if (st < 0 || br < 0) return [];
  const els = [Math.floor(st / 2), BRANCH_EL[br]];
  const basis = `${head} 오행 ${els.map((e) => EL_NAME[e]).join('·')} × 용신 ${EL_NAME[u.yong]}${u.gi != null ? `·기신 ${EL_NAME[u.gi]}` : ''}`;
  if (els.includes(u.yong) || (u.hee != null && els.includes(u.hee))) {
    const e = els.includes(u.yong) ? u.yong : u.hee;
    return [{ d: YONG_GOOD[e][0], good: true, sys: '사주', when, text: `필요한 ${EL_NAME[e]} 기운이 들어와 ${YONG_GOOD[e][1]}`, mt: `${EL_NAME[e]} 기운이 채워지는 달`, own: 1, basis }];
  }
  if (u.gi != null && els.includes(u.gi)) {
    const g = GI_BAD[u.gi];
    return [{ d: g[0], good: false, sys: '사주', when, text: `넘치는 ${EL_NAME[u.gi]} 기운이 더해져 ${g[1]}`, avoid: g[2], mt: `${EL_NAME[u.gi]} 기운이 넘치는 달`, own: 1, basis }];
  }
  return [];
}

/**
 * 한 사람의 기간 신호 — { periodSignals, months[{key,label,from,signals}] }
 * 신호: { d 분야, good, sys 체계, text 본문, avoid?, basis 근거, when? 'YYYY-MM', symbol? }
 */
/** 들어온 글자(세운·월운)가 지금의 대운과 부딪히거나 맞물리는가 */
const DAEUN_HOW = { 정재: '모으는', 편재: '크게 벌이는', 정관: '자리를 굳히는', 편관: '책임이 무거운', 식신: '재주로 버는',
  상관: '틀을 벗어나려는', 정인: '배우고 기대는', 편인: '혼자 깊어지는', 비견: '내 힘으로 버티는', 겁재: '경쟁이 센' };
const DOMAIN_ON = { 재물: '돈 관리', 직장: '하던 일', 가정: '집안일과 몸', 이성: '사람 관계' };
function daeunSignals(rels, when, head, d, unit, dgod) {
  const x = (rels ?? []).find((v) => /^대운/.test(v.with) && (CLASH.test(v.kind) || MERGE.test(v.kind)));
  if (!x) return [];
  const bad = CLASH.test(x.kind);
  const flow = DAEUN_HOW[dgod] ? `${DAEUN_HOW[dgod]} 10년 흐름` : '지금의 10년 흐름';
  return [bad
    ? { d, good: false, sys: '사주', when, own: 1, noWhen: unit === '올해', mt: '10년 흐름과 부딪는 달', text: `${unit} 기운이 ${flow}과 부딪혀 ${DOMAIN_ON[d]} 계획이 자주 바뀌기 쉽습니다`, avoid: '큰 결정은 한꺼번에 몰지 말고 나눠서 하세요', basis: `${head} × ${x.with} ${x.kind}` }
    : { d, good: true, sys: '사주', when, own: 1, noWhen: unit === '올해', mt: '10년 흐름이 받쳐 주는 달', text: `${unit} 기운이 ${flow}과 맞물려 ${DOMAIN_ON[d]}에 힘이 실립니다`, basis: `${head} × ${x.with} ${x.kind}` }];
}

export function collectSignals(r) {
  const I = r.input;
  const gender = I.isMale ? 'male' : 'female';
  const W = readingWindow(r);
  const MY = mainYearOf(W);
  const low = lowConfidence(r);
  const Ys = W.years.map((y) => [y, safe(() => yearlyTiming(r, y))]).filter(([, Y]) => Y);
  const period = [];
  const months = [];
  let yearGod = null;
  let daeun = null;
  let yearPalace = null;
  const u = safe(() => usefulGod(r.chart));
  const dirsByYear = {};
  // 대운 십신 — 첫 해가 짧아 세운 줄을 건너뛰어도 월 문장에 쓸 수 있게 미리
  const dgod0 = /\((.+)\)/.exec(Ys.map(([, Y]) => Y.saju?.year?.daeun).find(Boolean) ?? '')?.[1];

  for (const [y, Y] of Ys) {
    const from = y === W.years[0] ? W.start : `${y}-01-01`;
    const to = y === W.years[W.years.length - 1] ? W.end : `${y}-12-31`;
    const longYear = (Date.parse(to) - Date.parse(from)) / 86400000 >= 60;

    // 사주 세운 — 그해가 기간에 두 달 이상 걸릴 때만
    const sy = Y.saju?.year;
    if (sy && longYear) {
      const head = `사주 ${y} 세운 ${sy.pillar}(${sy.god})`;
      if (!yearGod || y === MY) yearGod = sy.god;
      for (const s of sajuDomains(sy.god, gender, sy.branchGod)) period.push({ ...s, sys: '사주', when: `${y}`, basis: head });
      period.push(...yongSignals(u, sy.pillar, `${y}`, `사주 ${y} 세운 ${sy.pillar}`));
      period.push(...relSignals(sy.rel, '사주', `${y}`, head, sy.branchGod));
      period.push(...daeunSignals(sy.rel, `${y}`, head, GOD[sy.god]?.[0] ?? '직장', '올해', /\((.+)\)/.exec(sy.daeun ?? '')?.[1]));
      // 대운 — 지금 지나는 10년의 바탕(한 번만)
      const dg = /\((.+)\)/.exec(sy.daeun ?? '')?.[1];
      if (DAEUN[dg] && (!daeun || y === MY) && daeun?.god !== dg) {
        const D = DAEUN[dg];
        daeun = { pillar: sy.daeun.slice(0, 2), god: dg };
        period.push({ d: D[0], good: D[1], sys: '사주', when: `${y}`, own: 1, noWhen: true, text: D[2], avoid: D[3], basis: `사주 대운 ${sy.daeun}` });
      }
    }
    // 대운이 바뀌는 날 — 기간 안이면 그 달의 사건
    if (sy?.daeunTurn && sy.daeunTurn >= W.start && sy.daeunTurn <= W.end) {
      period.push({ d: '가정', good: false, sys: '사주', when: ym(sy.daeunTurn), date: sy.daeunTurn, strong: true, own: 0, mt: '10년 운이 바뀌는 달',
        text: '10년 운이 바뀌는 시점이라 생활의 큰 틀이 달라지기 쉽습니다', avoid: '바뀌는 앞뒤 석 달은 큰 계약·이사를 서두르지 마세요',
        basis: `사주 대운 전환 ${sy.daeunTurn} ${sy.daeun ?? ''}→${sy.nextDaeun ?? ''}` });
    }
    // 사주 월운 — 월별 세운 칸
    for (const m of Y.saju?.months ?? []) {
      const d0 = m.from.slice(0, 10);
      if (addDays(d0, 31) < W.start || d0 > W.end) continue;
      if (months.some((x) => x.from === d0)) continue;
      const head = `사주 ${d0}~ ${m.term} 월운 ${m.pillar}(${m.god})`;
      const sig = sajuDomains(m.god, gender, m.branchGod).map((s) => ({ ...s, sys: '사주', basis: head, when: ym(d0) }));
      sig.push(...relSignals(m.rel, '사주', ym(d0), head, m.branchGod));
      sig.push(...yongSignals(u, m.pillar, ym(d0), `사주 ${d0}~ 월운 ${m.pillar}`));
      sig.push(...daeunSignals(m.rel, ym(d0), head, GOD[m.god]?.[0] ?? '직장', '이달', daeun?.god ?? dgod0));
      months.push({ from: d0, term: m.term, god: m.god, signals: sig });
    }
    // 자미 유년 명궁 — 올해 명궁이 원국의 어느 궁에 떨어지는가(사람마다 다름)
    const ap = Y.ziwei?.annual?.원국궁;
    if (longYear && I.timeKnown !== false && YEAR_PALACE[ap] && (!yearPalace || y === MY)) {
      const P = YEAR_PALACE[ap];
      const at = Y.ziwei.palaces?.find((x) => x.유년궁 === '명궁');
      const star = (at?.stars ?? []).find((x) => STAR_HOW[x])
        ?? (Y.ziwei.palaces?.find((x) => x.유년궁 === '천이궁')?.stars ?? []).find((x) => STAR_HOW[x]);
      yearPalace = { palace: ap, star };
      period.push({ d: P[0], good: P[1], sys: '자미', when: `${y}`, own: 1, noWhen: true, text: P[2], avoid: P[4], symbol: low,
        basis: `자미 ${y} 유년 명궁 ${Y.ziwei.annual.명궁} = 원국 ${ap}${star ? ` · 주성 ${star}` : ''}` });
    }
    // 자미 유년 재백·관록·질액·부처궁 주성 — 올해 각 분야를 어떤 방식으로 다뤄야 하는가(원국 성격이 아니라 그해 궁)
    if (y === MY && I.timeKnown !== false) period.push(...safe(() => annualLeads(Y.ziwei?.palaces, y, low), []));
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
        period.push({ d: N[0], good: true, sys: '서양', when: ym(ex), date: ex, text: `${N[1]}에서 ${JUP[a.aspect] ?? '도움과 기회가 커지는'} 시기입니다`, mt: '기회가 커지는 달', basis: `서양 트랜짓 목성 ${a.aspect} 출생 ${a.natal} (정확 ${ex})` });
      } else if (SLOW[a.mover] && HARD.has(a.aspect)) {
        period.push({ d: N[0], good: false, sys: '서양', when: ym(ex), date: ex, text: `${N[1]}에 ${SLOW[a.mover][0]}`, avoid: SLOW[a.mover][1], mt: '버텨 내는 달', basis: `서양 트랜짓 ${a.mover} ${a.aspect} 출생 ${a.natal} (정확 ${ex})` });
      }
    }
    // 서양 일식·월식 — 출생점에 닿을 때만
    for (const e of Y.eclipses ?? []) {
      if (!e.personalHit || e.date < W.start || e.date > W.end) continue;
      const hit = e.hits?.[0];
      const N = NATAL[hit?.natal] ?? ['가정', '생활'];
      period.push({ d: N[0], good: false, sys: '서양', when: ym(e.date), date: e.date, strong: true, text: `${N[1]}에 방향이 바뀌는 일이 생기기 쉽습니다`, avoid: '이 무렵에는 새로 시작하기보다 정리부터 하세요',
        basis: `서양 ${e.date} ${e.eclipseType ?? ''}${e.kind} ${e.point} × 출생 ${(e.hits ?? []).map((x) => `${x.natal} ${x.aspect} ${x.orb}°`).join('·')}` });
    }
    // 베딕 안타르다샤(기간 안에 걸친 것)
    const ads = [...(Y.vedic?.now ?? []), ...(Y.vedic?.changes ?? [])].filter((x) => x.level === 'AD' && x.to >= W.start && x.from <= W.end);
    for (const a of ads) {
      if (period.some((p) => p.adKey === `${a.lord}${a.from}`)) continue;
      const H = HOUSE[a.placed];
      if (!H) continue;
      period.push({ d: H[0], good: H[1], sys: '베딕', when: ym(a.from < W.start ? W.start : a.from), date: a.from < W.start ? W.start : a.from, text: H[2], avoid: H[3], symbol: low, adKey: `${a.lord}${a.from}`,
        basis: `베딕 AD ${a.lord} ${a.from}~${a.to} · ${a.placed}하우스 배치${a.owns?.length ? `·${a.owns.join('·')}하우스 주인` : ''}${low ? ' (저신뢰)' : ''}` });
    }
    // 베딕 목성·토성 이동 — 달 기준 하우스(라그나와 무관)
    for (const g of Y.vedic?.ingress ?? []) {
      if (!g.date || g.date < W.start || g.date > W.end || g.kind === '1월 1일 위치') continue;
      const h = g.house_moon;
      if (g.planet === '목성' && [2, 5, 7, 9, 11].includes(h)) {
        const H = HOUSE[h];
        period.push({ d: H[0], good: true, sys: '베딕', when: ym(g.date), date: g.date, text: H[2], basis: `베딕 목성 ${g.sign} 진입 ${g.date} · 달에서 ${h}번째` });
      } else if (g.planet === '토성' && [12, 1, 8].includes(h)) {
        period.push({ d: '가정', good: false, sys: '베딕', when: ym(g.date), date: g.date, text: '몸과 마음이 무거워지기 쉬운 시기에 들어섭니다', avoid: '일을 늘리지 말고 쉬는 시간을 일정에 먼저 넣으세요', basis: `베딕 토성 ${g.sign} 진입 ${g.date} · 달에서 ${h}번째` });
      }
    }
    // 구성 — 연반
    if (longYear && Y.gujeong) {
      if (Y.gujeong.centerPalace) {
        period.push({ d: '가정', good: false, sys: '구성', when: `${y}`, text: '이사·이직처럼 자리를 옮기는 일은 결과가 흔들리기 쉽습니다', avoid: '꼭 옮겨야 하면 길한 방향을 고르고 날짜를 넉넉히 잡으세요', basis: `구성 ${y} 본명성 중궁` });
      }
      const dirs = safe(() => yearDirections(I.sajuYear, y));
      if (dirs) dirsByYear[y] = dirs;
      if (dirs?.good?.length) {
        period.push({ d: '가정', good: true, sys: '구성', when: `${y}`, noScore: true, text: `이사·여행 방향은 ${dirs.good.map((x) => x.dir).join('·')}쪽이 낫습니다`,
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
  // 도와주는 사람의 성씨는 용신 오행(없으면 가장 약한 오행) — 가장 약한 오행만 쓰니 목·화에 몰렸다(2026-12-08)
  const helpEl = u?.yong != null ? '목화토금수'[u.yong] : weak;
  if (weak && ELEM[weak]) {
    const E = ELEM[weak];
    period.push({ d: '직장', good: true, sys: '상징', symbol: true, text: `${E.job} 쪽 일이 부족한 기운을 채워 줍니다`, basis: `사주 오행 ${weak} 가장 적음(${counts[0][1]}) → 업종 대응` });
    period.push({ d: '가정', good: false, sys: '상징', symbol: true, text: `${E.body} 쪽을 먼저 챙기는 편이 좋습니다`, avoid: '피곤하다 싶으면 미루지 말고 검진을 받으세요', basis: `사주 오행 ${weak} 가장 적음 → 장부 대응` });
    const H = ELEM[helpEl] ?? E;
    period.push({ d: '이성', good: true, sys: '상징', symbol: true, text: `성씨 첫소리가 ${H.init}인 사람과 말이 잘 통하기 쉽습니다`, basis: `발음오행 ${helpEl}${u?.yong != null ? '(용신)' : '(가장 약한 오행)'} → ${H.init}` });
  }


  months.sort((a, b) => (a.from < b.from ? -1 : 1));
  // 기준일 전에 끝난 절기월은 뺀다(다음 절기가 기준일 이전·당일에 시작)
  while (months.length > 1 && months[1].from <= W.start) months.shift();
  for (const m of months) m.when = ym(m.from);
  // 달 단위 사건(트랜짓·식·다샤)을 그 달 칸에도 붙인다
  for (const s of period) {
    if (!s.date) continue;
    const m = [...months].reverse().find((x) => x.from <= s.date);
    if (m) m.signals.push({ ...s, when: m.when, event: true });
  }
  return { window: W, low, pyear, pYear: pY, yearGod, daeun, yearPalace, helpEl, hee: u?.hee ?? null, gi: u?.gi ?? null, yong: u?.yong ?? null, period, months, dirsByYear, weak };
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

// ─── 리포트 재료 — 점수·제목·행운 포인트 ─────────────────────
const RANK = { 강: 0, 중: 1, 상징: 2 };
const W8 = { 강: 1.5, 중: 1, 상징: 0.4 };
const byRank = (all) => (a, b) => RANK[strengthOf(all, a)] - RANK[strengthOf(all, b)];
/** 같은 문장은 한 번만 — 해가 바뀌어 되풀이된 것은 첫 줄만 */
const uniq = (xs) => xs.filter((x, i) => xs.findIndex((y) => y.text === x.text && y.good === x.good) === i);
/** 점수 곡선 — 끝에서 뭉치지 않게(예전 50+k·v 를 잘라 쓰니 22점·88점이 흔했다) */
const TOTAL_MID = 55, TOTAL_SHIFT = 4.3, TOTAL_SCALE = 10; // 무작위 120명 원점수 평균 4.3·표준편차 4.3(2026-12-08 대운·유년 명궁 반영 후) → 종합 점수 표준편차 약 13
const curve = (v, scale) => Math.round(50 + 40 * Math.tanh(v / scale));
const whenText = (w) => (!w ? '' : w.length === 4 ? `${Number(w)}년` : `${Number(w.slice(5, 7))}월 무렵`);
// 누구나 일간 10가지로만 갈리는 십신 문장(common)은 절반 무게 — 사람마다 다른 신호가 점수를 가르게
const net = (all, xs) => xs.reduce((n, s) => n + (s.noScore ? 0 : (s.good ? 1 : -1) * W8[strengthOf(all, s)] * (s.common ? 0.5 : 1)), 0);
/** 그 사람에게만 해당하는 정도 — 사건 0 · 대운·용신·유년 명궁 1 · 원국 자리 관계 2 · 그 밖 2 · 십신 공통 문장 3 */
const own = (x) => (x.event ? 0 : x.own ?? (x.common ? 3 : 2));

/** 흉 신호가 없는 분야의 할 일 — 좋은 흐름이 든 달에 붙인다 */
const GOOD_TIP = { 재물: '저축·투자 목표를 한 단계 올려 잡으세요', 직장: '미뤄 둔 제안이나 지원서를 내세요', 가정: '이사·수리 같은 집안 큰일을 잡으세요', 이성: '소개·모임 자리를 먼저 만드세요' };
const DOMAIN_NAME = { 재물: '재물', 직장: '직장·사업', 가정: '가정·건강', 이성: '이성·대인관계' };
const KEYWORD = { 재물: '재물 상승', 직장: '일의 인정', 가정: '집과 몸의 안정', 이성: '관계의 결실' };
const PTITLE = {
  1: '새로 시작하는 해', 2: '함께 맞춰 가는 해', 3: '드러내고 알리는 해', 4: '기초를 다지는 해', 5: '변화가 많은 해',
  6: '집과 책임을 챙기는 해', 7: '돌아보고 배우는 해', 8: '심은 만큼 거두는 해', 9: '매듭짓고 넘어가는 해',
};
/** 달 제목 — 그달 사주 십신이 기본, 흐름이 반대로 크면 분야 제목 */
const GOD_TITLE = {
  정재: '꾸준히 모이는 돈', 편재: '돈이 도는 달', 정관: '인정받는 달', 편관: '무거운 압박', 식신: '재주가 빛나는 달',
  상관: '말조심', 정인: '문서와 도움', 편인: '쉬어 가는 달', 비견: '나가는 돈 주의', 겁재: '지출 경계',
};
const DOMAIN_MONTH = {
  true: { 재물: '돈이 도는 달', 직장: '일이 풀리는 달', 가정: '편안해지는 달', 이성: '가까워지는 달' },
  false: { 재물: '지출 조심', 직장: '일의 압박', 가정: '몸과 집 조심', 이성: '말다툼 조심' },
};
const sentence = (t) => (/[.!?]$/.test(t) ? t : `${t}.`);
/**
 * 지침 10 — 단정형. 규칙표의 '~기 쉽습니다'를 '~ㅂ니다/~습니다'로 바꿔 쓴다(생기기 쉽습니다 → 생깁니다, 늘기 → 늡니다, 쌓이기 → 쌓입니다)
 */
function decisive(t) {
  return t.replace(/([가-힣]+)기 쉽습니다/g, (_, w) => {
    const c = w.charCodeAt(w.length - 1) - 0xac00;
    const jong = c % 28;
    const head = w.slice(0, -1);
    if (jong === 0) return `${head}${String.fromCharCode(0xac00 + c + 17)}니다`; // 받침 없음 → ㅂ
    if (jong === 8) return `${head}${String.fromCharCode(0xac00 + c - 8 + 17)}니다`; // ㄹ → ㅂ
    return `${w}습니다`;
  });
}
const tagged = (all, s, when = true) => ({ text: decisive(`${when && s.when && !s.noWhen ? `${whenText(s.when)} ` : ''}${s.text}`), tag: strengthOf(all, s) });

function monthRows(S) {
  let prevTitle = '';
  return S.months.map((m, i) => {
    const sig = uniq(m.signals);
    const all = m.signals;
    const score = curve(net(all, sig), 4);
    const godGood = GOD[m.god]?.[1];
    // 제목 — 그 사람에게만 해당하는 신호(대운·용신·원국 자리·사건) 가운데 그달 방향과 맞는 것이 먼저, 없을 때만 십신 제목
    // 바로 앞 달과 같은 제목은 피한다(느린 행성 사건이 몇 달 이어질 때)
    const mine = sig.filter((s) => s.mt && s.mt !== prevTitle && (s.good === (score >= 50))).sort((a, b) => own(a) - own(b) || byRank(all)(a, b))[0];
    let title = mine?.mt ?? GOD_TITLE[m.god] ?? '';
    if (sig.some((s) => s.strong && !s.mt)) title = '전환점의 달';
    else if (!mine && godGood !== undefined && (score >= 60) !== godGood && Math.abs(score - 50) >= 14) {
      const by = DOMAINS.map((d) => [d, net(all, sig.filter((s) => s.d === d))]).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]))[0];
      title = DOMAIN_MONTH[by[1] > 0][by[0]];
    }
    // 그 사람에게만 해당하는 신호를 먼저, 일간만 같으면 누구나 받는 십신 문장은 뒤로
    const pick = (xs) => xs.sort((a, b) => own(a) - own(b) || byRank(all)(a, b)).slice(0, 2);
    const goods = pick(sig.filter((s) => s.good));
    const bads = pick(sig.filter((s) => !s.good));
    prevTitle = title;
    const next = S.months[i + 1]?.from;
    const [yy, mm, dd] = m.from.split('-').map(Number);
    const repeat = S.months.some((x, k) => k !== i && Number(x.from.slice(5, 7)) === mm);
    const mainY = mainYearOf(S.window);
    return {
      from: m.from, label: repeat && yy !== mainY ? `${yy}년 ${mm}월` : `${mm}월`, month: mm,
      range: `${m.from.slice(0, 4)}.${p2(mm)}.${p2(dd)}–${next ? `${next.slice(5, 7)}.${p2(Number(next.slice(8, 10)) - 1)}` : ''}`,
      title, score,
      lines: [...goods, ...bads].map((s) => tagged(all, s, false)),
      lead: tagged(all, (score >= 50 ? goods[0] ?? bads[0] : bads[0] ?? goods[0]) ?? { text: '' }, false),
      avoid: bads.find((s) => s.avoid)?.avoid ?? '',
      basis: [...new Set(m.signals.map((s) => s.basis))],
      signals: sig,
    };
  });
}

/** 제목 — 세운 십신(어떻게) × 가장 강한 분야(무엇을), 모두 약하면 가장 약한 분야를 지키는 꼴. 10×8 가지 */
const GOD_HOW = {
  정재: '차곡차곡 쌓아', 편재: '크게 움직여', 정관: '자리를 굳혀', 편관: '버티며 단단해져', 식신: '재주를 펼쳐',
  상관: '틀을 깨고', 정인: '배우고 채워', 편인: '홀로 깊어져', 비견: '내 힘으로 서서', 겁재: '경쟁을 뚫고',
};
const DOMAIN_WIN = { 재물: '재물을 키우는 해', 직장: '일에서 인정받는 해', 가정: '집과 몸을 다지는 해', 이성: '인연을 맺는 해' };
const DOMAIN_KEEP = { 재물: '지출을 지키는 해', 직장: '일의 고비를 넘는 해', 가정: '몸과 집을 돌보는 해', 이성: '관계를 다듬는 해' };
function yearTitle(god, ranked, yp) {
  // 출생 시각을 알면 유년 명궁(원국 궁 12 × 주성 14) — 일간이 같아도 사람마다 갈린다
  // 그 궁의 분야 점수가 낮으면 '지키는' 끝말 — 12 × 2
  if (yp && YEAR_PALACE[yp.palace]) {
    const dom = ranked.find((x) => x.d === YEAR_PALACE[yp.palace][0]);
    const end = dom && dom.score < 50 ? YEAR_PALACE_KEEP[yp.palace] : YEAR_PALACE[yp.palace][3];
    return `${STAR_HOW[yp.star] ?? GOD_HOW[god] ?? ''} ${end}`.trim();
  }
  const best = ranked[0], worst = ranked[ranked.length - 1];
  const end = best.score >= 55 ? DOMAIN_WIN[best.d] : DOMAIN_KEEP[worst.d];
  return GOD_HOW[god] ? `${GOD_HOW[god]} ${end}` : end;
}

/** 방위 오행(후천팔괘) — 동·남동 목, 남 화, 남서·북동 토, 서·북서 금, 북 수 */
const DIR_EL = { 동: 0, 남동: 0, 남: 1, 남서: 2, 북동: 2, 서: 3, 북서: 3, 북: 4 };
/** 행운의 방향 — 구성 연반의 길방(같은 해에 태어난 사람은 같다)을 용신·희신 방위 순으로 고른다 */
function luckyDirs(dirs, yong, hee) {
  const rank = (d) => (DIR_EL[d] === yong ? 0 : DIR_EL[d] === hee ? 1 : 2);
  return (dirs?.good ?? []).map((x) => x.dir).sort((a, b) => rank(a) - rank(b)).slice(0, 2);
}
/** 몸 관리 — 가장 약한 오행의 장부, 넘치는(기신) 오행이 다르면 그 장부도 */
function bodyText(S) {
  const w = ELEM[S.weak]?.body;
  const g = S.gi != null ? ELEM['목화토금수'[S.gi]]?.body : null;
  if (!w) return g ?? '—';
  return g && g !== w ? `${w}(약한 쪽) · ${g}(넘치는 쪽)` : w;
}
/** 천을귀인 — 일간으로 정해지는 '도와주는 사람' 띠 두 개(甲戊庚 丑未 · 乙己 子申 · 丙丁 亥酉 · 辛 寅午 · 壬癸 巳卯) */
const GWIIN = [[1, 7], [0, 8], [11, 9], [11, 9], [1, 7], [0, 8], [1, 7], [2, 6], [5, 3], [5, 3]];
const ANIMAL = ['쥐', '소', '범', '토끼', '용', '뱀', '말', '양', '원숭이', '닭', '개', '돼지'];
function helperText(r, el) {
  const g = GWIIN[r.chart?.dayStem];
  const parts = [g ? `${g.map((b) => ANIMAL[b]).join('·')}띠` : null, ELEM[el] ? `${ELEM[el].init} 성씨` : null].filter(Boolean);
  return parts.join(' · ') || '—';
}

/** 한 사람의 리포트 재료 */
export function buildReport(r) {
  const S = collectSignals(r);
  const all = S.period;
  const months = monthRows(S);
  const W = S.window;
  const mainYear = mainYearOf(W);
  // 분야 점수 — 기간 신호 + 달 신호(절반 무게)
  const domains = DOMAINS.map((d) => {
    const ps = uniq(all.filter((s) => s.d === d));
    const ms = months.flatMap((m) => m.signals.filter((s) => s.d === d && !s.event));
    const v = net(all, ps) + 0.35 * ms.reduce((n, s) => n + (s.good ? 1 : -1), 0);
    // 타고난 바탕(자미 원국) 한 줄을 맨 앞에 — 같은 해의 공통 신호만으로는 사람마다 글이 비슷했다
    // 지침 9 — 분야마다 길 신호와 흉 신호를 같은 비중으로(각 3줄). 올해 그 분야를 다루는 방식(자미 유년 궁) 한 줄을 맨 앞에
    const good = [...ps.filter((s) => s.lead), ...ps.filter((s) => s.good && !s.lead).sort((a, b) => own(a) - own(b) || byRank(all)(a, b))].slice(0, 3);
    const bad = ps.filter((s) => !s.good).sort((a, b) => own(a) - own(b) || byRank(all)(a, b)).slice(0, 3);
    const tg = (s) => tagged(all, s, !s.lead);
    return {
      d, name: DOMAIN_NAME[d], score: curve(v, 7), raw: v,
      good: good.map(tg), bad: bad.map(tg),
      // 지침 11 — 피할 행동에 시기(월)를 붙인다
      tip: (() => { const b = bad.find((s) => s.avoid && s.when?.length === 7) ?? ps.filter((s) => !s.good && s.avoid && s.when?.length === 7).sort((x, z) => own(x) - own(z))[0] ?? bad.find((s) => s.avoid); if (!b) { const g = ps.filter((s) => s.good && s.when?.length === 7 && !s.noScore).sort((x, z) => own(x) - own(z))[0]; return g ? `${whenText(g.when)}에 ${GOOD_TIP[d]}` : `${GOOD_TIP[d]} — 올해는 막는 흐름이 없습니다`; } return b.when?.length === 7 ? `${whenText(b.when)}에는 ${b.avoid.replace(/^이 무렵에는 /, '')}` : b.avoid; })(),
      basis: [...new Set(ps.map((s) => s.basis))],
      lead: (good[0] ?? bad[0])?.text ?? '',
    };
  });
  const ranked = [...domains].sort((a, b) => b.score - a.score);
  for (const x of domains) {
    const rank = ranked.indexOf(x);
    x.headline = rank === 0 ? '네 분야 중 가장 강합니다.' : rank === 3 && x.score < 55 ? '네 분야 중 가장 조심할 쪽입니다.'
      : x.score >= 55 ? '좋은 기운이 조금 더 큽니다.' : '조심할 기운이 조금 더 큽니다.';
  }
  const byScore = [...months].sort((a, b) => b.score - a.score);
  const best = byScore.slice(0, 3), worst = [...byScore].reverse().slice(0, 3);
  const peak = best[0], low = worst[0];
  // 종합 — 달 평균·분야 평균은 50 근처로 모여 사람마다 점수가 비슷했다(2026-12-07 피드백). 평균에서 벗어난 만큼을 늘려 쓴다
  const rawTotal = 0.6 * (months.reduce((n, m) => n + m.score, 0) / (months.length || 1) - 50) + 0.4 * (ranked.reduce((n, x) => n + x.score, 0) / 4 - 50);
  const total = Math.round(TOTAL_MID + 38 * Math.tanh((rawTotal - TOTAL_SHIFT) / TOTAL_SCALE));
  const one = low && peak && low.from < peak.from
    ? `${low.label}만 잘 넘기면 <b>${peak.label}에 한 해의 정점</b>을 맞습니다.`
    : `<b>${peak?.label}에 한 해의 정점</b>을 맞고, ${low?.label}에는 속도를 늦추는 편이 좋습니다.`;
  const money = [...months].sort((a, b) => net(b.signals, b.signals.filter((s) => s.d === '재물')) - net(a.signals, a.signals.filter((s) => s.d === '재물'))).slice(0, 2);
  const dirs = S.dirsByYear[mainYear] ?? Object.values(S.dirsByYear)[0];
  const E = ELEM[S.weak];
  return {
    window: W, year: mainYear, low: S.low, total, rawTotal,
    title: `${mainYear}년, ${yearTitle(S.yearGod, ranked, S.yearPalace)}`,
    one: `${one} 가장 힘이 실리는 쪽은 <b>${ranked[0].name}</b>입니다.${PTITLE[S.pYear] ? ` 큰 흐름으로는 ${PTITLE[S.pYear]}입니다.` : ''}`,
    keys: { best: best.map((m) => m.label), worst: worst.map((m) => m.label), keyword: ranked.slice(0, 2).map((x) => KEYWORD[x.d]) },
    lucky: [
      ['행운의 방향', luckyDirs(dirs, S.yong, S.hee).join('·') || '—'],
      ['도와주는 사람', helperText(r, S.helpEl)],
      ['돈이 크게 도는 달', money.map((m) => m.label).join(' · ')],
      ['몸 관리 포인트', bodyText(S)],
    ],
    domains, months, peak: peak?.from, lowest: low?.from,
    pyear: S.pyear, totalBasis: [S.pyear?.basis, GWIIN[r.chart?.dayStem] ? `사주 천을귀인 일간 ${STEMS[r.chart.dayStem]} → ${GWIIN[r.chart.dayStem].map((x) => BRANCHES[x]).join('·')} · 성씨 발음오행 ${S.helpEl ?? '—'}` : null, ...(dirs ? [`구성 ${mainYear} 길방 ${dirs.good.map((x) => x.dir).join('·')} / 흉방 ${(dirs.bad ?? []).map((x) => x.dir).join('·')}`] : [])].filter(Boolean),
  };
}

// ─── 그리기 — 책도장 팔레트(style.css .jr-*) ──────────────────
const TAGC = { 강: 'k', 중: 'm', 상징: 's' };
const sup = (t) => `<sup class="jr-t jr-t-${TAGC[t]}">${t}</sup>`;
const para = (x) => `<p>${esc(sentence(x.text))}${sup(x.tag)}</p>`;
const tone = (v) => (v >= 55 ? 'good' : 'bad');

function ring(v, size, stroke, cls = '') {
  const r = (size - stroke) / 2, c = 2 * Math.PI * r;
  return `<svg class="jr-ring ${cls}" viewBox="0 0 ${size} ${size}" aria-hidden="true">
    <circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" class="jr-ring-bg" stroke-width="${stroke}"/>
    <circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" class="jr-ring-v jr-${tone(v)}" stroke-width="${stroke}" stroke-linecap="round"
      stroke-dasharray="${(c * v / 100).toFixed(1)} ${c.toFixed(1)}" transform="rotate(-90 ${size / 2} ${size / 2})"/></svg>`;
}

/** 월별 물결 — 고정 viewBox SVG(화면 폭에 맞춰 늘어난다) */
function wave(months, label) {
  const W = 640, H = 230, L = 18, R = 18, T = 28, B = 34, n = months.length;
  if (!n) return '';
  const iw = W - L - R, ih = H - T - B;
  const x = (i) => L + iw * (i + 0.5) / n, y = (v) => T + ih * (1 - (v - 20) / 72);
  const p = months.map((m, i) => [x(i), y(m.score)]);
  let d = `M${p[0][0].toFixed(1)},${p[0][1].toFixed(1)}`;
  for (let i = 1; i < n; i++) { const a = p[i - 1], b = p[i], cx = ((a[0] + b[0]) / 2).toFixed(1); d += ` C${cx},${a[1].toFixed(1)} ${cx},${b[1].toFixed(1)} ${b[0].toFixed(1)},${b[1].toFixed(1)}`; }
  const base = T + ih;
  const dots = p.map((q, i) => `<circle cx="${q[0].toFixed(1)}" cy="${q[1].toFixed(1)}" r="6" class="jr-dot jr-${tone(months[i].score)}"/>`
    + `<text x="${q[0].toFixed(1)}" y="${H - 8}" text-anchor="middle" class="jr-ax">${months[i].month}</text>`).join('');
  return `<svg class="jr-wave" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(label)}">
    <path d="${d} L${p[n - 1][0].toFixed(1)},${base} L${p[0][0].toFixed(1)},${base}Z" class="jr-area"/>
    <line x1="${L}" x2="${W - R}" y1="${y(55).toFixed(1)}" y2="${y(55).toFixed(1)}" class="jr-mid"/>
    <path d="${d}" fill="none" class="jr-line"/>${dots}</svg>`;
}

const LEGEND = `<p class="jr-legend">문장 끝 작은 표시는 판정의 확신도예요. ${sup('강')} 여러 점술이 같은 쪽을 가리킴 · ${sup('중')} 한 가지 점술의 근거 · ${sup('상징')} 상징을 풀어 낸 재미용 해석</p>`;

function cover({ who, title, one, score, scoreLabel, keys }) {
  return `<section class="jr-cover">
    <div class="jr-cv"><div>
      <p class="jr-who">${esc(who)}</p>
      <h3 class="jr-title">${esc(title)}</h3>
      <p class="jr-one">${one}</p>
    </div>
    <div class="jr-big" aria-label="${esc(scoreLabel)} ${score}점">${ring(score, 160, 14, 'jr-ring-big')}<div class="jr-big-n"><b>${score}</b><span>${esc(scoreLabel)}</span></div></div></div>
    <div class="jr-keys">${keys.map(([k, v]) => `<div class="jr-key"><small>${esc(k)}</small><b>${esc(v)}</b></div>`).join('')}</div>
  </section>`;
}

function flowCard(title, hint, months, lucky, legend) {
  const top = [...months].sort((a, b) => b.score - a.score)[0], lo = [...months].sort((a, b) => a.score - b.score)[0];
  return `<section class="jr-card">
    <h4 class="jr-h">${esc(title)}</h4><p class="jr-hint">${esc(hint)}</p>
    ${wave(months, `월별 흐름. ${top?.label ?? ''}이 가장 높고 ${lo?.label ?? ''}이 가장 낮습니다.`)}
    <p class="jr-legend2"><span><i class="jr-good"></i>${esc(legend[0])}</span><span><i class="jr-bad"></i>${esc(legend[1])}</span></p>
    <div class="jr-lucky">${lucky.map(([k, v]) => `<div class="jr-lk"><small>${esc(k)}</small><b>${esc(v)}</b></div>`).join('')}</div>
  </section>`;
}

function domainCard(x, labels = ['좋은 기운', '조심할 기운']) {
  return `<section class="jr-card">
    <div class="jr-sec"><div class="jr-mini">${ring(x.score, 88, 9)}<b class="jr-${tone(x.score)}-t">${x.score}</b></div>
      <div><p class="jr-lab">${esc(x.name)} · ${labels[0]} ${x.score} : ${labels[1]} ${100 - x.score}</p><h4 class="jr-h">${esc(x.headline)}</h4></div></div>
    <div class="jr-two">
      <div class="jr-box jr-box-good"><h5>좋은 흐름</h5>${x.good.map(para).join('') || '<p>길 신호 없음 — 이 분야에서 밀어 주는 흐름은 보이지 않습니다.</p>'}</div>
      <div class="jr-box jr-box-bad"><h5>조심할 흐름</h5>${x.bad.map(para).join('') || '<p>흉 신호 없음 — 이 분야에서 막는 흐름은 보이지 않습니다.</p>'}</div>
    </div>
    <p class="jr-tip"><b>이렇게 하세요</b><span>${esc(sentence(x.tip))}</span></p>
  </section>`;
}

function monthCards(months, { peak, lowest, peakLabel = '올해 최고의 달', lowLabel = '가장 조심할 달' } = {}) {
  return `<div class="jr-grid">${months.map((m) => {
    const cls = m.from === peak ? ' jr-top' : m.from === lowest ? ' jr-low' : '';
    const badge = m.from === peak ? `<span class="jr-badge jr-badge-good">${peakLabel}</span>` : m.from === lowest ? `<span class="jr-badge jr-badge-bad">${lowLabel}</span>` : '';
    const body = m.lines.map((x) => `${esc(sentence(x.text))}${sup(x.tag)}`).join(' ') + (m.avoid ? ` ${esc(sentence(m.avoid))}` : '');
    return `<article class="jr-mo${cls}">
      <div class="jr-mh"><b>${esc(m.label)}</b><span>${esc(m.range)}</span></div>${badge}
      <h5>${esc(m.title)}</h5>
      <div class="jr-barrow"><div class="jr-bar"><i class="jr-${tone(m.score)}" style="width:${m.score}%"></i></div><span class="jr-${tone(m.score)}-t">${m.score}점</span></div>
      <p>${body || '큰 신호 없이 지나가는 달이에요.'}</p></article>`;
  }).join('')}</div>`;
}

function basisBlock(groups) {
  return `<details class="jr-basis"><summary>판정 근거 보기 (전문가용 부록)</summary>${groups.filter(([, xs]) => xs.length)
    .map(([h, xs]) => `<h5>${esc(h)}</h5><p>${xs.map(esc).join(' / ')}</p>`).join('')}</details>`;
}

const NOTE = `<p class="rp-note">출생 정보로 계산한 사주·자미두수·서양 점성술·인도 점성술·구성기학·수비학 값을 정해진 규칙으로 모은 재미용 풀이예요.
  현실의 직업·재산·관계 정보는 반영하지 않았고, 과학적으로 검증된 예측이 아니에요. 중요한 결정은 실제 상황과 전문가 조언을 우선해 주세요.</p>`;

function personBody(R) {
  const lowNote = R.low ? '<p class="jr-hint">출생 시각이 불확실하거나 별자리 경계에 걸려, 시각에 기대는 풀이는 [상징]으로 낮춰 적었어요.</p>' : '';
  return `${flowCard('한 해 운의 흐름', `${R.window.start.replace(/-/g, '.')}부터 ${R.window.end.slice(0, 7).replace('-', '년 ')}월까지, 달마다 좋은 기운이 얼마나 강한지 점수로 나타냈어요.`,
      R.months, R.lucky, ['좋은 기운이 큰 달', '조심이 필요한 달'])}
    ${LEGEND}${lowNote}
    ${R.domains.map((x) => domainCard(x)).join('')}
    <section class="jr-card"><h4 class="jr-h">월별 운세</h4><p class="jr-hint">달은 24절기 기준이에요. 예를 들어 3월은 경칩(3월 6일 무렵)부터 청명 전날까지예요.</p>
      ${monthCards(R.months, { peak: R.peak, lowest: R.lowest })}</section>
    <section class="jr-card">${basisBlock([['총론', R.totalBasis], ...R.domains.map((x) => [x.name, x.basis]), ['월별', R.months.map((m) => `${m.from.slice(0, 7)}: ${m.basis.join(' · ') || '신호 없음'}`)]])}</section>`;
}

/** 개인 명반 풀이 HTML — 표지 · 흐름 · 분야 카드 · 월별 카드 · 근거 */
export function renderJichimReading(r, name = '') {
  try {
    const R = buildReport(r);
    return `<section class="sz jr" aria-label="명반 풀이">
      ${cover({
        who: `${name ? `${name} 님 · ` : ''}${R.year}년 운세 · ${R.window.start.replace(/-/g, '.')} 기준`,
        title: R.title, one: R.one, score: R.total, scoreLabel: '종합 운세 점수',
        keys: [['가장 좋은 달', R.keys.best.join(' · ')], ['조심할 달', R.keys.worst.join(' · ')], ['올해의 키워드', R.keys.keyword.join(' · ')]],
      })}
      ${personBody(R)}${NOTE}</section>`;
  } catch (err) { console.warn('jichim reading', err); return ''; }
}

// ─── 궁합 ─────────────────────────────────────────────────
const SYN = ['태양', '달', '금성', '화성', '토성'];
const SYN_ASPECTS = [[0, '합'], [60, '육각'], [90, '사각'], [120, '삼각'], [180, '대각']];
const SYN_TEXT = {
  '금성화성': ['서로 끌리는 힘이 강합니다', '끌리는 만큼 부딪칠 때도 세게 부딪칩니다', '다툰 날에는 그날 안에 결론 내려 하지 마세요'],
  '태양달': ['한 사람이 이끌고 다른 사람이 편히 따르는 짝입니다', '생활 습관과 기분이 엇갈리기 쉽습니다', '집안일·생활 규칙은 말로 미리 정해 두세요'],
  '달달': ['마음이 편안하게 통하기 쉽습니다', '기분이 서로 엇갈리는 날이 잦기 쉽습니다', '기분 상한 날에는 큰 이야기를 미루세요'],
  '금성금성': ['좋아하는 것과 취향이 잘 맞습니다', '취향이 달라 데이트·소비에서 엇갈리기 쉽습니다', '돈 쓰는 기준은 미리 맞춰 두세요'],
  '태양태양': ['서로를 있는 그대로 알아보기 쉽습니다', '자존심이 정면으로 부딪치기 쉽습니다', '누가 먼저 사과할지 다투지 말고 먼저 말 거는 쪽을 정해 두세요'],
  '토성': ['크게 싸워도 쉽게 놓지 않는 책임감 있는 관계입니다', '한쪽이 다른 쪽을 답답하게 느끼기 쉽습니다', '잔소리보다 부탁하는 말투를 쓰세요'],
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
      const good = name === '육각' || name === '삼각' || (name === '합' && key !== '토성' && key !== '태양태양');
      const T = SYN_TEXT[key];
      out.push({ d: '이성', good, sys: '서양', text: good ? T[0] : T[1], avoid: good ? undefined : T[2], basis: `시너스트리 A ${x}–B ${y} ${name} ${orb.toFixed(1)}°`, orb });
    }
  }
  return out.sort((a, b) => a.orb - b.orb).slice(0, 5);
}
const SEAT_PAIR = [
  ['dayBranch', '일지', '이성', '함께 사는 생활의 호흡이 잘 맞습니다', '함께 지낼수록 생활 습관이 부딪치기 쉽습니다', '집안일·잠·식사 시간 같은 규칙을 먼저 정하세요'],
  ['yearBranch', '년지', '가정', '서로의 집안과 어울리기 쉽습니다', '집안끼리 생각이 달라 신경 쓸 일이 생기기 쉽습니다', '집안 문제는 각자 자기 집 쪽을 맡아 이야기하세요'],
  ['monthBranch', '월지', '재물', '일하는 방식과 돈 감각이 비슷합니다', '일·돈 쓰는 방식이 달라 부딪치기 쉽습니다', '공동 지출 기준을 숫자로 정해 두세요'],
];
function pairSignals(rA, rB) {
  const a = rA.input, b = rB.input;
  const out = [];
  const sp = stemPair(a.dayStem, b.dayStem);
  if (sp) out.push(sp.good
    ? { d: '이성', good: true, sys: '사주', text: '타고난 중심 기운이 서로 합을 이뤄 처음부터 끌리고 마음을 맞추기 쉽습니다', basis: `일간 ${STEMS[a.dayStem]}${STEMS[b.dayStem]} 천간합` }
    : { d: '이성', good: false, sys: '사주', text: '타고난 중심 기운이 정면으로 부딪쳐 생각의 방향이 자주 엇갈립니다', avoid: '의견이 갈리면 그 자리에서 결론 내지 마세요', basis: `일간 ${STEMS[a.dayStem]}${STEMS[b.dayStem]} 천간충` });
  for (const [k, name, d, gt, bt, av] of SEAT_PAIR) {
    if (a[k] == null || b[k] == null) continue;
    for (const x of branchPair(a[k], b[k])) {
      const bad = BAD_REL.test(x.kind), good = GOOD_REL.test(x.kind);
      if (!bad && !good) continue;
      out.push({ d, good, sys: '사주', text: good ? gt : bt, avoid: good ? undefined : av, basis: `${name} ${BRANCHES[a[k]]}${BRANCHES[b[k]]} ${x.kind}` });
    }
  }
  out.push(...safe(() => synastry(rA, rB), []));
  return out;
}

/** 궁합 리포트 재료 */
export function buildPairReport(rA, rB, names = ['첫 번째 사람', '두 번째 사람'], ashta = '') {
  const RA = buildReport(rA), RB = buildReport(rB);
  const sig = uniq(pairSignals(rA, rB));
  const fix = (t) => t.replace(/\bA /, `${names[0]} `).replace(/\bB /, `${names[1]} `);
  const card = (name, xs, extraGood = [], extraBad = []) => {
    const g = [...xs.filter((s) => s.good).map((s) => tagged(sig, s, false)), ...extraGood];
    const b = [...xs.filter((s) => !s.good).map((s) => tagged(sig, s, false)), ...extraBad];
    const v = g.reduce((n, x) => n + W8[x.tag], 0) - b.reduce((n, x) => n + W8[x.tag], 0);
    const score = curve(v, 3);
    return { name, score, good: g, bad: b, tip: xs.find((s) => !s.good && s.avoid)?.avoid ?? '지금처럼 서로의 속도를 존중하면 됩니다',
      basis: xs.map((s) => fix(s.basis)), headline: score >= 60 ? '서로 끌어 주는 힘이 큽니다.' : score >= 45 ? '끌림과 부딪힘이 비슷한 무게입니다.' : '부딪히는 자리가 더 많습니다.' };
  };
  // 올해 두 사람 — 각자의 이성·관계 흐름
  const yearOf = (R, n) => R.domains.find((x) => x.d === '이성');
  const lA = yearOf(RA), lB = yearOf(RB);
  // '올해 인연은 …'처럼 주어가 있는 문장은 '○ 님의'로 붙인다(○ 님은 올해 인연은 — 주어 겹침)
  const named = (n, t) => (/^(올해|지금 지나는) /.test(t) ? `${n} 님의 ${t}` : `${n} 님은 ${t}`);
  const who = (n, xs) => xs.slice(0, 2).map((x) => ({ text: named(n, x.text), tag: x.tag }));
  const cards = [
    card('끌림과 인연', sig.filter((s) => s.d === '이성')),
    card('돈과 생활', sig.filter((s) => s.d !== '이성')),
    { ...card('올해 두 사람', [], [...who(names[0], lA.good), ...who(names[1], lB.good)], [...who(names[0], lA.bad), ...who(names[1], lB.bad)]),
      tip: lA.tip !== '지금 흐름을 그대로 이어 가면 됩니다' ? lA.tip : lB.tip, basis: [...lA.basis, ...lB.basis] },
  ];
  const ashtaLine = ashta ? String(ashta).replace(/\s*—.*$/, '') : '';
  if (ashtaLine) cards[0].basis.push(`베딕 ${ashtaLine}`);
  // 월별 — 두 사람 같은 절기월
  const months = RA.months.map((m) => {
    const o = RB.months.find((x) => x.from === m.from);
    if (!o) return null;
    const score = Math.round((m.score + o.score) / 2);
    const lines = [[names[0], m.lead], [names[1], o.lead]].filter(([, x]) => x?.text).map(([n, x]) => ({ ...x, text: named(n, x.text) }));
    const title = m.score >= 60 && o.score >= 60 ? '함께 가까워지는 달' : m.score < 45 && o.score < 45 ? '함께 무거운 달'
      : Math.abs(m.score - o.score) >= 20 ? '한쪽이 받쳐 줄 달' : m.score + o.score >= 110 ? '순탄한 달' : '서로 맞춰 가는 달';
    return { ...m, score, title, lines, avoid: m.avoid || o.avoid, basis: [...m.basis.map((b) => `${names[0]}: ${b}`), ...o.basis.map((b) => `${names[1]}: ${b}`)] };
  }).filter(Boolean);
  const byScore = [...months].sort((a, b) => b.score - a.score);
  const best = byScore.slice(0, 3), worst = [...byScore].reverse().slice(0, 3);
  const rawTotal = 0.6 * (cards.reduce((n, x) => n + x.score, 0) / cards.length - 50) + 0.4 * (months.reduce((n, m) => n + m.score, 0) / (months.length || 1) - 50);
  const total = Math.round(TOTAL_MID + 38 * Math.tanh(rawTotal / TOTAL_SCALE));
  const g = sig.filter((s) => s.good).length, b = sig.filter((s) => !s.good).length;
  const title = g > b + 1 ? '서로 끌어 주며 함께 가는 인연' : b > g + 1 ? '부딪히며 단단해지는 인연' : '끌림과 다툼이 함께 있는 인연';
  const lead = sig.filter((s) => s.good).sort(byRank(sig))[0];
  const dA = RA.lucky[0][1], dB = RB.lucky[0][1];
  const common = dA.split('·').filter((x) => dB.split('·').includes(x));
  const fight = sig.filter((s) => !s.good).sort(byRank(sig))[0];
  return {
    names, RA, RB, total, title, cards, months,
    one: `${lead ? `${esc(sentence(lead.text))} ` : ''}<b>${best[0]?.label ?? ''}</b>에 두 사람 흐름이 함께 가장 좋습니다.`,
    keys: [['함께 가장 좋은 달', best.map((m) => m.label).join(' · ')], ['함께 조심할 달', worst.map((m) => m.label).join(' · ')],
      ['두 분의 키워드', `${cards[0].score >= 55 ? '깊은 끌림' : '엇갈리는 마음'} · ${cards[1].score >= 55 ? '닮은 생활 감각' : '돈과 생활 차이'}`]],
    lucky: [
      ['두 분의 행운 방향', common.join('·') || `${dA} / ${dB}`],
      ['다툼 1순위 주제', fight ? { 이성: '말투와 감정', 가정: '집안 문제', 재물: '돈과 생활 방식' }[fight.d] : '특별히 없음'],
      ['함께 움직일 달', best.slice(0, 2).map((m) => m.label).join(' · ')],
      ['화해의 열쇠', fight?.avoid?.replace(/[.]$/, '') ?? '하루 미루고 다시 이야기하기'],
    ],
    peak: best[0]?.from, lowest: worst[0]?.from,
  };
}

/** 궁합 풀이 HTML — 표지 · 관계 흐름 · 궁합 카드 · 월별 궁합 · 근거 (각자의 올해 운세는 2026-12-07 사용자 요청으로 뺐다) */
export function renderJichimPairReading(rA, rB, names = ['첫 번째 사람', '두 번째 사람'], compat = null) {
  try {
    const vedic = compat?.results?.find((x) => x.id === 'vedic');
    const ashta = [vedic?.headline, ...(vedic?.facts ?? []).map((f) => f.value)].find((t) => /아쉬타쿠타|\/\s*36/.test(String(t ?? ''))) ?? '';
    const P = buildPairReport(rA, rB, names, ashta);
    return `<section class="sz jr" aria-label="궁합 풀이">
      ${cover({ who: `${names[0]} 님 · ${names[1]} 님 · ${P.RA.year}년 궁합`, title: P.title, one: P.one, score: P.total, scoreLabel: '종합 궁합 점수', keys: P.keys })}
      ${flowCard('두 사람 관계 온도의 흐름', '달마다 두 사람의 흐름이 얼마나 순탄한지 점수로 나타냈어요.', P.months, P.lucky, ['가까워지는 달', '부딪히기 쉬운 달'])}
      ${LEGEND}
      ${P.cards.map((x) => domainCard(x, ['순탄한 기운', '부딪히는 기운'])).join('')}
      <section class="jr-card"><h4 class="jr-h">월별 궁합</h4><p class="jr-hint">달은 24절기 기준이에요.</p>
        ${monthCards(P.months, { peak: P.peak, lowest: P.lowest, peakLabel: '함께 최고의 달', lowLabel: '함께 가장 조심할 달' })}</section>
      <section class="jr-card">${basisBlock([...P.cards.map((x) => [x.name, x.basis]), ['월별', P.months.map((m) => `${m.from.slice(0, 7)}: ${m.basis.join(' · ')}`)]])}</section>
      ${NOTE}</section>`;
  } catch (err) { console.warn('jichim pair reading', err); return ''; }
}
