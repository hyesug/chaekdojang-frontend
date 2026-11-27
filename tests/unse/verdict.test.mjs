/**
 * 판정 지표(2026-11-27 검토 01단계) 회귀 — 신호 강도와 사건 판별력을 코드가 따로 정한다.
 *
 *   ① 기준표 — 무작위 명반 300개에서 사건 1위·성향 축 기울기가 얼마나 흔한가(scripts/build-event-baseline.mjs)
 *   ② 판별력 — 흔한 1위는 '없음', 드문 1위만 2위와의 차이로 '있음'·'약함'
 *   ③ 문맥 — 판정 지표가 사건 후보보다 앞에 실리고, 판별력이 없으면 주 시나리오를 올리지 않는다
 *   ④ 지시문 — 엔진 이름을 묶는 표가 지시문과 같다
 *   ⑤ 신년 월별 표 — 절기월 경계(1/1~1/4 는 전해 子월)
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { readFortune } from '../../public/unse/src/engine.js';
import { readForecast } from '../../public/unse/src/forecast.js';
import { routeQuestion } from '../../public/unse/src/hires/router.js';
import { buildHiRes } from '../../public/unse/src/hires/context.js';
import { verdictOf, formatVerdicts, COMMON_SHARE, DISCRIMINATION_MODE } from '../../public/unse/src/hires/verdict.js';
import { EVENT_BASELINE } from '../../public/unse/src/hires/data/eventBaseline.js';
import { CAREER_GROUPS, groupedCandidates, careerGroupLine } from '../../public/unse/src/hires/eventGroups.js';
import { EVENT_CANDIDATES as ENGINE_CANDIDATES } from '../../public/unse/src/hires/events.js';
import { EVENT_CANDIDATES, MODULES, planAnswer, planNote } from '../../app/fortune-ai/prompt.ts';
import { detailLevel, lengthHint, slimFocus } from '../../app/fortune-ai/conversation.ts';
import { yearlyTiming } from '../../public/unse/src/hires/yearly.js';

const NOW = new Date('2026-11-27T03:00:00Z');
const FORM = { name: '가', gender: 'female', year: 1992, month: 1, day: 30, hour: 16, minute: 0, birthPlace: '서울', homePlace: '서울' };
const fortune = readFortune(FORM, { now: NOW });
const forecast = readForecast(FORM, NOW);
const hiresOf = (q) => buildHiRes(fortune, forecast, routeQuestion(q, 2026));

/* ── ① 기준표 ───────────────────────────────────── */

test('기준표는 엔진의 모든 사건 분야를 담고, 비율의 합이 1이다', () => {
  assert.ok(EVENT_BASELINE.sample >= 300, `표본 ${EVENT_BASELINE.sample}`);
  assert.deepEqual(Object.keys(EVENT_BASELINE.domains).sort(), Object.keys(ENGINE_CANDIDATES).sort());
  const sum = (o) => Object.values(o).reduce((a, b) => a + b, 0);
  for (const [d, v] of Object.entries(EVENT_BASELINE.domains)) {
    assert.ok(Math.abs(sum(v.top) - 1) < 0.01, `${d} top ${sum(v.top)}`);
    for (const [k, o] of Object.entries(v.axes)) assert.ok(Math.abs(sum(o) - 1) < 0.01, `${d} ${k}`);
  }
  // 결 정규화(events.js normalizeTend) 뒤에는 한 후보가 명반 대부분의 1위를 차지하지 않는다
  // (날 결일 때: 결혼 '결혼 논의' 94% · 재물 '수입 증가' 89% · 자녀 100% · 직업 '현 직장 유지' 0%)
  // (엔진 후보 기준. 갈래로 묶은 날 점수는 여러 후보를 묶은 갈래가 유리해 쏠린다 — 판정 지표는 갈래마다 표준화(z)해 고른다)
  for (const [d, v] of Object.entries(EVENT_BASELINE.domains)) {
    const top = Math.max(...Object.values(v.top));
    assert.ok(top <= 0.5, `${d} 1위 집중 ${top}`);
    assert.ok(Object.keys(v.tagStats).length >= 10, `${d} 결 낱말 기준`);
  }
  assert.ok(EVENT_BASELINE.domains.직업.groupTop['현 직장·업무 유지'] >= 0.1, '잔류도 1위가 될 수 있다');
  // 두드러진 기울기는 드물다 — 명반 평균보다 1 표준편차 넘게 기운 쪽만 센다(날 결일 때 '더 제도화된 곳' 100%, 고정 문턱일 때 한쪽 51%)
  for (const [d, v] of Object.entries(EVENT_BASELINE.domains)) {
    for (const [k, o] of Object.entries(v.axes)) {
      for (const [lean, x] of Object.entries(o)) if (lean !== '—') assert.ok(x <= 0.25, `${d} ${k} ${lean} ${x}`);
      assert.ok((o['—'] ?? 0) >= 0.5, `${d} ${k} 대부분은 싣지 않는다 ${JSON.stringify(o)}`);
    }
    assert.ok(Object.keys(v.axisStats).length >= 1, `${d} 축 기준`);
  }
});

