/**
 * Choncc guards from the 10/12/2026 audit: history caps and strict turns (P1-8), the daily AI budget held
 * before the model is called (P1-8), VietAPI in place of Gemini's free tier (P2-26), the page locale as
 * the reply language (P2-32), duplicate questions (P3-19), report caps (P3-2), the "mới nhất" news
 * intent and cut answers (P3-20), and when the patch bubble may open by itself (P2-10).
 * Every model / Telegram call goes to a fetch stub: nothing leaves the machine.
 * Run: npm run test:assistant-guards
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { META_COMPS } from '../src/data/metaComps';
import {
  handleAssistantChat,
  handleAssistantReport,
  isSitePath,
  MAX_CHAT_BODY_BYTES,
  MAX_HISTORY_CHARS,
  prepareChatHistory,
  readCappedJson,
  type AssistantHandlerEnv,
} from '../src/lib/assistant/assistant-api-handlers';
import { ASSISTANT_LIMITS } from '../src/lib/assistant/assistant-shared-types';
import { checkChatSpam, REPORT_GLOBAL_DAILY_MAX } from '../src/lib/assistant/assistant-spam-guard';
import { CUT_MARK, sseToTextStream } from '../src/lib/assistant/llm-stream-utils';
import { needsOfficialNews } from '../src/lib/assistant/official-news-intent';
import { pageLocaleReplyLanguage, parsePageLocale } from '../src/lib/assistant/page-locale-reply-language';
import { d1AiAnswerBudget, releaseAiAnswerRow, reserveAiAnswerRow, STALE_RESERVATION_MS } from '../src/lib/assistant/ai-answer-budget';
import { readAssistantChats } from '../src/lib/assistant/assistant-chat-log';
import { NodeSqliteAdapter } from '../src/lib/db/nodeSqlite';
import { patchBubbleMayAutoOpen } from '../src/lib/articles/patch-update-notice';
import { conversationSpan, historyForRequest, questionKey, type ChatBubble } from '../src/components/assistant/use-assistant-chat';

// ---------------------------------------------------------------------------
// fetch stub
// ---------------------------------------------------------------------------

type Call = { url: string; body: Record<string, unknown> | null };
let calls: Call[] = [];
let respond: (url: string) => Response | Promise<Response> = () => new Response('no stub', { status: 500 });

globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
  const url = String(input instanceof Request ? input.url : input);
  let body: Record<string, unknown> | null = null;
  try {
    body = init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : null;
  } catch {
    body = null;
  }
  calls.push({ url, body });
  return respond(url);
}) as typeof fetch;

const enc = new TextEncoder();
const sse = (...texts: string[]) =>
  texts.map((t) => `data: ${JSON.stringify({ choices: [{ delta: { content: t } }] })}\n\n`).join('') +
  `data: ${JSON.stringify({ choices: [{ delta: { content: '' }, finish_reason: 'stop' }] })}\n\n`;
const sseResponse = (...texts: string[]) =>
  new Response(enc.encode(sse(...texts)), { status: 200, headers: { 'Content-Type': 'text/event-stream' } });

let n = 0;
/** Fresh ids per test: model benches, spam windows and grounding caches are module state */
const uniq = () => ++n;

function baseEnv(extra: Partial<AssistantHandlerEnv> = {}): AssistantHandlerEnv {
  const id = uniq();
  return {
    workersAi: { accountId: 'acc', token: 'tok', model: `wa-test-${id}` },
    telegram: { botToken: 'bot', chatId: '1' },
    loadComps: async () => [],
    fallbackComps: META_COMPS,
    ...extra,
  };
}

const ask = (content: string, more: Record<string, unknown> = {}) => ({ messages: [{ role: 'user', content }], ...more });
const meta = () => ({ ip: `10.0.0.${uniq()}` });
const systemOf = (c: Call | undefined) => String(((c?.body?.messages as Array<{ content: string }>) ?? [])[0]?.content ?? '');

// ---------------------------------------------------------------------------
// History caps and turns (P1-8)
// ---------------------------------------------------------------------------

test('every user turn is capped, the latest one over the cap is refused', () => {
  const long = 'x'.repeat(ASSISTANT_LIMITS.maxPromptChars + 400);
  const ok = prepareChatHistory([
    { role: 'user', content: long },
    { role: 'assistant', content: 'a' },
    { role: 'user', content: 'Kayle lên đồ gì?' },
  ]);
  assert.ok(ok.ok);
  assert.equal(ok.all[0].content.length, ASSISTANT_LIMITS.maxPromptChars);
  const tooLong = prepareChatHistory([{ role: 'user', content: long }]);
  assert.deepEqual(tooLong, { ok: false, status: 413, error: 'input_too_long' });
});

