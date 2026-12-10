// Audit 10/12/2026, news group: Riot's curly-quote names (P0-4), fixed headings left in Vietnamese by a
// translation (P2-7), once-a-day retries after a mid-patch job gave up (P2-7), diff cells with units (P3-10).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { AddendumItem } from '../src/lib/articles/midpatch-addendum-store';
import type { DbAdapter } from '../src/lib/db/adapter';

/** VietAPI-only model config with a scripted reply per call (no network). */
function fakeLlm(replies: Array<(system: string, user: string) => unknown>) {
  const realFetch = globalThis.fetch;
  const calls: Array<{ system: string; user: string }> = [];
  globalThis.fetch = (async (_url: string | URL, init?: RequestInit) => {
    const req = JSON.parse(String(init?.body));
    const system = String(req.messages?.[0]?.content ?? '');
    const user = String(req.messages?.[1]?.content ?? '');
    calls.push({ system, user });
    const answer = replies[Math.min(calls.length - 1, replies.length - 1)](system, user);
    return new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(answer) }, finish_reason: 'stop' }] }), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    });
  }) as typeof fetch;
  return { llm: { vietapi: { key: 'test' } }, calls, restore: () => (globalThis.fetch = realFetch) };
}

/** In-memory D1 stand-in for the mid-patch step: api_snapshots rows, auto_articles saves, child article exists. */
function memoryDb() {
  const snapshots = new Map<string, string>();
  const db = {
    queryFirst: async (sql: string, args: unknown[] = []) => {
      if (sql.includes('api_snapshots')) {
        const body = snapshots.get(String(args[0]));
        return body ? { body_json: body, updated_at: 0 } : null;
      }
      if (sql.includes('FROM auto_articles WHERE slug')) return { meta_json: JSON.stringify({ slug: String(args[0]) }), body_md: 'b' };
      return null;
    },
    queryAll: async () => [],
    execute: async (sql: string, args: unknown[] = []) => {
      if (sql.includes('api_snapshots')) snapshots.set(String(args[0]), String(args[1]));
      return { changes: 1 };
    },
  } as unknown as DbAdapter;
  return { db, snapshots };
}

// ---------------------------------------------------------------------------
// P0-4: Riot writes ’ (Sterak’s Gage, Kai’Sa); the data has '
// ---------------------------------------------------------------------------

test("curly quotes: Sterak’s Gage and Kai’Sa resolve to their official names, by Riot's section", async () => {
  const { sourceEntityNames, addendumNameProblems } = await import('../src/lib/articles/midpatch-addendum-step');
  const { entityNameRows } = await import('../src/lib/articles/article-translator');
  const { midPatchSections } = await import('../src/lib/articles/riot-patch-notes-watch');
  const rows = await entityNameRows('en');
  // Official Vietnamese names come from the dataset, not from this test
  const viOf = (en: string, kind: string) => rows.find((r) => r.target === en && r.kind === kind)?.vi;
  const sterak = viOf("Sterak's Gage", 'item');
  const radiantSterak = viOf("Radiant Sterak's Gage", 'item');
  const kaisa = viOf("Kai'Sa", 'champion');
  assert.ok(sterak && radiantSterak && kaisa, 'Set 19 data has Sterak’s Gage, its radiant version and Kai’Sa');

  const entries = [
    { heading: 'ITEMS', text: '- Sterak’s Gage: bonus Health adjusted' },
    { heading: '4-COST UNITS', text: '- Kai’Sa: ability damage adjusted' },
    { heading: 'BUG FIXES', text: '- Radiant Sterak’s Gage tooltip now shows the right value' },
  ];
  assert.deepEqual(midPatchSections(entries).map((s) => s.kind), ['item', 'champion', 'bugfix']);
  const names = sourceEntityNames(entries, rows);
  const by = (en: string) => names.find((n) => n.en === en);
  assert.deepEqual(by("Sterak's Gage")?.rows.map((r) => [r.vi, r.kind]), [[sterak, 'item']]);
  assert.equal(by("Sterak's Gage")?.required, true);
  assert.ok(by("Kai'Sa")?.rows.some((r) => r.vi === kaisa && r.kind === 'champion'));
  assert.equal(by("Kai'Sa")?.required, true);
  // The longer radiant name is read whole on its bug-fix line
  assert.deepEqual(by("Radiant Sterak's Gage")?.rows.map((r) => r.vi), [radiantSterak]);
  // Nothing is left with Riot's curly quote
  assert.ok(names.every((n) => !n.en.includes('’')));

  // Our section may itself copy the curly quote: it still counts as the official name
  const good = `Bản vá chỉnh ${sterak} và ${kaisa!.replace("'", '’')}.\n\n### Sửa lỗi\n- ${radiantSterak} hiện đúng mô tả.`;
  assert.deepEqual(addendumNameProblems(good, names), []);
  const missing = addendumNameProblems(`Bản vá chỉnh ${sterak}.\n\n### Sửa lỗi\n- ${radiantSterak} hiện đúng mô tả.`, names).join('\n');
  assert.match(missing, new RegExp(`thiếu tên chính thức: Kai'Sa → ${kaisa!.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`));
});

