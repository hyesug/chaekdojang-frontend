/**
 * reading.js — 사람이 읽는 리딩
 *
 * 여태 화면은 "어느 체계가 무엇을 말한다"를 보여줬다. 그런데 십신이니
 * 아쉬타쿠타니 하는 말은 일반인에게 아무 뜻이 없다. 돈 내고 사주를 보러
 * 가면 그런 걸 늘어놓지 않는다. 그냥 내 이야기를 해준다.
 *
 * 그래서 이 파일은 열다섯 체계의 계산 결과를 용어 없는 글로 바꾼다.
 * 본문에 체계 이름은 나오지 않는다. 다만 괄호로 근거는 밝힌다.
 *
 * 열다섯을 돌린 값은 여기서 두 가지로 쓰인다.
 *   1. 합의가 높으면 단정해서 쓰고, 갈리면 갈린다고 쓴다 (말투의 확신도)
 *   2. 항목마다 그 주제를 보는 체계가 앞에 온다 (괄호 안의 순서)
 * 그게 열다섯을 다 돌려서 얻는 것이다.
 */

import { elementDistribution, tenGodDistribution, computeDaeun, currentDaeun, branchRelations, tenGod,
         TEN_GOD_GROUP, MAIN_HIDDEN, HIDDEN_STEMS, ganzhiName, yearPillar,
         ELEMENTS, ELEMENT_HANJA, BRANCHES } from './core/ganzhi.js';
import { j } from './core/josa.js';

/* ── 확신도 ─────────────────────────────────────────────────
   근거 없이 단정하는 글이 제일 나쁘다. 합의가 낮으면 물러선다. */
export function certainty(ratio = 50) {
  if (ratio >= 62) return { level: 'high', hedge: '' };
  if (ratio >= 42) return { level: 'mid', hedge: '' };
  return { level: 'low',
    hedge: ' 다만 이 대목은 보는 자리마다 달리 읽히니 참고로만 두세요.' };
}

/* ── 인생 세 단계 ───────────────────────────────────────────
   대운이 열 해씩 끊기므로 그 경계를 그대로 쓴다. */

const GOD_LIFE = {
  비견: '스스로 버티는 힘이 세집니다. 남에게 기대지 않는 대신 외로움도 같이 옵니다',
  겁재: '경쟁이 붙습니다. 밀어붙이면 얻지만 사람을 잃기도 합니다',
  식신: '하고 싶은 것이 뚜렷해지고 표현이 늘어납니다. 몸도 마음도 편안해지는 결입니다',
  상관: '재주가 드러나고 말이 늘어납니다. 윗사람과 부딪치기 쉬우니 자리를 살펴야 합니다',
  편재: '돈이 오가는 폭이 넓어집니다. 들어오는 만큼 나가기도 쉬우니 규모를 키우기보다 지키는 쪽이 낫습니다',
  정재: '착실하게 쌓는 결입니다. 크게 벌리기보다 꾸준함이 값이 되는 시기입니다',
  편관: '압박이 커집니다. 견디면 자리가 오르고, 버티지 못하면 몸이 먼저 상합니다',
  정관: '자리와 이름이 섭니다. 책임이 늘고 그만큼 인정도 따릅니다',
  편인: '생각이 깊어지고 안으로 파고듭니다. 배움에는 좋으나 결정이 늦어집니다',
  정인: '배움과 도움이 붙는 때입니다. 익힌 것을 정리하거나 도움을 받아들이기에 좋은 때입니다',
};

// 같은 오행 비율이라도 월·일·시의 관계가 다르면 삶에서 드러나는 자리가 달라진다.
// 평생 운세의 반복을 줄이기 위해, 실제 네 기둥에서만 만드는 짧은 개인 문장을 붙인다.
/**
 * 자리마다 뜻이 다르다.
 *
 * 같은 편관이라도 년주에 있으면 어릴 적 환경이 엄했다는 말이고, 시주에
 * 있으면 말년까지 책임이 따라온다는 말이다. 예전에는 표 하나를 세 자리에
 * 돌려썼는데, 년간과 시간이 같은 십신이면 똑같은 문장이 두 번 나왔다.
 */
const GOD_AT_PILLAR = {
  비견: '자기 방식이 강해, 어릴 때부터 남의 기준보다 스스로 납득하는 기준을 먼저 세우는 편입니다',
  겁재: '또래와 부딪치며 자기 몫을 만드는 경험이 일찍 들어오는 편입니다',
  식신: '손으로 만들고 표현하는 경험을 쌓을수록 자기 길이 선명해지는 편입니다',
  상관: '말과 재주가 먼저 드러나며, 틀에 맞추기보다 자기 방식을 찾는 과정이 중요합니다',
  편재: '사람과 기회를 넓게 보면서 한 가지보다 여러 가능성을 함께 잡는 편입니다',
  정재: '작은 약속과 생활의 질서를 지킬수록 기회가 쌓이는 편입니다',
  편관: '일찍 책임을 지거나 만만치 않은 기준을 만나면서 단단해지는 편입니다',
  정관: '정해진 역할 안에서 신뢰를 얻고, 맡은 일을 끝까지 해내며 자리를 만드는 편입니다',
  편인: '남들과 다른 관심사를 깊게 파고들며 혼자 생각을 정리하는 시간이 필요한 편입니다',
  정인: '배움·문서·윗사람의 도움을 잘 활용할 때 길이 넓어지는 편입니다',
};

/** 월주 — 한창때. 직업과 사회생활의 결 */
const GOD_AT_MONTH = {
  비견: '남이 정한 방식만 따르기보다 스스로 기준과 책임을 잡는 방식에서 힘이 붙습니다',
  겁재: '사람과 같이 벌이는 일이 많은데, 돈 계산만 분명히 해두면 크게 갑니다',
  식신: '만들고 기르는 방식으로 자리를 잡습니다. 한 분야를 오래 붙드는 쪽이 유리합니다',
  상관: '남이 하지 않는 방식으로 길을 냅니다. 조직 안에서는 답답함을 자주 느낍니다',
  편재: '여러 판을 함께 굴리는 쪽이 맞습니다. 한 곳에 묶이면 오히려 힘이 줄어듭니다',
  정재: '한 곳에서 오래 쌓는 쪽이 맞습니다. 급하게 키우려 들면 도리어 늦어집니다',
  편관: '거친 자리를 맡아 해내며 인정을 얻습니다. 몸을 먼저 축내지 않게 살펴야 합니다',
  정관: '조직과 제도 안에서 자리가 섭니다. 맡은 것을 끝까지 하는 태도가 곧 경력이 됩니다',
  편인: '남들과 다른 전문성으로 먹고삽니다. 자리를 여러 번 옮겨도 실력은 쌓입니다',
  정인: '배운 것이 그대로 값이 되는 결입니다. 쌓은 것을 남에게 전하는 자리에서 힘이 붙습니다',
};

/** 시주 — 말년과 자식의 자리 */
const GOD_AT_HOUR = {
  비견: '말년에도 일을 스스로 쥐고 있습니다. 자식에게 기대는 쪽은 아닙니다',
  겁재: '말년에 나가는 자리가 늘기 쉬우니 재산을 한 곳에 몰아두지 않는 편이 낫습니다',
  식신: '말년이 편안합니다. 먹고 누리는 복이 있고 아랫사람 덕도 따릅니다',
  상관: '말년까지 하고 싶은 말이 많습니다. 자식과는 한 발 물러설수록 사이가 좋습니다',
  편재: '말년에도 돈이 오갑니다. 새로 벌이기보다 정리해두는 쪽이 낫습니다',
  정재: '말년에 쓸 것이 남습니다. 미리 정리해둔 만큼 그대로 지켜집니다',
  편관: '말년까지 책임이 따라옵니다. 내려놓는 연습이 필요한 자리입니다',
  정관: '말년에 이름이 남습니다. 아랫사람이 반듯하게 서는 쪽입니다',
  편인: '말년에는 안으로 파고드는 시간이 늘어날 수 있습니다. 바깥 자극이 줄면 생각이 깊어지는 대신 고립감이 커질 수 있으니 생활 리듬을 일정하게 두는 편이 낫습니다',
  정인: '말년에 배움과 도움이 붙습니다. 늦게 시작한 공부가 잘 되는 결입니다',
};

function pillarFlavor(chart) {
  const P = chart.pillars;
  const monthGod = tenGod(chart.dayStem, P.month.stem);
  const yearGod = tenGod(chart.dayStem, P.year.stem);
  const hourGod = P.hour ? tenGod(chart.dayStem, P.hour.stem) : null;
  const relation = branchRelations(P.month.branch, P.day.branch)[0];
  const relationText = !relation ? '태어난 달의 분위기와 자기 기질이 한쪽으로 쏠리지 않아, 환경에 맞춰 자기 방식을 조절하는 힘이 있습니다'
    : relation.good ? `태어난 환경의 리듬과 자기 기질 사이에 맞물리는 자리가 있어, 익숙한 사람과 환경을 잘 활용할수록 힘이 납니다`
      : `태어난 환경의 리듬과 자기 기질 사이에 긴장이 있어, 남이 정한 길을 그대로 따르기보다 자기 기준을 만드는 과정이 중요합니다`;
  return {
    early: GOD_AT_PILLAR[yearGod],
    middle: `${GOD_AT_MONTH[monthGod]}. ${relationText}`,
    late: hourGod ? GOD_AT_HOUR[hourGod] : '출생 시각이 없어 후반 흐름은 넓게만 읽습니다. 나이가 들수록 무엇을 남길지 스스로 정하는 일이 중요합니다',
    relation: relation?.kind ?? null,
  };
}

// 같은 오행 비율만으로 사람을 읽으면 원국이 다른 사람도 같은 말이 된다.
// 네 기둥이 일간과 맺는 실제 관계를 한 번 더 풀어, 평생 리딩의 뼈대를
// 각 명반에 고정한다. 전문 용어는 드러내지 않는다.
/**
 * 네 기둥을 하나로 묶어 본 결.
 *
 * 예전에는 여기서도 자리별 글자를 다시 설명했는데, 그건 바로 위의
 * 초년·중년·말년이 이미 한 말이라 같은 문장이 두 번 나왔다. 여기서는
 * 거기서 하지 않는 말 — 일지와 나머지 기둥이 어떻게 얽혔는가 — 만 한다.
 */
function nativeSignature(chart) {
  const p = chart.pillars;
  const ties = [p.year, p.month, p.hour].filter(Boolean)
    .map((x) => branchRelations(p.day.branch, x.branch)[0])
    .filter(Boolean);
  const tense = ties.find((x) => !x.good);
  const smooth = ties.find((x) => x.good);
  const relation = tense
    ? '가까운 사람이나 환경과 부딪칠 때 자기 페이스를 지키는 법을 배우며 커가는 구성입니다'
    : smooth
      ? '사람과 환경의 도움을 자기 힘으로 바꿔 쓰기 좋은 연결이 들어 있습니다'
      : '한쪽에 기대기보다 상황을 읽고 자기 자리를 만들어 가는 구성이 뚜렷합니다';
  return relation;
}

function stage(label, periods, tail, who = '회원님') {
  if (!periods || !periods.length) return null;
  const from = periods[0].fromAge;
  const to = periods[periods.length - 1].toAge;
  const head = label === '초년'
    ? `${who}의 초년 흐름은 ${to}세까지 이어집니다.`
    : label === '중년'
      ? `중년 흐름은 ${from}세부터 ${to}세까지입니다.`
      : `말년 흐름은 ${from}세 이후부터입니다.`;
  const beats = periods
    .map((p) => `${p.fromAge}세 무렵부터는 ${GOD_LIFE[p.god] ?? '흐름이 한 번 바뀝니다'}`)
    .join('. ');
  return `${head} ${beats}. ${tail}`;
}

/**
 * 궁(宮) — 그 자리에 앉은 글자로 그 사람을 읽는다.
 *
 * 일지는 배우자가 앉는 자리, 시지는 자식이 앉는 자리, 월지는 형제와
 * 부모가 앉는 자리다. 같은 '배우자가 하나'라도 그 자리에 무엇이 앉았느냐에
 * 따라 어떤 배우자인지가 갈린다. 숫자만 세면 열 사람이 같은 글을 받는다.
 */
const PALACE = {
  비겁: {
    배우자: '나와 성향이 닮은 사람과 인연이 닿기 쉬운 자리입니다. 말이 잘 통하는 대신 같은 것을 두고 부딪치면 물러서는 쪽이 없습니다.',
    자식: '아이와 성향이 닮아 고집이 부딪치기 쉬운 자리입니다. 이기려 들기보다 편을 들어주는 쪽이 낫습니다.',
    형제: '형제나 또래와 같은 길을 걷게 됩니다. 도움도 그쪽에서 오고 비교도 그쪽에서 옵니다.',
  },
  식상: {
    배우자: '표현이 많고 부지런한 사람과 인연이 닿기 쉬운 자리입니다. 집이 조용할 날은 적어도 지루할 일은 없는 쪽입니다.',
    자식: '아이의 재주를 일찍 알아보게 되는 자리입니다. 틀에 맞추기보다 하고 싶어 하는 쪽을 열어주는 편이 낫습니다.',
    형제: '형제 가운데 재주로 눈에 띄는 사람이 있습니다. 내가 그 역할일 때도 많습니다.',
  },
  재성: {
    배우자: '현실 감각이 좋고 살림을 챙기는 사람과 인연이 닿기 쉬운 자리입니다. 돈 이야기를 미루지 않는 쪽이 오래 갑니다.',
    자식: '아이와 현실적인 것을 두고 이야기하게 되기 쉬운 자리입니다. 어릴 때부터 제 몫을 정해주는 편이 낫습니다.',
    형제: '가까운 또래와 셈이 얽히기 쉬운 자리입니다. 빌려주고 받는 일만 분명히 해두면 사이는 좋습니다.',
  },
  관성: {
    배우자: '기준이 분명하고 곧은 사람과 인연이 닿기 쉬운 자리입니다. 든든한 대신 융통성을 바라기는 어려운 쪽입니다.',
    자식: '아이에게 기준과 기대를 높게 두기 쉬운 자리입니다. 잘한 것을 먼저 말해주는 편이 관계에 좋습니다.',
    형제: '형제 가운데 책임을 지는 자리가 있습니다. 내가 맡게 되면 오래 갑니다.',
  },
  인성: {
    배우자: '생각이 깊고 챙겨주는 사람과 인연이 닿기 쉬운 자리입니다. 다만 속을 다 말하지 않는 편이라 답답할 때가 옵니다.',
    자식: '배우고 가르치는 일로 아이와 이어지기 쉬운 자리입니다. 밀어붙이기보다 물어볼 때 답해주는 방식이 맞습니다.',
    형제: '윗사람이나 어머니 쪽에서 오는 도움이 형제 자리를 대신 채웁니다.',
  },
};

/** 그 자리에 앉은 글자가 나에게 무엇인가 */
function palaceOf(chart, key, who) {
  const p = chart.pillars[key];
  if (!p) return null;
  const god = tenGod(chart.dayStem, MAIN_HIDDEN[p.branch]);
  return PALACE[TEN_GOD_GROUP[god]]?.[who] ?? null;
}

/* ── 육친 ─────────────────────────────────────────────────── */

/* 육친은 숫자를 세어 몇 명인지 맞히는 자리가 아니다. 사주에서 읽히는
   것은 그 관계에 어떤 힘이 실리느냐이지 자녀 수나 결혼 시점이 아니다.
   아래는 전부 관계의 결로만 쓴다. */

// 문장은 "~의 자리에 힘이 실린다", "~한 결이다" 같은 번역투를 쓰지 않는다.
// 처음 보는 사람이 소리 내어 읽었을 때 바로 알아듣는 말로 쓴다. (뜻은 예전 문장과 같다)
function sibling(n) {
  if (n >= 3) return '형제나 동료와 주고받는 일이 많습니다. 서로 큰 힘이 되기도 하지만, 같은 것을 두고 다투면 사이가 멀어지기 쉽습니다. 돈 문제만 분명히 해두면 오래 갑니다.';
  if (n === 2) return '가까운 형제·동료와 무난하게 지내는 편입니다. 역할이 자연스럽게 나뉘어 크게 다투지 않지만, 한쪽만 계속 베푸는 사이가 되면 서운함이 쌓입니다.';
  if (n === 1) return '가족보다 밖에서 만난 사람과 더 가깝게 지내는 편입니다. 담백하게 지내서 오히려 오래 갑니다.';
  return '형제나 동료에게 기대기보다 혼자 결정하고 혼자 해내는 데 익숙해지기 쉽습니다.';
}