/* ── ② 판별력 ───────────────────────────────────── */

const baseline = { sample: 100, domains: {
  재물: { top: { '수입 증가': 0.9, '큰 지출': 0.1 }, axes: { 방향: { '들어오는 쪽': 1 }, 경로: { '남의 돈·목돈': 0.8, '일해서 버는 돈': 0.2 } } },
  직업: { top: {}, groupTop: { '외부 이직(독립 포함)': 0.8, '내부 이동·업무 변화': 0.2 }, axes: {} },
  // 갈래로 묶지 않는 분야(자녀) — 후보 이름이 그대로 1위가 된다(재물·직업 등은 갈래 이름으로 바뀐다)
  자녀: { top: { '임신·출산': 0.9, '자녀 계획 논의': 0.1 }, axes: {} },
} };
const row = (scores) => ({ bySystem: Object.fromEntries(Object.entries(scores).map(([k, v]) => [k, { score: v }])) });
const inf = (domain, candidates, extra = {}) => ({
  domain, candidates, attributes: [], flatEvents: [], rows: [row({ 사주: 1, 자미두수: 0, 점성술: 2 })],
  bestWindow: { label: '2027년 3/5~5월', peak: { systems: ['사주', '점성술'] } }, ...extra,
});

test('share 방식 — 흔한 1위는 구분도가 없고, 드문 1위만 2위와의 차이로 있음·약함을 가른다', () => {
  // 명반 90%가 같은 1위 — 차이가 아무리 커도 이 사람을 가르지 못한다
  const common = verdictOf(inf('자녀', [{ name: '임신·출산', score: 100 }, { name: '자녀 계획 논의', score: 10 }]), { tier: 'A' }, baseline, 'share');
  assert.equal(common.discrimination.level, '없음');
  assert.match(common.discrimination.why, /명반 90%의 1위와 같다/);
  assert.equal(common.strength.level, '강함');
  // 드문 1위(10%) — 차이로 가른다
  assert.equal(verdictOf(inf('자녀', [{ name: '자녀 계획 논의', score: 100 }, { name: '임신·출산', score: 30 }]), null, baseline, 'share').discrimination.level, '있음');
  assert.equal(verdictOf(inf('자녀', [{ name: '자녀 계획 논의', score: 100 }, { name: '임신·출산', score: 70 }]), null, baseline, 'share').discrimination.level, '약함');
  assert.equal(verdictOf(inf('자녀', [{ name: '자녀 계획 논의', score: 100 }, { name: '임신·출산', score: 95 }]), null, baseline, 'share').discrimination.level, '없음');
  // 받치는 신호가 없거나, 기준선이 없는 분야는 두드러진다고 하지 않는다
  assert.equal(verdictOf(inf('자녀', [{ name: '자녀 계획 논의', score: 0 }]), null, baseline, 'share').discrimination.level, '없음');
  assert.match(verdictOf(inf('학업', [{ name: '합격·수료', score: 50 }]), null, baseline, 'share').discrimination.why, /기준선이 없어/);
  assert.equal(COMMON_SHARE, 0.3);
});

