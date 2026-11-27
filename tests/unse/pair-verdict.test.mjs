/**
 * 두 사람의 관계 시기 판정 지표(hires/pairVerdict.js) 회귀.
 *
 *   ① 무작위 두 사람도 거의 매해 '양쪽 켜짐'이다 — 그래서 켜짐이 아니라 무작위 쌍 대비 높이로 해를 가른다
 *   ② 한 해만 튀면 구분도 있음, 해마다 같으면 없음 — 1인 명반과 같은 문턱(verdict.js Z_CLEAR)
 *   ③ 거의 지난 해(올해 11·12월)는 앞으로의 시기가 아니다 / 물은 해는 그 해로 신호 강도를 잰다
 *   ④ 시기 표·근거 번호가 판정 지표와 부딪치지 않는다("가장 두터운 해"를 따로 세우지 않는다)
 *   ⑤ 무작위 쌍에서 '강함'·'있음'이 늘 나오지 않는다(기준선이 아무 말도 못 하던 문제의 재발 막기)
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { PAIR_BASELINE } from '../../public/unse/src/hires/data/pairBaseline.js';
import { pairVerdict, formatPairVerdict } from '../../public/unse/src/hires/pairVerdict.js';
import * as PAIR from '../../public/unse/src/hires/pair.js';
import { pairTimeLedger } from '../../public/unse/src/evidence.js';
import { readFortune } from '../../public/unse/src/engine.js';
import { compareFortune } from '../../public/unse/src/compat.js';
import { pairFocus } from '../../public/unse/src/ai.js';
import { routeQuestion } from '../../public/unse/src/hires/router.js';
import { MODULES } from '../../app/fortune-ai/prompt.ts';

const { mean, sd } = PAIR_BASELINE.row;
const SYS = ['베딕', '점성술', '자미두수', '사주'];
/** 해마다 겹친 점수(z)만 정해 만든 시기 표 */
function window(zs, from = 2026, shared = 2) {
  const rows = zs.map((z, i) => {
    const joint = z == null ? 0 : Math.round((mean + z * sd) * 10) / 10;
    const systems = SYS.slice(0, z == null ? 1 : shared);
    const hits = [{ why: `${from + i}년 근거` }];
    return { year: from + i, joint, both: z != null, sharedSystems: z == null ? [] : systems,
      a: { systems, hits }, b: { systems: z == null ? ['사주'] : systems, hits } };
  });
  return { rows, best: null, second: null, converges: rows.some((r) => r.both) };
}
const JUNE = new Date('2026-06-15T03:00:00Z');
const NOV = new Date('2026-11-28T03:00:00Z');

test('기준선 — 무작위 두 사람도 거의 매해 양쪽 켜짐이라 켜짐만으로는 가르지 못한다', () => {
  assert.ok(PAIR_BASELINE.sample >= 200, '표본이 너무 적다');
  assert.ok(PAIR_BASELINE.both >= 0.9, `양쪽 켜짐 ${PAIR_BASELINE.both} — 이 값이 낮아졌다면 판정 지표 설명을 다시 볼 것`);
  assert.ok(sd > 0);
  for (let n = 1; n <= PAIR_BASELINE.years; n++) assert.ok(PAIR_BASELINE.bestOf[n]?.length, `${n}해 기간 기준이 없다`);
  const text = formatPairVerdict(pairVerdict(window([0, 0, 0]), { now: JUNE }));
  assert.match(text, /켜졌다는 것만으로는 근거가 아니다/);
  assert.match(text, /사건 종류는 구분도 "없음"/);
});

test('한 해만 튀면 구분도 있음 · 해마다 같으면 없음 · 둘이 가까우면 약함', () => {
  const one = pairVerdict(window([0, 2, 0, 0, 0, 0]), { now: JUNE });
  assert.equal(one.discrimination.level, '있음');
  assert.equal(one.discrimination.top, 2027);
  assert.deepEqual(one.standout, [2027]);

  const flat = pairVerdict(window([0.3, 0.3, 0.3, 0.3, 0.3, 0.3]), { now: JUNE });
  assert.equal(flat.discrimination.level, '없음');

  const close = pairVerdict(window([0, 0.8, 0.5, 0, 0, 0]), { now: JUNE });
  assert.equal(close.discrimination.level, '약함');
});

