/**
 * validate-verdict.mjs — 판정 지표의 사건 판별력이 실제 사건 종류를 맞히는가
 *
 *   node scripts/validate-verdict.mjs [사례 파일=validation/cases.json]
 *
 * 판정 지표(hires/verdict.js)는 두 방식이 있다.
 *   share — 이 사람의 1위가 명반들 사이에서 드문가(지금 켜져 있다). 무작위 명반 300개에서 거의 늘 '없음'이다.
 *   z     — 후보 점수에서 명반 평균을 빼 표준편차로 나눈 값으로 1위를 다시 정한다(검증 전이라 꺼져 있다).
 * z 를 켜려면 "실제 사건 종류를 남의 명반으로 찍었을 때보다 더 잘 맞히는가"를 먼저 봐야 한다 —
 * 판별력이 '있다'는 것은 이 사람에게서 두드러진다는 뜻일 뿐, 그 일이 일어난다는 뜻이 아니다.
 *
 * ── 정직하려고 하는 것 (scripts/blind-validate.mjs 와 같은 원칙) ──
 * 1) 정답 라벨(eventType)이 붙은 사건만 잰다. `what` 문장에서 종류를 짐작하지 않는다(validation/SCHEMA.md).
 * 2) 기준선 — 같은 사건을 **다른 사람의 명반**으로 찍었을 때의 적중률. 제대로 짝지은 쪽이 낫지 않으면 신호가 없다.
 * 3) 집계 숫자만 낸다. 이름·생일·사건 문장은 출력하지 않는다(사례 파일은 개인정보라 저장소에 없다).
 *
 * 지금은 직업만 잰다 — 라벨 표(semantic/timing/events.js 의 career 키)를 답의 갈래(hires/eventGroups.js)로 옮길 수 있는 분야가 직업뿐이다.
 */
import { readFileSync, existsSync } from 'node:fs';
import { readFortune } from '../public/unse/src/engine.js';
import { buildGrid } from '../public/unse/src/hires/grid.js';
import { inferEvents } from '../public/unse/src/hires/events.js';
import { verdictOf } from '../public/unse/src/hires/verdict.js';
import { normalizeProfile } from '../public/unse/src/validation/profileInput.js';

/** 라벨(validation/SCHEMA.md) → 답의 갈래. 퇴사·공백·첫 취업·복귀는 갈래가 없어 재지 않는다 */
const LABEL_GROUP = {
  job_change: '외부 이직(독립 포함)', freelance: '외부 이직(독립 포함)', business_start: '외부 이직(독립 포함)',
  role_change: '내부 이동·업무 변화', promotion: '내부 이동·업무 변화',
};

const file = process.argv[2] ?? 'validation/cases.json';
if (!existsSync(file)) {
  console.error(`${file} 이 없습니다 (개인정보라 저장소에 없습니다).`);
  process.exit(1);
}
const cases = JSON.parse(readFileSync(file, 'utf8'));
// 사례 파일은 두 꼴이 있다 — validation/cases.json 의 birth, validation-data 의 profile(음력이면 양력으로 바꾼다)
const people = (Array.isArray(cases) ? cases : cases.people ?? [])
  .map((c) => ({ ...c, birth: c.birth ?? (c.profile ? normalizeProfile(c.profile) : null) }))
  .filter((c) => c.birth);
const events = people.flatMap((c) => (c.events ?? [])
  .filter((e) => e.domain === '직업' && e.year && LABEL_GROUP[e.eventType])
  .map((e) => ({ person: c.id, year: e.year, group: LABEL_GROUP[e.eventType] })));
const career = people.reduce((n, c) => n + (c.events ?? []).filter((e) => e.domain === '직업').length, 0);

console.log(`사례 ${people.length}명 · 직업 사건 ${career}건 · 종류 라벨이 붙어 잴 수 있는 것 ${events.length}건`);
if (!events.length) {
  console.log('잴 수 있는 사건이 없다 — validation/SCHEMA.md 대로 직업 사건에 eventType(job_change·role_change·promotion·freelance·business_start)을 붙이면 잰다.');
  process.exit(0);
}

// 사람 × 해마다 한 번만 계산한다(사건의 해를 가운데 둔 3년 창 — 질문별 계산의 기본 기간과 같은 폭)
const cache = new Map();
function verdictFor(person, year, mode) {
  const k = `${person}|${year}|${mode}`;
  if (cache.has(k)) return cache.get(k);
  const c = people.find((p) => p.id === person);
  let v = null;
  try {
    const r = readFortune(c.birth, { now: new Date(`${year}-06-01T00:00:00Z`) });
    const inf = inferEvents(buildGrid(r.input, r.chart, { fromYear: year - 1, years: 3, domain: '직업', forecast: null }), '직업');
    v = verdictOf(inf, null, undefined, mode).discrimination;
  } catch { /* 계산이 안 되는 사례는 뺀다 */ }
  cache.set(k, v);
  return v;
}

const pct = (h, n) => (n ? `${Math.round((h / n) * 1000) / 10}% (${h}/${n})` : '-');
for (const mode of ['share', 'z']) {
  let n = 0, hit = 0, shN = 0, shHit = 0;
  const byLevel = {};
  for (const e of events) {
    const v = verdictFor(e.person, e.year, mode);
    if (!v?.top) continue;
    n++;
    const ok = v.top === e.group;
    if (ok) hit++;
    const L = (byLevel[v.level] ??= { n: 0, hit: 0 });
    L.n++; if (ok) L.hit++;
    // 기준선 — 같은 사건을 다른 사람의 명반으로 찍는다
    for (const q of people) {
      if (q.id === e.person) continue;
      const w = verdictFor(q.id, e.year, mode);
      if (!w?.top) continue;
      shN++; if (w.top === e.group) shHit++;
    }
  }
  console.log(`\n[${mode}] 1위 갈래 = 실제 갈래: ${pct(hit, n)} · 남의 명반으로 찍었을 때: ${pct(shHit, shN)}`);
  for (const [level, L] of Object.entries(byLevel)) console.log(`  판별력 ${level}: ${pct(L.hit, L.n)}`);
}
console.log('\n※ 제대로 짝지은 적중률이 남의 명반 기준선보다 뚜렷이 높지 않으면 z 를 켜지 않는다. 표본이 작으면(수십 건) 우연과 가르기 어렵다.');