function child(n) {
  if (n >= 3) return '자녀나 아랫사람에게 마음과 시간이 많이 갑니다. 그만큼 기쁨도 걱정도 함께 커집니다.';
  if (n === 2) return '자녀나 아랫사람과의 관계가 순탄한 편입니다. 크게 애태우지 않고, 서로 챙기는 사이가 자연스럽게 만들어집니다.';
  if (n === 1) return '자녀나 아랫사람에게 정을 깊게 쏟는 편입니다. 정이 깊은 만큼 기대도 커지기 쉬우니, 내 기대를 그대로 얹지 않도록 살피세요.';
  return '자녀나 아랫사람보다 일이나 배움에 마음이 먼저 가는 편입니다. 순서가 다를 뿐, 그 인연이 없다는 뜻은 아닙니다.';
}

function spouse(n) {
  if (n >= 3) return '연애와 결혼에서 선택지가 많은 편입니다. 끌리는 사람이 여럿이거나 따져볼 조건이 많아 결정이 복잡해지기 쉬우니, 내가 원하는 조건을 먼저 정리해두면 덜 흔들립니다.';
  if (n === 2) return '관계에서 바깥일과 집안일이 함께 걸리는 편입니다. 바깥일에 마음이 더 쏠리면 상대가 서운해하기 쉬우니, 서로의 몫을 말로 정해두는 것이 좋습니다.';
  if (n === 1) return '한 사람과 깊게 가는 편입니다. 자주 바뀌지 않는 대신 누구를 만나느냐에 따라 삶이 크게 달라지니, 고를 때 내 기준을 분명히 해두세요.';
  return '배우자와의 인연이 겉으로 강하게 드러나는 편은 아닙니다. 늘 붙어 있기보다 각자의 생활을 지키는 관계가 서로 편하고, 관계의 모양을 둘이 함께 정해가게 됩니다.';
}

/* ── 직업·체질 ────────────────────────────────────────────── */

/**
 * 일하는 방식.
 *
 * 예전에는 모자란 오행으로 업종을 늘어놓았다. 그런데 "유통·물류·무역·
 * 여행·수산·방송·조명·전기·전자·요리·미용"까지 가면 사실상 아무 직업도
 * 거르지 못한다. 게다가 부족한 오행을 직업으로 채운다는 것은 명리의 여러
 * 해석 가운데 하나일 뿐이라, 직업 적합성의 기준으로 삼기에는 약하다.
 *
 * 그래서 업종이 아니라 '어떤 구조에서 힘이 붙는가'로 쓴다. 이쪽은 십신의
 * 쏠림에서 훨씬 곧게 읽히고, 실제로 사람이 쓸 수 있는 말이 된다.
 */
const WORK_STYLE = {
  비겁: '내 몫과 재량이 분명한 구조에서 힘이 붙습니다. 누가 무엇을 했는지 드러나는 방식일수록 오래 가고, 공이 뭉뚱그려지는 자리에서는 금세 지칩니다.',
  식상: '만들어서 보여주는 방식이 맞습니다. 결과물이 손에 잡히고 절차보다 산출물로 평가받는 구조에서 빨리 크며, 과정을 말로만 설명해야 인정받는 자리에서는 답답해합니다.',
  재성: '투입과 결과가 바로 연결되는 구조가 맞습니다. 들인 것이 숫자로 확인될수록 동기가 붙고, 한 건을 오래 붙드는 것보다 여러 갈래를 동시에 굴리는 쪽에서 성과가 납니다.',
  관성: '기준이 있는 구조 안에서 복잡한 것을 정리하고 개선하는 데 강합니다. 흩어진 정보를 묶어 기준을 세우고 결과로 만드는 역할에서 강점이 드러나기 쉽습니다. 다만 오래 통제만 받는 자리보다는, 쌓인 전문성만큼 재량이 함께 커지는 방향이 유리합니다.',
  인성: '배우고 정리해서 전하는 방식이 맞습니다. 쌓은 것이 시간이 갈수록 값이 되는 구조에서 오래 가고, 매번 처음부터 다시 시작해야 하는 자리에서는 힘이 빠집니다. 다만 준비가 길어지기 쉬우니 실전에 들어갈 시점을 미리 못 박아두는 편이 낫습니다.',
};

/**
 * 타고난 리듬.
 *
 * 예전에는 오행에서 장부와 약한 신체 부위를 짚고 먹을 것까지 권했다.
 * 그건 운세가 할 일이 아니다. 여기서는 몸이 아니라 '일하고 쉬는 리듬'만
 * 읽는다. 그건 기질에서 실제로 읽히는 것이다.
 */
const RHYTHM = [
  '한번 뻗기 시작하면 멈추기 어려운 쪽입니다. 쉬는 때를 일정에 미리 넣어두지 않으면 계속 벌이게 됩니다.',
  '열이 빨리 오르고 빨리 식습니다. 몰아 쓰고 나면 한동안 힘이 안 나는 주기가 반복되니, 그 주기를 알고 일정을 짜면 훨씬 덜 지칩니다.',
  '한번 자리를 잡으면 오래 버티는 쪽입니다. 대신 무거워졌다 싶을 때 스스로 움직여주지 않으면 그대로 가라앉기 쉽습니다.',
  '긴장을 안으로 모아 쥐는 쪽입니다. 풀어내는 시간을 따로 만들지 않으면 어깨와 잠자리부터 먼저 티가 납니다.',
  '생각이 먼저 움직이는 쪽이라 몸보다 머리가 먼저 지칩니다. 자는 시간이 흐트러지면 회복이 눈에 띄게 늦어집니다.',
];

/** 옅은 오행이 생활에서 만드는 빈자리 */
const LACK_RHYTHM = [
  '새로 뻗어나가는 힘이 옅어, 시작할 계기를 밖에서 빌려오는 편이 낫습니다.',
  '끌어올리는 힘이 옅어, 기운이 처질 때 혼자 올리기가 어렵습니다. 사람과 햇빛이 그 자리를 메웁니다.',
  '중심을 잡아주는 힘이 옅어, 생활 리듬이 한번 흔들리면 다른 것도 같이 흔들립니다. 먹고 자는 시간을 고정해두면 크게 달라집니다.',
  '끊고 정리하는 힘이 옅어, 벌인 것을 매듭짓는 자리에서 시간이 오래 걸립니다.',
  '쉬고 가라앉히는 힘이 옅어, 멈추는 것이 잘 안 됩니다. 쉬는 시간을 일처럼 정해두는 편이 맞습니다.',
];

const SEASONS = ['봄', '여름', '가을', '겨울'];
const seasonOf = (b) =>
  [2, 3, 4].includes(b) ? 0 : [5, 6, 7].includes(b) ? 1 : [8, 9, 10].includes(b) ? 2 : 3;

/* ── 본체 ─────────────────────────────────────────────────── */

/**
 * @param {object} input  prepareInput 결과
 * @param {object} chart  사주 원국
 * @param {object} synth  readFortune().synthesis — 합의도를 여기서 본다
 */
export function lifeReading(input, chart, synth) {
  // 이름으로 부르면 남의 이야기가 내 이야기가 된다
  const who = input.name ? `${input.name} 님` : '회원님';
  const gods = tenGodDistribution(chart.pillars, chart.dayStem);
  const el = elementDistribution(chart.pillars);
  const daeun = computeDaeun(chart, input.isMale, input.jdUT);
  const L = daeun.list;
  const c = certainty(synth?.consensus?.ratio);

  const strong = el.pct.indexOf(Math.max(...el.pct));
  const weak = el.pct.indexOf(Math.min(...el.pct));
  // 두 번째로 옅은 오행. 직업은 하나만 보고 정하기에는 폭이 좁다.
  const weak2 = el.pct
    .map((v, i) => ({ v, i }))
    .filter((x) => x.i !== weak)
    .sort((a, b) => a.v - b.v)[0].i;
  const dayEl = chart.pillars.day.element;
  const flavor = pillarFlavor(chart);
  const native = nativeSignature(chart);

  return {
    early: stage('초년', L.slice(0, 2),
      `이 무렵에 성격의 뼈대가 잡히고, 그때 곁에 있던 사람이 오래 남습니다. ${flavor.early}. ${native}.${c.hedge}`, who),
    middle: stage('중년', L.slice(2, 5),
      `어려움과 성공을 한 차례씩 겪는데, 주관이 뚜렷해 뒤로 갈수록 자리가 단단해집니다. ${flavor.middle}.`),
    late: stage('말년', L.slice(5, 8),
      `앞서 모은 것이 재물이었다면 이 시기는 이름을 얻는 때가 됩니다. ${flavor.late}.`),

    // 숫자로 몇 명인지만 세면 열 사람이 같은 글을 받는다. 그 자리에
    // 앉은 글자까지 읽어야 '어떤 형제, 어떤 배우자'인지가 나온다.
    sibling: [sibling(gods.groups.비겁), palaceOf(chart, 'month', '형제'),
      flavor.relation === '충' || flavor.relation === '형'
        ? '가까운 사이일수록 기대를 말로 확인하는 편이 좋습니다. 알아서 알겠지 하고 넘기면 오해가 오래 갑니다.'
        : '가까운 사람과의 인연은 급하게 결론내기보다 시간을 두고 쌓을수록 제 몫이 됩니다.',
    ].filter(Boolean).join(' '),

    child: [child(input.isMale ? gods.groups.관성 : gods.groups.식상), palaceOf(chart, 'hour', '자식'),
      flavor.relation === '육합' || flavor.relation === '반합'
        ? '가족 안에서 서로 역할을 나누면 한 사람이 짊어질 몫이 줄어드는 구성입니다.'
        : '가족 안에서도 각자의 생활 리듬을 존중할 때 관계가 더 편해집니다.',
    ].filter(Boolean).join(' '),

    spouse: [spouse(input.isMale ? gods.groups.재성 : gods.groups.관성),
      palaceOf(chart, 'day', '배우자'),
      flavor.relation === '충' || flavor.relation === '해'
        ? '연애의 설렘보다 생활 방식과 금전·시간의 기준을 먼저 맞추는 것이 특히 중요합니다.'
        : '서로의 일상 리듬을 자연스럽게 맞춰갈수록 인연의 장점이 잘 살아납니다.',
    ].filter(Boolean).join(' '),

    // 업종을 늘어놓는 대신 어떤 구조에서 힘이 붙는지를 쓴다
    career:
      `${WORK_STYLE[gods.dominant]} ` +
      `오행으로는 ${j(ELEMENTS[strong], '이')} 두텁고 ${ELEMENTS[weak]}·${ELEMENTS[weak2]}의 기운이 옅은데, ` +
      `모자란 오행을 일로 채운다는 견해도 있습니다. 다만 그건 여러 해석 가운데 하나라 참고로만 보시면 됩니다.`,

    body:
      `${who}은 ${SEASONS[seasonOf(input.monthBranch)]}에 태어난 ` +
      `${ELEMENTS[dayEl]}(${ELEMENT_HANJA[dayEl]})의 기운입니다. ` +
      `${RHYTHM[dayEl]} ` +
      `오행 가운데 ${j(ELEMENTS[weak], '이')} 옅은 구성이라, ${LACK_RHYTHM[weak]} ` +
      `여기 적은 것은 기질에서 읽은 생활 리듬이지 몸 상태를 판단한 것이 아닙니다. ` +
      `불편한 데가 있으면 전문가에게 보이셔야 합니다.`,

    meta: { gods, el, daeun, strong, weak, certainty: c },
  };
}

/* ═══════════════════════════════════════════════════════════
   시기 리딩 — 올해 / 이번 달 / 오늘
   ═══════════════════════════════════════════════════════════ */

import { AREAS, areaSources, forecastPeriod, makePeriod } from './forecast.js';
import { sinsalOf, SINSAL_TONE, taekil } from './core/sinsal.js';
import { toJDN, toJD, fromJD } from './core/astro.js';
import { LEAN_MIN } from './compat.js';

/** 점수를 말로 바꾼다. 숫자는 보여주지 않는다 */
/**
 * 등급은 그 달 안에서의 순위로 매긴다.
 *
 * 절대 점수로 자르면 한 달이 통째로 '좋음'이 되거나 통째로 '나쁨'이 된다.
 * 한 달 안에서 바뀌는 것은 일진뿐이라 점수가 좁게 모이기 때문이다.
 * 그런데 사람이 이 표에서 알고 싶은 건 '이 달에 어느 날이 나은가'다.
 * 그래서 달 전체의 기운은 월 총론이 말하고, 표는 순위를 말한다.
 */
const GRADE = [
  { upto: 0.10, name: '아주 좋음', cls: 'g5' },
  { upto: 0.35, name: '좋음', cls: 'g4' },
  { upto: 0.65, name: '무난', cls: 'g3' },
  { upto: 0.85, name: '조심', cls: 'g2' },
  { upto: 1.00, name: '나쁨', cls: 'g1' },
];
const YANGIN_GRADE = { name: '특히 조심', cls: 'g0' };

/** 같은 날엔 늘 같은 문장이 나오도록 간지로 고른다 */
const pick = (bank, seed) => bank[Math.abs(seed) % bank.length];

const DAY_LINE = {
  아주좋음: [
    '판단과 안목이 맞아떨어지는 날입니다. 미뤄둔 결정을 오늘 내리세요.',
    '가만히 있어도 사람이 나를 알아주는 날입니다. 먼저 나서도 무리가 없습니다.',
    '막혔던 일이 사람을 통해 풀리는 날입니다. 연락을 미루지 마세요.',
    '들이는 힘보다 얻는 것이 큰 날입니다. 큰 일을 오늘로 당겨도 좋습니다.',
    '오래 끌던 것이 오늘 매듭지어집니다. 결론을 미루지 마세요.',
    '내 편이 늘어나는 날입니다. 도움을 청하면 대개 들어줍니다.',
    '자리가 한 칸 오르는 날입니다. 드러내는 쪽으로 힘을 쓰세요.',
    '운이 앞에서 끌어주는 날입니다. 평소 못 하던 말을 꺼내기 좋습니다.',
    '수고한 것이 눈에 보이는 형태로 돌아옵니다.',
    '길이 여럿 열립니다. 욕심내도 탈이 없는 드문 날입니다.',
  ],
  좋음: [
    '흐름이 순합니다. 하려던 것을 그대로 밀고 나가면 됩니다.',
    '생각이 분명하게 전해지는 날입니다. 말로 풀어야 할 일을 오늘 하세요.',
    '작지만 손에 쥐는 것이 있는 날입니다. 욕심만 내지 않으면 남는 장사입니다.',
    '주변의 도움이 붙습니다. 혼자 하려 들지 말고 곁을 쓰세요.',
    '한 걸음 앞으로 나가는 날입니다. 서두르지만 않으면 됩니다.',
    '사람과의 자리에서 얻는 것이 있습니다. 약속을 잡아두세요.',
    '묵은 일을 정리하기 좋은 날입니다. 미뤄둔 연락부터 하세요.',
    '판단이 흐려지지 않는 날입니다. 결정을 오늘로 당겨도 됩니다.',
    '기운이 앞을 막지 않습니다. 벌여도 크게 어긋나지 않습니다.',
    '문서나 숫자를 다루기에 맞는 날입니다. 꼼꼼히 보면 이득이 있습니다.',
  ],
  무난: [
    '특별히 좋지도 나쁘지도 않습니다. 하던 대로 하면 됩니다.',
    '남의 일에 끼어들지만 않으면 탈이 없습니다. 내 몫만 챙기세요.',
    '평이한 흐름이라 평소 이상을 바라기에는 모자랍니다. 무리하지 마세요.',
    '다소 답답함이 있어도 크게 나빠지지는 않습니다. 마무리에만 신경 쓰세요.',
    '크게 오르내리지 않습니다. 오늘은 채우기보다 지키는 날입니다.',
    '새로 벌이기보다 하던 것을 다지는 쪽이 맞습니다.',
    '조용히 지나갑니다. 기대도 걱정도 크게 할 것 없습니다.',
    '무리만 하지 않으면 탈이 없습니다. 속도를 평소에 맞추세요.',
    '얻는 것도 잃는 것도 적은 날입니다. 쉬어 가도 좋습니다.',
    '흐름이 가만히 있습니다. 준비해둔 것이 있으면 꺼내기 전에 한 번 더 보세요.',
  ],
  조심: [
    '계획이 어긋나기 쉬운 날입니다. 큰 결정은 하루 미루세요.',
    '가까운 사람으로 인해 마음 쓸 일이 생깁니다. 기대를 낮추면 덜 다칩니다.',
    '자신의 실수로 지출이 생기는 날입니다. 확인하고 또 확인하세요.',
    '내 판단과 남의 판단이 어긋납니다. 섣불리 나서면 구설이 따릅니다.',
    '말이 앞서기 쉬운 날입니다. 듣는 쪽으로 서세요.',
    '약속이 어긋납니다. 지킬 수 없는 말을 하지 마세요.',
    '한 번 더 확인하면 넘어갈 일이 그냥 두면 커집니다.',
    '기대한 도움이 오지 않습니다. 혼자 감당할 몫으로 잡아두세요.',
    '작은 욕심이 큰 것을 잃게 합니다. 주어진 것만 챙기세요.',
    '삼자의 일에 끼어들면 내 일이 됩니다. 거리를 두세요.',
  ],
  나쁨: [
    '막힘이 분명하게 드러나는 날입니다. 나아가기보다 쉬어 가는 편이 낫습니다.',
    '오늘 내보낸 것은 되돌리기 어렵습니다. 되돌릴 수 없는 결정은 하루 미루세요.',
    '오해와 마찰이 잦습니다. 특히 가까운 사람과의 다툼은 반드시 피하세요.',
    '뜻대로 되는 일이 적습니다. 자중하는 것이 오늘의 지혜입니다.',
    '나서면 나설수록 어긋납니다. 오늘은 가만히 있는 것이 이득입니다.',
    '믿었던 곳에서 탈이 납니다. 중요한 것을 맡기지 마세요.',
    '무엇을 해도 힘이 두 배로 듭니다. 큰일은 다음으로 미루세요.',
    '구설에 오르기 쉽습니다. 말을 줄이면 절반은 넘깁니다.',
    '오늘의 결정은 뒤에 후회가 됩니다. 판단을 하루 미루세요.',
    '몸이 먼저 신호를 보냅니다. 무리하지 말고 일찍 쉬세요.',
  ],
};

