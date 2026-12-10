// Mechanical checks a translation must pass before it is stored (src/lib/articles/article-translator.ts).
// Run: npm run test:article-translator
import assert from 'node:assert/strict';
import test from 'node:test';
import { callArticleLlm, isArticleLlmConfigured } from '../src/lib/articles/article-llm';
import { languageProblem, splitSections, translationProblems } from '../src/lib/articles/article-translator';

const SRC = [
  '## Điểm chính',
  '',
  '1. **Lên cấp 8 đắt lại**: XP 56 ⇒ 60, xem [bảng XP](/news/kinh-nghiem-len-cap-dtcl) vào ngày 2/12.',
  '',
  '| Trang bị | Thay đổi |',
  '| --- | --- |',
  '| Kiếm Tử Thần | SMCK 55% ⇒ 60%; Bỏ Khuếch Đại Sát Thương |',
].join('\n');

const EN = [
  '## Key points',
  '',
  '1. **Level 8 costs more again**: XP 56 ⇒ 60, see the [XP table](/news/kinh-nghiem-len-cap-dtcl) on December 2.',
  '',
  '| Item | Change |',
  '| --- | --- |',
  '| Deathblade | AD 55% ⇒ 60%; Removed Damage Amp |',
].join('\n');

test('a faithful translation passes (dates may change format)', () => {
  assert.deepEqual(translationProblems(SRC, EN, 'en'), []);
});

test('a changed link target, a lost number or a dropped row is caught', () => {
  assert.match(translationProblems(SRC, EN.replace('/news/kinh-nghiem-len-cap-dtcl', '/en/news/x'), 'en').join(), /link targets/);
  assert.match(translationProblems(SRC, EN.replace('55%', '50%'), 'en').join(), /numbers missing: 55/);
  assert.match(translationProblems(SRC, EN.split('\n').slice(0, -1).join('\n'), 'en').join(), /table rows/);
  assert.match(translationProblems(SRC, EN.replace(' ⇒ 60%', ' 60%'), 'en').join(), /"⇒"/);
});

test('the source handed back untranslated is rejected', () => {
  assert.match(languageProblem('ko', SRC) ?? '', /not in the target language/);
  assert.match(languageProblem('en', SRC) ?? '', /still contains Vietnamese/);
  assert.equal(languageProblem('ko', '레벨 8이 다시 비싸졌습니다. 경험치가 56에서 60으로 늘어났고, 아이템 변경도 있습니다.'), null);
});

test('long bodies split on h2 boundaries only', () => {
  const body = ['## A', 'x'.repeat(50), '## B', 'y'.repeat(50), '## C', 'z'.repeat(50)].join('\n');
  const chunks = splitSections(body, 120);
  assert.ok(chunks.length >= 2);
  assert.ok(chunks.every((c) => c.startsWith('## ')));
  assert.equal(chunks.join('\n'), body);
});

test('a single heading or a few names left in Vietnamese are caught line by line', () => {
  const body = ['## Key points', '', 'Level 8 costs more again: XP 56 ⇒ 60 this patch, as described by Riot in the notes.'].join('\n');
  const src = ['## Điểm chính', '', 'Lên cấp 8 đắt lại: XP 56 ⇒ 60 ở bản này, như Riot viết trong ghi chú.'].join('\n');
  assert.deepEqual(translationProblems(src, body, 'en'), []);
  assert.match(translationProblems(src, body.replace('## Key points', '## Nâng Cấp'), 'en').join(), /Vietnamese left untranslated/);
  assert.match(translationProblems(src, body.replace('Level 8', 'Đồ Tể và Tốc Kích level 8'), 'en').join(), /Vietnamese/);
});

test('a set or mechanic name the source uses must come out as the official name', () => {
  const src = 'Bản 18.1 mở màn **Mùa 18: Đại Ngàn Kỳ Bí** cùng các Tinh Linh trong cửa hàng.';
  const good = 'Patch 18.1 opens **Set 18: Enchanted Wilds** with Wisps in the shop.';
  assert.deepEqual(translationProblems(src, good, 'en'), []);
  // The model once wrote the next set's name here, and its own word for Wisps
  const swapped = 'Patch 18.1 opens **Set 19: Prismatic Tour** with Spirits in the shop.';
  assert.match(translationProblems(src, swapped, 'en').join(), /official names missing.*Enchanted Wilds.*Wisp/);
  assert.match(translationProblems(src, '18.1 패치는 **시즌 18: 신비의 숲**과 상점의 정령을 엽니다.', 'ko').join(), /수호령/);
  assert.deepEqual(translationProblems(src, 'O patch 18.1 abre o **Set 18: Selvas Encantadas** com Fogos-Fátuos na loja.', 'pt-br'), []);
});

test('a local model (claude -p in scripts) is tried first; its failure is named and the next provider decides', async () => {
  const seen: string[] = [];
  const ok = { name: 'claude:sonnet', call: async (system: string, user: string) => (seen.push(`${system}|${user}`), '{"body":"x"}') };
  assert.equal(isArticleLlmConfigured({ local: ok }), true);
  assert.equal(await callArticleLlm({ local: ok }, 'sys', 'user'), '{"body":"x"}');
  assert.deepEqual(seen, ['sys|user']);
  const bad = { name: 'claude:sonnet', call: async () => Promise.reject(new Error('exit 1: usage limit')) };
  await assert.rejects(callArticleLlm({ local: bad }, 's', 'u'), /^Error: LLM failed: claude:sonnet exit 1: usage limit$/);
  assert.equal(isArticleLlmConfigured({}), false, 'no Claude, no key: nothing configured (the paid model needs --paid-fallback)');
});
