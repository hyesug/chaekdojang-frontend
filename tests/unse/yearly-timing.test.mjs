/**
 * 신년운세 리딩 프롬프트 v2(2026-11-27) 회귀.
 *
 *   B — 백엔드가 넘길 그해 계산값: 일·월식, 느린 행성·노드의 정확한 각 날짜, 역행일, 월운 관계 태그(완성/부분),
 *       유년 사화 겹침, 다샤 AD·PD 날짜, 구성 연반 본명성 자리, 수비 개인년 (hires/yearly.js · core/eclipse.js)
 *   A — 신년운세 답의 모양·요청 항목 (prompt.ts planAnswer · planNote)
 *   C — 출력 후처리 검증: 블라인드·근거 태그 노출·항목 누락·구체성·금지 표현·건강 (answerCheck.js auditReading)
 *
 * 기준 명반은 v2 검토에 쓴 2027 리딩과 같은 신호(8/2 일식이 출생 태양·토성 정반대, 10월 丑戌未 삼형 완성,
 * 11월 巳亥충, 유년 거문화기가 생년 거문화록과 겹침, 본명성 중궁, 개인년 6)가 나오는 명반이다.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { eclipsesInYear } from '../../public/unse/src/core/eclipse.js';
import { readFortune } from '../../public/unse/src/engine.js';
import { readForecast } from '../../public/unse/src/forecast.js';
import { yearlyTiming, yearlyRecords, formatYearly, ASPECT_CAP } from '../../public/unse/src/hires/yearly.js';
import { yearlyOf, requestItemsOf, YEARLY_ITEMS } from '../../public/unse/src/hires/router.js';
import { focusFor, yearlyTargetOf } from '../../public/unse/src/ai.js';
import { auditReading, retryNote, checkAnswer, issueSummary } from '../../public/unse/src/answerCheck.js';
import { renderAnswer } from '../../public/unse/src/answerView.js';
import { planAnswer, planNote, YEARLY_ITEMS as PROMPT_ITEMS, requestItemsIn, yearlyLength } from '../../app/fortune-ai/prompt.ts';

const NOW = new Date('2026-11-27T03:00:00Z');
const FORM = { name: '가', gender: 'female', year: 1992, month: 1, day: 30, hour: 16, minute: 0, birthPlace: '서울', homePlace: '서울' };
const fortune = readFortune(FORM, { now: NOW });
const forecast = readForecast(FORM, NOW);
const Y = yearlyTiming(fortune, 2027);

/* ── B. 일·월식 ─────────────────────────────────────────────── */

test('일·월식은 NASA 목록과 날짜(한국 시각)·종류·황경이 맞는다 — 2026~2028', () => {
  // NASA Five Millennium Canon 의 날짜(UT)를 한국 시각으로 옮긴 값. 황경은 점성술 식 목록의 값(±0.1°)
  const want = {
    2026: [['2026-02-17', 'solar', '금환', 328.83], ['2026-03-03', 'lunar', '개기', 162.9], ['2026-08-13', 'solar', '개기', 140.03], ['2026-08-28', 'lunar', '부분', 334.9]],
    2027: [['2027-02-07', 'solar', '금환', 317.63], ['2027-02-21', 'lunar', '반영', 152.1], ['2027-07-19', 'lunar', '반영', 295.82], ['2027-08-02', 'solar', '개기', 129.92], ['2027-08-17', 'lunar', '반영', 324.22]],
    2028: [['2028-01-12', 'lunar', '부분', 111.47], ['2028-01-27', 'solar', '금환', 306.17], ['2028-07-07', 'lunar', '부분', 285.19], ['2028-07-22', 'solar', '개기', 119.85]],
  };
  const p2 = (n) => String(n).padStart(2, '0');
  for (const [year, list] of Object.entries(want)) {
    const got = eclipsesInYear(Number(year));
    assert.equal(got.length, list.length, `${year} 식 개수`);
    got.forEach((e, i) => {
      const [date, kind, type, lon] = list[i];
      assert.equal(`${e.date.y}-${p2(e.date.m)}-${p2(e.date.d)}`, date);
      assert.equal(e.kind, kind, date);
      assert.equal(e.type, type, date);
      assert.ok(Math.abs(e.lon - lon) < 0.1, `${date} 황경 ${e.lon} vs ${lon}`);
    });
  }
  // 2027-07-18(UT) 반영월식은 식분 0.001 남짓의 경계값 — 빠뜨리지 않되 경계값이라고 표시한다
  assert.equal(eclipsesInYear(2027)[2].marginal, true);
});