const SINSAL_LINE = {
  양인: '기운이 넘쳐 도리어 다치기 쉬운 날입니다. 고집을 세우면 반드시 탈이 납니다.',
  도화: '사람 눈에 띄는 날입니다. 관계에서 일이 생기니 말과 처신을 살피세요.',
  역마: '움직임이 있는 날입니다. 이동이나 연락이 늘고 그 안에서 기회가 나옵니다.',
  천을: '어려울 때 돕는 사람이 붙는 날입니다. 아쉬운 말을 꺼내기에 좋습니다.',
  월덕: '탈이 나도 크게 번지지 않는 날입니다. 묵은 일을 정리하기에 맞습니다.',
  천덕: '하늘이 한 겹 덜어주는 날입니다. 걱정하던 일이 가볍게 지나갑니다.',
};
/** 한 달치 일자별 운세. 화면의 일자별 표가 이걸 쓴다 */
export function monthDays(input, chart, y, m) {
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return gradeDays(input, chart,
    Array.from({ length: last }, (_, i) => ({ y, m, d: i + 1 })));
}

/**
 * 오늘부터 여러 날치.
 *
 * 화면의 표는 이번 달만 보여주면 되지만, "수술 날짜를 잡아달라"는 질문에
 * 답하려면 앞으로 몇 달치가 있어야 한다. 달력이 없으면 모델은 "11월 초쯤"
 * 같은 대답밖에 할 수 없다 — 없는 날짜를 지어내지 않으려면 그럴 수밖에 없다.
 */
export function dayRange(input, chart, from, span = 120) {
  const start = toJD(from.y, from.m, from.d, 12);
  const dates = Array.from({ length: span }, (_, i) => {
    const t = fromJD(start + i);
    return { y: t.y, m: t.m, d: t.d };
  });
  return gradeDays(input, chart, dates);
}

/**
 * 수술·시술처럼 몸에 손대는 일을 위한 내부 참고 후보.
 *
 * 이 엔진은 천의·황도·원국/대운 지지 관계·건강 흐름을 계산하지만
 * 求醫/治病 宜忌나 十二直, 각 통서의 전체 택일법을 구현한 것은 아니다.
 * 따라서 어느 한 신호도 절대 게이트로 두지 않고 내부 참고점수로 합산한다.
 *
 * 일지충·양인은 강하게 제외한다. 년지·월지·시지·대운의 충과
 * 형·해·파는 후보가 사라지지 않도록 차등 감점한다. 천의와 황도는
 * 가점 요소이지만 다른 위험 신호를 무조건 덮지 못한다.
 *
 * 이 순위는 사이트 내부 비교용이며 외부 통서의 확정 판정이 아니다.
 */
const SURGERY_GRADE_RANK = {
  '아주 좋음': 5, '좋음': 4, '무난': 3, '조심': 2, '나쁨': 1, '특히 조심': 0,
};

/**
 * 수술 참고점수의 내부 가중치.
 * 검증된 의학 점수가 아니라 서로 다른 전통 신호가 하나를 독점하지 않게
 * 만드는 비교용 휴리스틱이다. 값 자체보다 후보 간 상대 비교에만 쓴다.
 */
const SURGERY_SCORE_WEIGHT = {
  cheonui: 7,
  hwangdo: 5,
  clashPenalty: 3.5,
  minorPenalty: 2,
  monthHealth: 0.06,
  dayHealth: 0.08,
  gradeRank: 1,
  overall: 0.02,
};

const SURGERY_REL_RISK = {
  충: { kind: 'clash', value: 4 },
  삼형: { kind: 'minor', value: 2.2 },
  상형: { kind: 'minor', value: 2.2 },
  자형: { kind: 'minor', value: 1.8 },
  해: { kind: 'minor', value: 1.5 },
  파: { kind: 'minor', value: 1.3 },
};

/**
 * 수술 택일에서 지지 관계를 같은 무게로 보지 않는다.
 * 일지의 형·해·파는 다른 자리보다 무겁고, 년·시주는 한 단계 가볍게 본다.
 * 원진은 보조 관계라 여기서는 점수에 넣지 않는다.
 */
const SURGERY_BRANCH_WEIGHT = {
  day: 1.35,
  month: 1.00,
  year: 0.75,
  hour: 0.75,
  daeun: 1.05,
};

function surgeryBranchRisk(chart, activeDaeun, dayBranch) {
  const targets = [
    ['day', '일지', chart.pillars.day?.branch],
    ['month', '월지', chart.pillars.month?.branch],
    ['year', '년지', chart.pillars.year?.branch],
    ['hour', '시지', chart.pillars.hour?.branch],
    ['daeun', '대운', activeDaeun?.branch],
  ].filter(([, , branch]) => branch != null);

  let clashPenalty = 0;
  let minorPenalty = 0;
  const details = [];

  for (const [slot, label, target] of targets) {
    const weight = SURGERY_BRANCH_WEIGHT[slot] ?? 1;
    for (const rel of branchRelations(target, dayBranch)) {
      const risk = SURGERY_REL_RISK[rel.kind];
      if (!risk) continue;
      const value = Math.round(risk.value * weight * 100) / 100;
      if (risk.kind === 'clash') clashPenalty += value;
      else minorPenalty += value;
      details.push({ slot, label, relation: rel.kind, value });
    }
  }

  return {
    clashPenalty: Math.round(clashPenalty * 100) / 100,
    minorPenalty: Math.round(minorPenalty * 100) / 100,
    details,
  };
}

function surgeryReferenceScore(x, risk, monthHealthScore) {
  const gradeRank = SURGERY_GRADE_RANK[x.grade] ?? 0;
  const w = SURGERY_SCORE_WEIGHT;
  const score =
    (x.taekil.cheonui ? w.cheonui : 0) +
    (x.taekil.good ? w.hwangdo : 0) -
    risk.clashPenalty * w.clashPenalty -
    risk.minorPenalty * w.minorPenalty +
    (monthHealthScore - 50) * w.monthHealth +
    ((x.health ?? 50) - 50) * w.dayHealth +
    gradeRank * w.gradeRank +
    (x.score - 50) * w.overall;
  return Math.round(score * 100) / 100;
}

export function rankSurgeryDays(input, chart, days) {
  const monthHealth = new Map();

  const daeun = computeDaeun(chart, input.isMale, input.jdUT);
  const transitions = (daeun?.list ?? []).slice(0, -1).map((p, i) => {
    const next = daeun.list[i + 1];
    return {
      atJD: input.jdUT + p.toExact * 365.2425,
      from: p.hanja,
      to: next.hanja,
    };
  });

  const nearestTransition = (x) => {
    if (!transitions.length) return null;
    const jd = toJD(x.y, x.m, x.d, 12);
    const nearest = transitions
      .map((t) => ({ ...t, delta: Math.round(jd - t.atJD) }))
      .sort((a, b) => Math.abs(a.delta) - Math.abs(b.delta))[0];
    if (!nearest || Math.abs(nearest.delta) > 45) return null;
    const at = fromJD(nearest.atJD);
    return {
      ...nearest,
      date: { y: at.y, m: at.m, d: at.d },
      near: true,
    };
  };

  const candidates = [];
  const excluded = [];

  for (const x of days) {
    const reasons = [];
    if (x.taekil.clashDay) reasons.push('일지충');
    if (x.sinsal.includes('양인')) reasons.push('양인');

    if (reasons.length) {
      excluded.push({ ...x, surgeryExclude: reasons });
      continue;
    }

    const mp = makePeriod('month', { y: x.y, m: x.m, d: x.d });
    const key = `${mp.sajuYear}-${mp.gz.month.stem}-${mp.gz.month.branch}`;
    if (!monthHealth.has(key)) {
      const mf = forecastPeriod(input, chart, mp);
      monthHealth.set(key, mf.areas.건강운.score ?? 50);
    }

    const candidateJD = toJD(x.y, x.m, x.d, 12);
    const candidateElapsed = (candidateJD - input.jdUT) / 365.2425;
    const activeDaeun = currentDaeun(daeun, candidateElapsed);
    const risk = surgeryBranchRisk(chart, activeDaeun, x.gz.branch);
    const monthHealthScore = monthHealth.get(key);
    const referenceScore = surgeryReferenceScore(x, risk, monthHealthScore);

    candidates.push({
      ...x,
      surgery: {
        cheonui: x.taekil.cheonui,
        hwangdo: x.taekil.good,
        hwangdoName: x.taekil.hwangdo,
        clashPenalty: risk.clashPenalty,
        minorPenalty: risk.minorPenalty,
        branchRisk: risk.details,
        activeDaeun: activeDaeun
          ? { hanja: activeDaeun.hanja, branch: activeDaeun.branch, god: activeDaeun.god }
          : null,
        monthHealth: monthHealthScore,
        dayHealth: x.health ?? 50,
        gradeRank: SURGERY_GRADE_RANK[x.grade] ?? 0,
        referenceScore,
        daeunTransition: nearestTransition(x),
      },
    });
  }

  candidates.sort((a, b) =>
    b.surgery.referenceScore - a.surgery.referenceScore ||
    toJD(a.y, a.m, a.d, 12) - toJD(b.y, b.m, b.d, 12)
  );

  return { candidates, excluded };
}

/**
 * 날짜 목록 하나를 계산하고, 그 목록 안에서의 순위로 등급을 매긴다.
 *
 * 하루에 열다섯 체계를 다 돌린다. 30일이면 450번인데 재보니 36밀리초라
 * 아낄 이유가 없었다. 아끼면 그만큼 근거가 얇아진다.
 */
function gradeDays(input, chart, dates) {
  const me = {
    dayStem: input.dayStem, dayBranch: input.dayBranch,
    yearBranch: input.yearBranch, monthBranch: input.monthBranch,
  };
  const WD = ['일', '월', '화', '수', '목', '금', '토'];
  const out = [];

  for (const { y, m, d } of dates) {
    const jdn = toJDN(y, m, d);
    const gz = { stem: (jdn + 9) % 10, branch: (jdn + 1) % 12 };
    const sinsal = sinsalOf(me, gz);

    const period = makePeriod('day', { y, m, d });
    const f = forecastPeriod(input, chart, period);
    let score = f.areas.총운.score ?? 50;

    // 신살은 점수를 밀어준다. 양인은 크게 끌어내린다 - 힘이 넘쳐 다치는 자리다.
    for (const s of sinsal) score += (SINSAL_TONE[s] ?? 0) * (s === '양인' ? 22 : 7);
    score = Math.max(5, Math.min(95, score));

    out.push({
      y, m, d, weekday: WD[(jdn + 1) % 7], sinsal, score,
      gz: ganzhiName(gz.stem, gz.branch),
      // 같은 날엔 늘 같은 문장이 나오되, 이웃한 날끼리는 겹치지 않도록.
      // 사람마다 다른 값을 더하지 않으면 같은 날 같은 등급인 사람이
      // 전부 똑같은 문장을 받는다 (40명 중 아홉 가지밖에 나오지 않았다).
      seed: gz.stem * 12 + gz.branch + d + me.dayStem * 7 + me.dayBranch * 13,
      wealth: f.areas.금전운.score ?? 50,
      love: f.areas.애정운.score ?? 50,
      work: f.areas.직장운.score ?? 50,
      health: f.areas.건강운.score ?? 50,
      // 사람이 아니라 '하려는 일'을 기준으로 보는 잣대. 택일에 쓴다
      taekil: taekil(me, period.gz.month.branch, gz),
    });
  }

  // 순위를 매겨 등급을 붙인다. 양인은 순위와 무관하게 따로 표시한다 -
  // 힘이 넘쳐 다치는 자리라 점수가 높아도 조심해야 하는 날이다.
  const order = out.slice().sort((a, b) => b.score - a.score);
  order.forEach((x, i) => {
    const q = (i + 1) / order.length;
    const g = GRADE.find((t) => q <= t.upto);
    if (x.sinsal.includes('양인')) {
      x.grade = YANGIN_GRADE.name; x.cls = YANGIN_GRADE.cls;
    } else {
      x.grade = g.name; x.cls = g.cls;
    }
  });

  for (const x of out) {
    const key = (x.sinsal.includes('양인') ? '조심' : x.grade).replace(' ', '');
    x.line = x.sinsal.includes('양인')
      ? SINSAL_LINE.양인
      : x.sinsal.length
        ? `${pick(DAY_LINE[key], x.seed)} ${SINSAL_LINE[x.sinsal[0]]}`
        : pick(DAY_LINE[key], x.seed);
    delete x.seed;
  }
  return out;
}

/* ── 연도별 타임라인 ──────────────────────────────────────────
   이 화면의 쓸모는 미래가 아니라 과거에 있다.

   사람들이 사주를 믿게 되는 자리는 언제나 같다 — "작년에 그만뒀는데
   그게 여기 나오네." 지난 십 년을 연도별로 펼쳐놓고 직접 맞춰보게 하면,
   맞는지 안 맞는지를 본인이 판정한다. 그게 어떤 설명보다 강하다.

   명리에서 한 해를 보는 법은 정해져 있다. 그 해의 천간이 나에게 무엇으로
   오는가(무슨 일이 생기는가), 그 해의 지지가 내 네 기둥 중 어디를 건드리는가
   (어느 자리에서 생기는가). 이 둘을 겹치면 한 줄이 나온다. */

/**
 * 그 해가 무슨 해인가 — 천간이 나에게 무엇으로 오느냐.
 *
 * 다섯 무리로만 묶으면 안 된다. 천간은 두 해마다 같은 오행으로 돌아서
 * 무리로 묶으면 2014·2015가, 2016·2017이 글자 그대로 같은 문장이 된다.
 * 열 가지로 갈라야 해마다 다른 말이 나온다.
 *
 * 문장은 '…하는 해'로 끝맺는다. 뒤에 붙는 꼬리만 바꿔 지난 해는 '였습니다',
 * 올해와 앞날은 '입니다'로 쓰기 위해서다.
 */
const YEAR_KIND = {
  비견: { tag: '겨룸', body: '내 몫을 두고 겨루게 되는 해. 함께할 사람이 생기는 대신 결정은 느려지는 때' },
  겁재: { tag: '지출', body: '기회와 나가는 자리가 같이 들어오는 해. 함께 벌이는 일에서 내 몫의 경계가 흐려지기 쉬운 때' },
  식신: { tag: '결실', body: '손에 잡히는 것을 만들어내는 해. 한 가지를 꾸준히 밀어 결과가 쌓이기 좋은 때' },
  상관: { tag: '표현', body: '하고 싶은 말과 재주가 밖으로 나오는 해. 맡은 역할을 다시 따져보게 되고 윗선과 마찰이 생기기도 하는 때' },
  편재: { tag: '큰돈', body: '바깥에서 온 기회로 큰돈이 오가는 해. 벌이는 폭이 넓어지는 만큼 새는 자리도 같이 커지는 때' },
  정재: { tag: '실속', body: '꾸준한 수입과 생활의 질서가 잡히는 해. 크지 않아도 손에 남는 것이 생기는 때' },
  편관: { tag: '책임', body: '갑작스러운 책임이 들어오는 해. 견디면 자리가 오르고 버티지 못하면 몸이 먼저 상하는 때' },
  정관: { tag: '자리', body: '맡은 자리와 역할이 또렷해지는 해. 남이 인정하는 형태로 결과가 정리되는 일이 주제로 올라오는 때' },
  편인: { tag: '공부', body: '남들과 다른 공부와 정보에 빠지는 해. 배움에는 좋으나 결정이 늦어지는 때' },
  정인: { tag: '문서', body: '배움과 도움이 붙는 해. 형식을 갖춰 남기는 일이 잘 풀리는 때' },
};