test('신호 강도 — 같은 길이 무작위 기간과 견준다 · 같이 켜진 해가 없으면 약함', () => {
  assert.equal(pairVerdict(window([0, 2.5, 0, 0, 0, 0]), { now: JUNE }).strength.level, '강함');
  assert.equal(pairVerdict(window([-1, -1, -1, -1, -1, -1]), { now: JUNE }).strength.level, '약함');
  const none = pairVerdict(window([null, null, null]), { now: JUNE });
  assert.equal(none.strength.level, '약함');
  assert.match(none.strength.why, /같은 체계에서 켜진 해가 없다/);
});

test('거의 지난 해는 앞으로의 시기로 고르지 않는다 — 11월에는 올해를 빼고, 6월에는 넣는다', () => {
  const zs = [3, 0, 0, 0, 0, 0];
  const nov = pairVerdict(window(zs), { now: NOV });
  assert.notEqual(nov.discrimination.top, 2026);
  assert.ok(nov.years.find((y) => y.year === 2026).past);
  assert.match(nov.timing.why, /2026년은 거의 지나/);
  assert.equal(pairVerdict(window(zs), { now: JUNE }).discrimination.top, 2026);

  // 근거 번호에도 싣지 않는다(1인 명반 근거표의 지난 구간과 같게)
  const mw = window(zs);
  const tm = pairTimeLedger(mw, 12, nov);
  assert.ok(!tm.some((x) => x.field.startsWith('2026')), '지난 해가 근거 번호에 남았다');
  assert.match(tm[0].value, /무작위 쌍 평균 대비 [+-]?\d/);
});

test('물은 해 — 신호 강도는 그 해로, 구분도는 남은 해 전체로 · 기간 밖이면 그렇다고 적는다', () => {
  const mw = window([0, 2, -0.5, 0, 0, 0]);
  const v = pairVerdict(mw, { now: NOV, asked: [2028, 2028] });
  assert.deepEqual(v.asked, [2028]);
  assert.equal(v.strength.level, '약함');
  assert.match(v.strength.why, /^2028년이 평균 대비 -0\.5 표준편차/);
  assert.equal(v.discrimination.top, 2027, '구분도는 물은 해만이 아니라 남은 해끼리 견준다');
  assert.match(v.timing.why, /물은 2028년은 남은 5해 가운데 \d위/);

  const out = pairVerdict(mw, { now: NOV, asked: [2040, 2040] });
  assert.match(out.timing.why, /물은 해 2040는 계산 기간/);
});

test('시기 표 — 판정 지표와 부딪치지 않고, 근거 줄은 견줄 만한 해에만', () => {
  const mw = window([0, 2, 0, 0, 0, -0.5]);
  const v = pairVerdict(mw, { now: NOV });
  const text = PAIR.formatPair(mw, null, null, 'A', 'B', v);
  assert.doesNotMatch(text, /가장 두터운 해/, '판정 지표 밖에서 해를 따로 세웠다');
  assert.match(text, /판정 지표가 가른 해\(관계 신호가 센 해 — 결혼하는 해로 옮기지 말 것\): 2027/);
  assert.match(text, /2027: 양쪽 켜짐 .*두드러짐/);
  assert.match(text, /2026: .*거의 지난 해/);
  // 견줄 해(1·2위)만 근거 줄이 붙는다 — 2031(최하위)은 줄만
  assert.match(text, /2027년 근거/);
  assert.doesNotMatch(text, /2031년 근거/);

  const flat = window([0.2, 0.2, 0.2, 0.2]);
  const none = PAIR.formatPair(flat, null, null, 'A', 'B', pairVerdict(flat, { now: JUNE }));
  assert.match(none, /해를 고르지 말 것/);

  // 판정 지표 없이 부르는 예전 꼴은 그대로
  assert.match(PAIR.formatPair(mw, null, null, 'A', 'B'), /가장 두터운 해|같이 켜지는 해가 없다/);
});

test('지시문 궁합 모듈 — 함께 켜진 해를 앞세우지 않고 판정 지표를 따른다', () => {
  assert.match(MODULES.pair, /판정 지표/);
  assert.doesNotMatch(MODULES.pair, /두 사람에게 함께 켜진 해\*\*를 앞세우/);
  assert.match(MODULES.pair, /사건 종류도 고르지 않습니다/);
  // 지표 줄의 꼴과 "구분도는 해를 가른다"는 뜻을 모듈에 적어 둔다(4단계의 구분도는 사건 후보를 가르는 말이라)
  assert.match(MODULES.pair, /\[두 사람·관계 시기\] 신호 강도/);
  assert.match(MODULES.pair, /구분도는 사건 후보가 아니라 \*\*해\*\*를 가르는 값/);
});