test('curly quotes: the writer gets Riot’s text and glossary with ASCII quotes', async () => {
  const { writeAddendumVi } = await import('../src/lib/articles/midpatch-addendum-step');
  const item = {
    riotKey: 'teamfight-tactics-patch-19-1', heading: 'DECEMBER 8TH', digest: 'd', seenAt: '2026-12-08T01:10:17Z',
    riotTitle: 'Patch 19.1', riotUrl: 'https://r', notify: false, viAttempts: 0, tr: {}, trAttempts: {},
    entries: [
      { heading: 'ITEMS', text: '- Sterak’s Gage: bonus Health adjusted for every holder' },
      { heading: '4-COST UNITS', text: '- Kai’Sa: ability damage adjusted at every star level' },
    ],
  } as AddendumItem;
  // Rejected answer: the step only needs to see what was sent
  const fake = fakeLlm([() => ({ body: 'ngắn' })]);
  try {
    await assert.rejects(writeAddendumVi(fake.llm, item));
    assert.ok(fake.calls.length >= 1);
    assert.doesNotMatch(fake.calls[0].user, /’/);
    assert.match(fake.calls[0].user, /Sterak's Gage → .+ \(trang bị\)/);
    assert.match(fake.calls[0].user, /Kai'Sa → .+ \(tướng\)/);
  } finally {
    fake.restore();
  }
});

test('curly quotes: a bug-fix-only cover finds Kai’Sa', async () => {
  const { midpatchCoverArt } = await import('../src/lib/articles/midpatch-cover-art');
  const { champById } = await import('../src/data/gameData');
  const kaisa = [...champById.values()].find((c) => c.nameEn === "Kai'Sa")?.apiName;
  assert.ok(kaisa);
  assert.deepEqual(midpatchCoverArt('### Sửa lỗi\n- Kai’Sa tung chiêu đúng hướng.', undefined), [kaisa]);
});

// ---------------------------------------------------------------------------
// P2-7: our fixed headings left in Vietnamese are swapped, not counted as Vietnamese left in
// ---------------------------------------------------------------------------

const SECTION_VI = `Bản vá nhỏ này chỉnh Ahri.

### Cân bằng

| Tướng/Hạng mục | Thay đổi |
| --- | --- |
| Ahri | Sát thương kỹ năng: 280 ⇒ 260 |

### Sửa lỗi
- Ahri không còn đứng yên khi tung chiêu.`;

/** What the es model wrote on 8/12/2026: everything translated except our fixed headings. */
const SECTION_ES_LEFTOVERS = `Este pequeño parche ajusta a Ahri.

### Cân bằng

| Tướng/Hạng mục | Thay đổi |
| --- | --- |
| Ahri | Daño de habilidad: 280 ⇒ 260 |

### Sửa lỗi
- Ahri ya no se queda quieta al lanzar su habilidad.`;

test('fixed headings: whole headings and header cells only, per language', async () => {
  const { swapTemplateWords } = await import('../src/lib/articles/article-translator');
  assert.equal(
    swapTemplateWords(SECTION_ES_LEFTOVERS, 'es'),
    SECTION_ES_LEFTOVERS.replace('### Cân bằng', '### Equilibrio')
      .replace('| Tướng/Hạng mục | Thay đổi |', '| Campeón/Elemento | Cambio |')
      .replace('### Sửa lỗi', '### Corrección de errores')
  );
  assert.equal(swapTemplateWords('## Toàn bộ bản 19.1\n\nTexto.', 'pt-br'), '## Patch 19.1 completo\n\nTexto.');
  assert.equal(swapTemplateWords('### Sửa lỗi', 'ko'), '### 버그 수정');
  // Prose, hand-written headings and table body rows stay for the checks to judge
  const untouched = '## Sửa lỗi đáng chú ý\n\nSửa lỗi Thresh.\n\n| A | B |\n| --- | --- |\n| Thay đổi | x |';
  assert.equal(swapTemplateWords(untouched, 'es'), untouched);
});

test('fixed headings: the es answer of 8/12 passes on the first try instead of burning every attempt', async () => {
  const { translateArticle, translationProblems } = await import('../src/lib/articles/article-translator');
  // The check alone still calls them Vietnamese (they are, until swapped)
  assert.match(translationProblems(SECTION_VI, SECTION_ES_LEFTOVERS, 'es').join(), /Vietnamese left untranslated/);
  const source = { title: 'Cập nhật giữa phiên bản 19.1 (8/12)', description: 'Cập nhật giữa phiên bản 19.1 (8/12)', coverLabel: '', body: SECTION_VI };
  const answer = {
    title: 'Actualización de mitad de parche 19.1 (8 de diciembre)',
    description: 'Actualización de mitad de parche 19.1 (8 de diciembre)',
    coverLabel: '',
    body: SECTION_ES_LEFTOVERS,
  };
  const fake = fakeLlm([() => answer]);
  try {
    const out = await translateArticle(fake.llm, 'es', source);
    assert.equal(fake.calls.length, 1);
    assert.match(out.body, /^### Equilibrio$/m);
    assert.match(out.body, /^\| Campeón\/Elemento \| Cambio \|$/m);
    assert.match(out.body, /^### Corrección de errores$/m);
    assert.doesNotMatch(out.body, /Sửa lỗi|Hạng mục|Cân bằng|Thay đổi/);
    // The model is told the words too
    assert.match(fake.calls[0].system, /"Sửa lỗi" become "Equilibrio" and "Corrección de errores"|"Cân bằng" and "Sửa lỗi" become "Equilibrio" and "Corrección de errores"/);
  } finally {
    fake.restore();
  }
});

// ---------------------------------------------------------------------------
// P2-7: a mid-patch job that gave up is tried again once a day (3 more days)
// ---------------------------------------------------------------------------

test('late retries: below 3 tries freely, then once a day up to 3 more', async () => {
  const { mayRetry } = await import('../src/lib/articles/midpatch-addendum-step');
  const now = Date.parse('2026-12-10T12:00:00Z');
  const ago = (h: number) => new Date(now - h * 3_600_000).toISOString();
  assert.equal(mayRetry(0, undefined, now), true);
  assert.equal(mayRetry(2, ago(0), now), true);
  assert.equal(mayRetry(3, ago(1), now), false);
  assert.equal(mayRetry(3, ago(25), now), true);
  assert.equal(mayRetry(5, ago(24), now), true);
  // Given up before the rule existed (no time stored): its late try is due now
  assert.equal(mayRetry(3, undefined, now), true);
  assert.equal(mayRetry(6, undefined, now), false);
  assert.equal(mayRetry(6, ago(100), now), false);
});

const PATCH_KEY = 'teamfight-tactics-patch-19-1';
const STORE = 'midpatch-addenda:ban-cap-nhat-dtcl-19-1';

async function stepRun(
  db: DbAdapter,
  entries: Array<{ heading: string; text: string }>,
  at: string,
  llm: object,
  sent: string[]
) {
  const { runMidPatchAddendumStep } = await import('../src/lib/articles/midpatch-addendum-step');
  const article = { key: PATCH_KEY, title: 'Patch 19.1', url: 'https://r', path: '/en-us/x/' };
  const observed = [{ locale: 'en-us', articles: [article], midpatch: new Map([[article.key, new Map([['DECEMBER 8TH', entries]])]]) }];
  return runMidPatchAddendumStep(db, { observed, events: [] } as never, {
    llm: llm as never,
    notify: async (h: string) => sent.push(h),
    siteOrigin: 'https://metatft.cc',
    now: Date.parse(at),
  });
}

test('late retries: the Vietnamese section is retried a day after giving up; the owner hears at 3 and at 6', async () => {
  const { WRITER_VERSION } = await import('../src/lib/articles/midpatch-addendum-step');
  const { digest } = await import('../src/lib/articles/riot-patch-notes-watch');
  // Too short to write: every try fails at once, without a model call
  const entries = [{ heading: '', text: 'Hotfix' }];
  const { db, snapshots } = memoryDb();
  const given = {
    riotKey: PATCH_KEY, heading: 'DECEMBER 8TH', digest: `${digest(entries)}~w${WRITER_VERSION}`, seenAt: '2026-12-08T01:00:00Z',
    riotTitle: 'Patch 19.1', riotUrl: 'https://r', entries, notify: false, viAttempts: 3, tr: {}, trAttempts: {},
  };
  snapshots.set(STORE, JSON.stringify({ items: [given] }));
  const item = () => JSON.parse(snapshots.get(STORE)!).items[0];
  const sent: string[] = [];
  const llm = { vietapi: { key: 'test' } };

  // Given up before the rule: tried now (4), no message (not a give-up count)
  let r = await stepRun(db, entries, '2026-12-10T00:00:00Z', llm, sent);
  assert.equal(item().viAttempts, 4);
  assert.equal(item().triedAt.vi, '2026-12-10T00:00:00.000Z');
  assert.deepEqual(r.gaveUp, []);
  // An hour later: not yet
  r = await stepRun(db, entries, '2026-12-10T01:00:00Z', llm, sent);
  assert.equal(item().viAttempts, 4);
  assert.deepEqual(r.failed, []);
  // Next days: 5, then 6 = out of tries, told once
  await stepRun(db, entries, '2026-12-11T00:00:00Z', llm, sent);
  assert.equal(item().viAttempts, 5);
  r = await stepRun(db, entries, '2026-12-12T00:00:00Z', llm, sent);
  assert.equal(item().viAttempts, 6);
  assert.equal(r.gaveUp.length, 1);
  assert.match(r.gaveUp[0], /^vi ban-cap-nhat-dtcl-19-1\/DECEMBER 8TH \(hết lượt\)/);
  assert.equal(sent.length, 1);
  assert.match(sent[0], /thử lại mỗi ngày một lần, tối đa 3 ngày/);
  // Done for good
  r = await stepRun(db, entries, '2026-12-20T00:00:00Z', llm, sent);
  assert.equal(item().viAttempts, 6);
  assert.deepEqual(r.failed, []);
});

test('late retries: a translation given up is redone a day later; the first give-up says daily tries follow', async () => {
  const { WRITER_VERSION } = await import('../src/lib/articles/midpatch-addendum-step');
  const { digest } = await import('../src/lib/articles/riot-patch-notes-watch');
  const entries = [{ heading: 'BUG FIXES', text: '- Thresh now correctly captivates enemies with his passive ability' }];
  const vi = { title: 'Cập nhật giữa phiên bản 19.1 (8/12)', body: '### Sửa lỗi\n- Thresh khống chế kẻ địch đúng cách bằng nội tại.' };
  const done = { title: 't', body: 'b' };
  const { db, snapshots } = memoryDb();
  snapshots.set(
    STORE,
    JSON.stringify({
      items: [
        {
          riotKey: PATCH_KEY, heading: 'DECEMBER 8TH', digest: `${digest(entries)}~w${WRITER_VERSION}`, seenAt: '2026-12-08T01:00:00Z',
          riotTitle: 'Patch 19.1', riotUrl: 'https://r', entries, notify: false, viAttempts: 0, vi, kinds: [],
          // Every language done but es, which failed twice
          tr: { en: done, ko: done, ja: done, 'zh-tw': done, th: done, id: done, 'pt-br': done },
          trAttempts: { es: 2 },
        },
      ],
    })
  );
  const item = () => JSON.parse(snapshots.get(STORE)!).items[0];
  const sent: string[] = [];
  const esGood = {
    title: 'Actualización de mitad de parche 19.1 (8 de diciembre)',
    description: 'Actualización de mitad de parche 19.1 (8 de diciembre)',
    coverLabel: '',
    body: '### Corrección de errores\n- Thresh ahora atrapa correctamente a los enemigos con su pasiva.',
  };

  // Third failure (unparseable answers): given up, the owner is told daily tries follow
  let fake = fakeLlm([() => 'no json']);
  try {
    const r = await stepRun(db, entries, '2026-12-10T00:00:00Z', fake.llm, sent);
    assert.equal(item().trAttempts.es, 3);
    assert.equal(item().triedAt.tr.es, '2026-12-10T00:00:00.000Z');
    assert.match(r.gaveUp.join('\n'), /^es ban-cap-nhat-dtcl-19-1\/DECEMBER 8TH \(thử lại mỗi ngày\)/);
    assert.ok(sent.some((h) => h.includes('Bản vá nhỏ: bỏ cuộc')));
  } finally {
    fake.restore();
  }
  // Two hours later: no model call
  fake = fakeLlm([() => esGood]);
  try {
    await stepRun(db, entries, '2026-12-10T02:00:00Z', fake.llm, sent);
    assert.equal(fake.calls.length, 0);
    assert.equal(item().tr.es, undefined);
    // A day later: translated
    await stepRun(db, entries, '2026-12-11T00:00:00Z', fake.llm, sent);
    assert.equal(fake.calls.length, 1);
    assert.equal(item().tr.es.body, esGood.body);
  } finally {
    fake.restore();
  }
});

// ---------------------------------------------------------------------------
// P3-10: change cells with units read as before / after
// ---------------------------------------------------------------------------

test('diff cells with glued units and percentages', async () => {
  const { renderArticleMarkdown } = await import('../src/lib/articles/article-markdown');
  const html = (s: string) => renderArticleMarkdown(s).html;
  assert.match(html('Hồi chiêu: 10s ⇒ 8s'), /<span class="diff"><s>10s<\/s> → <b>8s<\/b><\/span>/);
  assert.match(html('SMPT: 35% ⇒ 40%'), /<span class="diff"><s>35%<\/s> → <b>40%<\/b><\/span>/);
  assert.doesNotMatch(html('| Ahri | Hồi chiêu: 10s ⇒ 8s; SMPT: 35% ⇒ 40% |'), /⇒/);
});