/** 남녀에 따라 인연이 걸리는 자리가 다르다 */
const MARRY_GOD = { male: '재성', female: '관성' };

/** 그 해의 지지가 내 어느 기둥을 건드렸나. 이쪽도 '…는 때'로 끝맺는다 */
const YEAR_HIT = {
  day: {
    // 조각 끝에 시제 꼬리('였습니다'/'입니다')가 붙으므로 **'때' 꼴로 끝내야 한다.**
    // '쉽습니다'로 끝내면 '쉽습니다입니다'가 나간다
    충: '생활의 축이 함께 흔들리는 때. 머무는 자리와 맡은 역할, 몸의 리듬이 한꺼번에 움직이는 쪽으로 일이 몰리기 쉬운 때',
    육합: '사람과 엮이는 일이 늘고 약속이 구체화되기 쉬운 때',
    반합: '주변이 밀어주어 혼자 애쓰지 않아도 풀리는 때',
    삼형: '같은 문제로 두 번 말이 오가는 때',
    상형: '같은 문제로 두 번 말이 오가는 때',
    자형: '혼자 파고들다 마음이 먼저 소모되는 때',
    해: '겉은 조용한데 속이 상하는 때',
    파: '정해둔 것이 틀어져 계획을 다시 짜는 때',
  },
  month: {
    충: '직장과 집안 쪽에 변동이 걸리는 때. 자리나 역할이 움직이기 쉬운 때',
    육합: '일자리나 집안 쪽에서 도움이 붙는 때',
    반합: '일자리나 집안 쪽에서 도움이 붙는 때',
    삼형: '직장이나 집안 일로 같은 말이 오가는 때',
    상형: '직장이나 집안 일로 같은 말이 오가는 때',
    자형: '일을 혼자 떠안고 지치는 때',
    해: '직장이나 집안에서 속으로 상하는 때',
    파: '직장이나 집안 쪽 계획이 틀어지는 때',
  },
  year: {
    충: '집안이나 윗대 쪽이 움직이는 때. 뿌리 쪽 사정으로 일정과 마음이 끌려가기 쉬운 때',
    육합: '집안 쪽에서 좋은 소식이 오는 때',
    반합: '집안 쪽에서 좋은 소식이 오는 때',
    삼형: '집안 일로 말이 오가는 때',
    상형: '집안 일로 말이 오가는 때',
    자형: '뿌리 쪽 일로 혼자 앓는 때',
    해: '집안 쪽에서 속으로 상하는 때',
    파: '집안 쪽 계획이 틀어지는 때',
  },
  hour: {
    충: '아이나 아랫사람, 또는 세워둔 앞날의 계획 쪽에서 변동이 생기는 때',
    육합: '아이나 아랫사람 쪽에서 기쁜 일이 있는 때',
    반합: '아이나 아랫사람 쪽에서 기쁜 일이 있는 때',
    삼형: '아랫사람 일로 말이 오가는 때',
    상형: '아랫사람 일로 말이 오가는 때',
    자형: '앞날을 혼자 고민하며 보내는 때',
    해: '아랫사람 쪽에서 속으로 상하는 때',
    파: '세워둔 계획이 틀어지는 때',
  },
};

export function yearTimeline(input, chart, from, to) {
  const daeun = computeDaeun(chart, input.isMale, input.jdUT);
  const marry = MARRY_GOD[input.isMale ? 'male' : 'female'];
  const out = [];

  for (let y = from; y <= to; y++) {
    const gz = yearPillar(y);
    const god = tenGod(chart.dayStem, gz.stem);
    const kind = YEAR_KIND[god];
    // 명리에서 한 해는 입춘에 바뀐다. 입춘을 몇 번 지났는지가 곧 나이다
    const age = y - input.sajuYear;
    const dae = daeun.list.find((p) => age >= p.fromAge && age <= p.toAge) ?? null;
    // 지난 해는 맞춰보는 자리라 단정해서 쓰고, 앞날은 아직 오지 않았다
    const tail = y < input.currentYear ? '였습니다.' : '입니다.';

    // 지지가 건드린 자리. 일지가 가장 무겁고, 없으면 월·년·시 차례로 본다
    let hit = null;
    for (const key of ['day', 'month', 'year', 'hour']) {
      const p = chart.pillars[key];
      if (!p) continue;
      const rel = branchRelations(p.branch, gz.branch)[0];
      if (!rel || !YEAR_HIT[key][rel.kind]) continue;
      // 어느 지지끼리 부딪쳤는지 이름을 남긴다 — "원국 丑과 未가 충" 처럼
      // 근거를 댈 수 있어야 한다. 효과만 적으면 확인할 방법이 없다
      const seat = { day: '일지', month: '월지', year: '년지', hour: '시지' }[key];
      hit = {
        at: key, kind: rel.kind, text: YEAR_HIT[key][rel.kind], good: rel.good,
        // 한자로 적는다 — 간지 칸이 이미 한자라 표기를 맞추고, 덤으로
        // 조사를 붙일 일이 없어진다 ('축와'·'신가' 같은 것이 안 생긴다)
        pair: `원국 ${seat} ${BRANCHES[p.branch]} · 세운 ${BRANCHES[gz.branch]} → ${rel.kind}`,
      };
      break;
    }

    // 인연이 걸리는 십신이 들어오고 지지까지 맞물리면 그 해가 유력하다
    const bond = TEN_GOD_GROUP[god] === marry && !!hit && hit.good;

    out.push({
      year: y, age, gz, tag: kind.tag,
      past: y < input.currentYear,
      text: [kind.body, hit?.text].filter(Boolean).map((t) => t + tail).join(' '),
      bond,
      daeunFrom: dae && dae.fromAge === age ? dae : null,
      hit,
    });
  }
  return out;
}

/* ── 길일과 처방 ──────────────────────────────────────────── */

const LUCKY_COLOR = [
  ['초록', '연두'], ['빨강', '분홍'], ['노랑', '베이지'], ['하양', '은색'], ['검정', '남색'],
];
const LUCKY_NUM = [[3, 8], [2, 7], [5, 10], [4, 9], [1, 6]];
const LUCKY_DIR = ['동쪽', '남쪽', '가운데', '서쪽', '북쪽'];
const LUCKY_CONSONANT = [['ㄱ', 'ㅋ'], ['ㄴ', 'ㄷ', 'ㄹ', 'ㅌ'], ['ㅇ', 'ㅎ'], ['ㅅ', 'ㅈ', 'ㅊ'], ['ㅁ', 'ㅂ', 'ㅍ']];

const top = (days, key, n) =>
  days.slice().sort((a, b) => b[key] - a[key]).slice(0, n).map((x) => x.d);
const bottom = (days, key, n) =>
  days.slice().sort((a, b) => a[key] - b[key]).slice(0, n).map((x) => x.d);

/**
 * @param {number} weakEl  가장 약한 오행 — 숫자·방위·자음
 * @param {number|null} colorEl  색을 고를 오행. 부족한 오행만으로 색을 정하지 않으므로 용신 검토(yongsin.js colorAdvice)의
 *   결과를 받는다. 보탤 기운을 정하지 못했으면(null) 색을 내지 않는다
 */
export function luckyDays(days, weakEl, colorEl = null) {
  const avoid = days.filter((x) => x.sinsal.includes('양인')).map((x) => x.d);
  // 좋은 날을 고를 때는 양인이 든 날을 아예 뺀다. 점수가 높아도 권할 수 없다.
  const ok = days.filter((x) => !x.sinsal.includes('양인'));
  // 귀인은 천을만 본다. 월덕·천덕은 탈을 덜어주는 자리지 사람이 붙는 자리가 아니다.
  const helper = days.filter((x) => x.sinsal.includes('천을')).map((x) => x.d);
  const nums = LUCKY_NUM[weakEl];
  // 이사와 계약이 같은 날일 이유가 없다. 이사는 움직이는 날(역마)을,
  // 계약은 일을 벌이기 좋은 날(황도) 가운데서 고른다. 예전에는 둘 다
  // 총운 상위 세 날이라 화면에 같은 숫자가 두 번 나왔다.
  const movers = ok.filter((x) => x.sinsal.includes('역마'));
  const opens = ok.filter((x) => x.taekil?.good);
  return {
    move: top(movers.length >= 3 ? movers : ok, 'score', 3),
    contract: top(opens.length >= 3 ? opens : ok, 'score', 3),
    money: top(ok, 'wealth', 3),
    love: top(ok, 'love', 3),
    best: top(ok, 'score', 4),
    avoid,
    worst: bottom(ok, 'score', 3),
    helper,
    color: colorEl == null ? [] : LUCKY_COLOR[colorEl],
    num: nums,
    dir: LUCKY_DIR[weakEl],
    consonant: LUCKY_CONSONANT[weakEl],
  };
}

/* ── 시기별 문단 ──────────────────────────────────────────────
   한 문장으로 끊지 않고 문단으로 쓴다. 사주를 보러 가면 "금전운 67점"
   같은 말을 듣는 게 아니라, 무엇을 조심하고 무엇을 하면 되는지를 듣는다.

   문단은 세 도막으로 만든다 — 지금 어떤 결인가 / 무엇을 조심하나 /
   무엇을 하면 되나. 도막마다 점수 구간에 맞는 것을 고른다. */

const BAND = (s) => (s >= 70 ? 'hi' : s >= 56 ? 'mid_hi' : s >= 44 ? 'mid' : s >= 32 ? 'mid_lo' : 'lo');

const P = {
  총운: {
    hi: ['흐름이 앞에서 끌어주는 때입니다. 미뤄둔 일을 꺼내 놓기에 좋고, 벌인 것을 키우기에도 맞습니다.',
         '막고 있던 것이 치워지는 때입니다. 평소 같으면 망설였을 일도 지금은 밀고 나갈 만합니다.'],
    mid_hi: ['크게 막히지 않는 때입니다. 하려던 것을 그대로 이어가면 됩니다.',
             '순한 흐름입니다. 무리하지 않는 선에서는 대개 뜻대로 됩니다.'],
    mid: ['평탄합니다. 큰 사건 없이 지나가니 벌이기보다 다지는 쪽이 맞습니다.',
          '좋지도 나쁘지도 않습니다. 지금은 새로 시작하기보다 하던 것을 마무리할 때입니다.'],
    mid_lo: ['계획한 것을 얻으려면 노력이 더 듭니다. 요행을 바라면 기대만 못한 정도가 아니라 가진 것까지 잃습니다.',
             '앞서 나가는 것보다 지금 있는 것을 지키는 일이 더 급합니다. 작게 바라고 만족할 줄 아는 지혜가 필요합니다.'],
    lo: ['기운이 눌리는 때입니다. 새로 벌이지 말고 밀린 것을 정리하는 데 쓰세요. 버티는 것만으로 절반은 넘깁니다.',
         '힘이 두 배로 드는 때입니다. 확장이 아니라 방어로 방향을 잡으셔야 합니다.'],
  },
  금전운: {
    hi: ['재물이 붙는 때입니다. 묶여 있던 돈이 풀리거나 미뤄둔 정산이 들어옵니다. 다만 들어오는 만큼 나가는 돈도 함께 커지니 들어온 것을 바로 쓰지 마세요.'],
    mid_hi: ['수입이 늘어나는 결입니다. 큰 건은 아니어도 손에 쥐는 것이 있습니다. 지금 들어온 것을 다음 시기의 방패로 남겨두세요.'],
    mid: ['들고 나는 것이 평소만 합니다. 크게 벌지도 잃지도 않으니 저축이나 정리에 어울립니다.'],
    mid_lo: ['들어오는 것과 나가는 것이 자주 엇갈립니다. 손에 쥐기 전에 쓸 곳이 먼저 생기니 실제로 남는 것은 적습니다. 이런 때는 늘리는 쪽보다 나가는 쪽을 먼저 보셔야 하고, 평소보다 큰 것을 기대하는 결정은 흐름을 거스릅니다.'],
    lo: ['새는 자리가 생깁니다. 남의 몫까지 떠안게 되는 결정은 특히 조심하셔야 하고, 큰 것은 다음 시기로 넘기는 편이 낫습니다. 이 시기에 내보낸 것은 되돌리기 어렵습니다.'],
  },
  애정운: {
    hi: ['사람이 다가오는 때입니다. 먼저 말을 거는 쪽이 이득이고, 그동안 미뤄 둔 만남이나 약속을 잡기에도 좋습니다.'],
    mid_hi: ['관계가 따뜻해집니다. 크게 애쓰지 않아도 곁이 편안해지는 결입니다.'],
    mid: ['관계에 큰 변화가 없습니다. 새로 만들기보다 있는 사이를 돌보는 쪽이 맞습니다.'],
    mid_lo: ['이성 문제로 마음이 복잡해집니다. 있는 사람과는 오해가 잦고, 없는 사람은 외로움을 크게 탑니다. 이럴 때일수록 사람을 멀리하면 안 됩니다. 가장 위험한 것은 위로와 동정을 사랑으로 착각하는 일입니다.'],
    lo: ['말이 어긋나기 쉽습니다. 예민한 이야기는 뒤로 미루시고, 새로 마음을 주는 일은 특히 서두르지 마세요.'],
  },
  직장운: {
    hi: ['일이 손에 붙습니다. 어려운 안건을 지금 꺼내시고, 드러내는 쪽으로 힘을 쓰세요. 인정이 따라옵니다.'],
    mid_hi: ['맡은 자리가 안정됩니다. 새 일을 벌이기보다 지금 것을 깊게 하는 편이 낫습니다.'],
    mid: ['큰 변화 없이 흘러갑니다. 실무를 다지기 좋은 때입니다.'],
    mid_lo: ['의도와 다르게 흘러가는 일이 생깁니다. 계획에 차질이 오니 실속이 없고 자신감이 떨어집니다. 확실해 보이는 일도 직접 손에 쥐기 전까지는 계속 점검하셔야 합니다.'],
    lo: ['압박이 커집니다. 혼자 떠안지 마시고, 이 시기에는 외연을 넓히려는 노력이 금물입니다. 버티는 것이 곧 성과입니다.'],
  },
  학업운: {
    hi: ['머리가 맑습니다. 어려운 것부터 손대고, 오래 걸리는 공부를 이 시기에 몰아두면 효율이 좋습니다.'],
    mid_hi: ['집중이 붙습니다. 분량을 조금 늘려도 감당이 됩니다.'],
    mid: ['평소만큼 됩니다. 무리하지 않아도 유지는 됩니다.'],
    mid_lo: ['진도가 잘 나가지 않습니다. 새 내용을 늘리기보다 분량을 줄이고 반복하는 쪽이 낫습니다.'],
    lo: ['집중이 흩어집니다. 성과가 늦게 나오는 때이니 조급해지면 더 안 됩니다.'],
  },
  건강운: {
    hi: ['몸이 가볍습니다. 미뤄둔 일 가운데 체력이 드는 것을 이 시기로 당기면 수월합니다.'],
    mid_hi: ['회복이 잘 됩니다. 무리만 하지 않으면 탈이 없습니다.'],
    mid: ['큰 이상 없이 지나갑니다. 평소 리듬만 지키세요.'],
    mid_lo: ['생활 리듬이 쉽게 흐트러지는 때입니다. 일정과 활동량을 평소보다 줄이고, 회복 시간을 먼저 확보하는 편이 낫습니다.'],
    lo: ['소모가 큽니다. 쉬는 것을 일정에 넣어두지 않으면 회복이 계속 뒤로 밀립니다.'],
  },
};

// 세운은 모두가 같은 해를 지나므로, 해 자체를 설명하면 누구에게나 같은
// 문장이 된다. 이 해의 기운이 "이 사람의 일간과 일지"에 어떻게 닿는지를
// 먼저 읽어 문단마다 개인 차이를 남긴다.
/* ── 시기를 이 사람에게 맞춰 읽기 ────────────────────────────
   오늘의 일진도, 이달의 월건도, 올해의 세운도 세상 모든 사람에게 같다.
   그래서 시기 자체를 설명하면 누구에게나 같은 문장이 나온다. 실제 상담에서
   갈리는 지점은 그 다음이다 — 같은 간지라도 내 일간에게 무엇으로 오느냐,
   내 일지와 어떻게 맞물리느냐에 따라 할 말이 완전히 달라진다.

   아래 두 표가 그 자리를 채운다. 용어는 쓰지 않고 뜻만 옮긴다. */

