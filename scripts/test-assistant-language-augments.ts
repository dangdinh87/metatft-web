/**
 * Choncc: reply language from the question's script, and augments named in a question.
 * Cases are real questions from 08/12/2026. Run: npm run test:assistant-language
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { detectReplyLanguage } from '../src/lib/assistant/reply-language';
import { buildAugmentFocusBlock, findFocusAugments } from '../src/lib/assistant/assistant-focus';
import { buildAssistantSystemPrompt } from '../src/lib/assistant/assistant-prompt';

const ask = (content: string) => [{ role: 'user' as const, content }];

test('Korean question → Korean, even on the English site', () => {
  assert.equal(detectReplyLanguage('battle of bands 증강은 어떻게 발동시키는 거야?')?.code, 'ko');
  assert.equal(detectReplyLanguage('한국어로 말해')?.code, 'ko');
});

test('other scripts', () => {
  assert.equal(detectReplyLanguage('このオーグメントはどう発動する？')?.code, 'ja');
  assert.equal(detectReplyLanguage('现在最强的阵容是什么')?.code, 'zh');
  assert.equal(detectReplyLanguage('ตอนนี้คอมพ์ไหนแรงสุด')?.code, 'th');
  assert.equal(detectReplyLanguage('какая сборка сейчас лучшая')?.code, 'ru');
});

test('Vietnamese with accents → vi; plain Latin keeps the site language', () => {
  assert.equal(detectReplyLanguage('Đội hình nào mạnh nhất bây giờ?')?.code, 'vi');
  assert.equal(detectReplyLanguage('What is the best comp right now?'), null);
  assert.equal(detectReplyLanguage('graves syke'), null);
  assert.equal(detectReplyLanguage('Kaisa'), null);
});

test('a pasted foreign name inside a Vietnamese question does not switch the language', () => {
  assert.equal(detectReplyLanguage('Bài 发明项目 Renekton chơi sao vậy bạn, mình mới tập chơi')?.code, 'vi');
});

test('augment named in a question, even without "the"', () => {
  assert.deepEqual(findFocusAugments(ask('battle of bands 증강은 어떻게 발동시키는 거야?')), ['DA_BattleOfTheBands']);
  assert.deepEqual(findFocusAugments(ask('Ban Nhạc Đại Chiến kích hoạt sao')), ['DA_BattleOfTheBands']);
});

test('longest augment name wins ("Băng Trộm II+" over "Băng Trộm")', () => {
  assert.deepEqual(findFocusAugments(ask('Băng Trộm II+ có ngon không')), ['DA_BandOfThievesIIPlus']);
});

test('ordinary questions name no augment', () => {
  for (const q of ['Đội hình nào mạnh nhất bây giờ?', 'Kayle lên đồ gì?', 'Sao tôi toàn top 8, nên làm gì?', 'Vayne', 'graves syke']) {
    assert.deepEqual(findFocusAugments(ask(q)), [], q);
  }
});

test('augment focus line carries the effect, tier and stages', () => {
  const block = buildAugmentFocusBlock(['DA_BattleOfTheBands'], 'en');
  assert.match(block, /Battle of the Bands/);
  assert.match(block, /2 or more active Bands/);
  assert.match(block, /Gold/);
  assert.match(block, /3-2, 4-2/);
  assert.match(block, /not enough games/);
  assert.match(buildAugmentFocusBlock(['DA_BattleOfTheBands'], 'vi'), /Ban Nhạc Đại Chiến.*bậc Vàng/);
});

test('prompt states the detected reply language and drops the vi/en rule', () => {
  const p = buildAssistantSystemPrompt({ lang: 'en', replyLanguage: 'Korean (한국어)', knowledge: '' });
  assert.match(p, /reply ENTIRELY in Korean \(한국어\)/);
  assert.doesNotMatch(p, /Reply in English, Challenger-level/);
  const plain = buildAssistantSystemPrompt({ lang: 'en', knowledge: '' });
  assert.match(plain, /Reply in English, Challenger-level/);
});
