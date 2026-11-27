/**
 * 일반 질문 문맥의 겹침 정리(2026-11-27) 회귀.
 *
 *   ① 번호표 ↔ 원자료 — 값이 원자료에 그대로 있는 번호는 일반·심층 답에서 값을 떼고, 단순 답은 예전 꼴 그대로 둔다
 *   ② 프로파일 — 직업·재물이 같은 직업 프로파일을 두 번 싣지 않는다
 *   ③ 분야 구획 — 분야마다 똑같은 설명 문장(육임 삼전·주역 괘 풀이·고전 섹트·빈 하우스)은 한 번만
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { readFortune } from '../../public/unse/src/engine.js';
import { readForecast } from '../../public/unse/src/forecast.js';
import { focusFor } from '../../public/unse/src/ai.js';
import { domainSections } from '../../public/unse/src/aiContext.js';
import { routeQuestion } from '../../public/unse/src/hires/router.js';
import { buildHiRes } from '../../public/unse/src/hires/context.js';
import { timeLedger, formatLedger, settleLedger, chipLabel } from '../../public/unse/src/evidence.js';
import { evidenceIdsIn } from '../../public/unse/src/answerCheck.js';
import { slimFocus } from '../../app/fortune-ai/conversation.ts';

const NOW = new Date('2026-11-27T03:00:00Z');
const FORM = { name: '가', gender: 'female', year: 1992, month: 1, day: 30, hour: 16, minute: 0, birthPlace: '서울', homePlace: '서울' };
const fortune = readFortune(FORM, { now: NOW });
const forecast = readForecast(FORM, NOW);
const calc = { fortune, forecast, form: FORM };
const THREE = '배우자운과 직업운, 재물운을 자세히 봐줘';
const hiresOf = (q) => buildHiRes(fortune, forecast, routeQuestion(q, 2026));

/* ── ① 번호표 ↔ 원자료 ───────────────────────────── */

test('원자료에 같은 값이 있는 번호는 값 표시(=)가 붙고, 원자료가 없으면 예전 꼴(:) 그대로다', () => {
  const h = hiresOf(THREE);
  const tm = timeLedger(h.json);
  const marked = formatLedger(tm, undefined, h.text);
  // 대운·세운·대한·유년·궁·다샤·솔라 아크·시기 창·단언 등급은 원자료에 그대로 있다
  for (const re of [/지금 10년 운\(대운\) = /, /2027 그해 운\(세운\) = /, /대한 \d{4}~\d{4} = /, /2027 유년 = /,
    /\[직업\] 원국 관록궁 = /, /다샤\(지금 구간\) = /, /시기 창 ⟨[^⟩]+⟩ = /, /\[직업\] 단언 등급 = /]) assert.match(marked, re);
  // 교차 신호의 지지 체계는 원자료에 없어 값을 그대로 싣는다
  assert.match(marked, /교차 신호: /);
  // 원자료를 주지 않으면(궁합 번호표 등) 예전과 한 글자도 다르지 않다
  assert.doesNotMatch(formatLedger(tm), / = |⟨/);
});

test('단순 답은 번호표가 예전 꼴로 되돌아가고, 일반·심층 답은 값만 빠진다', () => {
  const h = hiresOf(THREE);
  const tm = timeLedger(h.json);
  const marked = formatLedger(tm, undefined, h.text);
  // 단순 답 — 서버가 원자료 구획을 빼므로 값이 남아야 한다. 정리 전 번호표와 똑같다
  assert.equal(settleLedger(marked, true), formatLedger(tm));
  // 일반·심층 — 번호와 항목 이름, 한계 문구는 남고 값은 빠진다
  const settled = settleLedger(marked, false);
  assert.ok(settled.length < formatLedger(tm).length - 600, `${settled.length} vs ${formatLedger(tm).length}`);
  assert.deepEqual(evidenceIdsIn(settled), evidenceIdsIn(formatLedger(tm)));
  assert.doesNotMatch(settled, / = |⟨|⟩/);
  assert.match(settled, /^\[TM\d+\] 자미두수 · \[직업\] 원국 관록궁$/m);
  assert.match(settled, /2026 솔라 아크 목성→상승점 사각 ※연 1° 진행/);
  assert.equal(settled.match(/연 1° 진행/g)?.length ?? 0, 1);
  // 이름표(화면 근거 칩)는 늘 엔진 값 전체다
  const palace = tm.find((e) => e.field === '[직업] 원국 관록궁');
  assert.match(chipLabel(palace), /원국 관록궁 酉 · 주성 천동/);
});