test('직업은 답의 갈래(유지·내부·외부)로 묶어 견준다(share 방식) — 같은 갈래의 1·2위는 팽팽해도 갈래로는 하나다', () => {
  const g = groupedCandidates('직업', [{ name: '외부 제안으로 이동', score: 100 }, { name: '자발적 이직', score: 99 }, { name: '직무·역할 변경', score: 40 }]);
  assert.deepEqual(g.map((x) => x.name), ['외부 이직(독립 포함)', '내부 이동·업무 변화']);
  // 그래도 외부 이직은 명반 80%의 1위라 판별력이 없다
  assert.equal(verdictOf(inf('직업', [{ name: '외부 제안으로 이동', score: 100 }, { name: '직무·역할 변경', score: 40 }]), null, baseline, 'share').discrimination.level, '없음');
  // 내부 이동이 1위면(20%) 갈래 차이로 가른다
  const v = verdictOf(inf('직업', [{ name: '승진·보상 조정', score: 100 }, { name: '외부 제안으로 이동', score: 50 }]), null, baseline, 'share');
  assert.equal(v.discrimination.level, '약함');
  assert.equal(v.discrimination.top, '내부 이동·업무 변화');
});

test('날 결로 읽은 성향 축은 명반 대부분과 다른 쪽만 남고, 체계 일치는 값을 낸 체계를 분모로 쓴다', () => {
  const v = verdictOf(inf('재물', [{ name: '수입 증가', score: 1 }], { attributes: [
    { key: '방향', lean: '들어오는 쪽', strength: '뚜렷' },        // 100% 같은 쪽 — 뺀다
    { key: '경로', lean: '일해서 버는 돈', strength: '약간' },      // 20% — 남긴다
  ] }), null, baseline);
  assert.deepEqual(v.distinct.map((x) => x.key), ['경로']);
  // 자미두수는 이 분야에 값을 내지 않았다 — 분모 2, 정점에서 지지한 체계 2. 엔진의 '점성술'은 서양 점성술로 적는다
  assert.deepEqual(v.agreement, { n: 2, m: 2, systems: ['사주', '서양 점성술'], of: ['사주', '서양 점성술'] });
  assert.equal(v.timing.level, '해·반기');
  assert.equal(verdictOf(inf('재물', [{ name: '수입 증가', score: 1 }], { bestWindow: null }), null, baseline).timing.level, '해');
});

test('z 방식(지금 켜져 있다) — 명반 평균을 뺀 점수로 1위와 구분도를 다시 정한다', () => {
  assert.equal(DISCRIMINATION_MODE, 'z', '결 정규화와 함께 켰다(2026-11-27 사용자 결정) — 이름은 검증 전이라 후보 구분도');
  const zb = { sample: 100, domains: { 자녀: { top: { '임신·출산': 0.9 }, axes: {},
    stats: { '임신·출산': { mean: 100, sd: 10 }, '자녀 계획 논의': { mean: 40, sd: 10 } } } } };
  // 날 점수로는 임신·출산이 1위지만 평균 수준(z 0) — 자녀 계획 논의가 평균보다 2 표준편차 높다
  const v = verdictOf(inf('자녀', [{ name: '임신·출산', score: 100 }, { name: '자녀 계획 논의', score: 60 }]), null, zb, 'z');
  assert.equal(v.discrimination.top, '자녀 계획 논의');
  assert.equal(v.discrimination.level, '있음');
  assert.equal(v.discrimination.z, 2);
  assert.match(v.discrimination.why, /명반 평균보다 2 표준편차 높고/);
  // 둘 다 평균 언저리면 가르지 않는다
  assert.equal(verdictOf(inf('자녀', [{ name: '임신·출산', score: 103 }, { name: '자녀 계획 논의', score: 42 }]), null, zb, 'z').discrimination.level, '없음');
  // 1위가 평균보다 높아도(z 1.2) 2위(z 1.0)와 붙어 있으면 가르지 않는다
  assert.equal(verdictOf(inf('자녀', [{ name: '임신·출산', score: 112 }, { name: '자녀 계획 논의', score: 50 }]), null, zb, 'z').discrimination.level, '없음');
  assert.equal(verdictOf(inf('자녀', [{ name: '임신·출산', score: 107 }, { name: '자녀 계획 논의', score: 43 }]), null, zb, 'z').discrimination.level, '약함');
  // 실제 기준표에는 z 방식에 쓸 평균·표준편차가 들어 있다
  for (const d of Object.values(EVENT_BASELINE.domains)) assert.ok(Object.values(d.stats).every((s) => s.sd >= 0 && Number.isFinite(s.mean)));
});