/** 들어온 기운이 다섯 무리 가운데 무엇이냐 × 여섯 영역 */
const GOD_AREA = {
  비겁: {
    총운: '나와 같은 목소리가 늘어나는 결입니다. 함께 움직이면 빠르지만, 내 몫과 남의 몫을 미리 갈라두지 않으면 뒤에 말이 나옵니다.',
    애정운: '상대 마음보다 내 생각이 앞서기 쉽습니다. 양보할 자리를 하나만 미리 정해두고 이야기를 시작하세요.',
    금전운: '나가는 자리가 사람 쪽에서 생깁니다. 관계를 이유로 쓰게 되는 몫이 겹치기 쉬우니, 한도를 먼저 정해두는 편이 낫습니다.',
    직장운: '같은 자리를 놓고 겨루는 그림이 됩니다. 묵묵히 하는 것만으로는 표가 나지 않으니 내가 한 몫을 분명히 말해두세요.',
    학업운: '혼자보다 같이 할 때 속도가 붙습니다. 다만 모여서 시간만 흘려보내기 쉬우니 분량을 정해놓고 만나세요.',
    건강운: '남의 속도를 따라가다 탈이 납니다. 운동이든 일이든 옆 사람 기준이 아니라 내 기준으로 끊으세요.',
  },
  식상: {
    총운: '안에 있던 것을 밖으로 꺼낼 때 길이 열립니다. 설명하기보다 만들어서 보여주는 쪽이 통합니다.',
    애정운: '표현이 늘어납니다. 먼저 연락하고 먼저 웃는 쪽이 이득인 결이니 재지 말고 움직이세요.',
    금전운: '결과가 분명하게 드러날수록 보상과 연결되기 쉬운 흐름입니다. 규모를 크게 잡기보다 실제로 남는 것을 확인해가며 넓히는 편이 낫습니다.',
    직장운: '시키는 일보다 내가 꺼낸 일이 잘 됩니다. 다만 윗사람과 부딪히기 쉬우니 꺼내는 순서를 고르세요.',
    학업운: '외우는 것보다 정리하고 남에게 설명해볼 때 남습니다. 말로 옮겨보는 방식으로 공부하세요.',
    건강운: '먹고 마시는 데서 탈이 나기 쉽습니다. 늦은 식사와 술자리만 줄여도 대부분 지나갑니다.',
  },
  재성: {
    총운: '눈에 보이는 결과를 챙기기 좋은 결입니다. 뜻보다 손에 쥐는 쪽을 먼저 고르세요.',
    애정운: '마음보다 조건이 먼저 보입니다. 따지는 것 자체는 흠이 아니지만 그 말투가 상대에게 새어나가지 않게 하세요.',
    금전운: '돈이 움직입니다. 들어오는 돈도 나가는 돈도 같이 커지니, 들어온 것에서 먼저 떼어두는 사람만 남깁니다.',
    직장운: '성과와 숫자로 말하는 자리가 생깁니다. 과정을 길게 설명하기보다 결과를 한 장으로 정리해 보여주세요.',
    학업운: '마음이 자꾸 바깥일로 끌립니다. 공부 시간을 따로 못 박아두지 않으면 그대로 밀립니다.',
    건강운: '일에 욕심을 내면 쉬는 시간부터 깎게 됩니다. 다른 건 몰라도 잠은 지키세요.',
  },
  관성: {
    총운: '해야 할 일이 먼저 찾아옵니다. 피하면 커지고 순서를 정하면 줄어드는 종류입니다.',
    애정운: '관계에 무게가 실립니다. 가볍게 지나가기 어렵고 책임을 말하게 되는 결입니다.',
    금전운: '나가는 쪽이 이미 정해져 있는 결입니다. 미룰 수 없는 것부터 확인해두면 나머지가 훨씬 수월해집니다.',
    직장운: '위에서 보는 눈이 늘어납니다. 맡은 것을 기한 안에 끝내는 것만으로 평가가 올라갑니다.',
    학업운: '기준이 분명한 공부에 맞습니다. 스스로 정한 규칙을 지키는 일이 그대로 결과가 됩니다.',
    건강운: '긴장이 생활 리듬까지 번지기 쉽습니다. 회복 시간을 미리 비워두고, 무리한 일정이 이어지지 않게 조절하는 편이 낫습니다.',
  },
  인성: {
    총운: '도움과 배움 쪽으로 길이 열립니다. 혼자 버티기보다 물어보고 기대는 편이 빠릅니다.',
    애정운: '보살피고 보살핌받는 관계가 편해집니다. 다만 상대를 가르치려 들면 그 자리에서 어긋납니다.',
    금전운: '크게 불리는 결이 아니라 새는 것을 막는 결입니다. 정해둔 조건을 한 번 더 확인하는 것만으로 지켜지는 몫이 있습니다.',
    직장운: '형식을 갖춰 남기는 일이 유리합니다. 말로 오간 것은 기록으로 옮겨두는 편이 낫습니다.',
    학업운: '머리가 맑아집니다. 어려운 것을 지금 붙잡으면 평소보다 멀리 갑니다.',
    건강운: '생각이 많아 잠이 얕아집니다. 몸보다 머리를 먼저 쉬게 하세요.',
  },
};

/** 같은 무리라도 치우친 쪽과 바른 쪽은 결이 다르다. 총평에만 덧붙인다 */
const GOD_TONE = {
  비견: '내 편이 생기는 대신 결정은 느려집니다.',
  겁재: '기회와 지출이 같이 들어옵니다. 조건은 글로 남기세요.',
  식신: '한 번에 크게보다 꾸준히 쌓는 쪽이 잘 맞습니다.',
  상관: '하고 싶은 말이 앞섭니다. 옳은 말일수록 꺼내는 자리를 고르세요.',
  편재: '바깥에서 오는 기회가 큽니다. 다만 한 곳에 몰아 걸지는 마세요.',
  정재: '작고 확실한 것이 남습니다.',
  편관: '갑작스러운 요구가 들어옵니다. 순서부터 정하면 감당이 됩니다.',
  정관: '약속을 지킨 것이 그대로 평판이 됩니다.',
  편인: '남들과 다른 정보에서 실마리가 나옵니다. 혼자 정리할 시간이 필요합니다.',
  정인: '도와줄 사람이 가까이 있습니다. 부탁을 미루지 마세요.',
};

/** 네 기둥은 각각 누구의 자리인가. 같은 부딪침도 걸린 자리에 따라 뜻이 다르다 */
const TOUCH_AT = ['집안과 윗대', '직장과 부모', '나와 배우자', '아이와 아랫사람'];

/** 지지가 맞물리는 방식. {자리}에 위의 이름이 들어간다 */
const TOUCH_KIND = {
  충: '{자리} 자리가 정면으로 흔들립니다. 변경과 이동 이야기가 나오기 쉬우니 급한 결정은 하루만 미뤄 보세요.',
  육합: '{자리} 자리가 맞물립니다. 혼자 정하지 말고 그쪽에 한 번 물어보면 쉽게 풀립니다.',
  반합: '{자리} 자리가 힘을 받습니다. 미뤄둔 이야기를 꺼내기에 괜찮은 때입니다.',
  삼형: '{자리} 쪽에서 같은 말이 두 번 오갑니다. 문서와 약속을 다시 확인하세요.',
  상형: '{자리} 쪽에서 같은 말이 두 번 오갑니다. 문서와 약속을 다시 확인하세요.',
  자형: '{자리} 쪽 일을 혼자 파고들다 지치기 쉽습니다. 결론을 혼자 내지 마세요.',
  해: '{자리} 쪽은 겉으로 조용한데 속이 상하기 쉽습니다. 참기보다 그 자리에서 짧게 말하는 편이 낫습니다.',
  파: '{자리} 쪽에서 정해둔 것이 틀어지기 쉽습니다. 일정에 여유를 두세요.',
};

/** 이 시기를 대표하는 간지. 이레는 간지가 없으므로 그중 가장 나은 날로 대신한다 */
function rulingOf(block) {
  if (block?.period?.ruling) {
    return { gz: block.period.ruling, kind: block.period.kind, on: null };
  }
  if (block?.kind === 'week' && block.bestDay) {
    return { gz: block.bestDay.gz, kind: 'week', on: block.bestDay.on };
  }
  return null;
}

/**
 * 들어온 간지가 이 사람에게 어떻게 닿는지 한 문장.
 *
 * 천간은 나(일간)에게 무엇으로 오는가 — 여기서 영역별 이야기가 갈린다.
 * 지지는 내 네 기둥 가운데 어디에 걸리는가 — 여기서 자리가 정해진다.
 */
function periodTouch(block, chart, area) {
  const r = rulingOf(block);
  if (!r?.gz || !chart) return null;

  const god = tenGod(chart.dayStem, r.gz.stem);
  const group = TEN_GOD_GROUP[god];
  const out = [];

  out.push(GOD_AREA[group]?.[area]);

  if (area === '총운') {
    out.push(GOD_TONE[god]);

    // 지지는 가장 무겁게 걸린 자리 하나만 말한다. 넷을 다 늘어놓으면
    // 어느 날이든 무언가는 걸리기 때문에 아무 말도 아니게 된다.
    const order = ['day', 'month', 'year', 'hour'];
    for (const key of order) {
      const p = chart.pillars[key];
      if (!p) continue;
      const rel = branchRelations(p.branch, r.gz.branch)[0];
      if (!rel || !TOUCH_KIND[rel.kind]) continue;
      const at = TOUCH_AT[['year', 'month', 'day', 'hour'].indexOf(key)];
      out.push(TOUCH_KIND[rel.kind].replace('{자리}', at));
      break;
    }
  }

  return out.filter(Boolean).join(' ') || null;
}

const YEAR_TOUCH = {
  비견: '올해는 내 판단과 같은 목소리가 늘어납니다. 함께할 사람은 생기지만, 내 몫과 남의 몫은 처음부터 분명히 해두는 편이 좋습니다.',
  겁재: '올해는 경쟁과 공동 지출이 함께 들어오기 쉽습니다. 기회가 와도 조건과 정산을 글로 남겨두면 손실을 줄일 수 있습니다.',
  식신: '올해는 손에 잡히는 결과를 만들수록 길이 열립니다. 말보다 실물과 성과로 보여주는 일이 특히 잘 맞습니다.',
  상관: '올해는 재능과 의견이 눈에 띄기 쉽습니다. 다만 맞는 말이어도 전달 순서를 고르면 더 큰 기회로 이어집니다.',
  편재: '올해는 바깥 기회와 사람을 통해 돈의 흐름을 넓혀볼 수 있습니다. 한 번에 크게 거는 일보다 여러 가능성을 비교해 고르세요.',
  정재: '올해는 생활을 단단히 정리한 만큼 실속이 남습니다. 작은 계약과 꾸준한 수입을 챙기는 일이 큰 변동보다 유리합니다.',
  편관: '올해는 책임이 먼저 찾아올 수 있습니다. 피하기보다 기준과 우선순위를 세우면 부담이 경력과 신뢰로 바뀝니다.',
  정관: '올해는 역할과 평판을 다지는 해입니다. 약속한 일을 깔끔하게 끝내는 태도가 다음 자리로 연결됩니다.',
  편인: '올해는 남들과 다른 정보와 배움에서 실마리를 찾기 쉽습니다. 혼자 정리할 시간을 확보해야 판단도 선명해집니다.',
  정인: '올해는 배우는 일과 문서, 조언을 활용할수록 흐름이 좋아집니다. 도움을 받는 것을 미루지 말고 제도로 연결하세요.',
};

function yearTouch(block, chart) {
  if (block?.period?.kind !== 'year' || !chart) return null;
  const ruling = block.period.ruling;
  const god = ruling ? tenGod(chart.dayStem, ruling.stem) : null;
  const tie = ruling ? branchRelations(chart.pillars.day.branch, ruling.branch)[0] : null;
  const relation = !tie ? ''
    : tie.good ? ' 사람과 일을 연결해 풀수록 수월합니다.'
      : ' 중요한 일은 속도를 한 번 늦춰 확인하는 편이 안전합니다.';
  return `${YEAR_TOUCH[god] ?? ''}${relation}`.trim() || null;
}

function yearlyAreaPosition(block, area) {
  if (block?.period?.kind !== 'year') return null;
  const all = AREAS.map((name) => ({ name, score: block.areas?.[name]?.score }))
    .filter((x) => x.score != null)
    .sort((a, b) => b.score - a.score);
  const at = all.findIndex((x) => x.name === area);
  if (at < 0 || !all.length) return null;
  if (at === 0) return `올해 여섯 흐름 가운데 ${area}이 가장 앞에 섭니다.`;
  if (at === all.length - 1) return `올해는 다른 흐름보다 ${area}의 우선순위를 먼저 챙기셔야 합니다.`;
  return null;
}

function chartSeed(chart) {
  if (!chart) return 0;
  return Object.values(chart.pillars).filter(Boolean)
    .reduce((sum, p, i) => sum + (p.stem + 1) * (i + 11) + (p.branch + 1) * (i + 19), 0);
}

/** 한 시기 한 영역의 문단. 근거로 쓴 체계도 같이 돌려준다 */
export function areaProse(block, area, seed = 0, chart = null) {
  const x = block?.areas?.[area];
  if (!x || x.score == null) return null;
  const bank = P[area]?.[BAND(x.score)] ?? [];
  const isYear = block?.period?.kind === 'year';
  // 앞 문장은 그 시기가 어떤가, 뒤 문장은 그 시기가 이 사람에게 어떻게 닿는가.
  // 뒤가 없으면 같은 날을 사는 사람 모두가 똑같은 글을 받는다.
  const parts = [
    bank.length ? pick(bank, seed + chartSeed(chart) + area.length * 17) : null,
    isYear && area === '총운' ? yearTouch(block, chart) : periodTouch(block, chart, area),
    isYear ? yearlyAreaPosition(block, area) : null,
  ].filter(Boolean);
  return {
    text: parts.length ? parts.join(' ') : null,
    sources: areaSources(block, area),
  };
}

/* ═══════════════════════════════════════════════════════════
   궁합 리딩
   ═══════════════════════════════════════════════════════════ */

/**
 * 궁합도 주제마다 잘 보는 체계가 다르다.
 *
 * 숙요의 삼구의는 관계를 보라고 만든 물건이고, 자미두수에는 부처궁이
 * 따로 있고, 베딕 아쉬타쿠타는 아예 혼인을 전제로 만든 잣대다. 반면
 * 태을신수는 국운을 보는 것이라 두 사람 사이에 할 말이 적다.
 * 그래서 항목마다 무게를 달리 준다. 개인 운세와 같은 방식이다.
 */
export const PAIR_WEIGHT = {
  //           끌림  현실  돈   대화  오래
  saju:      [1.0, 1.0, 1.0, 0.7, 1.0],
  jamidusu:  [1.0, 1.0, 0.9, 0.6, 1.0],
  sukyo:     [1.0, 0.5, 0.3, 0.8, 0.7],
  thai:      [0.9, 0.4, 0.3, 0.7, 0.5],
  vedic:     [0.9, 0.9, 0.7, 0.6, 1.0],
  astrology: [1.0, 0.7, 0.7, 1.0, 0.8],
  tarot:     [0.8, 0.5, 0.4, 0.6, 0.5],
  juyeok:    [0.6, 0.8, 0.6, 0.9, 0.8],
  yukim:     [0.6, 0.8, 0.7, 0.9, 0.6],
  hongguk:   [0.5, 1.0, 1.0, 0.6, 0.7],
  gujeong:   [0.5, 0.9, 0.7, 0.5, 0.7],
  mahabote:  [0.7, 0.6, 0.5, 0.6, 0.6],
  kabbalah:  [0.7, 0.5, 0.4, 0.7, 0.5],
  tojeong:   [0.5, 0.7, 0.7, 0.4, 0.6],
  taeeul:    [0.3, 0.6, 0.5, 0.3, 0.5],
};
export const PAIR_AREAS = ['끌림', '현실', '돈', '대화', '오래'];