test('결혼 연도는 궁합에서도 예측하지 않는다 — 가른 해는 관계 신호가 센 해로만(시기·연애 모듈의 금지와 같은 쪽)', () => {
  // 시기·연애 모듈의 금지는 그대로
  for (const m of [MODULES.timing, MODULES.love]) assert.match(m, /결혼·출산을 몇 년에 하는지는 예측하지 마세요/);
  // 궁합 모듈은 그 금지를 열지 않는다
  assert.match(MODULES.pair, /결혼하는 해로 옮기지 않습니다/);
  assert.match(MODULES.pair, /궁합에서도 예측하지 않습니다/);
  assert.doesNotMatch(MODULES.pair, /구분도가 가른 해만 앞세우/);
  // 동업은 이 지표를 쓰지 않는다
  assert.match(MODULES.pair, /동업의 시기로 쓰지 않습니다/);
  // 지표 줄도 같은 말을 한다
  const text = formatPairVerdict(pairVerdict(window([0, 2, 0, 0]), { now: JUNE }));
  assert.match(text, /후보 구분도는 해를 가르는 값/);
  assert.match(text, /결혼하는 해가 아니다/);
});

test('두 사람 화면의 질문별 계산 — 판정 지표를 맨 앞에, 물은 해를 그 해로 잰다', () => {
  const c = compareFortune(
    { name: '가', gender: 'female', year: 1993, month: 3, day: 17, hour: 15, minute: 42, birthPlace: '여주', homePlace: '대전' },
    { name: '나', gender: 'male', year: 1990, month: 5, day: 5, hour: 7, minute: 0, birthPlace: '서울', homePlace: '서울' });
  const y = c.A.input.currentYear + 2;
  const q = `${y}년에 결혼하게 될까?`;
  const focus = pairFocus(q, c, routeQuestion(q, c.A.input.currentYear), JUNE);
  const at = (s) => focus.indexOf(s);
  assert.ok(at('### 판정 지표 — 두 사람의 관계 시기') === 0, '판정 지표가 맨 앞에 오지 않았다');
  assert.ok(at('근거 번호') > 0 && at('## 두 사람의 관계 시기') > at('근거 번호'));
  assert.match(focus, new RegExp(`물은 ${y}년은 남은 \\d+해 가운데 \\d+위`));
  // 시기를 묻지 않으면 싣지 않는다
  assert.equal(pairFocus('우리 성격 잘 맞아?', c, null, JUNE), null);
  // 동업·같이 일하는 사이는 결혼 자리 신호로 센 시기를 싣지 않는다
  assert.equal(pairFocus('동업하면 언제 시작하는 게 좋을까?', c, null, JUNE), null);
});

test('무작위 두 사람 — 강함·있음이 늘 나오지 않는다', () => {
  let seed = 31337;
  const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
  const P = (year, gender) => readFortune({ name: 'x', gender, year, month: 1 + Math.floor(rnd() * 12), day: 1 + Math.floor(rnd() * 28),
    hour: Math.floor(rnd() * 24), minute: Math.floor(rnd() * 60), birthPlace: '서울', homePlace: '서울' }, { now: JUNE });
  const N = 40; let strong = 0, clear = 0, none = 0;
  for (let i = 0; i < N; i++) {
    const ya = 1965 + Math.floor(rnd() * 40);
    const v = pairVerdict(PAIR.marriageWindow(P(ya, 'female'), P(ya + Math.floor(rnd() * 7) - 3, 'male'), 2026, 6), { now: NOV });
    if (v.strength.level === '강함') strong++;
    if (v.discrimination.level === '있음') clear++;
    if (v.discrimination.level === '없음') none++;
  }
  assert.ok(strong / N <= 0.4, `강함 ${strong}/${N} — 기준선 대비가 아니라 늘 강하게 나온다`);
  assert.ok(clear / N <= 0.6, `구분도 있음 ${clear}/${N}`);
  assert.ok(none >= 1, '구분도 없음이 한 번도 나오지 않았다');
});