test('2020~2030년에 없는 식을 만들지 않는다(해마다 4~7개, 종류는 넷 가운데 하나)', () => {
  for (let y = 2020; y <= 2030; y++) {
    const l = eclipsesInYear(y);
    assert.ok(l.length >= 4 && l.length <= 7, `${y}: ${l.length}`);
    for (const e of l) assert.ok(['개기', '금환', '혼성', '부분', '반영'].includes(e.type));
  }
});

/* ── B. 기준 명반의 2027년 신호 ──────────────────────────────── */

test('8/2 개기일식이 출생 태양·토성을 정면으로 친다(±3° 안 대각, 개인 행성 표시)', () => {
  const e = Y.eclipses.find((x) => x.date === '2027-08-02');
  assert.equal(e.kind, '일식');
  assert.equal(e.eclipseType, '개기');
  assert.match(e.point, /^사자자리 9\.9\d°$/);
  const sun = e.hits.find((h) => h.natal === '태양');
  const sat = e.hits.find((h) => h.natal === '토성');
  assert.equal(sun.aspect, '대각'); assert.ok(sun.orb < 0.5, `${sun.orb}`);
  assert.equal(sat.aspect, '대각'); assert.ok(sat.orb < 1, `${sat.orb}`);
  assert.equal(e.personalHit, true);
  assert.ok(Number.isInteger(e.house_placidus));
});

test('느린 행성의 정확한 각 날짜 — 오브 1° 안 구간과 정확한 날(역행으로 여러 번이면 모두)', () => {
  const nep = Y.aspects.find((a) => a.mover === '해왕성' && a.natal === '금성' && a.aspect === '사각');
  assert.ok(nep, '해왕성–출생 금성 사각');
  assert.match(nep.exact[0], /^2027-05-2\d$/);
  assert.equal(nep.exact.length, 2, '순행·역행으로 두 번 맞는다');
  for (const a of Y.aspects) {
    assert.ok(a.exact.length || a.minOrb <= 1, '구간 안에서 1° 이내');
    assert.ok(a.start === '전년부터' || a.start.startsWith('2027-'));
    assert.ok(a.end === '이듬해까지' || a.end.startsWith('2027-'));
  }
  // 노드는 합·대각만 본다
  assert.ok(Y.aspects.filter((a) => a.mover === '라후').every((a) => ['합', '대각'].includes(a.aspect)));
  assert.ok(Y.aspects.length <= ASPECT_CAP);
});

test('수성·금성·화성 역행 시작·순행 복귀 날짜', () => {
  const merc = Y.stations.filter((s) => s.planet === '수성');
  assert.equal(merc.filter((s) => s.kind === '역행 시작').length, 3, '2027년 수성 역행은 세 번');
  assert.equal(merc.filter((s) => s.kind === '순행 복귀').length, 3);
  for (const s of Y.stations) assert.match(s.date, /^2027-\d\d-\d\d$/);
});

