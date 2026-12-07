import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

import { readFortune } from '../../public/unse/src/engine.js';
import { readForecast } from '../../public/unse/src/forecast.js';
import { buildView } from '../../public/unse/src/viewmodel.js';

const FORM = {
  name: '구조 테스트',
  year: 1993,
  month: 3,
  day: 17,
  hour: 15,
  minute: 42,
  birthPlace: '여주',
  homePlace: '대전',
  gender: 'female',
};
const NOW = new Date('2026-09-15T03:00:00Z');

test('나라는 사람은 등록된 15체계를 각각 한 줄로 보여준다', () => {
  const r = readFortune(FORM, { now: NOW });
  const f = readForecast(FORM, NOW);
  const v = buildView(FORM, r, f);

  assert.equal(r.results.length, 15);
  assert.equal(v.me.systemCount, 15);
  assert.equal(v.me.systems.length, 15);
  assert.ok(v.me.systems.every((x) => x.name && x.line));
  assert.deepEqual(
    v.me.systems.slice(0, 4).map((x) => x.core),
    [true, true, true, true],
  );
});

test('상세 성향은 여러 체계에서 실제로 반복된 것만 남긴다', () => {
  const r = readFortune(FORM, { now: NOW });
  const f = readForecast(FORM, NOW);
  const v = buildView(FORM, r, f);

  assert.ok(v.me.lenses.length > 0);
  for (const x of v.me.lenses) {
    assert.ok(x.total >= 2, '단일 체계 신호가 상세 공통 리딩에 들어옴');
    assert.ok(
      x.coreCount >= 1 || x.total >= 3,
      '보조체계 둘만 겹친 신호가 상세 공통 리딩에 들어옴',
    );
  }
});

test('리포트 첫머리는 명반마다 다른 핵심 구조를 세 가지 이하로 고른다', () => {
  const other = {
    ...FORM,
    name: '다른 구조',
    year: 1985,
    month: 11,
    day: 3,
    hour: 3,
    minute: 40,
    birthPlace: '부산',
    homePlace: '부산',
    gender: 'male',
  };
  const view = (form) => {
    const r = readFortune(form, { now: NOW });
    return buildView(form, r, readForecast(form, NOW));
  };
  const a = view(FORM).signature;
  const b = view(other).signature;

  for (const signatures of [a, b]) {
    assert.ok(signatures.length >= 2 && signatures.length <= 3, '핵심 구조는 두세 개만 보여준다');
    assert.ok(signatures.every((x) => x.title && x.conclusion && x.condition));
    assert.equal(new Set(signatures.map((x) => x.title)).size, signatures.length, '같은 근거를 반복하지 않는다');
  }
  assert.notDeepEqual(
    a.map((x) => x.title),
    b.map((x) => x.title),
    '명반이 달라졌는데 첫 리딩의 핵심 구조가 같다',
  );
});

test('개인 화면은 명반 · 오늘 · AI 질문 · 프로필 저장 · 통합 문서를 둔다', async () => {
  const ui = await readFile(
    new URL('../../public/unse/src/ui.js', import.meta.url),
    'utf8',
  );

  assert.match(ui, /\$\{chartPanel\(r\)\}/);
  const tabs = [...ui.matchAll(/<button type="button"[^>]*data-tab="([^"]+)"/g)].map((m) => m[1]);
  // 이달·올해 운세 탭은 뺐다(사용자 요청 2026-12-07) — 오늘의 운세만
  assert.deepEqual(tabs, []);
  assert.match(ui, /오늘의 운세/);
  assert.doesNotMatch(ui, /이달의 운세|data-tab="month"|data-tab="year"/);
  assert.match(ui, /id="profileCard"/);
  // 개인·궁합 모두 명반 풀이(질문 카드)가 해석을, AI는 후속 질문을 맡는다.
  assert.match(ui, /renderJichimPairReading\(people\.a, people\.b,/);
  assert.match(ui, /renderJichimReading\(r, form\.name/);
  assert.match(ui, /renderBookCard\(r, f\)/);
  assert.match(ui, /aiSection\('solo', v\)/);
  assert.match(ui, /initAI\(form, r, f\)/);

  // 걷어낸 것들 — 무거운 보조 패널은 첫 화면에 다시 두지 않는다.
  for (const gone of ['나라는 사람', 'hiresPanel', 'shareBar', 'sensitivityPanel',
  ]) {
    assert.equal(ui.includes(gone), false, gone + ' 이(가) 남아 있다');
  }
});

test('두 패널은 화면에서 내렸고, 붙이더라도 첫 화면을 무겁게 하지 않는다', async () => {
  const ui = await readFile(
    new URL('../../public/unse/src/ui.js', import.meta.url), 'utf8');

  // 탭 없이 오늘의 운세만(이달·올해는 2026-12-07 사용자 요청으로 뺐다 — 달·해 흐름은 명반 풀이 리포트)
  const tabs = [...ui.matchAll(/<button type="button"[^>]*data-tab="([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(tabs, []);

  // '칸으로 펼쳐 보기'와 '앞일 묻기'는 화면에서 내렸다.
  // 모듈은 남아 있으므로 여기서 고정하는 것은 **화면에 없다**는 사실이다.
  assert.equal(/id="scenPanel"|id="cmpPanel"/.test(ui), false, '두 패널은 화면에 걸지 않는다');

  // 되살릴 때를 위한 못 — 정적 import 로 붙이면 첫 화면이 통째로 무거워진다
  assert.equal(/^import .*(scenarioPanel|composePanel)/m.test(ui), false,
    '패널을 정적으로 import 하면 안 된다 — 되살릴 때도 동적 import 로 붙인다');

  // 패널 자체는 그대로 살아 있고, 모델을 부르지 않는다
  const panel = await readFile(
    new URL('../../public/unse/src/scenarioPanel.js', import.meta.url), 'utf8');
  assert.match(panel, /import\('\.\/semantic\/scenario\/index\.js'\)/);
  assert.equal(/fetch\(|fortune-ai/.test(panel), false, '패널이 바깥을 부르면 안 된다');
  assert.match(panel, /모델이 쓴 글이 아니라/);

  const compose = await readFile(
    new URL('../../public/unse/src/composePanel.js', import.meta.url), 'utf8');
  assert.match(compose, /import\('\.\/semantic\/compose\/slots\.js'\)/);
  assert.equal(/fetch\(|fortune-ai/.test(compose), false, '패널이 바깥을 부르면 안 된다');
});
