/**
 * eval-answers.mjs — 실제 모델로 고정 질문의 답을 뽑아 판정 지표가 답에 어떻게 옮겨지는지 본다
 *
 *   $env:ANTHROPIC_API_KEY = '...'; node scripts/eval-answers.mjs [출력 파일]
 *
 * 실제 /fortune-ai 라우트(route.ts)를 그대로 묶어 부른다 — 지시문·문맥·출력 검사·다시 쓰기가 서비스와 같다.
 * 명반 3개(테스트에 쓰는 가상의 명반) × 질문 5개 = 15번 부른다(검사에 걸려 다시 쓰면 그만큼 더). **실제 비용이 든다.**
 *
 * 보는 것 (2026-11-27 검토 세 번째)
 *   ① 판정 불가 비율 — 답이 사건 종류를 "가르기 어려워요/판정 불가"로 둔 비율, 그리고 판정 지표의 구분도 '없음' 비율과 견준 것
 *   ② 다시 쓰기 비율 — 출력 검사에 걸려 한 번 더 부른 비율과 걸린 항목
 *   ③ 기울기 — 판정 지표에 실린 두드러진 기울기가 명반마다 다른지, 답이 실리지 않은 기울기(거리·규모·자발성)를 말하지는 않는지
 * 답 원문과 집계는 출력 파일(기본 validation-data/eval-answers-날짜.md — 저장소에 올라가지 않는 자리)에 남긴다.
 */
import { writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';

if (!process.env.ANTHROPIC_API_KEY) {
  console.error('ANTHROPIC_API_KEY 가 없습니다. 실제 모델을 부르는 스크립트입니다.');
  process.exit(1);
}
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const today = new Date();
const OUT = process.argv[2] ?? join(ROOT, 'validation-data', `eval-answers-${today.toISOString().slice(0, 10)}.md`);

// 라우트를 묶는다(Next 밖에서 부르려고) — 모의 시험(e2e)과 같은 방식
const { build } = await import(pathToFileURL(join(ROOT, 'node_modules/esbuild/lib/main.js')).href);
const BUNDLE = join(tmpdir(), `fortune-ai-route-${process.pid}.mjs`);
await build({ entryPoints: [join(ROOT, 'app/fortune-ai/route.ts')], bundle: true, platform: 'node', format: 'esm', outfile: BUNDLE, logLevel: 'error',
  banner: { js: "import { createRequire } from 'module'; const require = createRequire(import.meta.url);" } });
process.env.FORTUNE_AI_REQUIRE_LOGIN = '0';
const { POST } = await import(pathToFileURL(BUNDLE).href);

const src = (p) => pathToFileURL(join(ROOT, 'public/unse/src', p)).href;
const { readFortune } = await import(src('engine.js'));
const { readForecast } = await import(src('forecast.js'));
const { buildContext } = await import(src('aiContext.js'));
const { focusFor } = await import(src('ai.js'));
const { routeQuestion, yearlyOf } = await import(src('hires/router.js'));
const { buildHiRes } = await import(src('hires/context.js'));

// 테스트에 쓰는 가상의 명반 셋(tests/unse/*)
const CHARTS = [
  { name: '가', gender: 'female', year: 1992, month: 1, day: 30, hour: 16, minute: 0, birthPlace: '서울', homePlace: '서울' },
  { name: '나', gender: 'female', year: 1993, month: 3, day: 17, hour: 15, minute: 42, birthPlace: '여주', homePlace: '서울' },
  { name: '다', gender: 'male', year: 1985, month: 11, day: 2, hour: 7, minute: 10, birthPlace: '부산', homePlace: '서울' },
];
const QUESTIONS = [
  '2027년에 이직하게 될까?',
  '내년에 결혼할까, 헤어질까?',
  '재물운 흐름이 궁금해',
  '사주만으로 이직운을 봐줘',
  '2027년 신년운세를 봐 주세요. 요청 항목: 총운, 직업·커리어, 재물, 애정·결혼, 건강',
];
// 성향 축의 양쪽 이름 — 답이 실리지 않은 기울기를 말하는지 본다
const AXIS_WORDS = { 거리: ['근거리', '가까운 곳', '장거리', '타지역', '먼 곳'], 조직규모: ['제도화된 곳', '큰 조직', '작고 느슨'], 자발성: ['스스로 옮', '떠밀려'], 속도: ['빠르게 진행', '천천히 다져'] };

async function ask(form, question) {
  const fortune = readFortune(form, { now: today });
  const forecast = readForecast(form, today);
  const context = buildContext(form, fortune, forecast);
  const focus = focusFor(question, { fortune, forecast, form });
  const r = routeQuestion(question, fortune.input.currentYear);
  const yearly = yearlyOf(question, fortune.input.civilYear ?? fortune.input.currentYear, today.getUTCMonth() + 1);
  const verdicts = yearly ? [] : buildHiRes(fortune, forecast, r).json.verdicts;
  const intent = { domains: r.domains, asksChoice: r.asksChoice, asksOutcome: r.asksOutcome, scopeLock: r.scopeLock ?? null,
    lifetime: r.needsLifetime, ...(yearly ? { yearly, requestItems: undefined } : {}) };
  const res = await POST(new Request('http://localhost/fortune-ai', { method: 'POST', headers: { 'content-type': 'application/json', host: 'localhost' },
    body: JSON.stringify({ context, focus, messages: [{ role: 'user', content: question }], tier: 'CLAUDE_OPUS', sessionId: `eval-${Date.now()}`, category: 'eval', intent, blind: true }) }));
  const events = (await res.text()).split('\n').filter(Boolean).map((l) => { try { return JSON.parse(l); } catch { return {}; } });
  let text = '';
  for (const e of events) { if (e.retry) text = ''; if (e.t) text += e.t; }
  const done = events.find((e) => e.done) ?? {};
  return { status: res.status, text, verdicts, retry: events.find((e) => e.retry)?.reasons ?? null, audit: done.audit ?? null,
    usage: done.usage ?? null, error: events.find((e) => e.error)?.error ?? null };
}

const rows = [];
for (const q of QUESTIONS) {
  for (const form of CHARTS) {
    process.stdout.write(`  ${form.name} · ${q.slice(0, 20)} … `);
    const t0 = Date.now();
    const a = await ask(form, q);
    process.stdout.write(`${a.status} ${Math.round((Date.now() - t0) / 1000)}초${a.retry ? ' (다시 씀)' : ''}${a.error ? ` 오류: ${a.error}` : ''}\n`);
    rows.push({ chart: form.name, q, ...a });
  }
}

// ── 집계 ──
const ok = rows.filter((x) => x.text);
const pct = (n, d) => (d ? `${Math.round((n / d) * 100)}% (${n}/${d})` : '-');
const undetermined = ok.filter((x) => /판정 불가|가르기 어려/.test(x.text));
const engineNone = ok.flatMap((x) => x.verdicts).filter((v) => v.discrimination.level === '없음');
const engineAll = ok.flatMap((x) => x.verdicts);
const retried = rows.filter((x) => x.retry);
const reasons = {};
for (const x of retried) for (const r of x.retry) reasons[r] = (reasons[r] ?? 0) + 1;
// 기울기 — 명반마다 실린 기울기와, 답이 실리지 않은 축을 말했는지
const leanLines = [];
let unlisted = 0, axisMentions = 0;
for (const x of ok) {
  const listed = new Set(x.verdicts.flatMap((v) => v.distinct.map((d) => d.key)));
  for (const [axis, words] of Object.entries(AXIS_WORDS)) {
    if (words.some((w) => x.text.includes(w))) { axisMentions++; if (!listed.has(axis)) unlisted++; }
  }
  leanLines.push(`| ${x.chart} | ${x.q.slice(0, 18)} | ${x.verdicts.map((v) => `${v.domain}: ${v.distinct.map((d) => `${d.key}=${d.lean}`).join('·') || '없음'}`).join(' / ') || '(신년 — 판정 지표 없음)'} |`);
}
const L = [
  `# 고정 질문 답 평가 — ${today.toISOString().slice(0, 10)}`, '',
  `명반 ${CHARTS.length}개 × 질문 ${QUESTIONS.length}개 = ${rows.length}번 · 답을 받은 것 ${ok.length}개`, '',
  '## 집계', '',
  `- 답이 사건 종류를 "가르기 어려워요/판정 불가"로 둔 비율: ${pct(undetermined.length, ok.length)}`,
  `- 판정 지표의 구분도 '없음' 비율(엔진): ${pct(engineNone.length, engineAll.length)}`,
  `- 다시 쓰기(출력 검사에 걸림): ${pct(retried.length, rows.length)}${Object.keys(reasons).length ? ` — ${Object.entries(reasons).map(([k, v]) => `${k} ${v}`).join(', ')}` : ''}`,
  `- 두 번째도 걸려 그대로 나간 답: ${rows.filter((x) => x.audit).length}개`,
  `- 성향 축(거리·조직규모·자발성·속도)을 말한 곳 ${axisMentions}곳 가운데 판정 지표에 실리지 않은 축: ${unlisted}곳`, '',
  '## 명반마다 실린 두드러진 기울기', '', '| 명반 | 질문 | 판정 지표의 기울기 |', '|---|---|---|', ...leanLines, '',
  '## 답 원문', '',
  ...rows.flatMap((x) => [`### ${x.chart} — ${x.q}`, '',
    `상태 ${x.status}${x.retry ? ` · 다시 씀(${x.retry.join(', ')})` : ''}${x.audit ? ` · 그대로 나감(${x.audit.join(', ')})` : ''}${x.usage ? ` · 입력 ${x.usage.input} / 출력 ${x.usage.output} / 캐시 읽기 ${x.usage.cacheRead}` : ''}`, '',
    x.text || `(답 없음${x.error ? ` — ${x.error}` : ''})`, '']),
];
mkdirSync(dirname(OUT), { recursive: true });
writeFileSync(OUT, L.join('\n'));
console.log(L.slice(0, 12).join('\n'));
console.log(`\n자세한 결과: ${OUT}`);