test('사주 — 월운 관계 태그는 완성/부분을 가르고, 부분이면 빠진 글자가 오는 달을 적는다', () => {
  const m = Object.fromEntries(Y.saju.months.map((x) => [x.term, x]));
  assert.equal(Y.saju.months.length, 12, '양력 그해를 덮는 절기월 열둘(1월 소한 ~ 12월 대설)');
  assert.equal(Y.saju.months[0].term, '소한');
  assert.equal(Y.saju.months[11].term, '대설');
  // 10월(한로·庚戌) — 년지 未 + 월지 丑 + 월운 戌 로 丑戌未 삼형이 완성된다
  const oct = m.한로.triads.find((t) => t.members === '丑戌未');
  assert.equal(oct.kind, '삼형');
  assert.equal(oct.state, '완성');
  // 7월(소서·丁未)은 두 글자 — 빠진 戌이 오는 10/8 을 적는다
  const jul = m.소서.triads.find((t) => t.members === '丑戌未');
  assert.equal(jul.state, '부분');
  assert.equal(jul.missing, '戌');
  assert.deepEqual(jul.arrives, ['2027-10-08']);
  // 11월(입동·辛亥) — 일지(배우자궁) 巳 와 정면으로 부딪친다
  assert.ok(m.입동.rel.some((r) => r.with === '일지(배우자궁) 巳' && r.kind === '충'));
  // 두 글자 삼형 관계는 "삼형 두 글자"로 적어 완성과 섞지 않는다
  assert.ok(Y.saju.months.flatMap((x) => x.rel).every((r) => r.kind !== '삼형'));
  // 1월(소한)은 아직 앞 사주 해 — 그달의 세운을 따로 적는다
  assert.equal(Y.saju.months[0].seun, '丙午');
});

test('삼형·삼합 "완성"은 세 글자가 다 있을 때만 — 원국만으로 선 묶음은 시기 신호가 아니다', () => {
  for (const x of [Y.saju.year, ...Y.saju.months]) {
    for (const t of x.triads) {
      if (t.state === '완성') assert.equal(t.by.length, 3, `${t.members} ${t.kind}`);
      else { assert.equal(t.have.length >= 2, true); assert.ok(t.missing); }
    }
  }
});

test('자미두수 — 유년 사화가 놓인 궁의 원국·대한 이름과 생년·대한 사화 겹침', () => {
  const gi = Y.ziwei.annualSihwa.find((s) => s.kind === '화기');
  assert.equal(gi.star, '거문');
  assert.equal(gi.유년궁, '부처궁');
  assert.ok(gi.원국궁 && gi.대한궁);
  assert.ok(gi.overlap.includes('생년 거문화록'), '같은 궁에 생년 화록과 유년 화기가 겹친다');
  assert.ok(Y.ziwei.overlaps.some((o) => o.sihwa.includes('생년 거문화록') && o.sihwa.includes('유년 거문화기')));
  assert.equal(Y.ziwei.palaces.length, 12);
  assert.deepEqual(Y.ziwei.samBang.map((x) => x.role), ['유년 명궁', '삼합', '삼합', '대궁']);
});

test('베딕 — AD·PD 시작·끝, 주인인 하우스·앉은 하우스, 목성·토성·라후 진입일', () => {
  const ad = Y.vedic.changes.filter((c) => c.level === 'AD');
  assert.ok(ad.length >= 1);
  for (const c of Y.vedic.changes) {
    assert.match(c.from, /^2027-/);
    assert.ok(c.to > c.from);
    assert.ok(Array.isArray(c.owns) && Number.isInteger(c.placed));
  }
  assert.ok(Y.vedic.ingress.some((g) => g.planet === '토성' && g.kind === '진입'));
});

test('프로펙션은 홀사인 · 구성 본명성 중궁 · 수비 개인년 6', () => {
  assert.equal(Y.profection.from.house_whole, 12);
  assert.equal(Y.profection.from.lord, '수성');
  assert.ok(Number.isInteger(Y.profection.from.lord_house_whole) && Number.isInteger(Y.profection.from.lord_house_placidus));
  assert.ok(Y.profection.before, '생일 전은 앞 나이의 하우스');
  assert.equal(Y.gujeong.position, '중앙');
  assert.equal(Y.gujeong.centerPalace, true);
  assert.equal(Y.numerology.personalYear, 6);
  assert.equal(Y.numerology.months.length, 12);
});