const PAIR_TEXT = {
  끌림: {
    hi: '서로에게 끌리는 힘이 뚜렷합니다. 처음 만났을 때부터 편했을 가능성이 크고, 굳이 애쓰지 않아도 대화가 이어지는 사이입니다.',
    mid: '끌림이 크지도 작지도 않습니다. 한눈에 반하는 쪽이 아니라 겪을수록 알아가는 사이라, 시간이 편을 들어줍니다.',
    lo: '서로 다른 결을 가졌습니다. 처음에는 신선하게 느껴지지만 같은 것을 보고도 다르게 느끼는 일이 잦으니, 상대의 반응을 내 기준으로 재지 않는 연습이 필요합니다.',
  },
  현실: {
    hi: '같이 사는 일에 잘 맞습니다. 생활의 속도와 돈 쓰는 결이 비슷해서 사소한 일로 부딪치는 일이 적습니다.',
    mid: '생활에서는 조율이 필요합니다. 크게 어긋나지는 않지만 습관이 달라 자잘하게 걸리는 일이 생기니, 규칙을 미리 정해두는 편이 낫습니다.',
    lo: '생활의 결이 다릅니다. 한쪽이 벌이면 한쪽이 정리하는 구도가 되기 쉬우니, 역할을 분명히 나누지 않으면 한 사람만 지칩니다.',
  },
  돈: {
    hi: '돈에 대한 생각이 맞습니다. 함께 모으는 일에 힘이 실리니 공동의 목표를 두면 속도가 붙습니다.',
    mid: '돈 문제는 무난합니다. 다만 큰 결정을 한쪽이 먼저 내리면 뒤에 말이 나오니, 액수가 큰 일은 반드시 같이 정하세요.',
    lo: '돈이 갈등의 씨가 되기 쉽습니다. 쓰는 기준이 다르니 지갑을 완전히 합치는 것보다 각자의 몫을 남겨두는 편이 오래 갑니다.',
  },
  대화: {
    hi: '말이 잘 통합니다. 다투더라도 대화로 풀 수 있는 사이라 문제가 오래 묵지 않습니다.',
    mid: '대화는 보통입니다. 말하지 않으면 모르는 사이이니, 참고 넘어가는 습관이 쌓이면 어느 순간 크게 터집니다.',
    lo: '같은 말을 다르게 알아듣습니다. 감정이 상한 상태에서 대화하면 반드시 어긋나니, 한 박자 쉬고 말하는 규칙을 세워야 합니다.',
  },
  오래: {
    hi: '길게 보면 단단한 사이입니다. 시간이 갈수록 서로의 자리가 분명해집니다.',
    mid: '오래 갈 여지는 있습니다. 다만 저절로 되는 것은 아니고 맞춰야 할 지점도 뚜렷해서, 고비마다 한 번씩 매듭을 지어야 이어집니다.',
    lo: '오래 가려면 품이 듭니다. 지금 좋은 것만 보고 정하기보다, 서로 물러설 수 있는 선을 미리 정해두는 편이 낫습니다.',
  },
};

/**
 * 체계의 풀이에서 이 두 사람 이야기를 하는 문장을 고른다.
 *
 * headline 은 '離궁 × 巽궁 · 상생'이나 '아쉬타쿠타 12.5/36' 처럼 용어 그
 * 자체라 쓸 수가 없다. 풀이 본문은 사람 말로 쓰여 있지만, 거기에도 그
 * 체계가 무엇인지 설명하는 대목이 섞여 있다 ("인도에서 혼담이 오갈 때
 * 맞춰보는 여덟 항목입니다" 같은 것). 그건 이 두 사람 이야기가 아니다.
 *
 * 그래서 이름이 나오는 풀이를 먼저 고르고, 방법을 설명하는 투는 뒤로 민다.
 */
const METHOD_HINTS = ['기준선', '항목입니다', '잣대', '어떻게 읽을', '전제로 만든', '계산했습니다'];

function plainest(sys, names = []) {
  const rank = (r) => {
    let v = 0;
    if (names.some((n) => n && r.text.includes(n))) v += 3;
    if (METHOD_HINTS.some((h) => r.text.includes(h))) v -= 3;
    if (r.mono) v -= 10;
    return v;
  };
  const ordered = (sys.readings ?? []).slice().sort((a, b) => rank(b) - rank(a));

  for (const r of ordered) {
    if (r.mono) continue;
    const flat = String(r.text).split(/\s*\n+\s*/).join(' ');
    const clean = flat
      .split(/(?<=다\.)\s+/)
      .map((t) => t.trim())
      // 완결된 문장만 쓴다. 항목 나열은 '...고 본다' 처럼 끝나서 걸러진다.
      .filter((t) => t.endsWith('다.') && t.length >= 12)
      .filter((t) => !/[\u4e00-\u9fff]/.test(t) && !/\d+\s*\/\s*\d+/.test(t))
      // 체계를 소개하는 문장은 이 두 사람 이야기가 아니다
      .filter((t) => !METHOD_HINTS.some((h) => t.includes(h)));
    if (clean.length) return clean.slice(0, 2).join(' ');
  }
  return '';
}

/** 두 사람의 항목별 결. 근거 체계도 함께 돌려준다 */
export function compatReading(c) {
  const s = c.synthesis;
  const out = {};

  PAIR_AREAS.forEach((area, i) => {
    let sum = 0, w = 0;
    const voices = [];
    for (const r of c.results) {
      const weight = (PAIR_WEIGHT[r.id]?.[i] ?? 0.5) * (r.weight ?? 1);
      sum += r.score * weight; w += weight;
      voices.push({ name: r.name, weight });
    }
    const score = w ? sum / w : 50;
    const band = score >= 62 ? 'hi' : score >= 45 ? 'mid' : 'lo';
    out[area] = {
      text: PAIR_TEXT[area][band],
      sources: voices.sort((a, b) => b.weight - a.weight).slice(0, 3).map((v) => v.name),
    };
  });

  // 총평 — 갈리는지 아닌지가 이 관계의 성격이다. 좋음·어려움은 체계마다 보통의 두 사람과 견준 것이다(compat.js synthesizeCompat)
  const good = s.buckets['좋음'], bad = s.buckets['어려움'];
  out.총평 = {
    text: s.split
      ? `열다섯 가운데 ${good.length}개는 보통의 두 사람보다 잘 맞는다 하고 ${bad.length}개는 더 어렵다고 봅니다. 이런 조합은 "애매하다"가 아니라 "어떤 면은 아주 잘 맞고 어떤 면은 계속 부딪친다"에 가깝습니다. 좋은 쪽만 보고 정하면 나중에 부딪치는 자리에서 놀라게 됩니다.`
      : good.length >= LEAN_MIN && good.length > bad.length * 2
        ? `열다섯 가운데 ${good.length}개가 보통의 두 사람보다 잘 맞는다고 봅니다. 서로 다른 잣대가 같은 말을 하고 있으니 그만큼 믿을 만한 결입니다.`
        : bad.length >= LEAN_MIN && bad.length > good.length
          ? `열다섯 가운데 ${bad.length}개가 보통의 두 사람보다 어렵게 봅니다. 인연이 아니라는 뜻은 아니고, 저절로 되는 사이는 아니라는 뜻입니다.`
          : `크게 좋지도 나쁘지도 않은 조합입니다. 무엇이 되느냐는 두 사람이 어떻게 하느냐에 더 많이 달려 있습니다.`,
    sources: good.concat(bad).slice(0, 4),
  };

  // best/worst 는 하나가 아니라 상위 셋이다
  const worst = Array.isArray(s.worst) ? s.worst[0] : s.worst;
  const best = Array.isArray(s.best) ? s.best[0] : s.best;

  if (worst) {
    out.부딪침 = {
      text: `${plainest(worst, s.names)} 열다섯 가운데 이 관계를 보통의 두 사람보다 가장 어렵게 본 곳이 짚는 대목입니다. 한 체계의 잣대이니 결론으로 삼지는 마시고, 실제로 그런 일이 생길 때 덜 놀라시라는 뜻으로 보세요.`,
      sources: [worst.name],
    };
  }
  if (best) {
    out.강점 = {
      text: `${plainest(best, s.names)} 열다섯 가운데 이 관계를 보통의 두 사람보다 가장 후하게 본 곳이 짚는 대목입니다. 흔들릴 때 버팀목으로 삼을 만한 자리입니다.`,
      sources: [best.name],
    };
  }
  return out;
}

/* ═══════════════════════════════════════════════════════════
   겹치는 것과 갈리는 것
   ═══════════════════════════════════════════════════════════ */

/**
 * 스무 낱말의 뜻.
 *
 * '재물(4곳), 돌봄(4곳)' 하고 낱말만 늘어놓으면 아무 말도 안 한 것과 같다.
 * 낱말은 체계끼리 교집합을 잡으려고 만든 내부 어휘지 사람에게 보여줄
 * 물건이 아니다. 그래서 각 낱말이 사람에게서 어떻게 드러나는지를 적어둔다.
 */
const TAG_MEANING = {
  독립: ['혼자 판단하고 혼자 책임지는 쪽', '누가 정해준 방식대로 하라고 하면 유독 힘이 빠지고, 맡겨두면 알아서 해냅니다'],
  주도: ['판을 먼저 여는 쪽', '모임이든 일이든 가만있으면 답답해서 결국 본인이 먼저 움직입니다'],
  결단: ['망설이지 않고 끊어내는 쪽', '아니다 싶으면 빠르게 정리하는데, 그래서 가끔 너무 일찍 끊습니다'],
  실행: ['말보다 손이 먼저 움직이는 쪽', '회의만 길어지는 자리를 못 견디고, 일단 만들어놓고 고치는 방식이 맞습니다'],
  책임: ['맡은 것을 끝까지 지고 가는 쪽', '남이 놓은 것까지 떠안다가 혼자 지치는 일이 반복됩니다'],
  표현: ['속에 있는 것을 밖으로 꺼내 보이는 쪽', '말이든 글이든 만든 것이든, 내놓았을 때 비로소 인정이 따라옵니다'],
  사교: ['사람 사이에서 힘을 얻는 쪽', '혼자 오래 있으면 가라앉고, 사람을 만나고 나면 다시 돌아옵니다'],
  자유: ['묶이는 것을 견디지 못하는 쪽', '조건이 좋아도 갇히는 자리면 오래 못 버팁니다'],
  변화: ['한자리에 오래 머물지 않는 쪽', '익숙해질 때쯤 답답해져서 스스로 판을 바꿉니다'],
  내향: ['안에서 먼저 정리한 뒤에 움직이는 쪽', '즉석에서 답하라고 하면 손해를 보고, 시간을 주면 훨씬 나은 것을 내놓습니다'],
  직관: ['따지기 전에 먼저 느끼는 쪽', '설명은 못 해도 대개 첫 느낌이 맞았던 경험이 쌓여 있습니다'],
  감수성: ['남이 지나치는 결을 예민하게 잡아내는 쪽', '분위기가 바뀌는 것을 제일 먼저 알아채는데, 그만큼 남의 감정에 소모가 큽니다'],
  돌봄: ['곁의 사람을 챙기는 데 마음이 가는 쪽', '부탁을 잘 거절하지 못해서 내 일이 늘 뒤로 밀립니다'],
  분석: ['근거가 서야 움직이는 쪽', '조건과 전제를 먼저 확인하고 나서 정하기 때문에 큰 실수가 적습니다'],
  학습: ['새로 배우는 데서 재미를 찾는 쪽', '한 분야에 머물기보다 계속 옮겨 다니며 넓게 쌓입니다'],
  완벽: ['어설픈 것을 그냥 두지 못하는 쪽', '내놓을 때를 자꾸 미루다 기회를 놓치는 일이 있습니다'],
  인내: ['버티는 힘으로 결과를 만드는 쪽', '남들이 그만둔 자리에서 끝까지 남아 결국 가져갑니다'],
  안정: ['흔들리지 않는 자리를 먼저 만드는 쪽', '모험보다 지킬 수 있는 것을 택하고, 그래서 크게 잃지 않습니다'],
  재물: ['자원이 어디로 흐르는지에 감각이 있는 쪽', '무엇이 값이 되고 무엇이 비용인지를 남보다 빨리 구분합니다'],
  명예: ['자기 역할이 어떻게 불리는지를 중요하게 여기는 쪽', '자기 기여가 분명히 드러나는 환경을 중요하게 느끼고, 몫이 뭉뚱그려지면 의욕이 크게 떨어집니다'],
};
const tagWord = (t) => TAG_MEANING[t]?.[0] ?? t;
const tagShows = (t) => TAG_MEANING[t]?.[1] ?? null;

/**
 * 열다섯을 돌리는 이유가 여기 있다.
 * 가운데 있는 열세 개는 굳이 늘어놓지 않는다. 읽는 사람에게 필요한 건
 * '여럿이 동의하는 것'과 '의견이 갈리는 양 끝'이지 전부가 아니다.
 */
export function consensusReading(r, block) {
  const s = r.synthesis;
  const out = {};

  const agreed = (s.sharedTags ?? []).filter((t) => t.count >= 2).slice(0, 3);
  if (agreed.length) {
    const [first, second] = agreed;
    const parts = [
      // 꼬리표가 겹친 것이지 같은 계산값이 같은 뜻을 가리킨 것은 아니다 — 단정하지 않는다
      `여러 체계의 풀이에 ${tagWord(first.word)}이라는 결이 ${first.count}번 나옵니다. ` +
      `체계마다 상징이 달라 같은 뜻이라고 단정할 수는 없지만, 이 사람을 읽는 실마리로 삼을 만합니다.`,
    ];
    if (tagShows(first.word)) parts.push(`${tagShows(first.word)}.`);
    if (second) {
      parts.push(`여기에 ${tagWord(second.word)}이라는 결이 겹칩니다.`);
      if (tagShows(second.word)) parts.push(`${tagShows(second.word)}.`);
    }
    parts.push('어느 체계가 어떤 계산으로 그렇게 봤는지는 아래 체계별 풀이에서 확인할 수 있습니다.');
    out.공통 = { text: parts.join(' '), sources: first.from };
  } else {
    out.공통 = {
      text: '여러 갈래가 겹치는 자리가 없습니다. 어느 하나로 잘라 말하기 어려운 구성이라는 뜻이니, 한 가지를 정답으로 두지 마시고 상황에 따라 다른 얼굴이 나온다고 보시는 편이 맞습니다.',
      sources: [],
    };
  }

  // 한 체계의 최고·최저를 억지로 생활 조언으로 바꾸지 않는다.
  // 같은 영역을 최소 두 곳 이상이 각각 좋고 나쁘게 봐야만 '갈림'이라고 말한다.
  // 총운은 모든 항목을 섞은 값이라 특정 조언으로 번역하지 않는다.
  const voices = (block?.results ?? []).filter((x) => x.areas);
  const conflicts = AREAS
    .filter((area) => area !== '총운')
    .map((area) => {
      const plus = voices.filter((x) => (x.areas[area] ?? 50) >= 58);
      const minus = voices.filter((x) => (x.areas[area] ?? 50) <= 42);
      return { area, plus, minus };
    })
    .filter((x) => x.plus.length >= 2 && x.minus.length >= 2)
    .sort((a, b) => (b.plus.length + b.minus.length) - (a.plus.length + a.minus.length));

  if (conflicts.length) {
    const x = conflicts[0];
    const area = { 애정운: '사람 관계', 금전운: '돈', 직장운: '일과 자리', 학업운: '배움', 건강운: '몸과 생활 리듬' }[x.area];
    out.갈림 = {
      text: `${area}에 대해서는 계산 결과가 한쪽으로 모이지 않습니다. ${x.plus.length}곳은 힘이 실린다고 보고, ${x.minus.length}곳은 속도를 조절하라고 봅니다. 이 항목은 좋다·나쁘다로 단정하지 말고, 잘 풀리는 신호가 보일 때만 한 단계씩 움직이며 확인하는 편이 맞습니다.`,
      sources: [...x.plus.slice(0, 2), ...x.minus.slice(0, 2)].map((v) => v.name),
    };
  }
  return out;
}

/* ═══════════════════════════════════════════════════════════
   원국의 치우침
   ═══════════════════════════════════════════════════════════ */

/**
 * 이 대목이 빠져 있었다.
 *
 * 시기 운세 점수는 '지금 이 시기가 어떤가'를 본다. 열다섯을 평균 내고
 * 눈금을 맞춘 값이라 웬만하면 50 언저리로 나온다. 그래서 원국 자체가
 * 심하게 치우친 사람도 점수만 보면 평범해 보인다.
 *
 * 그런데 사주를 보러 가면 제일 먼저 듣는 말이 바로 그 치우침이다.
 * "물이 아예 없네요", "인성이 넷이면 생각만 많고 손이 안 나가요" 같은.
 * 평균 내지 않고 원국을 그대로 읽어서 앞에 내놓는다.
 */