test('가장 센 구간은 질문이 짚은 해 안에서 고르고, 시작일과 절기월 수로 적는다', () => {
  const row = (key, total) => ({ key, total, bySystem: { 사주: { score: 1 } } });
  const win = (y, m, d, months, key, systems) => ({ fromYear: y, from: { y, m, d }, months, peakKey: key, label: `${y}년 ${m}/${d}~${m}월`, peak: { systems } });
  const base = inf('재물', [{ name: '수입 증가', score: 1 }], {
    rows: [row('a', 90), row('b', 50)],
    windows: [win(2026, 3, 5, 3, 'a', ['사주']), win(2027, 7, 7, 2, 'b', ['사주'])],
  });
  // 기간이 2026~2027(앞 한 해는 준비기)이고 물은 해가 2027 — 2026 구간이 더 세도 2027 구간을 고른다
  assert.equal(verdictOf(base, null, baseline, 'share', [2027, 2027]).timing.why, '가장 센 구간 2027년 7/7부터 절기월 2개');
  assert.equal(verdictOf(base, null, baseline, 'share').timing.why, '가장 센 구간 2026년 3/5부터 절기월 3개');
  // 물은 해에 구간이 없으면 그렇다고 적는다
  const only26 = { ...base, windows: [base.windows[0]] };
  assert.match(verdictOf(only26, null, baseline, 'share', [2027, 2027]).timing.why, /물은 해\(2027\)에는 두드러진 구간이 없다 — 가장 센 구간은 그 앞 2026년 3\/5부터 절기월 3개\(준비기\)/);
  // 라우터가 물은 해를 넘긴다 — 한 해를 물으면 앞 한 해를 계산에 붙이되 asked 는 그 해
  const r = routeQuestion('2027년에 이직하게 될까?', 2026);
  assert.deepEqual([r.fromYear, r.years, r.asked], [2026, 2, [2027, 2027]]);
  assert.deepEqual(routeQuestion('2027년과 2028년 중 언제 이직할까?', 2026).asked, [2027, 2028]);
  assert.equal(routeQuestion('요즘 직업운 어때?', 2026).asked, undefined);
});

test('이미 끝난 구간은 가장 센 구간·단언 등급·번호표에서 빠지고, 목록에는 지났다고 적힌다(2026-11-27 검토)', async () => {
  const { windowEnded, bestLiveWindow } = await import('../../public/unse/src/hires/verdict.js');
  const ms = (y, m, d) => Date.UTC(y, m - 1, d);
  const rows = [{ key: 'a', from: { y: 2026, m: 3, d: 5 }, total: 90 }, { key: 'x', from: { y: 2026, m: 4, d: 5 }, total: 10 },
    { key: 'b', from: { y: 2027, m: 7, d: 7 }, total: 50 }, { key: 'y', from: { y: 2027, m: 8, d: 7 }, total: 10 }];
  const spring26 = { fromYear: 2026, from: { y: 2026, m: 3, d: 5 }, to: { y: 2026, m: 3, d: 5 }, months: 1, peakKey: 'a', label: '2026년 3/5~3월', peak: { systems: [] } };
  const summer27 = { fromYear: 2027, from: { y: 2027, m: 7, d: 7 }, to: { y: 2027, m: 7, d: 7 }, months: 1, peakKey: 'b', label: '2027년 7/7~7월', peak: { systems: [] } };
  // 구간은 마지막 절기월의 다음 달 시작일에 끝난다
  assert.equal(windowEnded(spring26, rows, ms(2026, 4, 4)), false);
  assert.equal(windowEnded(spring26, rows, ms(2026, 4, 5)), true);
  const inf2 = { domain: '재물', candidates: [{ name: '수입 증가', score: 1 }], attributes: [], flatEvents: [], rows, windows: [spring26, summer27] };
  // 11월 27일 — 더 센 3월 구간은 지났으니 7월 구간을 고른다
  assert.equal(bestLiveWindow(inf2, ms(2026, 11, 27)).peakKey, 'b');
  assert.equal(verdictOf(inf2, null, baseline, 'share', null, ms(2026, 11, 27)).timing.why, '가장 센 구간 2027년 7/7부터 절기월 1개');
  // 다 지났으면 그렇다고 적는다
  assert.match(verdictOf(inf2, null, baseline, 'share', null, ms(2028, 1, 1)).timing.why, /이미 지났고, 남은 기간에는 두드러진 구간이 없다/);
  // 실제 문맥 — 기준 명반을 2026-11-27 에 계산하면 지난 구간이 '가장 센 구간'·번호표·단언 등급에 오르지 않는다
  const h = hiresOf('배우자운과 직업운, 재물운을 봐줘');
  const now = Date.UTC(2026, 10, 27, 12);
  for (const v of h.json.verdicts) {
    const m = v.timing.why.match(/가장 센 구간 (\d{4})년 (\d{1,2})\/(\d{1,2})부터 절기월 (\d+)개/);
    if (m) assert.ok(Date.UTC(+m[1], +m[2] - 1, +m[3]) + (+m[4]) * 31 * 86400000 > now, `${v.domain} ${v.timing.why}`);
  }
  assert.ok(h.json.timingWindows.some((w) => w.past), '기간 앞쪽 구간은 지났다');
  assert.match(h.text, /구간 [^\n]*\(이미 지남 — 앞으로의 시기로 쓰지 말 것\)/);
  const { timeLedger } = await import('../../public/unse/src/evidence.js');
  const pastLabels = h.json.timingWindows.filter((w) => w.past).map((w) => w.label);
  for (const e of timeLedger(h.json).filter((x) => x.field.endsWith('시기 창'))) assert.ok(!pastLabels.includes(e.key), e.key);
  for (const t of h.json.tiers) if (t.window) assert.ok(!pastLabels.includes(t.window), `${t.domain} 단언 등급 ${t.window}`);
});