test('출생 시각이 없으면 하우스·자미·프로펙션·솔라리턴을 지어내지 않고 미계산으로 적는다', () => {
  const r = readFortune({ ...FORM, hour: null, minute: null }, { now: NOW });
  const y = yearlyTiming(r, 2027);
  assert.equal(y.ziwei, null);
  assert.equal(y.profection, null);
  assert.equal(y.solarReturn, null);
  assert.ok(y.eclipses.every((e) => e.house_placidus == null));
  assert.ok(y.aspects.every((a) => !['상승점', '중천'].includes(a.natal)));
  assert.match(formatYearly(y, yearlyRecords(y).map((x, i) => ({ id: `TM${i + 1}`, ...x }))), /- 미계산: 출생 시각이 없어/);
});

test('문맥 글 — 종류별 머리줄 아래 줄마다 [TM번호] + JSON 한 줄, 빈 값·겹치는 값은 싣지 않는다', () => {
  const recs = yearlyRecords(Y).map((x, i) => ({ id: `TM${30 + i}`, ...x }));
  const text = formatYearly(Y, recs);
  assert.match(text, /^## 신년 시기 계산 — 2027년 \(구조화 데이터\)/);
  const lines = text.split('\n').filter((l) => /^\[TM\d+\] /.test(l));
  assert.equal(lines.length, recs.length);
  for (const l of lines) {
    const j = JSON.parse(l.replace(/^\[TM\d+\] /, ''));
    // system·type 은 머리줄에 한 번 — 줄마다 되풀이하지 않는다
    assert.ok(!('system' in j) && !('type' in j), l.slice(0, 80));
    assert.ok(!/null|false|\[\]/.test(l.replace(/"[^"]*"/g, '""')), `빈 값: ${l.slice(0, 80)}`);
  }
  // 머리줄은 종류마다 한 번
  const heads = text.split('\n').filter((l) => l.startsWith('### ')).map((l) => l.split(' — ')[0]);
  assert.equal(heads.length, new Set(heads).size);
  assert.ok(heads.includes('### eclipse') && heads.includes('### saju_month') && heads.includes('### dasha_lords'));
  assert.match(text, /### eclipse — [^\n]*\n(\[TM\d+\] [^\n]*\n)*\[TM\d+\] \{"date":"2027-08-02"/);
  assert.match(text, /house_placidus = 출생 차트 플라시두스 하우스, house_whole = 홀사인 하우스/);
  // 월운 관계는 한 마디로, 다샤 행성의 하우스는 dasha_lords 에 한 번만
  assert.match(text, /"rel":\["[^"]+ (충|육합|반합|가합|해|파|천간합|천간충|삼형 두 글자|상형|자형)"/);
  const lordLines = lines.filter((l) => /"lords":/.test(l));
  assert.equal(lordLines.length, 1);
  assert.ok(lines.filter((l) => /"level":"PD"/.test(l)).every((l) => !/"owns"|"placed"/.test(l)));
  // 유년 사화가 낀 겹침은 annual_sihwa 의 overlap 에 있다 — 겹침 줄에는 생년×대한만
  const ov = (text.split('\n### ').find((s) => s.startsWith('sihwa_overlap')) ?? '').split('\n').filter((l) => l.startsWith('['));
  assert.ok(ov.every((l) => !/"유년 /.test(l)), ov.join('\n'));
  // 그해가 띠해면 세운 줄에 적는다(고해상도 사주 구획을 빼도 잃지 않게)
  assert.match(text, /"returns":"본명년\(띠해\)"/);
});

/* ── 질문 파이프라인 ──────────────────────────────────────────── */

test('신년운세를 청하는 말만 잡고, 해를 말하지 않으면 11·12월엔 이듬해다', () => {
  assert.equal(yearlyOf('신년운세 봐줘', 2026, 11), 2027);
  assert.equal(yearlyOf('신년운세 봐줘', 2026, 5), 2026);
  assert.equal(yearlyOf('2028년 신년운세', 2026, 11), 2028);
  assert.equal(yearlyOf('내년 운세 전체', 2026, 3), 2027);
  assert.equal(yearlyOf('올해 운세 총정리', 2026, 11), 2026);
  // 짧은 시기 질문은 지금처럼 시기 모양으로 둔다
  for (const q of ['2027년 운세는 어때?', '올해 운세', '내년에 무슨 일이 생길까?', '이직 시기']) assert.equal(yearlyOf(q, 2026, 11), null, q);
  assert.equal(yearlyTargetOf('신년운세', fortune.input), 2027);
  assert.deepEqual(requestItemsOf('2027년 신년운세. 요청 항목: 총운, 직업, 애정·결혼 및 건강.'), ['총운', '직업', '애정·결혼', '건강']);
  assert.equal(requestItemsOf('신년운세'), null);
  assert.deepEqual(YEARLY_ITEMS, PROMPT_ITEMS, '화면과 서버의 기본 항목이 같다');
  assert.deepEqual(requestItemsIn('요청 항목: 총운, 재물'), ['총운', '재물']);
});

test('신년운세 문맥 — 그해 계산을 맨 앞에, 번호는 이어서, 상한(4.8만 자) 안', () => {
  const q = `2027년 신년운세를 봐 주세요. 요청 항목: ${YEARLY_ITEMS.join(', ')}`;
  const f = focusFor(q, { fortune, forecast, form: FORM });
  assert.match(f, /^## 근거 번호 — 이 질문의 시기·층 값/);
  assert.match(f, /## 신년 시기 계산 — 2027년/);
  assert.match(f, /## 고해상도 계산 \(기간 2027-2027\)/);
  // 달 단위 원자료를 두 번 싣지 않는다 — 월운은 신년 시기 계산이 날짜로 싣는다
  assert.doesNotMatch(f, /월운 \(절기 기준, 시작일~\):/);
  // 분야별 평생 풀이는 싣지 않는다
  assert.doesNotMatch(f, /^## 직업 — 체계마다 무엇이라 하는가/m);
  const ids = [...f.matchAll(/\[TM(\d+)\]/g)].map((m) => Number(m[1]));
  const uniq = [...new Set(ids)].sort((a, b) => a - b);
  assert.deepEqual(uniq, uniq.map((_, i) => i + 1), 'TM 번호가 1부터 빈칸 없이 이어진다');
  // 겹치는 값은 신년 시기 계산 한 곳에만 — 번호표·고해상도 원자료에서 뺐다(비용)
  assert.doesNotMatch(f, /\[TM\d+\] 사주 · 2027 그해 운\(세운\)/);
  assert.doesNotMatch(f, /\[TM\d+\] 자미두수 · 생년사화|\[TM\d+\] 자미두수 · 2027 유년:|\[TM\d+\] 베딕 · 다샤\(지금 구간\)|\[TM\d+\] 점성술 · 2027 솔라 아크/);
  assert.match(f, /\[TM1\] 사주 · 지금 10년 운\(대운\)/, '대운은 번호표에 남는다');
  for (const re of [/### \[A\] 계산 사실 — 사주 다층/, /### \[A\] 계산 사실 — 서양 점성술/, /### \[A\] 계산 사실 — 연도를 좁히는 기법/,
    /^생년사화 /m, /^유년 2027 명궁/m, /이 기간 다샤 전환:/, /^솔라리턴 2027/m]) assert.doesNotMatch(f, re);
  assert.doesNotMatch(f, /시기는 해 단위로 답할 것/, '신년운세에 "달 단위 값을 싣지 않았다"는 안내가 붙으면 안 된다');
  assert.match(f, /그해의 달 단위 값\(월운·정확한 각 날짜·역행·식·다샤 전환\)은 앞의 「신년 시기 계산」에 날짜로 있다/);
  assert.match(f, /^D1 라그나 /m, '바르가·분야 배치는 남는다');
  assert.ok(f.length < 34_000, `${f.length}자`);
});

test('자미두수 분야 궁 — 여러 분야에 드는 궁은 한 번만 펴고, 안내 줄도 한 번만(모든 질문)', () => {
  const q = '배우자운과 직업운, 재물운을 자세히 봐줘';
  const f = focusFor(q, { fortune, forecast, form: FORM });
  const zw = f.slice(f.indexOf('### [A] 계산 사실 — 자미두수 층'), f.indexOf('### [A] 계산 사실 — 서양'));
  // 같은 궁의 층별 줄(원국 ○○궁 …)이 두 번 나오지 않는다
  const rows = zw.split('\n').filter((l) => /^ {4}(원국|대한|유년) \S+궁 /.test(l));
  assert.equal(rows.length, new Set(rows).size);
  assert.match(zw, /— 위 \[[^\]]+\]에 실은 줄과 같다/);
  assert.equal(zw.match(/핵심 궁 사화부터/g)?.length, 1);
  // 분야마다의 핵심 궁 요약 줄은 그대로(관록궁 화권을 빠뜨렸던 사고, 2026-10-19)
  assert.equal(zw.match(/▶ \S+ 핵심 궁\(/g)?.length, 3);
});

test('신년운세 설계 — 모양·요청 항목·길이·안전 규칙', () => {
  const q = `2027년 신년운세를 봐 주세요. 요청 항목: 총운, 직업·커리어, 재물`;
  const p = planAnswer(q, { domains: ['직업', '재물'], yearly: 2027, requestItems: ['총운', '직업·커리어', '재물'] }, 'normal', { timeKnown: true });
  assert.equal(p.shape, 'yearly');
  assert.equal(p.detail, 'long');
  assert.deepEqual(p.modules, ['yearly']);
  assert.equal(p.asksMonth, true);
  assert.deepEqual(p.requestItems, ['총운', '직업·커리어', '재물']);
  const note = planNote(p, '길이: 일반');
  // 표(월별 표·사건 순위표·근거표)와 '판정하지 못한 내용'은 쓰지 않는다(2026-11-28 — 답이 2분 걸렸다)
  for (const s of ['## 월별 표', '## 사건 순위표', '## 계산 근거표', '## 판정하지 못한 내용과 이유']) assert.ok(!note.includes(s), `남음: ${s}`);
  for (const s of ['질문 유형: 신년운세', '## 의사결정 전략',
    '대상 연도 2027년', '- 직업·커리어', '## 신년운세를 쓸 때', 'eclipse → a', 'saju_year·saju_month(rel·triads) → d']) {
    assert.ok(note.includes(s), `빠짐: ${s}`);
  }
  // 분량은 요청 항목 수에 따라 — 셋이면 1,150~1,500자(2026-11-28 사용자: 1분도 길다)
  assert.ok(note.includes('본문 1,150~1,500자(요청 항목 3개)'), note.slice(-400));
  // 표를 빼고 사고 깊이를 낮춘 뒤에도 1분 걸려 더 줄였다(2026-11-28 사용자) — 여덟이면 2,400~3,000자
  assert.match(yearlyLength(8), /2,400~3,000자\(요청 항목 8개\)/);
  assert.match(yearlyLength(1), /650~900자/);
  assert.doesNotMatch(note, /2,500~3,500/);
  assert.doesNotMatch(note, /길이: 일반/);
  // 공통 지시(캐시됨)와 겹치는 것은 질문마다 다시 싣지 않는다 — 출력 형식 설명·분야별 근거 목록·건강 규칙
  assert.doesNotMatch(note, /## 먼저 볼 근거/);
  assert.doesNotMatch(note, /과로 주의 시기|교차확인 1건|체계 일치\(n\/5\)/);
  assert.ok(note.length < 1800, `${note.length}자`);
  // 화면이 분석을 못 보내도 낱말로 알아보고 기본 여덟 항목을 쓴다
  const bare = planAnswer('신년운세 봐줘', null, 'normal');
  assert.equal(bare.shape, 'yearly');
  assert.deepEqual(bare.requestItems, PROMPT_ITEMS);
  // 궁합 화면에는 신년운세 모양이 없다(두 사람의 그해 계산을 아직 만들지 않았다) — 궁합 쪽 모양을 그대로 쓴다
  assert.notEqual(planAnswer('신년운세', { pair: true }, 'normal').shape, 'yearly');
  // 이상한 값은 거른다
  const bad = planAnswer('신년운세', { yearly: '2027; drop', requestItems: ['<script>'.repeat(5), 3] }, 'normal');
  assert.equal(bad.yearly, null);
  assert.deepEqual(bad.requestItems, PROMPT_ITEMS);
});

/* ── C. 출력 후처리 검증 ──────────────────────────────────────── */

const GOOD = (() => {
  const months = Array.from({ length: 12 }, (_, i) => `| ${i + 1}월 | ${i + 1}/${i + 3} 계약 검토 | 일정 확정 | 큰 지출 보류 |`).join('\n');
  return [
    '## 한 줄 결론', '지금 직장에 남되 1월과 10월에 맡는 범위가 바뀌는 흐름이 가장 유력해요.',
    '올해 키워드: 범위 재조정 · 관계 일정 · 지출 점검',
    '- 1/18 — 역할 범위 논의', '- 5/26 — 관계 일정 조율', '- 8/2 — 관계 축 결정', '- 10/8 — 직무 범위 변경', '- 11/8 — 배우자 일정 충돌',
    '## 사건 순위표', '| 순위 | 분야 | 가장 유력한 사건 | 체계 일치(n/5) | 우세 정도 |', '|---|---|---|---|---|', '| 1 | 직업 | 직무 범위 변경 | 3/5 | 근소 우세 |',
    '## 총운', '올해는 10월에 일의 범위가 바뀌는 흐름이에요.',
    '## 분야별 판정', '### 직업·커리어', '10월 재배치가 가장 유력해요.', '### 애정·결혼', '8/2 전후로 일정 합의가 우세해요.', '### 건강', '7월은 과로 주의 시기예요.',
    '## 월별 표', '| 월 | 핵심 | 유리한 행동 | 주의할 행동 |', '|---|---|---|---|', months,
    '## 계산 근거표', '| 점성술 | 2027-08-02 개기일식 사자 9.92° | [TM5] |',
    '## 판정하지 못한 내용과 이유', '- 회사명: 계산 밖', '', '[이어서 물어보기]', '- 10월엔 뭘 준비해요?',
  ].join('\n');
})();
const ITEMS = ['직업·커리어', '애정·결혼', '건강'];

test('출력 검사 — 잘 쓴 신년운세는 통과한다', () => {
  const a = auditReading(GOOD, { requestItems: ITEMS, yearly: true });
  assert.deepEqual(a.failures, []);
  assert.equal(a.ok, true);
});

test('출력 검사 — 블라인드 위반은 지난 대화를 가리킬 때만 건다', () => {
  for (const s of ['앞서 말씀드린 기준대로 보면', '이전에 보신 대로', '말씀하신 직장 기준으로', '정하신 기준에 맞춰', '이전 대화에서']) {
    assert.ok(auditReading(`## 한 줄 결론\n${s} 정리해요.`).failures.some((f) => f.rule === 'blind'), s);
  }
  // [이어서 물어보기] 블록 뒤는 검사하지 않는다(사용자 말투의 질문 단추다)
  assert.ok(!auditReading(`${GOOD}\n- 앞서 말한 10월은요?`).failures.some((f) => f.rule === 'blind'));
  for (const s of ['남보다 앞서 준비해요', '이사 이전에 계약서를 확인하세요']) {
    assert.ok(!auditReading(`${s}.`).failures.some((f) => f.rule === 'blind'), s);
  }
});

test('출력 검사 — 근거 태그 노출(잘린 근거·본문의 별@지지), 근거표의 기술 표기는 괜찮다', () => {
  assert.ok(auditReading('직업이 바뀌어요 (자미두수 · … 천동화…).').failures.some((f) => f.rule === 'tagLeak'));
  assert.ok(auditReading('## 한 줄 결론\n거문화기@巳 때문에 막혀요.').failures.some((f) => f.rule === 'tagLeak'));
  assert.ok(!auditReading('## 한 줄 결론\n막힘 표시가 배우자 자리에 와요.\n## 계산 근거표\n| 자미 | 거문화기@巳 | [TM9] |').failures.some((f) => f.rule === 'tagLeak'));
});

test('출력 검사 — 항목 누락·금지 표현·건강 예측 (날짜 개수는 세지 않는다)', () => {
  const r = auditReading('## 한 줄 결론\n좋은 흐름이에요. 기운이 강해요. 주의가 필요해요.\n### 직업\n위염이 올 수 있어요.', { requestItems: ITEMS, yearly: true });
  const rules = r.failures.map((f) => f.rule);
  for (const k of ['coverage', 'banned', 'health']) assert.ok(rules.includes(k), `${k}: ${rules}`);
  // v2 의 "날짜·월 15개 이상"은 근거 없는 날짜를 채우게 해 뺐다(2026-11-27 검토) — 날짜가 적어도 다시 쓰게 하지 않는다
  assert.ok(!rules.includes('specificity'), rules.join());
  assert.equal(r.failures.filter((f) => f.rule === 'coverage').length, 2, '직업·커리어는 "직업" 제목으로 인정, 나머지 둘이 빠짐');
  // 금지 표현은 두 번부터, 시기가 붙은 "주의가 필요해요"는 금지가 아니다
  assert.ok(!auditReading('좋은 흐름이에요. 10월에는 계약서 주의가 필요해요.').failures.some((f) => f.rule === 'banned'));
  // 부정·한계 문장의 질병 낱말은 걸지 않는다
  assert.ok(!auditReading('임신·출산 시기는 판정하지 않아요.').failures.some((f) => f.rule === 'health'));
});

test('다시 쓰게 할 때 걸린 항목만 짚는다', () => {
  const note = retryNote([{ rule: 'coverage', detail: '요청 항목 "건강"의 제목이 없음' }, { rule: 'blind', detail: '"앞서 말씀드린"' }]);
  assert.match(note, /처음부터 끝까지 다시/);
  assert.match(note, /요청 항목 누락.*"건강"/);
  assert.match(note, /블라인드 위반/);
  assert.doesNotMatch(note, /금지 표현/);
});

test('화면 — 신년운세 소제목이 상자로 나뉘고 근거표·판정 못한 것은 곁가지로 그린다', () => {
  const html = renderAnswer(checkAnswer(GOOD, { sources: '2027 [TM5]', asksMonth: true }).text);
  assert.match(html, /<section class="ai-lead"><h4>한 줄 결론<\/h4>/);
  // 근거표·판정 못한 것·월별 표·사건 순위표는 접는 칸 — 첫 화면은 결론과 핵심 흐름(2026-11-28)
  for (const t of ['계산 근거표', '판정하지 못한 내용과 이유', '월별 표', '사건 순위표']) assert.match(html, new RegExp(`<details class="ai-more"><summary>${t}</summary>`), t);
  assert.doesNotMatch(html, /<details class="ai-more"><summary>(한 줄 결론|총운|분야별 판정)/);
  const s = issueSummary(checkAnswer(GOOD, { sources: '2027 [TM5]', asksMonth: true, shape: 'yearly', final: true }).issues);
  assert.ok(!s.monthNotAsked && !s.idInBody, JSON.stringify(s));
});
