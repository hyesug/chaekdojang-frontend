/**
 * build-event-baseline.mjs — 사건 후보 1위와 성향 축 기울기가 명반들 사이에서 얼마나 흔한지 표를 만든다
 *
 *   node scripts/build-event-baseline.mjs [표본 수=300]
 *
 * 사건 추론(hires/events.js)의 1위 후보와 성향 축은 계산식의 생김새 때문에 명반과 상관없이 같은 쪽으로
 * 나오는 일이 많다(2026-11-27, 명반 6개: 결혼=결혼 논의·재물=수입 증가가 6명 모두 1위, 조직규모=더 제도화된 곳·
 * 재물 방향=들어오는 쪽이 6명 모두 '뚜렷'). 그 값을 "이 사람에게 일어날 일"로 읽지 않게, 무작위 출생
 * (1960~2009, 시각·지역 무작위 — build-rarity.mjs 와 같은 표본 방식)으로 분야마다 기준을 낸다.
 * 사건 추론이 이 기준으로 결을 정규화하고, 판정 지표(hires/verdict.js)가 이 표와 견줘 후보 구분도를 정한다.
 *
 * 기간 길이마다 따로 만든다(1·2·3·5년). 강한 구간의 달 평균 결도 기간이 짧을수록 더 크게 흔들려,
 * 3년 기준 하나로 견주면 1년 질문이 더 튀어 보였다(1위 z 평균 1년 1.0 · 3년 0.65). 6년 이상은 5년 기준을 쓴다.
 * 결과: public/unse/src/hires/data/eventBaseline.js
 */
import { writeFileSync, mkdirSync } from 'node:fs';
import { readFortune } from '../public/unse/src/engine.js';
import { buildGrid } from '../public/unse/src/hires/grid.js';
import { inferEvents, EVENT_CANDIDATES, candidatesOf, normalizeTend, attributesOfNormalized } from '../public/unse/src/hires/events.js';
import { groupedCandidates } from '../public/unse/src/hires/eventGroups.js';

const N = Number(process.argv[2] ?? 300);
const NOW = new Date('2026-06-01T00:00:00Z');
const FROM = 2026;
/** 기간 길이(해) — 3년이 기본(질문이 기간을 말하지 않았을 때), 나머지는 byYears 에 */
const YEARS = [3, 1, 2, 5];
let seed = 7;
const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
const PLACES = ['서울', '부산', '대구', '대전', '광주', '인천', '수원', '구미', '창원', '여주', '제주', '전주'];
const DOMAINS = Object.keys(EVENT_CANDIDATES);

// 표본은 한 번만 뽑아 모든 기간에 같은 명반을 쓴다
const people = [];
for (let i = 0; i < N; i++) {
  const form = {
    name: '표본', gender: rnd() < 0.5 ? 'female' : 'male',
    year: 1960 + Math.floor(rnd() * 50), month: 1 + Math.floor(rnd() * 12), day: 1 + Math.floor(rnd() * 28),
    hour: Math.floor(rnd() * 24), minute: Math.floor(rnd() * 60),
    birthPlace: PLACES[Math.floor(rnd() * PLACES.length)], homePlace: '서울',
  };
  try { people.push(readFortune(form, { now: NOW })); } catch { /* 계산이 안 되는 출생은 뺀다 */ }
}

const bump = (o, k) => { o[k] = (o[k] ?? 0) + 1; };
const r2 = (x) => Math.round(x * 100) / 100;
const statOf = (xs) => {
  const m = xs.reduce((a, b) => a + b, 0) / xs.length;
  return { mean: r2(m), sd: r2(Math.sqrt(xs.reduce((a, b) => a + (b - m) ** 2, 0) / xs.length)) };
};
const share = (o, n) => Object.fromEntries(Object.entries(o).sort((a, b) => b[1] - a[1])
  .map(([k, v]) => [k, Math.round((v / n) * 1000) / 1000]));

/**
 * 한 기간 길이의 표 — 세 번에 나눠 센다.
 *  ① 강한 구간 달 평균 결의 낱말마다 평균·표준편차(tagStats)
 *  ② 그 기준으로 정규화한 결의 성향 축 값 d 의 평균·표준편차(axisStats)
 *  ③ 두 기준으로 다시 매긴 1위 비율·두드러진 기울기 비율과 갈래 점수의 평균·표준편차(stats)
 * 엔진이 같은 기준을 쓰므로 다시 돌려도 같은 표가 나온다(①·②의 입력은 정규화와 무관한 날 값이다).
 */
