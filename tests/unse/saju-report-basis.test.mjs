/**
 * 화면 명반 풀이(sajuReport.js)의 근거 칸이 그 카드의 문장을 실제로 낸 체계를 보이는가(2026-11-28 사용자 지적) 회귀.
 *   예전에는 근거 칸이 늘 사주 글자만 보여, 자미두수·숙요·여러 체계 종합이 낸 문장에도 사주가 근거처럼 붙었다.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { loadDicts } from '../../public/unse/src/semantic/dict.js';
import { readFortune } from '../../public/unse/src/engine.js';
import { readForecast } from '../../public/unse/src/forecast.js';
import { renderSajuReport } from '../../public/unse/src/sajuReport.js';
import { futureDigest } from '../../public/unse/src/report.js';

await loadDicts();
const FORM = { name: '표본', gender: 'female', year: 1991, month: 7, day: 12, hour: 14, minute: 20, birthPlace: '부산', homePlace: '서울' };

/** 카드 질문 → 근거 칸 글 */
function basisByCard(html) {
  const out = {};
  for (const m of html.matchAll(/<p class="sz-q">[\s\S]*?<\/span>([^<]+)<\/p>[\s\S]*?<div class="sz-basis">([\s\S]*?)<\/div>/g)) {
    out[m[1].trim()] = m[2].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  }
  return out;
}

test('근거 칸 — 사전 문장을 낸 체계를 적고, 사주 계산이면 "사주"를 밝힌다', () => {
  const r = readFortune(FORM);
  const d = futureDigest(r);
  const b = basisByCard(renderSajuReport(r, readForecast(FORM)));

  // 직업 — 직업 이름을 낸 체계(사례로 검증된 체계)가 근거, 사주 십신이 아니라
  if (d.careerSource) {
    assert.match(b['결국 나는 어떤 일로 자리를 잡는가'], /잘 맞는 직업을 짚은 체계/);
    for (const s of d.careerSource.split('·')) assert.ok(b['결국 나는 어떤 일로 자리를 잡는가'].includes(s), s);
  }
  // 열두 달 — 체계 종합 점수로 고른 달이고, 사주 월주는 그달의 결
  assert.match(b['앞으로 열두 달, 움직일 달과 멈춰야 할 달'], /체계 종합 점수가 가장 높은 달/);
  assert.match(b['앞으로 열두 달, 움직일 달과 멈춰야 할 달'], /체계 \d+개 가운데 \d+개가 좋게 봄/);
  // 사전 문장을 쓰는 카드는 문장을 낸 체계를 적는다
  for (const q of ['내 사주는 어떤 방식으로 풀리는가', '돈은 어떻게 들어오고, 어디서 새는가', '이런 버릇은 조심하세요']) {
    assert.match(b[q], /문장을 낸 체계 · /, q);
  }
  // 사주 계산 카드는 "사주"를 밝힌다
  for (const q of ['내 사주는 어떤 방식으로 풀리는가', '지금 나는 어떤 시기를 지나고 있나', '좋은 운은 어떤 모습으로 내 앞에 나타나는가',
    '운을 내 편으로 만드는 구체적인 행동', '이런 버릇은 조심하세요']) {
    if (b[q]) assert.match(b[q], /사주 /, q);
  }
  // 사건 — 사주 10년 운이거나, 그 분야 시기 체계의 이름
  const ev = b['앞으로 마주할 중요한 일'];
  if (ev) assert.match(ev, /사주 10년 운이 원국과 맞물리는 해|의 시기 계산이 높은 구간/);
});

test('사전 문장마다 낸 체계를 기억한다', () => {
  const d = futureDigest(readFortune(FORM));
  assert.ok(d.src instanceof Map && d.src.size > 0);
  for (const t of d.know.p) assert.ok(d.src.get(t)?.size, `출처 없는 문장: ${t.slice(0, 20)}`);
});