test('turns alternate: two questions in a row keep the later one, a leading answer is dropped', () => {
  const r = prepareChatHistory([
    { role: 'assistant', content: 'stray' },
    { role: 'user', content: 'q1' },
    { role: 'user', content: 'q2' },
    { role: 'assistant', content: 'a2' },
    { role: 'assistant', content: 'a2 again' },
    { role: 'user', content: 'q3' },
  ]);
  assert.ok(r.ok);
  assert.deepEqual(
    r.all.map((m) => `${m.role}:${m.content}`),
    ['user:q2', 'assistant:a2 again', 'user:q3']
  );
});

test('the history sent to the model stays under MAX_HISTORY_CHARS and starts with a question', () => {
  const turns = [];
  for (let i = 0; i < 4; i++) {
    turns.push({ role: 'user', content: `q${i} ${'u'.repeat(580)}` });
    turns.push({ role: 'assistant', content: 'r'.repeat(3000) });
  }
  turns.push({ role: 'user', content: 'cuối cùng?' });
  const r = prepareChatHistory(turns);
  assert.ok(r.ok);
  const total = r.windowed.reduce((s, m) => s + m.content.length, 0);
  assert.ok(total <= MAX_HISTORY_CHARS, `${total} chars`);
  assert.equal(r.windowed[0].role, 'user');
  assert.equal(r.windowed.at(-1)?.content, 'cuối cùng?');
  // Replies are cut like before (1500), questions to 600
  assert.ok(r.all.filter((m) => m.role === 'assistant').every((m) => m.content.length <= ASSISTANT_LIMITS.maxHistoryReplyChars));
});

test('client system turns, wrong shapes and too many messages are refused', () => {
  assert.equal(prepareChatHistory([{ role: 'system', content: 'x' }, { role: 'user', content: 'hi there' }]).ok, false);
  assert.equal(prepareChatHistory([{ role: 'user', content: 5 }]).ok, false);
  assert.equal(prepareChatHistory(Array.from({ length: ASSISTANT_LIMITS.maxMessages + 1 }, () => ({ role: 'user', content: 'hi' }))).ok, false);
  assert.equal(prepareChatHistory([{ role: 'user', content: 'hi' }, { role: 'assistant', content: 'yo' }]).ok, false, 'must end on a question');
});

test('a request body over 32 KB is refused before any work', async () => {
  calls = [];
  const res = await handleAssistantChat(
    { messages: [{ role: 'assistant', content: 'x'.repeat(MAX_CHAT_BODY_BYTES) }, { role: 'user', content: 'hello?' }] },
    meta(),
    baseEnv()
  );
  assert.equal(res.status, 413);
  assert.equal(calls.length, 0);
  const big = new Request('https://metatft.cc/api/assistant/chat', { method: 'POST', body: 'x'.repeat(MAX_CHAT_BODY_BYTES + 1) });
  assert.deepEqual(await readCappedJson(big), { ok: false, status: 413 });
  const small = new Request('https://metatft.cc/api/assistant/chat', { method: 'POST', body: JSON.stringify(ask('hi')) });
  assert.deepEqual(await readCappedJson(small), { ok: true, body: ask('hi') });
});

test('the widget sends strict turns with replies trimmed like the server', () => {
  const b = (role: 'user' | 'assistant', content: string, status?: ChatBubble['status']): ChatBubble => ({ id: String(uniq()), role, content, status });
  const sent = historyForRequest([
    b('user', 'q1'),
    b('assistant', '', 'error'),
    b('user', 'q2'),
    b('assistant', 'r'.repeat(5000), 'done'),
    b('user', 'q3'),
  ]);
  assert.deepEqual(sent.map((m) => m.role), ['user', 'assistant', 'user']);
  assert.equal(sent[0].content, 'q2');
  assert.equal(sent[1].content.length, ASSISTANT_LIMITS.maxHistoryReplyChars);
});

// ---------------------------------------------------------------------------
// Daily budget held before the model (P1-8)
// ---------------------------------------------------------------------------

test('the answer is reserved before the model is called and released when every model fails', async () => {
  const order: string[] = [];
  let released = 0;
  calls = [];
  respond = () => {
    order.push('fetch');
    return new Response('bad', { status: 400 });
  };
  const env = baseEnv({
    reserveAiAnswer: async () => {
      order.push('reserve');
      return { release: () => void released++ };
    },
  });
  const res = await handleAssistantChat(ask('Kayle lên đồ gì?'), meta(), env);
  assert.deepEqual(order, ['reserve', 'fetch']);
  assert.equal(res.headers.get('X-Assistant-Source'), 'fallback');
  assert.equal(released, 1);
});