function tableFor(years) {
  const raw = Object.fromEntries(DOMAINS.map((d) => [d, []]));
  for (const r of people) {
    for (const d of DOMAINS) {
      let inf;
      try { inf = inferEvents(buildGrid(r.input, r.chart, { fromYear: FROM, years, domain: d, forecast: null }), d); } catch { continue; }
      raw[d].push({ per: inf.tendPerMonth, sum: inf.tend });
    }
  }
  const tagStats = Object.fromEntries(DOMAINS.map((d) => {
    const keys = [...new Set(raw[d].flatMap((t) => Object.keys(t.per)))].sort();
    return [d, Object.fromEntries(keys.map((k) => [k, statOf(raw[d].map((t) => t.per[k] ?? 0))]))];
  }));
  const axisStats = Object.fromEntries(DOMAINS.map((d) => {
    const ds = {};
    for (const { per, sum } of raw[d]) {
      const z = normalizeTend(per, d, tagStats[d]);
      for (const a of attributesOfNormalized(z, sum, d, null)) if (a.d != null) (ds[a.key] ??= []).push(a.d);
    }
    return [d, Object.fromEntries(Object.entries(ds).sort().map(([k, v]) => [k, statOf(v)]))];
  }));
  const tally = Object.fromEntries(DOMAINS.map((d) => [d, { n: 0, top: {}, groupTop: {}, axes: {}, scores: {} }]));
  for (const d of DOMAINS) {
    const t = tally[d];
    for (const { per, sum } of raw[d]) {
      t.n++;
      const z = normalizeTend(per, d, tagStats[d]);
      const cands = candidatesOf(z, d);
      bump(t.top, cands[0] && cands[0].score > 0 ? cands[0].name : '—');
      const grouped = groupedCandidates(d, cands);
      if (grouped.some((c) => c.from)) bump(t.groupTop, grouped[0].score > 0 ? grouped[0].name : '—');
      for (const c of grouped) (t.scores[c.name] ??= []).push(c.score);
      // 축은 '두드러진 기울기'(약간 이상)만 그 쪽으로 센다 — 나머지는 '—'
      for (const a of attributesOfNormalized(z, sum, d, axisStats[d])) {
        bump((t.axes[a.key] ??= {}), a.strength === '뚜렷' || a.strength === '약간' ? a.lean : '—');
      }
    }
  }
  return Object.fromEntries(DOMAINS.filter((d) => tally[d].n).map((d) => {
    const t = tally[d];
    return [d, {
      top: share(t.top, t.n),
      ...(Object.keys(t.groupTop).length ? { groupTop: share(t.groupTop, t.n) } : {}),
      axes: Object.fromEntries(Object.entries(t.axes).map(([k, v]) => [k, share(v, t.n)])),
      stats: Object.fromEntries(Object.entries(t.scores).sort().map(([k, v]) => [k, statOf(v)])),
      tagStats: tagStats[d],
      axisStats: axisStats[d],
    }];
  }));
}

const tables = {};
for (const y of YEARS) {
  process.stdout.write(`  ${y}년 기간…\n`);
  tables[y] = tableFor(y);
}
const out = {
  sample: people.length,
  window: { fromYear: FROM, years: 3 },
  domains: tables[3],
  byYears: Object.fromEntries(YEARS.filter((y) => y !== 3).map((y) => [String(y), { domains: tables[y] }])),
};
mkdirSync('public/unse/src/hires/data', { recursive: true });
writeFileSync('public/unse/src/hires/data/eventBaseline.js',
  `/** 자동 생성 — scripts/build-event-baseline.mjs (표본 ${people.length}명, ${FROM}년부터 1·2·3·5년 기간마다).\n`
  + ' * domains 는 3년 기간(기본), byYears 는 1·2·5년 기간의 표다. 6년 이상은 5년 표를 쓴다(events.js baselineFor).\n'
  + ' * tagStats — 강한 구간 달 평균 결 낱말의 평균·표준편차(사건 추론 events.js 가 사람 단위 결을 정규화하는 기준).\n'
  + ' * axisStats — 성향 축 값 d(정규화한 결의 양쪽 차이)의 평균·표준편차(두드러진 기울기의 기준, events.js attributesOfNormalized).\n'
  + ' * top·groupTop·axes·stats — 정규화한 결로 매긴 1위 비율·두드러진 기울기 비율(없으면 —)과 갈래 점수 분포(판정 지표 hires/verdict.js 의 기준선).\n'
  + ' * 표본 방식이 같으면 다시 돌려도 같은 표가 나온다. 엔진의 결 계산이 바뀌면 다시 돌린다. */\n'
  + `export const EVENT_BASELINE = ${JSON.stringify(out)};\n`);
console.log(`표본 ${people.length}명 · 분야 ${Object.keys(tables[3]).length}개 · 기간 ${YEARS.join('·')}년`);
for (const [d, v] of Object.entries(tables[3])) {
  console.log(d.padEnd(3), '3년 1위', Object.entries(v.groupTop ?? v.top).slice(0, 3).map(([k, x]) => `${k} ${Math.round(x * 100)}%`).join(' · '));
}