test('기간 길이마다 맞는 기준표로 견준다 — 짧은 기간(연도를 짚은 질문)도 판정 지표가 한쪽으로 밀리지 않는다', async () => {
  const { baselineFor, inferEvents } = await import('../../public/unse/src/hires/events.js');
  const { buildGrid } = await import('../../public/unse/src/hires/grid.js');
  assert.equal(baselineFor('직업', 1), EVENT_BASELINE.byYears['1'].domains.직업);
  assert.equal(baselineFor('직업', 2), EVENT_BASELINE.byYears['2'].domains.직업);
  assert.equal(baselineFor('직업', 3), EVENT_BASELINE.domains.직업);
  assert.equal(baselineFor('직업', 4), EVENT_BASELINE.domains.직업);
  assert.equal(baselineFor('직업', 6), EVENT_BASELINE.byYears['5'].domains.직업);
  assert.equal(baselineFor('재물', 2, { domains: { 재물: 'x' } }), 'x', '기간별 표가 없으면 하나를 쓴다');
  // 같은 명반을 2년·3년으로 — 예전에는 2년 기간이 3년 기준 앞에서 누구나 평균 아래(1위 z 음수)로 나왔다
  let seed = 99; const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
  const mean = { 2: 0, 3: 0 }; const n = 30;
  for (let i = 0; i < n; i++) {
    const f = { name: 'x', gender: 'male', year: 1960 + Math.floor(rnd() * 50), month: 1 + Math.floor(rnd() * 12), day: 1 + Math.floor(rnd() * 28),
      hour: Math.floor(rnd() * 24), minute: Math.floor(rnd() * 60), birthPlace: '서울', homePlace: '서울' };
    const r = readFortune(f, { now: new Date('2026-06-01T00:00:00Z') });
    for (const years of [2, 3]) {
      const inf = inferEvents(buildGrid(r.input, r.chart, { fromYear: 2026, years, domain: '직업', forecast: null }), '직업');
      assert.equal(inf.years, years);
      mean[years] += (verdictOf(inf, null).discrimination.z ?? 0) / n;
    }
  }
  assert.ok(mean[2] > 0.2 && Math.abs(mean[2] - mean[3]) < 0.4, `1위 z 평균 2년 ${mean[2].toFixed(2)} · 3년 ${mean[3].toFixed(2)}`);
});

/* ── ③ 문맥 ─────────────────────────────────────── */