test('a streamed answer releases its reservation only after its own log row is written', async () => {
  const order: string[] = [];
  respond = () => sseResponse('Kayle cầm Kiếm Súng');
  let finishWrite: (() => void) | undefined;
  const env = baseEnv({
    reserveAiAnswer: async () => ({ release: () => void order.push('release') }),
    logChat: () => {
      order.push('insert started');
      return new Promise<void>((resolve) => {
        finishWrite = () => {
          order.push('insert done');
          resolve();
        };
      });
    },
  });
  const res = await handleAssistantChat(ask('Kayle lên đồ gì?'), meta(), env);
  assert.equal(res.headers.get('X-Assistant-Source'), 'ai');
  await res.text();
  // conversationKey hashes before the insert starts
  for (let i = 0; i < 50 && !finishWrite; i++) await new Promise((r) => setTimeout(r, 1));
  assert.deepEqual(order, ['insert started'], 'the reservation is still held while the insert runs');
  finishWrite!();
  for (let i = 0; i < 50 && order.length < 3; i++) await new Promise((r) => setTimeout(r, 1));
  assert.deepEqual(order, ['insert started', 'insert done', 'release']);
});

test('a long conversation is logged as one: same key and a turn that goes on, though only the last turns are sent', async () => {
  const b = (role: 'user' | 'assistant', content: string): ChatBubble => ({ id: String(uniq()), role, content, status: 'done' });
  const history: ChatBubble[] = Array.from({ length: 6 }, (_, i) => [b('user', `câu số ${i + 1}`), b('assistant', 'ok nha')]).flat();
  const rows: Array<{ conv: string; turn: number }> = [];
  respond = () => sseResponse('ok nha');
  const reader = meta();
  for (const question of ['câu số 7', 'câu số 8']) {
    history.push(b('user', question));
    const sent = historyForRequest(history);
    assert.notEqual(sent[0].content, 'câu số 1', 'the widget sends the last turns only');
    const before = rows.length;
    const res = await handleAssistantChat({ messages: sent, ...conversationSpan(history) }, reader, baseEnv({ logChat: async (e) => void rows.push({ conv: e.conv, turn: e.turn }) }));
    await res.text();
    for (let n = 0; n < 50 && rows.length === before; n++) await new Promise((r) => setTimeout(r, 1));
    history.push(b('assistant', 'ok nha'));
  }
  assert.deepEqual(rows.map((r) => r.turn), [7, 8]);
  assert.equal(rows[0].conv, rows[1].conv);
});

test('a spent budget answers from site data without calling any model', async () => {
  calls = [];
  respond = () => sseResponse('should not be called');
  const res = await handleAssistantChat(ask('Đội hình nào dễ leo rank?'), meta(), baseEnv({ reserveAiAnswer: async () => null }));
  assert.equal(res.headers.get('X-Assistant-Source'), 'fallback');
  assert.equal(calls.length, 0);
});

test('without a shared store, answers in flight count: parallel requests cannot pass the cap', async () => {
  // First request: the model stream stays open until we end it
  const ctl: { finish?: () => void } = {};
  respond = () =>
    new Response(
      new ReadableStream<Uint8Array>({
        start(c) {
          c.enqueue(enc.encode(`data: ${JSON.stringify({ choices: [{ delta: { content: 'Ashe' } }] })}\n\n`));
          ctl.finish = () => {
            c.enqueue(enc.encode(`data: ${JSON.stringify({ choices: [{ delta: { content: '' }, finish_reason: 'stop' }] })}\n\n`));
            c.close();
          };
        },
      }),
      { status: 200 }
    );
  const env = baseEnv({ countAiAnswersSince: async () => 99 });
  const first = await handleAssistantChat(ask('Ashe lên đồ gì?'), meta(), env);
  assert.equal(first.headers.get('X-Assistant-Source'), 'ai');
  const second = await handleAssistantChat(ask('Jinx lên đồ gì?'), meta(), env);
  assert.equal(second.headers.get('X-Assistant-Source'), 'fallback', 'the 100th answer is already in flight');
  ctl.finish?.();
  assert.match(await first.text(), /Ashe/);
  respond = () => sseResponse('Jinx ok');
  const third = await handleAssistantChat(ask('Jinx cầm đồ gì?'), meta(), env);
  assert.equal(third.headers.get('X-Assistant-Source'), 'ai', 'released once the first answer ended');
  await third.text();
});

