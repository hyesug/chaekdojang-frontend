/**
 * 첫 화면 문장(2026-11-28 사용자 요청) 회귀 — 처음 보는 사람이 첫 화면에서 결과를 이해하고 자기 이야기처럼 느끼게.
 *   ① 사전 문장(합니다체)을 화면에서 해요체로 — 확실한 꼴만 바꾸고 모르는 꼴은 그대로
 *   ② 개인 첫 카드 — 엔진이 고른 성향 문장의 결에 맞는 제목과 생활 장면, 엔진 원문·근거는 '풀이 근거 보기'에 접힌다
 *   ③ 궁합 첫 카드 — 잘 맞는 순간 하나·엇갈리는 순간 하나, 같은 축이 한 제목에서 부딪치지 않고, 같은 결은 이름을 붙이지 않는다
 *   ④ 궁합 열두 달 — 달마다 같은 조언을 되풀이하지 않는다
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { haeyo } from '../../public/unse/src/core/haeyo.js';
import { loadDicts } from '../../public/unse/src/semantic/dict.js';
import { readFortune } from '../../public/unse/src/engine.js';
import { readForecast } from '../../public/unse/src/forecast.js';
import { renderSajuReport, renderPairSajuReport, pairMoments, themesIn } from '../../public/unse/src/sajuReport.js';
import { pairDigestFor } from '../../public/unse/src/report.js';
import { buildCompatView } from '../../public/unse/src/viewmodel.js';
import { compareFortune } from '../../public/unse/src/compat.js';

await loadDicts();
const NOW = new Date('2026-11-28T03:00:00Z');
const GA = { name: '가', gender: 'female', year: 1991, month: 7, day: 12, hour: 14, minute: 20, birthPlace: '부산', homePlace: '서울' };
const NA = { name: '나', gender: 'male', year: 1988, month: 2, day: 3, hour: 6, minute: 40, birthPlace: '서울', homePlace: '서울' };
const visible = (html) => html.replace(/<details[\s\S]*?<\/details>/g, '');

test('해요체 바꾸기 — 흔한 끝은 바꾸고, 길다/생기다처럼 갈리는 꼴은 그대로', () => {
  const cases = {
    '안정된 관계를 원합니다.': '안정된 관계를 원해요.', '쪽이 맞습니다.': '쪽이 맞아요.', '사람입니다.': '사람이에요.',
    '새 일이 생깁니다.': '새 일이 생겨요.', '일이 쉽습니다.': '일이 쉬워요.', '결과가 다릅니다.': '결과가 달라요.',
    '돈이 들어옵니다.': '돈이 들어와요.', '확인하십시오.': '확인하세요.', '잘 될 겁니다.': '잘 될 거예요.',
    '마음을 움직입니다.': '마음을 움직여요.', '책임을 집니다.': '책임을 져요.', '오래 삽니다.': '오래 살아요.',
    '이야기가 깁니다.': '이야기가 깁니다.', '이미 해요체예요.': '이미 해요체예요.',
  };
  for (const [a, b] of Object.entries(cases)) assert.equal(haeyo(a), b, a);
});

test('결 읽기 — 실속·자기 몫을 챙기는 말은 남을 챙기는 결이 아니다', () => {
  assert.ok(!themesIn('실속을 챙기고 손해 보는 일을 싫어합니다.').includes('care'));
  assert.ok(themesIn('주변 사람을 잘 챙기고 배려합니다.').includes('care'));
});

test('개인 첫 카드 — 결에 맞는 제목·장면, 엔진 원문과 한자 근거는 접힌 칸에', () => {
  const html = renderSajuReport(readFortune(GA, { now: NOW }), readForecast(GA, NOW));
  const first = html.split('<section class="sz-card">')[1];
  const shown = visible(first);
  assert.match(shown, /<h3 class="sz-a">[^<]+편이에요<\/h3>/, '제목이 결의 장면 문장이 아니다');
  assert.doesNotMatch(shown, /[一-鿿]/, '한자가 접히지 않았다');
  assert.doesNotMatch(shown, /습니다|합니다|입니다/, '합니다체가 남았다');
  assert.match(first, /<details class="sz-more"><summary>풀이 근거 보기<\/summary><div class="sz-src"><b>엔진이 고른 풀이<\/b>/);
});

test('서로 다른 결의 두 사람은 첫 카드 제목이 다르다', () => {
  const title = (f) => renderSajuReport(readFortune(f, { now: NOW }), readForecast(f, NOW)).match(/<h3 class="sz-a">([^<]+)<\/h3>/)[1];
  assert.notEqual(title(GA), title(NA));
});

test('궁합 첫 카드 — 잘 맞는 순간·엇갈리는 순간, 같은 축이 부딪치지 않고 빈칸이 없다', () => {
  let seed = 77;
  const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
  const mk = (gender, year) => ({ name: gender === 'female' ? '여' : '남', gender, year, month: 1 + Math.floor(rnd() * 12), day: 1 + Math.floor(rnd() * 28),
    hour: Math.floor(rnd() * 24), minute: Math.floor(rnd() * 60), birthPlace: '서울', homePlace: '서울' });
  for (let i = 0; i < 40; i++) {
    const ya = 1975 + Math.floor(rnd() * 25);
    const A = mk('female', ya), B = mk('male', ya + 2);
    const c = compareFortune(A, B);
    const pd = pairDigestFor(A, B, c, buildCompatView(A, B, c), { a: readFortune(A, { now: NOW }), b: readFortune(B, { now: NOW }) });
    const m = pairMoments(pd);
    for (const t of [...m.good, ...m.bad]) assert.ok(t && !/undefined/.test(t), JSON.stringify(m));
    // "둘 다 유연" + "한 사람은 고집"처럼 같은 축이 한 제목에 오지 않는다
    assert.ok(!(/둘 다 금방 다른 길/.test(m.good[0]) && /누가 맞출지/.test(m.bad[0])), JSON.stringify(m));
  }
  const pd = pairDigestFor(GA, NA, compareFortune(GA, NA), buildCompatView(GA, NA, compareFortune(GA, NA)), { a: readFortune(GA, { now: NOW }), b: readFortune(NA, { now: NOW }) });
  const html = renderPairSajuReport(pd, { type: '설렘이 오래가는 연애형 궁합', today: { y: 2026, m: 11, d: 28 } });
  const first = visible(html.split('<section class="sz-card">')[1]);
  assert.match(first, /<p class="sz-tag">설렘이 오래가는 연애형 궁합<\/p>/, '궁합 이름은 보조 라벨');
  assert.match(first, /<b>잘 맞는 순간<\/b>/);
  assert.match(first, /<b>엇갈리기 쉬운 순간<\/b>/);
});

test('궁합 열두 달 — 같은 조언을 달마다 되풀이하지 않는다', () => {
  const c = compareFortune(GA, NA);
  const pd = pairDigestFor(GA, NA, c, buildCompatView(GA, NA, c), { a: readFortune(GA, { now: NOW }), b: readFortune(NA, { now: NOW }) });
  const html = renderPairSajuReport(pd, { type: '', today: { y: 2026, m: 11, d: 28 } });
  const months = html.split('<section class="sz-card">').find((x) => x.includes('둘이 함께 움직일 달'));
  assert.ok(months, '함께 움직일 달 카드가 없다');
  assert.doesNotMatch(months, /중요한 대화·여행·결정을 이달에 잡아 보세요/);
  assert.doesNotMatch(months, /큰 결정은 미루고/);
  const items = [...months.matchAll(/<li>[\s\S]*?<p>([^<]+)<\/p><\/li>/g)].map((m) => m[1]);
  assert.equal(new Set(items).size, items.length, '같은 설명이 두 번 나왔다');
});