test('판정 지표가 사건 후보보다 앞에 실리고, 구분도에 따라 주 시나리오를 올리거나 뺀다', () => {
  const h = hiresOf('2027년에 이직하게 될까?');
  const t = h.text;
  const at = t.indexOf('### 판정 지표');
  assert.ok(at > 0 && at < t.indexOf('### [A] 계산 사실 — 사주 다층'), '맨 앞쪽');
  assert.match(t, /후보 구분도 기준선: 무작위 명반 \d+개 — 결 낱말과 후보 점수를 명반 평균 대비로 바꿔[^\n]*실제 사건으로 검증하기 전의 값이다/);
  assert.match(t, /\[직업\] 신호 강도 (강함|보통|약함)[^\n]* · 후보 구분도 (있음|약함|없음)\([^\n]+\) · 시기 정밀도 [^\n]* · 체계 일치 \d\/\d/);
  assert.doesNotMatch(t, /사건 판별력/);
  // 구분도가 없으면 순위·주 시나리오를 싣지 않고, 있으면 갈래 이름으로 올린다
  for (const v of h.json.verdicts) {
    if (v.discrimination.level === '없음') {
      assert.match(t, new RegExp(`\\[${v.domain}\\] 사건 후보: 순위를 싣지 않는다 — 판정 지표의 후보 구분도 없음`));
    } else {
      assert.match(t, new RegExp(`\\[${v.domain}\\] 사건 후보 \\(앞설수록 근거가 두텁다\\)`));
      assert.match(t, new RegExp(`주 시나리오(\\(근소 우세[^)]*\\))?: ${v.discrimination.top.replace(/[()]/g, '\\$&')}`));
    }
  }
  // 두드러진 기울기는 명반 평균보다 1 표준편차 넘게 기운 축만, 그 크기와 같은 쪽 명반 비율을 함께 싣는다
  assert.match(t, /두드러진 기울기: 성향 축이 명반 평균보다 1 표준편차 넘게 기운 것만 싣는다\("명반 x%" = 무작위 명반 가운데 같은 쪽으로 그만큼 기운 비율\)/);
  for (const line of t.split('\n').filter((l) => l.includes('이 사람에게서 두드러진 기울기:'))) {
    assert.doesNotMatch(line, /팽팽/);
    for (const m of line.matchAll(/평균보다 ([\d.]+) 표준편차 · 명반 (\d+)%/g)) {
      assert.ok(+m[1] >= 1, line);
      assert.ok(+m[2] <= 25, `같은 쪽으로 그만큼 기운 명반은 드물다: ${line}`);
    }
  }
  assert.doesNotMatch(t, /주 시나리오 하나와 대안 하나로 끝낼 것/);
  // 단순 답(원자료를 빼는 답)에서도 판정 지표는 남는다
  assert.match(slimFocus(t, 'short'), /### 판정 지표/);
});

test('사건 추론은 사람 단위 결을 명반 평균 대비로 바꿔 후보·성향 축을 매긴다(정규화)', async () => {
  const { normalizeTend, attributesOfNormalized, NORMALIZE_TEND } = await import('../../public/unse/src/hires/events.js');
  assert.equal(NORMALIZE_TEND, true);
  const tagStats = { 전환: { mean: 80, sd: 20 }, 유지: { mean: 30, sd: 10 }, 제도화: { mean: 60, sd: 20 } };
  // 전환이 보통(80)이고 유지가 보통보다 2 표준편차 높은 사람 — 날 값으로는 전환이 훨씬 커도 '이어가는 쪽'이 두드러진다
  const z = normalizeTend({ 전환: 80, 유지: 50, 제도화: 60 }, '직업', tagStats);
  assert.deepEqual(z, { 전환: 0, 유지: 2, 제도화: 0 });
  // 축 값 d = (유지·제도화 z 평균 1) − (전환 z 0) = 1. 축 기준(평균 0·표준편차 0.5)으로 보면 2 표준편차 → 뚜렷
  const raw = { 전환: 80, 유지: 50, 제도화: 60 };
  const axis = attributesOfNormalized(z, raw, '직업', { 경력: { mean: 0, sd: 0.5 } }).find((a) => a.key === '경력');
  assert.equal(axis.lean, '지금 경력을 이어감');
  assert.equal(axis.strength, '뚜렷');
  assert.equal(axis.s, 2);
  // 축 기준에 비해 평범하면(평균 0·표준편차 2 → 0.5 표준편차) 두드러지지 않는다 — 고정 문턱(0.4)이면 '약간'이었을 값
  assert.equal(attributesOfNormalized(z, raw, '직업', { 경력: { mean: 0, sd: 2 } }).find((a) => a.key === '경력').strength, '팽팽');
  // 축 기준이 없으면 예전 고정 문턱(1 이상 뚜렷)
  assert.equal(attributesOfNormalized(z, raw, '직업', null).find((a) => a.key === '경력').strength, '뚜렷');
  // 날 신호가 거의 없으면 정규화해도 '근거 부족'
  assert.equal(attributesOfNormalized({}, {}, '직업').find((a) => a.key === '경력').strength, '근거 부족');
  // 기준이 없으면 정규화하지 않는다
  assert.equal(normalizeTend({ 전환: 1 }, '직업', null), null);
  // 실제 추론 결과는 정규화를 썼다고 밝힌다
  const inf = hiresOf('2027년에 이직하게 될까?').inferences.find((x) => x.domain === '직업');
  assert.equal(inf.normalized, true);
  assert.ok(inf.tend.전환 > 0, '날 결도 함께 돌려준다(기준표를 다시 만들 때 쓴다)');
});

test('같은 명반·같은 질문이면 판정 지표가 늘 같다(결론의 갈래를 코드가 정한다)', () => {
  const a = hiresOf('결혼 시기와 재물운 흐름이 궁금해').json.verdicts;
  const b = hiresOf('결혼 시기와 재물운 흐름이 궁금해').json.verdicts;
  assert.deepEqual(a, b);
  assert.equal(formatVerdicts(a), formatVerdicts(b));
});

/* ── ④ 지시문 ───────────────────────────────────── */

test('지시문의 사건 후보·묶어 읽는 법이 모든 분야에서 판정 지표의 갈래 표와 같다', async () => {
  const { FIELD_GROUPS, DOMAIN_FIELD, groupLine, groupNames, UNSCORED } = await import('../../public/unse/src/hires/eventGroups.js');
  assert.deepEqual([...new Set(Object.values(CAREER_GROUPS))].sort(), EVENT_CANDIDATES.직업.filter((c) => !/성사 안 됨/.test(c)).sort());
  for (const field of Object.keys(FIELD_GROUPS)) {
    // 지시문 후보 이름 = 갈래 이름 + 계산이 세지 않는 후보(유지·미성사 자리 — 재정·학업에도 하나씩)
    assert.deepEqual([...groupNames(field), ...(UNSCORED[field] ?? [])].sort(), [...EVENT_CANDIDATES[field]].sort(), field);
  }
  // 엔진의 모든 분야(자녀 빼고)가 지시문 분야로 읽힌다
  for (const d of Object.keys(ENGINE_CANDIDATES).filter((x) => x !== '자녀')) assert.ok(FIELD_GROUPS[DOMAIN_FIELD[d]], d);
  // 엔진 후보 가운데 갈래에 없는 것은 직업의 '퇴사 후 공백'·'부업 병행'뿐이다(현실화 조건으로만)
  const unmapped = Object.entries(ENGINE_CANDIDATES).filter(([d]) => d !== '자녀')
    .flatMap(([d, list]) => list.filter((c) => !FIELD_GROUPS[DOMAIN_FIELD[d]][c]));
  assert.deepEqual(unmapped.sort(), ['부업 병행', '퇴사 후 공백']);
  // '이번 답의 설계'의 묶어 읽는 법이 갈래 표와 같다
  const cases = { 직업: '2027년에 이직하게 될까?', '연애·결혼': '내년에 결혼하게 될까?', 재정: '내년에 돈이 들어올까?', 주거: '내년에 이사하게 될까?', 학업: '내년에 시험에 붙을까?', 건강: '내년에 건강 문제가 생길까?' };
  for (const [field, q] of Object.entries(cases)) {
    const r = routeQuestion(q, 2026);
    const note = planNote(planAnswer(q, { ...r, lifetime: r.needsLifetime }, detailLevel(q)), lengthHint('long'));
    // 그 질문이 사건 판정으로 가지 않으면('이번 질문의 사건 후보'가 없으면) 건너뛴다 — "먼저 볼 근거"에도 "- 학업: "이 있다
    if (!note.includes(`- ${field}: ${EVENT_CANDIDATES[field].join(' / ')}`)) continue;
    assert.ok(note.includes(groupLine(field)), `${field} 묶어 읽는 법`);
  }
  assert.equal(careerGroupLine(), groupLine('직업'));
});

test('연애 후보는 연애 상태를 전제하지 않고, 상태를 모르면 두 경우로 쓰게 한다(블라인드)', () => {
  assert.doesNotMatch(EVENT_CANDIDATES['연애·결혼'].join(), /관계 유지|새 관계 시작/);
  assert.match(MODULES.love, /\*\*연애 상태를 가정하지 마세요\*\*\(공통 지시 블라인드\)/);
  assert.match(MODULES.love, /"지금 만나는 사람이 있다면 ~, 없다면 ~"처럼 두 경우로 한 줄씩/);
});

/* ── ⑥ 엔진 — 4하우스(천저) 축에 걸린 트랜싯이 '정착' 결을 낸다 ─────────── */

test('중천에 합쳐진 4하우스 각도 정착 결을 낸다 — h.house 가 아니라 axisHouses 로 본다(2026-11-27 버그)', async () => {
  const { buildGrid } = await import('../../public/unse/src/hires/grid.js');
  const { scoreMonth, inferEvents } = await import('../../public/unse/src/hires/events.js');
  const form = { name: '가', gender: 'female', year: 1992, month: 1, day: 30, hour: 16, minute: 28, birthPlace: '여주', homePlace: '대전' };
  const r = readFortune(form, { now: new Date('2026-06-01T00:00:00Z') });
  const g = buildGrid(r.input, r.chart, { fromYear: 2026, years: 3, domain: '주거', forecast: null });
  // 4하우스 시작점(=천저)에 걸린 각은 같은 행성·같은 오브의 중천 각에 합쳐진다 — 하우스는 axisHouses 에만 남는다
  const m = g.months.find((x) => x.western.transits.hits.some((h) => h.house == null && h.axisHouses.includes(4)));
  assert.ok(m, '중천 각에 합쳐진 4하우스 각이 있는 달');
  assert.ok((scoreMonth(m, '주거').bySystem.점성술.tend.정착 ?? 0) >= 1, '그 달 서양 점성술이 정착 결을 낸다');
  // 무작위 명반에서도 정착이 나온다(고치기 전: 주거 강한 구간 합 평균 0.4)
  let seed = 7; const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
  let sum = 0, n = 0;
  for (let i = 0; i < 20; i++) {
    const f = { name: 'x', gender: 'female', year: 1960 + Math.floor(rnd() * 50), month: 1 + Math.floor(rnd() * 12), day: 1 + Math.floor(rnd() * 28),
      hour: Math.floor(rnd() * 24), minute: Math.floor(rnd() * 60), birthPlace: '서울', homePlace: '서울' };
    const rr = readFortune(f, { now: new Date('2026-06-01T00:00:00Z') });
    const inf = inferEvents(buildGrid(rr.input, rr.chart, { fromYear: 2026, years: 3, domain: '주거', forecast: null }), '주거');
    sum += inf.windows.reduce((t, w) => t + (w.tend.정착 ?? 0), 0); n++;
  }
  assert.ok(sum / n >= 5, `주거 정착 평균 ${sum / n}`);
});

/* ── ⑤ 신년 월별 표의 절기월 경계 ─────────────────── */

test('신년 월별 표는 그해 소한부터 대설까지 열두 절기월이다 — 1/1~1/4 는 전해 子월, 대설 달은 이듬해 1월 초까지', () => {
  const m = yearlyTiming(fortune, 2027).saju.months;
  assert.equal(m.length, 12);
  assert.equal(m[0].term, '소한');
  assert.match(m[0].from, /^2027-01-0[4-6] /);
  assert.equal(m[0].pillar.slice(1), '丑');
  // 소한 달은 아직 입춘 전이라 전해 세운(丙午)에 속한다
  assert.equal(m[0].seun, '丙午');
  assert.equal(m[11].term, '대설');
  assert.match(m[11].from, /^2027-12-0[6-8] /);
  assert.equal(m[11].pillar.slice(1), '子');
});