test('D1 reservation: atomic cap, release, fallback rows not counted, abandoned rows swept', async () => {
  const db = new NodeSqliteAdapter(':memory:');
  await db.ensureInitialized();
  const day = 1_000_000;
  await db.execute(
    "INSERT INTO assistant_chats (created_at, conv, turn, lang, region, path, question, answer, source, ms, complete) VALUES (?, '', 1, 'vi', 'VN2', '/', 'q', 'a', 'fallback', 1, 1)",
    [day + 1]
  );
  const a = await reserveAiAnswerRow(db, day, 2, day + 10, false);
  const b = await reserveAiAnswerRow(db, day, 2, day + 11, false);
  const c = await reserveAiAnswerRow(db, day, 2, day + 12, false);
  assert.ok(a !== null && b !== null);
  assert.equal(c, null, 'third reservation over a cap of 2');
  // The owner's chat log shows chats, not the holds of answers still streaming
  assert.deepEqual((await readAssistantChats(db, day, 50)).map((r) => r.source), ['fallback']);
  await releaseAiAnswerRow(db, a!);
  assert.notEqual(await reserveAiAnswerRow(db, day, 2, day + 13, false), null);
  // An abandoned reservation is swept once it is older than STALE_RESERVATION_MS
  const later = day + 13 + STALE_RESERVATION_MS + 1;
  assert.notEqual(await reserveAiAnswerRow(db, day, 2, later, true), null);
  const slotFor = d1AiAnswerBudget(db);
  const slot = await slotFor(day, 10);
  assert.ok(slot);
  slot.release();
  slot.release();
});

// ---------------------------------------------------------------------------
// Providers and language (P2-26, P2-32)
// ---------------------------------------------------------------------------

test('VietAPI replaces Gemini behind Workers AI when its key is set', async () => {
  calls = [];
  respond = (url) => (url.includes('cloudflare.com') ? new Response('busy', { status: 503 }) : sseResponse('ok'));
  const res = await handleAssistantChat(ask('Vayne lên đồ gì?'), meta(), baseEnv({ vietapi: { key: 'vk', model: `v-test-${uniq()}` }, geminiKey: 'gk' }));
  await res.text();
  assert.ok(calls.some((c) => c.url.startsWith('https://api.vietapi.tech/v1/chat/completions')));
  assert.ok(!calls.some((c) => c.url.includes('generativelanguage.googleapis.com')));
  calls = [];
  const viaGemini = await handleAssistantChat(ask('Zeri lên đồ gì?'), meta(), baseEnv({ geminiKey: 'gk', geminiModel: `g-test-${uniq()}` }));
  await viaGemini.text();
  assert.ok(calls.some((c) => c.url.includes('generativelanguage.googleapis.com')), 'Gemini stays the fallback without VietAPI');
});

test('a plain Latin question is answered in the page language', async () => {
  calls = [];
  respond = () => sseResponse('Hola');
  const es = await handleAssistantChat(ask('best comp for climbing?', { lang: 'en', locale: 'es' }), meta(), baseEnv());
  await es.text();
  assert.match(systemOf(calls[0]), /Spanish \(español\)/);
  calls = [];
  const en = await handleAssistantChat(ask('best comp for climbing?', { lang: 'en', locale: 'en' }), meta(), baseEnv());
  await en.text();
  assert.match(systemOf(calls[0]), /Reply in English, Challenger-level/);
  // A Vietnamese question still wins on any page
  calls = [];
  const vi = await handleAssistantChat(ask('đội nào dễ leo rank?', { lang: 'en', locale: 'es' }), meta(), baseEnv());
  await vi.text();
  assert.doesNotMatch(systemOf(calls[0]), /Spanish/);
});

test('the page script is kept in the reply even for a Latin question', async () => {
  respond = () => sseResponse('Jinx 덱 추천');
  const ko = await handleAssistantChat(ask('jinx comp?', { lang: 'en', locale: 'ko' }), meta(), baseEnv());
  assert.equal(await ko.text(), 'Jinx 덱 추천');
  // An old widget (lang only) on the same question: Hangul is still cut, as before
  const old = await handleAssistantChat(ask('jinx comp please?', { lang: 'en' }), meta(), baseEnv());
  assert.equal(await old.text(), 'Jinx  ');
});

test('page locales map to reply languages; vi/en need none', () => {
  assert.equal(parsePageLocale('pt-BR'), 'pt-br');
  assert.equal(parsePageLocale('xx'), null);
  assert.equal(pageLocaleReplyLanguage('vi'), null);
  assert.equal(pageLocaleReplyLanguage('en'), null);
  assert.deepEqual(pageLocaleReplyLanguage('th')?.scripts, ['Thai']);
});

