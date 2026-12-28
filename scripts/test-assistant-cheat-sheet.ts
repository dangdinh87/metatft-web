/** Choncc answers what /cheat-sheet shows: the right table for each question, and none for unrelated ones. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildFocusText } from '../src/lib/assistant/assistant-api-handlers';
import { asksCheatSheet, buildCheatSheetFocus, buildGameNumbers } from '../src/lib/assistant/assistant-cheat-sheet';
import { buildAssistantKnowledge, buildFallbackReply } from '../src/lib/assistant/assistant-knowledge';
import { buildAssistantSystemPrompt } from '../src/lib/assistant/assistant-prompt';

const ask = (...asked: string[]) => asked.flatMap((content, i) => [...(i ? [{ role: 'assistant' as const, content: '…' }] : []), { role: 'user' as const, content }]);
const focus = (lang: 'vi' | 'en', ...asked: string[]) => buildCheatSheetFocus(ask(...asked), lang);

test('the rules asked most are always in DATA', () => {
  const n = buildGameNumbers('vi');
  for (const part of ['7→8 60', '2-2+ 5', 'max +5 (at 50)', '2–4 in a row +1', '5 in a row +2', '6+ in a row +3', 'stage 5: 10', 'augments 2-1, 3-2, 4-2', '2-4, 3-4, 4-4', '1-2, 1-3, 1-4', '2-1: Bạc 26% / Vàng 65% / Kim Cương 9%'])
    assert.ok(n.includes(part), `${part}\n${n}`);
  const system = buildAssistantSystemPrompt({ lang: 'vi', path: '/', knowledge: buildAssistantKnowledge([], 'vi') });
  assert.ok(system.includes(n) && system.includes('[Cheat sheet](/cheat-sheet)'));
});

test('XP between two levels is added up for the model', () => {
  assert.match(focus('vi', 'từ cấp 6 lên cấp 8 tốn bao nhiêu vàng'), /36 \+ 60 = 96 XP, mua hết tốn 96 vàng/);
  assert.match(focus('vi', 'lên 8 cần bao nhiêu xp'), /cấp 7 lên cấp 8: 60 XP/);
  assert.match(focus('en', 'how much xp to reach level 9'), /level 8 to 9: 68 XP/);
  assert.equal(focus('vi', 'lên 8 ở 4-1 thì roll tìm ai'), '');
});

test('orbs: only the colour and stage asked about', () => {
  const gold = focus('vi', 'cầu vàng giai đoạn 4 ra gì');
  assert.match(gold, /giai đoạn 4 trở đi.*21% 13 vàng, 1 tướng 5 vàng/);
  assert.ok(!gold.includes('giai đoạn 2–3') && !gold.includes('Cầu bạc'), gold);
  assert.match(focus('en', 'what is in a prismatic orb'), /Prismatic orb.*2 artifact anvils/);
  assert.match(focus('vi', 'cầu vàng ra gì', 'còn giai đoạn 2 thì sao'), /giai đoạn 2–3/);
});

test('encounters: one by name or host, all of them when asked in general', () => {
  const one = focus('vi', 'kỳ ngộ Teemo là gì');
  assert.match(one, /Gói Đổi Lại \(Teemo\): 4\.5%/);
  assert.ok(!one.includes('Malzahar'));
  assert.equal(focus('vi', 'tỉ lệ các kì ngộ').match(/%, /g)?.length, 25);
  for (const q of ['đầm cua là gì', 'tiệc cua rơi gì']) assert.match(focus('vi', q), /Tiệc Cua \(Đầm Cua\).*4\.5%/, q);
  assert.match(focus('vi', 'Khúc cao trào nâng cấp là sao'), /Bạc, Vàng, Kim Cương/);
});

test('carousel, monsters, augment tiers and trait rewards', () => {
  assert.match(focus('vi', 'vòng đi chợ 5-4 có gì'), /5-4: 50% Trang bị hoàn chỉnh ngẫu nhiên/);
  assert.ok(!focus('vi', 'vòng đi chợ 5-4 có gì').includes('6-4:'));
  assert.match(focus('vi', 'đánh quái 2-7 rơi đồ gì'), /giai đoạn 2, cả phòng giống nhau: 17\.7% 3 mảnh trang bị \+ 1 cầu bạc/);
  assert.match(focus('vi', 'lõi đầu bạc thì tỉ lệ lõi sau ra kim cương bao nhiêu'), /Lõi đầu bậc Bạc thì Lõi thứ hai: Bạc 36% \/ Vàng 61% \/ Kim Cương 4%/);
  assert.match(focus('vi', 'hyperpop thưởng gì'), /3\.750 = 80 vàng, mọi trang bị thành Ánh Sáng/);
  assert.match(focus('en', '8-bit score rewards'), /1,000,000 = 9 Champion Duplicators/);
});

test('questions about comps, items and champions get no cheat sheet table', () => {
  for (const q of ['món này đi cho tướng nào', 'xong rồi đồ cho ai', 'lõi vàng nào mạnh', 'siêu sao là ai', 'đội nào dễ leo rank', 'Ahri lên đồ gì', 'mở màn hình không được', 'câu này sai rồi', 'best Jinx items', 'Kobuko cần 3 sao không'])
    assert.equal(asksCheatSheet(ask(q)), false, q);
});

test('the handler puts the tables in FOCUS, and the reply without AI links the page', () => {
  assert.match(buildFocusText(ask('cầu bạc ra gì'), '/', [], [], new Map(), 'vi'), /Cầu bạc/);
  assert.match(buildFallbackReply('cầu bạc ra gì', [], 'vi'), /\(\/cheat-sheet\)/);
  assert.ok(!buildFallbackReply('đội nào mạnh', [], 'vi').includes('/cheat-sheet'));
});