const NO_ELEMENT = [
  '나무의 기운이 사주에 없습니다. 새로 시작하는 힘, 뻗어나가는 힘이 약해 처음 한 걸음이 늘 무겁습니다. 작게라도 먼저 벌여놓고 수습하는 습관이 이 자리를 메웁니다.',
  '불의 기운이 사주에 없습니다. 드러내고 표현하는 힘이 약해 속으로만 삭이기 쉽고, 기운이 처질 때 혼자 끌어올리기가 어렵습니다. 남에게 드러내야 하는 자리를 일부러 만들어두는 편이 낫습니다.',
  '흙의 기운이 사주에 없습니다. 중심을 잡고 버티는 힘이 약해 상황에 따라 많이 흔들립니다. 규칙적인 생활과 정해진 자리가 그 자리를 대신합니다.',
  '쇠의 기운이 사주에 없습니다. 끊고 정리하는 힘이 약해 결단이 늦고, 관계든 일이든 정리하지 못한 채 끌고 가기 쉽습니다. 그만둘 조건을 미리 정해두시는 편이 낫습니다.',
  '물의 기운이 사주에 없습니다. 쉬고 가라앉히는 힘이 약해 멈추는 것이 잘 안 되는 자리라, 밀어붙이는 성향과 겹치면 회복이 늘 뒤로 밀립니다. 쉬는 시간을 일처럼 정해두는 편이 이 자리를 메웁니다.',
];

const TOO_MUCH = [
  '나무가 지나치게 많습니다. 벌이는 것은 많은데 거두는 데까지 가지 못하는 결이라, 시작하는 개수를 줄이는 것이 곧 성과가 됩니다.',
  '불이 지나치게 많습니다. 타오를 때는 크지만 식는 것도 빨라서, 힘을 몰아 쓰고 나면 한동안 못 쓰는 일이 반복됩니다. 속도 조절이 곧 실력입니다.',
  '흙이 지나치게 많습니다. 버티는 힘은 강하지만 고여서 움직이지 않는 쪽으로 기울기 쉽고, 무엇보다 물길을 막습니다. 무거워졌다 싶을 때 몸을 먼저 움직이는 습관이 이 구성에는 잘 듣습니다.',
  '쇠가 지나치게 많습니다. 끊고 자르는 힘이 강해 판단이 빠르고 기준이 분명한 대신, 옳고 그름을 가른 자리에서 관계가 딱딱해지기 쉽습니다. 결론을 하루 재우는 습관이 이 구성에서는 손해를 크게 줄입니다.',
  '물이 지나치게 많습니다. 생각과 감정이 넘쳐 한자리에 머물지 못하니, 흐르는 것을 담을 그릇을 먼저 만들어야 합니다.',
];

/**
 * 어느 십신이 드러나 있지 않을 때.
 *
 * '없다'고 쓰면 안 된다. 여기서 세는 것은 천간과 지지의 본기까지이고,
 * 지지 속 여기·중기에 숨어 있는 경우가 흔하다. 숨어 있는 것과 아예 없는
 * 것은 뜻이 다르다 — 숨은 것은 때가 오면 드러난다.
 *
 * 그리고 구성에서 바로 결과를 못 박지 않는다. 원국은 기울기이지
 * 결과가 아니다. 시험에 붙고 떨어지는 일은 운과 준비가 같이 만든다.
 */
const GOD_NONE = {
  비겁: '나를 받쳐주는 자리가 겉으로 드러나 있지 않습니다. 혼자 감당하는 몫이 커지기 쉬운 구성이라, 도움을 청하는 일을 늦추지 않는 편이 낫습니다.',
  식상: '표현하고 만들어내는 자리가 겉으로 드러나 있지 않습니다. 하고 싶은 것을 밖으로 꺼내는 데 시간이 더 걸리는 쪽이라, 생각을 손에 잡히는 형태로 만들어 보는 연습이 이 구성에서 값이 큽니다.',
  재성: '자원을 쌓아 두는 자리가 옅습니다. 적게 번다는 뜻이 아닙니다. 다만 들어오는 것과 나가는 것의 선을 미리 정해두지 않으면, 손에 쥐는 단계까지 가기 전에 흩어지기 쉬운 구성입니다.',
  관성: '자리와 책임의 자리가 겉으로 드러나 있지 않습니다. 남이 정해준 틀보다 스스로 만든 기준에서 힘이 붙는 쪽인데, 그만큼 기준을 직접 세워야 하는 부담도 같이 옵니다.',
  인성: '기대고 배우는 자리가 겉으로 드러나 있지 않습니다. 형식적인 인정 하나에만 의존하면 답답함을 크게 느낄 수 있으므로, 실제로 해낸 과정과 결과를 함께 남겨두는 편이 유리합니다. 어떤 성과도 이 구성 하나만으로 결정되지는 않습니다.',
};

/** 천간과 본기에는 없지만 지지 속에 숨어 있는가 */
function hiddenElsewhere(chart, dayStem, group) {
  for (const p of Object.values(chart.pillars)) {
    if (!p) continue;
    for (const st of HIDDEN_STEMS[p.branch]) {
      if (st === MAIN_HIDDEN[p.branch]) continue;
      if (TEN_GOD_GROUP[tenGod(dayStem, st)] === group) return true;
    }
  }
  return false;
}

const GOD_TOO_MUCH = {
  비겁: '나를 주장하는 힘이 너무 셉니다. 겨루는 자리가 잦아지고, 같은 것을 두고 사람과 부딪치기 쉽습니다.',
  식상: '표현하는 힘이 너무 셉니다. 재주는 드러나지만 말이 앞서 윗선과 부딪치고, 벌여놓은 것을 수습하지 못하는 일이 반복됩니다.',
  재성: '재물의 기운이 너무 셉니다. 돈이 자주 오가는 만큼 손에 남기려면 따로 떼어두는 장치가 필요하고, 일을 벌이는 폭도 스스로 정해두는 편이 낫습니다.',
  관성: '누르는 힘이 너무 셉니다. 책임과 압박이 늘 몸보다 앞서는 구성이라, 견디는 것을 당연하게 여기다 쉬는 때를 놓치기 쉽습니다.',
  인성: '받는 힘이 너무 셉니다. 생각은 깊어지는데 손이 따라 나가지 않아 준비만 길어지고, 결과로 이어지는 길이 막힙니다. 완벽하지 않아도 내놓는 연습이 필요합니다.',
};

const GOD_GROUPS = ['비겁', '식상', '재성', '관성', '인성'];

/**
 * 원국이 얼마나 치우쳤는가. 평균 내지 않고 그대로 읽는다.
 *
 * @returns {{level:'strong'|'some'|'even', head:string, lines:string[]}}
 */
export function structureReading(input, chart) {
  const el = elementDistribution(chart.pillars);
  const gods = tenGodDistribution(chart.pillars, chart.dayStem);
  const lines = [];
  let weight = 0;

  // 없는 오행은 퍼센트로 판단하지 않는다. 지장간까지 세면 4% 처럼 남는데
  // 정작 여덟 글자 어디에도 없는 경우가 있다. 엔진이 이미 그걸 세어 둔다.
  const missing = new Set(el.missing ?? []);
  el.pct.forEach((v, i) => {
    if (missing.has(i) || v < 3) { lines.push(NO_ELEMENT[i]); weight += 2; }
    else if (v >= 35) { lines.push(TOO_MUCH[i]); weight += 2; }
  });

  for (const g of GOD_GROUPS) {
    const n = gods.groups[g] ?? 0;
    if (n === 0) {
      // 숨어 있으면 그 사실을 말해준다. 없는 것과 숨은 것은 다르다.
      const hidden = hiddenElsewhere(chart, chart.dayStem, g);
      lines.push(GOD_NONE[g] + (hidden
        ? ' 또 지지 속에는 이 기운이 숨어 있어 아주 없는 것은 아니고, 때가 되면 드러나는 쪽입니다.'
        : ''));
      weight += hidden ? 1 : 2;
    }
    else if (n >= 4) { lines.push(GOD_TOO_MUCH[g]); weight += 2; }
  }

  const level = weight >= 6 ? 'strong' : weight >= 2 ? 'some' : 'even';
  const head =
    level === 'strong'
      ? '한쪽으로 크게 치우친 구성입니다. 이런 사주는 평탄하게 흘러가기보다 잘 되는 자리와 힘든 자리가 분명하게 갈립니다. 아래 대목들은 시기와 상관없이 평생 따라다니는 결이니, 그때그때의 운세보다 이쪽을 먼저 보셔야 합니다.'
      : level === 'some'
        ? '전체적으로는 고른 편이지만 몇 군데가 치우쳐 있습니다. 그 자리만 의식하고 계시면 나머지는 무난하게 굴러갑니다.'
        : '어느 한쪽으로 크게 쏠리지 않고 고르게 퍼진 구성입니다. 큰 기복 없이 흘러가는 대신, 무엇 하나가 특별히 앞서지도 않아 방향은 스스로 정해야 합니다.';

  return { level, head, lines, weight };
}

/* ═══════════════════════════════════════════════════════════
   자리와 조합
   ═══════════════════════════════════════════════════════════ */

/**
 * 여기가 가장 크게 빠져 있던 자리다.
 *
 * 엔진은 오행 몇 퍼센트, 십신 몇 개까지는 세고 있었다. 그런데 명리에서
 * 실제로 사람의 일을 말해주는 건 그 숫자가 아니라 두 가지다.
 *
 *   1. 어느 자리에 걸렸는가 - 네 기둥은 각각 조상·부모·나·자식의 자리다.
 *      같은 충이라도 년월에 걸리면 부모 인연이고 일지에 걸리면 배우자다.
 *   2. 무엇과 무엇이 만났는가 - 비겁이 많은데 재성이 얇으면 군겁쟁재라
 *      부르고, 재물을 남에게 빼앗기는 자리로 본다. 개수만 세면 이게 안 보인다.
 *
 * 실제 삶과 맞춰보니 이 두 가지가 맞히고 오행 퍼센트는 못 맞혔다.
 */

/* ── 내면과 금기 ──────────────────────────────────────────────
   운세를 보러 온 사람이 "어떻게 알았지" 하는 자리는 대개 앞날이 아니라
   지금 자기 속이다. 돈이 들어온다는 말보다 "당신은 다 해내고도 잘하고
   있는 건지 계속 의심하죠"가 훨씬 세게 꽂힌다.

   명리에서 그 자리는 정해져 있다. 십신 가운데 무엇이 넘치고 무엇이
   비었는가 — 넘치는 것이 불안의 모양이고, 빈 것이 결핍의 모양이다. */

/** 넘치는 자리가 만드는 속엣말 */
const INNER_TOO_MUCH = {
  비겁: { voice: '왜 나만 이렇게 애쓰지', text: '혼자 다 떠안고는 알아주지 않는다고 서운해지는 쪽입니다. 도와달라는 말을 꺼내는 것이 지는 일처럼 느껴져서, 정작 필요할 때 손을 내밀지 못합니다' },
  식상: { voice: '이걸로 먹고살 수 있을까', text: '하고 싶은 것이 많은데 그게 돈이 되지 않을까 봐 불안한 쪽입니다. 재능을 의심하는 게 아니라 쓸모를 의심하는 것이라, 남이 인정해줘도 잘 가라앉지 않습니다' },
  재성: { voice: '이만큼 해도 왜 불안하지', text: '손에 쥔 것으로 자기를 증명하려다 보니 아무리 모아도 충분하다는 느낌이 오지 않는 쪽입니다. 쉬는 것 자체에 죄책감이 붙습니다' },
  관성: { voice: '내가 잘하고 있는 걸까', text: '끊임없이 스스로를 검열합니다. 남이 정한 기준을 어느새 내 기준으로 삼아버려서, 다 해내고도 불안이 남습니다. 기준을 높게 잡는 만큼 실행이 늦어지기도 합니다' },
  인성: { voice: '아직 준비가 덜 된 것 같은데', text: '시작하기 전에 다 알아야 한다고 믿어 자꾸 미루는 쪽입니다. 게으른 것이 아니라 무서운 것인데, 남들 눈에는 굼떠 보여서 그 오해가 또 상처가 됩니다' },
};

/** 비어 있는 자리가 만드는 결핍 */
const INNER_EMPTY = {
  비겁: '밑바닥에 "내 편이 없다"는 느낌이 깔려 있습니다. 사람들 사이에 있어도 혼자라는 감각이 잘 지워지지 않습니다',
  식상: '속에 든 말을 밖으로 꺼내는 일이 유독 어렵습니다. 참고 참다가 한 번에 터지고, 터진 뒤에 더 후회합니다',
  재성: '현실 감각을 스스로 믿지 못해 큰 결정 앞에서 꼭 남에게 물어보게 됩니다. 정작 답은 이미 알고 있는 경우가 많습니다',
  관성: '규칙을 스스로 만들어야 해서 자유로운 대신 기준이 늘 흔들립니다. 누가 정해주면 편할 텐데 그건 또 싫습니다',
  인성: '기댈 언덕이 없다고 느껴 혼자 버티는 것이 습관이 됐습니다. 쉬는 법을 배운 적이 없어 멈추면 불안해집니다',
};

/** 일간의 오행 — 감정을 처리하는 방식 */
const INNER_ELEMENT = [
  '감정을 활동으로 흩어놓는 쪽에 가깝습니다. 바쁘게 지내는 것으로 덮다 보면 정작 무엇이 힘들었는지 뒤늦게 아는 일이 생깁니다',
  '그 자리에서 다 드러내고 뒤끝은 없습니다. 다만 말이 앞서서, 식은 뒤에 후회할 말을 남기기 쉽습니다',
  '속으로 삼키고 오래 담아둡니다. 겉으로 티가 나지 않아 주변은 괜찮은 줄 알고, 그래서 더 외로워집니다',
  '딱 잘라내고 정리해버립니다. 사람도 그렇게 자르고 나서 한참 뒤에 후회하는 쪽입니다',
  '혼자 오래 곱씹습니다. 겉으로는 정리된 것처럼 보이지만 안에서는 같은 장면이 계속 돌아갑니다',
];

/**
 * 내면 — 이 사람이 속으로 가장 자주 하는 말.
 *
 * 넘치는 십신에서 불안의 모양을, 비어 있는 십신에서 결핍의 모양을,
 * 일간 오행에서 감정을 다루는 방식을 읽는다.
 */
export function innerReading(input, chart) {
  const gods = tenGodDistribution(chart.pillars, chart.dayStem);
  const g = gods.groups;
  const order = GOD_GROUPS.slice().sort((a, b) => g[b] - g[a]);
  const most = order[0];
  const empty = GOD_GROUPS.filter((k) => g[k] === 0);
  const out = [];

  const tm = INNER_TOO_MUCH[most];
  if (tm) {
    out.push({
      title: '속으로 가장 자주 하는 말',
      text: `“${tm.voice}” — ${tm.text}.`,
    });
  }
  if (empty.length) {
    // 비어 있는 자리가 여럿이면 가장 무거운 하나만 말한다. 다 늘어놓으면
    // 결핍 목록이 되어 읽는 사람이 자기를 고장난 사람으로 여기게 된다.
    const pick = ['관성', '인성', '재성', '식상', '비겁'].find((k) => empty.includes(k));
    out.push({ title: '비어 있는 자리', text: `${INNER_EMPTY[pick]}.` });
  }
  out.push({
    title: '감정을 다루는 방식',
    text: `${INNER_ELEMENT[Math.floor(chart.pillars.day.stem / 2)]}.`,
  });
  return out;
}

/** 넘치는 자리마다 하지 말아야 할 것이 정해져 있다 */
const TABOO_GOD = {
  비겁: { head: '가까운 사이에서 셈의 경계를 흐리는 것', text: '사람과 자원이 얽힐 때 경계가 흐려지기 쉬운 구성입니다. 가까울수록 누가 무엇을 얼마나 지는지를 미리 말로 정해두는 편이 낫고, 그 선이 없으면 나중에 셈보다 관계 쪽에서 더 크게 잃습니다' },
  식상: { head: '윗사람 앞에서 하고 싶은 말을 다 하는 것', text: '맞는 말이어도 꺼내는 자리와 순서가 틀리면 그 말이 그대로 부메랑이 됩니다. 옳음을 증명하려다 자리를 잃는 일이 반복되기 쉬운 구성입니다' },
  재성: { head: '한 곳에 몰아 넣는 것', text: '벌이는 폭을 키우려는 힘이 강해 규모를 감당 못 할 때까지 늘리기 쉽습니다. 여윳돈의 한도를 미리 정해두고, 그 선을 넘는 결정은 하루를 재우고 다시 보세요' },
  관성: { head: '남의 기준에 나를 맞춘 채 무기한 버티는 것', text: '견디는 힘이 좋아서 맞지 않는 자리에서도 오래 버팁니다. 버틴 시간이 그대로 손해가 되기 쉬운 구성이라, 기한을 정해두고 그때마다 들인 비용과 배운 것, 앞으로의 보상 가능성을 다시 재는 편이 낫습니다. 나아질 여지가 보이지 않으면 그때 움직이면 됩니다' },
  인성: { head: '충분히 준비될 때까지 시작을 미루는 것', text: '준비가 더 필요하다고 느껴 시작 시점을 계속 뒤로 미루기 쉬운 구성입니다. 완벽한 준비를 기다리기보다 일정 수준이 갖춰지면 작은 범위에서 먼저 해보고 보완하는 편이 낫습니다' },
};