// ---------------------------------------------------------------------------
// Duplicates, reports, intent, cut answers
// ---------------------------------------------------------------------------

test('a repeated question is refused first and on its own (P3-19)', async () => {
  const ip = `dup-${uniq()}`;
  for (let i = 0; i < 3; i++) assert.equal((await checkChatSpam(ip, 'Ahri lên đồ gì?')).ok, true);
  // The burst window (3 per 8 s) is full too: the repeat is still reported as a repeat
  const v = await checkChatSpam(ip, 'ahri  lên đồ gì??');
  assert.equal(v.ok, false);
  assert.equal(!v.ok && v.reason, 'duplicate');
  assert.equal(questionKey('Ahri lên đồ gì?'), questionKey('ahri  lên đồ gì??'));
});

test('reports: a site path only, and a cap on everyone together (P3-2)', async () => {
  assert.equal(isSitePath('/comps/x?region=VN2'), true);
  for (const bad of ['https://metatft.cc@evil.example/x', '@evil.example', '//evil.example', 'evil.example/x', '/a b', '/\\evil']) {
    assert.equal(isSitePath(bad), false, bad);
  }
  calls = [];
  respond = () => new Response('{"ok":true}', { status: 200 });
  const res = await handleAssistantReport(
    { kind: 'site', reasons: ['bug'], note: 'broken', page: 'https://metatft.cc@evil.example/x' },
    { ip: `r-${uniq()}`, userAgent: 'UA', siteOrigin: 'https://metatft.cc' },
    { telegram: { botToken: 'bot', chatId: '1' } }
  );
  assert.equal(res.status, 200);
  assert.doesNotMatch(String(calls[0]?.body?.text ?? ''), /evil/);
  let refused = 0;
  for (let i = 0; i < REPORT_GLOBAL_DAILY_MAX + 2; i++) {
    const r = await handleAssistantReport(
      { kind: 'site', reasons: ['idea'], note: `idea ${i}` },
      { ip: `g-${uniq()}` },
      { telegram: { botToken: 'bot', chatId: '1' } }
    );
    if (r.status === 429) refused++;
  }
  assert.ok(refused >= 2, `${refused} refused past the global cap`);
});

test('"đội hình mới nhất" is a tier list question, not a patch notes one (P3-20)', () => {
  for (const q of ['Đội hình mới nhất là gì?', 'meta mới nhất', 'tier list mới nhất']) assert.equal(needsOfficialNews(q), false, q);
  // "thấy đội" without marks reads "thay doi": a not-found message pasted in the chat came back with Riot's patch notes as its source
  for (const q of ['Không tìm thấy đội hình này', 'không thấy đội nào hợp', 'khong thay doi hinh do']) assert.equal(needsOfficialNews(q), false, q);
  for (const q of ['bản này thay đổi gì', 'riot co thay doi gi khong']) assert.equal(needsOfficialNews(q), true, q);
  for (const q of ['bản cập nhật mới nhất', 'đội hình mới nhất sau bản 19.1', 'patch mới nhất có gì', 'tin tức mới nhất']) {
    assert.equal(needsOfficialNews(q), true, q);
  }
});

test('an answer cut by a dropped connection ends with a visible mark (P3-20)', async () => {
  const body = new ReadableStream<Uint8Array>({
    start(c) {
      c.enqueue(enc.encode(`data: ${JSON.stringify({ choices: [{ delta: { content: 'Ashe cầm' } }] })}\n\n`));
    },
    pull(c) {
      c.error(new Error('socket hang up'));
    },
  });
  const text = await new Response(sseToTextStream(body, (e) => (e as { choices: Array<{ delta: { content: string } }> }).choices[0].delta.content)).text();
  assert.equal(text, `Ashe cầm${CUT_MARK}`);
});

// ---------------------------------------------------------------------------
// Patch bubble (P2-10)
// ---------------------------------------------------------------------------

test('the patch bubble opens by itself only on wide screens outside the tool pages', () => {
  assert.equal(patchBubbleMayAutoOpen('/', 1280), true);
  assert.equal(patchBubbleMayAutoOpen('/news/ban-cap-nhat-dtcl-19-1', 1440), true);
  assert.equal(patchBubbleMayAutoOpen('/', 639), false);
  assert.equal(patchBubbleMayAutoOpen('/', 844, 390), false, 'phone held sideways');
  assert.equal(patchBubbleMayAutoOpen('/', 820, 1180), true, 'tablet');
  for (const path of ['/team-builder', '/tools', '/roll-academy', '/en/tools', '/ko/team-builder', '/xep-doi-hinh']) {
    assert.equal(patchBubbleMayAutoOpen(path, 1440), false, path);
  }
});