test('서버 slimFocus — 일반 답은 겹친 값을 떼도 그 값이 원자료에 남고, 단순 답은 번호표에 값이 있다', () => {
  const f = focusFor(THREE, calc);
  const normal = slimFocus(f, 'normal');
  const short = slimFocus(f, 'short');
  assert.ok(normal.length < f.length);
  assert.doesNotMatch(normal, /^\[TM\d+\] (?!\{)[^\n]* = /m);
  assert.doesNotMatch(short, /^\[TM\d+\] (?!\{)[^\n]* = /m);
  // 일반 답: 뗀 값은 원자료 줄에 그대로 있다
  for (const e of timeLedger(hiresOf(THREE).json).filter((x) => x.probe)) {
    for (const p of e.probe) assert.ok(normal.includes(p), `${e.field}: ${p}`);
  }
  // 단순 답: 자미 층 원자료는 빠지지만 번호표에 그 값이 있다
  assert.doesNotMatch(short, /### \[A\] 계산 사실 — 자미두수 층/);
  assert.match(short, /\[TM\d+\] 자미두수 · \[직업\] 원국 관록궁: 원국 관록궁 酉/);
  assert.match(short, /\[TM\d+\] 자미두수 · 생년사화: 거문화록@巳/);
});

test('신년 시기 계산 줄([TMn] {json})은 번호표 정리에 걸리지 않는다', () => {
  const line = '[TM30] {"date":"2027-08-02","eclipseType":"개기","note":"a = b"}';
  const marked = `${formatLedger([{ id: 'TM1', system: '사주', field: '지금 10년 운(대운)', value: '乙巳', limits: '', probe: ['乙巳'] }], undefined, '乙巳')}\n${line}`;
  assert.ok(settleLedger(marked, false).endsWith(line));
  assert.ok(settleLedger(marked, true).endsWith(line));
});

/* ── ② 프로파일 ─────────────────────────────────── */

test('직업과 재물을 함께 물어도 직업 프로파일은 한 번만 싣는다', () => {
  const h = hiresOf(THREE);
  assert.deepEqual(h.json.profiles.map((p) => p.kind), ['배우자', '직업']);
  assert.equal(h.text.match(/직업 프로파일 \(해석/g)?.length, 1);
  assert.equal(hiresOf('재물운 알려줘').json.profiles.map((p) => p.kind).join(), '직업');
});

/* ── ③ 분야 구획 ─────────────────────────────────── */

test('분야를 여럿 물으면 분야마다 같은 설명 문장은 처음 한 번만 싣고, 분야별 판정은 남긴다', () => {
  const s = domainSections(fortune, ['결혼', '직업', '재물']);
  const once = (re) => assert.equal(s.match(re)?.length ?? 0, 1, String(re));
  once(/삼전은 일이 시작해서/);
  once(/다만 육임의 삼전은 본래/);
  once(/그 자리의 주인이 어디에서 어떤 상태로 있는가/);
  once(/이 차트를 받쳐 주는 길성은/);
  once(/절뚝입니다\./);
  // 분야마다 다른 것 — 육임 육친, 주역에서 그 분야를 보는 효, 하우스마다의 주인 판정
  assert.match(s, /이 괘에서 관계를 보는 자리는/);
  assert.match(s, /이 괘에서 직업을 보는 자리는/);
  assert.match(s, /이 괘에서 재물을 보는 자리는/);
  assert.match(s, /- \*\*주역\*\* \(水山蹇 \(수산건\)\): 이 괘에서 직업을/);
  assert.equal(s.match(/\*\*초전에 관귀\*\*/g)?.length, 2);
  assert.match(s, /\*\*중전에 처재\*\*/);
  assert.equal(s.match(/주인이 힘을 받는 자리라 \*\*이 영역은 받쳐집니다\.\*\*/g)?.length, 3);
  // 분야 하나만 물으면 그대로다
  const one = domainSections(fortune, ['직업']);
  assert.match(one, /삼전은 일이 시작해서/);
  assert.match(one, /이 차트를 받쳐 주는 길성은/);
});