/** 비어 있는 자리도 금기를 만든다 */
const TABOO_EMPTY = {
  인성: { head: '형식적인 증명 하나로만 자신을 판단하는 것', text: '외부 기준 하나만으로 자기 능력을 판단하면 준비와 확인이 길어질 수 있습니다. 형식적인 인정과 함께 실제로 해낸 과정과 결과도 같은 무게로 보는 편이 안전합니다' },
  재성: { head: '내가 설명하지 못하는 것에 큰 결정을 맡기는 것', text: '현실 감각을 스스로 믿지 못해 판단을 남에게 넘기기 쉬운 구성입니다. 남이 권했다는 이유만으로 정하면 결과와 상관없이 후회가 남으니, 스스로 설명할 수 있을 때까지는 규모를 키우지 않는 편이 낫습니다' },
  식상: { head: '참았다가 한 번에 터뜨리는 것', text: '그때그때 말하지 못하고 쌓아두는 구성입니다. 쌓인 것은 반드시 엉뚱한 자리에서 터지니, 작게 여러 번 말하는 연습이 관계를 지킵니다' },
  관성: { head: '규칙 없이 흘러가게 두는 것', text: '스스로 기준을 세우지 않으면 아무도 세워주지 않는 구성입니다. 시간과 돈만큼은 남이 정해준 것처럼 규칙을 박아두세요' },
  비겁: { head: '혼자 다 떠안는 것', text: '기대는 법을 배우지 못한 구성입니다. 도움을 청하는 것을 지는 일로 여기다 몸이 먼저 무너집니다' },
};

/**
 * 절대 하면 안 되는 것.
 *
 * 좋은 말만 늘어놓은 풀이는 아무 쓸모가 없다. 사람이 실제로 쓰는 것은
 * "이건 하지 마세요" 쪽이다. 넘치는 자리와 비어 있는 자리, 그리고
 * 원국에 든 부딪침에서 뽑는다.
 */
export function tabooReading(input, chart) {
  const gods = tenGodDistribution(chart.pillars, chart.dayStem);
  const g = gods.groups;
  const order = GOD_GROUPS.slice().sort((a, b) => g[b] - g[a]);
  const out = [];

  const tg = TABOO_GOD[order[0]];
  if (tg) out.push({ head: tg.head, text: `${tg.text}.` });

  const empty = GOD_GROUPS.filter((k) => g[k] === 0);
  const pick = ['인성', '재성', '식상', '관성', '비겁'].find((k) => empty.includes(k));
  if (pick && TABOO_EMPTY[pick]) out.push({ head: TABOO_EMPTY[pick].head, text: `${TABOO_EMPTY[pick].text}.` });

  // 양인이 든 사람은 고집이 곧 사고로 이어진다
  const YANGIN = { 0: 3, 1: 4, 2: 6, 3: 7, 4: 6, 5: 7, 6: 9, 7: 10, 8: 0, 9: 1 };
  const hasYangin = Object.values(chart.pillars).filter(Boolean)
    .some((p) => YANGIN[chart.dayStem] === p.branch);
  if (hasYangin) {
    out.push({
      head: '힘으로 밀어붙이는 것',
      text: '기운이 넘치는 자리를 타고나 한번 마음먹으면 끝까지 가는데, 그 힘이 안으로 돌면 몸을 상하게 합니다. 운전과 연장, 운동에서 다치는 일이 잦은 구성이니 속도와 고집을 같이 줄이세요.',
    });
  }

  // 일지가 부딪치는 사람은 가까운 사이에서 말로 무너진다
  // 일지에 걸린 부딪침을 전부 세면 마흔 명 중 스물여덟에게 같은 문장이
  // 나간다. 그쯤 되면 구성이 아니라 기본값이다. 충과 형만 센다.
  const HEAVY = new Set(['충', '삼형', '상형', '자형']);
  const dayHit = ['year', 'month', 'hour']
    .map((k) => chart.pillars[k] && branchRelations(chart.pillars.day.branch, chart.pillars[k].branch)
      .find((rel) => HEAVY.has(rel.kind)))
    .find(Boolean);
  if (dayHit) {
    out.push({
      head: '가까운 사람에게 감정을 그대로 쏟는 것',
      text: '가장 가까운 자리에 부딪침이 들어 있어, 밖에서 눌린 감정이 집 안에서 터지기 쉬운 구성입니다. 화가 난 날은 그 자리에서 말하지 말고 하루를 넘기세요. 이 하나만 지켜도 관계에서 잃는 것이 크게 줄어듭니다.',
    });
  }
  return out;
}


/**
 * 창고(辰戌丑未)끼리 부딪치는 것을 개고(開庫)라 한다.
 *
 * 이 넷은 각각 무언가를 갈무리해 두는 자리로 보고, 서로 충하면 그 창고가
 * 열린다고 읽는다. 숨어 있던 것이 드러나고 안에 있던 것이 밖으로 나온다.
 *
 * 주의할 것이 있다. '몸에 손대는 일'로 읽는 것은 개고에 붙는 해석이지
 * 모든 충에 붙는 해석이 아니다. 처음에 월일충 전부에 이 문장을 달았다가
 * 재보니 월일충의 74%는 창고끼리가 아니었다. 한 사람의 사실에 맞추려고
 * 좁은 규칙을 넓게 쓴 것이라 되돌렸다.
 */
const STOREHOUSE = new Set([1, 4, 7, 10]); // 丑 辰 未 戌
const isOpenStore = (a, b) =>
  STOREHOUSE.has(a) && STOREHOUSE.has(b) && Math.abs(a - b) === 6;

/** 충·형이 어느 자리에 걸렸는가 */
const CLASH_AT = [
  { at: [0, 1], kind: '충', title: '어린 시절 집안 환경의 변화',
    text: '어릴 때의 집안 환경이 한 번 이상 크게 흔들리기 쉬운 구성입니다. 이사가 잦았거나, 집안 형편이 바뀌었거나, 부모님 사이의 일이나 집에서 맡은 역할이 일찍 달라졌을 수 있습니다. 그 덕에 남보다 일찍 자기 앞가림을 하게 되는 쪽입니다. 어떤 모양이었는지는 사람마다 다릅니다.' },
  { at: [0, 1], kind: '형', title: '오래 이어지는 집안 문제',
    text: '집안 문제가 크게 터지지는 않아도 오래 끄는 구성입니다. 부모님이나 형제와 얽힌 신경 쓰이는 일이 배경음처럼 길게 남기 쉽습니다. 혼자 다 떠안기보다 선을 정해 두는 편이 덜 지칩니다.' },
  { at: [1, 2], kind: '충', title: '주어진 환경과 내 방향이 엇갈림',
    text: '태어난 집안이나 처음 몸담은 직장처럼 주어진 환경과, 내가 가고 싶은 방향이 잘 맞지 않는 구성입니다. 그래서 한곳에 오래 머물기보다 인생에서 한 번은 크게 방향을 틀고(이직·전공 변경·독립 등), 남이 만들어 준 기반을 그대로 잇기보다 내 기반을 따로 세우려는 경향이 나타나기 쉽습니다.' },
  { at: [2, 3], kind: '충', title: '가정을 꾸린 뒤의 잦은 변동',
    text: '결혼하고 아이를 키우는 시기에 이사·이직·생활 방식 변화가 잦아지기 쉬운 구성입니다. 가족이 생긴 뒤에 오히려 삶의 틀을 여러 번 다시 짜게 되는 쪽입니다.' },
  { at: [2, 3], kind: '형', title: '참다가 한 번에 터지는 부부 관계',
    text: '배우자와의 관계가 끊어지기보다 서로 끌면서 부딪치는 구성입니다. 말하지 않고 참는 습관이 쌓이면 어느 순간 크게 터지기 쉬우니, 작은 불만을 그때그때 말하는 쪽이 관계를 지킵니다.' },
];

/** 십신 조합에 붙은 옛 이름들. 개수만 세면 안 보이는 것들이다 */
function combos(g, isMale) {
  const out = [];
  const 비 = g.비겁, 식 = g.식상, 재 = g.재성, 관 = g.관성, 인 = g.인성;

  // 조건을 느슨하게 했다가 표본 918명 중 51%에서 걸렸다. 절반에게 해당하는
  // 말은 아무 말도 아니다. 고전대로 비겁이 둘 이상일 때만 본다.
  if (비 >= 2 && 재 <= 1) out.push({
    name: '나눌 몫보다 나눌 사람이 많은 자리',
    text: '같은 것을 바라는 쪽은 여럿인데 나눌 몫은 얇은 구성입니다. 함께 벌이는 일에서 내 몫이 뭉뚱그려지기 쉬운 자리라, 들인 것에 비해 남는 것이 적다고 느끼는 장면이 반복됩니다. 잘못해서가 아니라 구조가 그렇게 생겼습니다. 누가 무엇을 얼마나 지는지를 처음에 분명히 해두는 것만으로 많이 달라집니다.',
  });
  if (인 >= 4 && 식 <= 1) out.push({
    name: '들이는 힘이 내놓는 힘을 누르는 자리',
    text: '받아들이고 쌓는 기운이 지나치게 센 구성입니다. 생각은 깊어지는데 밖으로 내놓는 쪽이 눌려서, 준비가 길어지고 그만큼 결과로 이어지는 데 시간이 걸립니다. 완성한 뒤에 내놓으려는 방식보다, 덜 다듬어진 상태로 먼저 내놓고 고쳐가는 방식이 이 구성에는 잘 듣습니다.',
  });
  if (관 >= 3) out.push({
    name: '누르는 힘이 센 자리',
    text: '나를 누르는 기운이 세게 실립니다. 책임과 압박이 늘 몸보다 앞서고, 규격이 정해진 곳에서 오래 애쓰게 되는 구성입니다. 애쓴 만큼 결과가 안 나올 때 내 능력 문제로 여기기 쉬운데, 이건 눌리는 구조지 모자란 것이 아닙니다. 조직이 안 맞는다는 뜻도 아닙니다 — 같은 조직 안에서도 전문성이 쌓여 재량이 커지는 자리로 옮겨갈수록 이 구성은 제 힘을 씁니다.',
  });
  if (인 === 0) out.push({
    name: '형식을 갖춰 증명하는 자리가 옅음',
    text: '종이로 증명하는 자리가 겉으로 드러나 있지 않습니다. 형식을 갖춘 증명 하나에만 기대면 결과가 나오기까지 남보다 시간이 더 걸리기 쉬운 구성이라, 만든 것과 해낸 것으로 보여주는 길을 함께 열어두는 편이 안전합니다. 다만 결과 자체는 구성만으로 정해지지 않고 그때의 운과 준비가 같이 만듭니다.',
  });
  if (식 === 0 && 재 >= 1) out.push({
    name: '내놓는 칸이 비어 있는 자리',
    text: '가진 것이 값으로 바뀌는 가운데 칸이 옅은 구성입니다. 다룰 자원은 보이는데 그것이 내 손으로 오는 통로가 좁아, 들인 것에 비해 돌아오는 것이 적다고 느끼기 쉽습니다. 과정만 반복하기보다 결과가 분명하게 남는 방식으로 한 칸씩 바꿔보는 편이 이 구성에는 잘 맞습니다.',
  });
  if (재 >= 3 && 비 <= 1) out.push({
    name: '다룰 것은 큰데 쥔 힘이 얇은 자리',
    text: '감당해야 할 몫에 비해 그것을 지탱할 힘이 얇은 구성입니다. 판이 커질수록 본인이 먼저 소모되기 쉬운 배치라, 규모를 키우기 전에 나눌 사람이나 맡길 자리를 먼저 만들어두는 편이 안전합니다.',
  });
  return out;
}

/**
 * @param {object} chart  사주 원국
 * @param {object} input  prepareInput 결과
 */
export function patternReading(input, chart) {
  const P = [chart.pillars.year, chart.pillars.month, chart.pillars.day, chart.pillars.hour]
    .filter(Boolean);
  const gods = tenGodDistribution(chart.pillars, chart.dayStem);
  const lines = [];

  // 어느 자리에 충·형이 걸렸는가
  for (let i = 0; i < P.length; i++) {
    for (let j = i + 1; j < P.length; j++) {
      for (const rel of branchRelations(P[i].branch, P[j].branch)) {
        const kind = rel.kind.includes('형') ? '형' : rel.kind;
        const hit = CLASH_AT.find((c) =>
          c.kind === kind && c.at[0] === i && c.at[1] === j);
        if (!hit) continue;
        // 제목은 '어느 기둥의 자리'가 아니라 그것이 삶에서 뜻하는 바로 쓴다
        const pair = `${i}-${j}`;
        // 한 자리에 충과 형이 겹치면 무거운 쪽(충)만 말한다. 같은 이야기를
        // 두 번 하면 읽는 사람은 두 가지 일이 있는 줄 안다.
        const already = lines.findIndex((l) => l.pair === pair);
        if (already >= 0) {
          if (kind === '충') lines[already] = { pair, name: hit.title, text: hit.text };
          continue;
        }
        lines.push({ pair, name: hit.title, text: hit.text });

        // 창고(辰戌丑未)끼리 부딪친 경우에만 개고를 덧붙인다
        if (kind === '충' && isOpenStore(P[i].branch, P[j].branch)) {
          lines.push({
            name: '묵혀 둔 일이 한꺼번에 정리되는 때가 옴',
            text: '부딪친 두 기운이 모두 무언가를 쌓아 두고 보관하는 성질이라, 오래 묵혀 둔 문제나 미뤄 둔 결정이 ' +
              '어느 시점에 한꺼번에 드러나 정리되는 일이 몇 번 생기기 쉽습니다. ' +
              '집이나 직장을 옮기는 일일 수도 있고, 오래 끌던 일을 매듭짓는 일일 수도 있습니다. ' +
              '반드시 일어난다는 예언이 아니라 그런 종류의 변화가 겹치기 쉽다는 뜻입니다.',
          });
        }
      }
    }
  }

  for (const c of combos(gods.groups, input.isMale)) {
    lines.push({ name: c.name, text: c.text });
  }
  return lines;
}

/**
 * 리포트 첫머리에 놓을 명반 고유의 구조를 고른다.
 *
 * 전체 풀이에 모든 해석을 한꺼번에 놓으면, 서로 다른 명반도 같은 오행·십신
 * 설명을 반복해서 받는다. 여기서는 실제 자리 관계와 조합을 먼저, 그다음
 * 치우친 힘과 내면 순으로 골라 **이 명반에서 결론을 바꾸는 것**만 남긴다.
 * `condition` 은 결론을 흐리는 단서가 아니라 그 힘이 약점으로 바뀌는 실제
 * 경계다. 그래서 "A일 수도 B일 수도" 대신 "A로 가되 이때는 멈춘다"가 된다.
 */
export function signatureReading(input, chart) {
  const patterns = patternReading(input, chart);
  const structure = structureReading(input, chart);
  const inner = innerReading(input, chart);
  const taboo = tabooReading(input, chart);
  const cautions = taboo.map((item) => `${item.head}을 피하세요. ${item.text}`);
  const fallbackCaution = '강한 쪽만 밀어붙이지 말고, 중요한 결정은 실제 조건을 따져보세요.';
  const out = [];
  const add = (title, conclusion, condition = null) => {
    const cleanTitle = String(title ?? '').trim();
    const cleanConclusion = String(conclusion ?? '').trim();
    if (!cleanTitle || !cleanConclusion || out.some((x) => x.title === cleanTitle)) return;
    out.push({
      title: cleanTitle,
      conclusion: cleanConclusion,
      condition: condition ?? cautions[out.length] ?? cautions[0] ?? fallbackCaution,
    });
  };

  // 실제 기둥의 자리 관계와 십신 조합은 다른 명반과 갈리는 정보량이 가장 크다.
  for (const item of patterns.slice(0, 2)) add(item.name, item.text);

  // 조합이 적은 명반도 반드시 한쪽 힘의 쓰임과 경계를 남긴다.
  if (out.length < 2 && structure.lines.length) {
    add('이 명반에서 가장 강하게 쏠린 힘', structure.lines[0]);
  }
  if (out.length < 2 && inner.length) {
    add(inner[0].title, inner[0].text);
  }

  // 두 개를 확보한 뒤에도 한 장만 더 허용한다. 모든 근거를 늘어놓지 않는다.
  if (out.length < 3 && structure.lines.length > 1) {
    add('이 힘이 과해질 때의 모습', structure.lines[1]);
  }
  if (out.length < 3 && inner.length > 1) {
    add(inner[1].title, inner[1].text);
  }
  if (out.length < 3 && taboo.length > 1) {
    add(`반드시 지킬 경계: ${taboo[1].head}`, taboo[1].text, cautions[1]);
  }

  return out.slice(0, 3);
}
