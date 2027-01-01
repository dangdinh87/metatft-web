/**
 * What Choncc understands of a question and what it is given to answer with. Graded on the 129 answers of 20/12–26/12/2026:
 * 52% met the question, 25% partly, 23% not. Most misses were names it did not recognise ("moder", half an augment's
 * name, "tai to mặt lớn") or facts the site had and the prompt did not (who wears an emblem, which comp a Hero Augment
 * leads to). The wordings below are ours, not readers'.
 * Bundled without a stand-in for import.meta.glob on purpose: the assistant runs in the Worker, where a browser module
 * among its imports (tx.ts) would take the whole site down at start-up; here it fails the suite.
 * Run: npm run test:assistant-question-reader
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { playableChampions, tftData } from '../src/data/gameData';
import type { MetaComp } from '../src/types/tft';
import type { UnitItemInsight } from '../src/lib/stats/insights-types';
import { findFocusChampions, guessUnclearChampions } from '../src/lib/assistant/assistant-focus';
import { readQuestion } from '../src/lib/assistant/assistant-question-reader';
import { buildFocusText } from '../src/lib/assistant/assistant-api-handlers';
import { buildAssistantKnowledge } from '../src/lib/assistant/assistant-knowledge';
import { buildAssistantSystemPrompt } from '../src/lib/assistant/assistant-prompt';
import { detectReplyLanguage } from '../src/lib/assistant/reply-language';
import type { AssistantChatMessage } from '../src/lib/assistant/assistant-shared-types';

const ask = (...questions: string[]): AssistantChatMessage[] =>
  questions.flatMap((content, i) => [{ role: 'user' as const, content }, ...(i < questions.length - 1 ? [{ role: 'assistant' as const, content: 'Ok nha.' }] : [])]);
const byEn = <T extends { nameEn?: string; name: string; apiName: string }>(list: T[], nameEn: string): string => {
  const e = list.find((x) => x.nameEn === nameEn);
  assert.ok(e, nameEn);
  return e.apiName;
};
const champ = (n: string) => byEn(playableChampions, n);
const item = (n: string) => byEn(tftData.items, n);
const trait = (n: string) => byEn(tftData.traits, n);
const augment = (vi: string) => {
  const a = tftData.augments.find((x) => x.name === vi);
  assert.ok(a, vi);
  return a.apiName;
};

type UnitSpec = string | [name: string, items: string[], extra?: { stars?: number; row?: number }];
function comp(id: string, units: UnitSpec[], extra: Partial<MetaComp> = {}): MetaComp {
  return {
    id,
    name: id,
    subtitle: '',
    tier: 'A',
    playstyle: 'Fast 8',
    difficulty: 'Trung bình',
    avgPlace: 4.1,
    top4Rate: 55,
    winRate: 12,
    pickRate: 2,
    units: units.map((u, i) => {
      const [name, items, x] = typeof u === 'string' ? [u, [], {}] : [u[0], u[1], u[2] ?? {}];
      return { champId: champ(name), row: x.row ?? 0, col: i % 7, stars: x.stars ?? 2, items: items.map(item) };
    }),
    earlyUnits: [],
    carouselPriority: [],
    bestAugments: [],
    guide: [],
    tags: [],
    gamesSampled: 900,
    analysedBoards: 900,
    ...extra,
  } as MetaComp;
}
const focus = (messages: AssistantChatMessage[], comps: MetaComp[], opts: { path?: string; insights?: Map<string, UnitItemInsight | null>; lang?: 'vi' | 'en' } = {}) =>
  buildFocusText(messages, opts.path ?? '/', findFocusChampions(messages, opts.path ?? '/'), comps, opts.insights ?? new Map(), opts.lang ?? 'vi');
const lineWith = (text: string, needle: string): string => text.split('\n').find((l) => l.includes(needle)) ?? '';

/* ---------------- Names ---------------- */

test('nicknames, short forms and slips the search box knows are known here too', () => {
  assert.deepEqual(readQuestion(ask('moder lên đồ sao')).units, [champ('Mordekaiser')]);
  assert.deepEqual(findFocusChampions(ask('moder lên đồ sao'), '/'), [champ('Mordekaiser')]);
  assert.deepEqual(guessUnclearChampions(ask('moder lên đồ sao')), []);
  assert.deepEqual(readQuestion(ask('đang cầm ấn trưe damge')).items, [item('True Damage Emblem')]);
  assert.deepEqual(readQuestion(ask('chơi hearstel còn ngon không')).traits, [trait('Heartsteel')]);
});

test('names players gave the season: "tai to mặt lớn" is Hitmaker, "anh hùng sấm sét" is Kennen’s augment', () => {
  assert.deepEqual(readQuestion(ask('nhặt được ấn tai to mặt lớn')).items, [item('Hitmaker Emblem')]);
  assert.deepEqual(readQuestion(ask('tộc tai to mặt lớn có ai')).traits, [trait('Hitmaker')]);
  const r = readQuestion(ask('gặp anh hùng sấm sét thì lấy không'));
  assert.deepEqual(r.augments, [augment('Anh Chàng Sấm Sét')]);
  assert.deepEqual(r.units, [champ('Kennen')]);
});

test('part of an augment’s name after "lõi" (often typed "lỗi") is that augment', () => {
  assert.deepEqual(readQuestion(ask('gặp lõi sơ khai có nên lấy')).augments, [augment('Bài Học Sơ Khai')]);
  assert.deepEqual(readQuestion(ask('lỗi sơ khai là sao')).augments, [augment('Bài Học Sơ Khai')]);
  const long = readQuestion(ask('ra lõi không nhìn thấy sân khấu'));
  assert.deepEqual(long.augments, [augment('Tibbers! Tôi Không Thể Nhìn Thấy Sân Khấu')]);
  assert.deepEqual(long.units, [champ('Annie')]);
  // Words every other augment has, or none has
  assert.deepEqual(readQuestion(ask('lõi kim cương nào ngon')).augments, []);
  assert.deepEqual(readQuestion(ask('chọn lõi nâng cấp nào')).augments, []);
  assert.deepEqual(readQuestion(ask('lõi mới bản này có gì')).augments, []);
});

test('a Hero Augment asked for by its champion', () => {
  const r = readQuestion(ask('có lõi annie rồi làm gì tiếp'));
  assert.deepEqual(r.units, [champ('Annie')]);
  assert.deepEqual(r.augments, [augment('Tibbers! Tôi Không Thể Nhìn Thấy Sân Khấu')]);
});

test('traits listed after "ấn" are emblems too', () => {
  assert.deepEqual(readQuestion(ask('trong tay có ấn jazz, rock và heartsteel')).items, [item('Jazz Emblem'), item('Rock Emblem'), item('Heartsteel Emblem')]);
  const r = readQuestion(ask('ấn jazz bỏ vào bài pentakill được không'));
  assert.deepEqual([r.items, r.traits], [[item('Jazz Emblem')], [trait('Pentakill')]]);
});

test('one or two letters are no name unless they are exactly one', () => {
  const none = readQuestion(ask('lõi s nào ngon'));
  assert.deepEqual([none.units, none.items, none.traits, none.augments], [[], [], [], []]);
  assert.deepEqual(readQuestion(ask('Đồ')).traits, []);
  assert.deepEqual(readQuestion(ask('mf cầm gì')).units, [champ('Miss Fortune')]);
});

test('a question that names nothing is about what was asked before', () => {
  const r = readQuestion(ask('ấn rock chơi gì', 'còn bài nào khác không', 'chơi sao'));
  assert.deepEqual(r.items, [item('Rock Emblem')]);
  assert.equal(r.earlier, true);
  assert.deepEqual(readQuestion(ask('ấn rock chơi gì', 'pentakill thì sao')).items, []);
  assert.match(focus(ask('ấn rock chơi gì', 'chơi sao'), []), /Ấn Rock/);
});

/* ---------------- Facts ---------------- */

test('an emblem comes with who wears it, and never for a champion that has the trait already', () => {
  const comps = [
    comp('Cổ Điển Jhin', ['Jhin', 'Nasus'], {
      emblemUse: [{ itemId: item('Slayer Emblem'), boards: 110, copies: 110, countedBy: 'copy', share: 0.15, holders: [{ unitId: champ('Jhin'), copies: 100, items: [item('Slayer Emblem'), item('Infinity Edge')] }, { unitId: champ('Viego'), copies: 8 }] }],
    }),
  ];
  const wearers = lineWith(focus(ask('nhặt được ấn đồ tể'), comps), 'hay đeo');
  assert.match(wearers, /Jhin.*Cổ Điển Jhin.*Vô Cực Kiếm/);
  assert.doesNotMatch(wearers, /Viego/, 'Viego is a Slayer');
  assert.doesNotMatch(wearers, /110|100/, 'no sample sizes');
  const own = lineWith(focus(ask('nhặt được ấn đồ tể'), comps), 'đã có sẵn');
  assert.match(own, /Viego/);
});

test('a champion and an emblem asked together: the comp where that champion wears it comes first', () => {
  const use = (unit: string, copies: number) => [{ itemId: item('Slayer Emblem'), boards: copies, copies, countedBy: 'copy' as const, share: 0.1, holders: [{ unitId: champ(unit), copies }] }];
  const comps = [comp('Bài Jhin', ['Jhin'], { emblemUse: use('Jhin', 200) }), comp('Bài Morde', ['Mordekaiser'], { emblemUse: use('Mordekaiser', 40) })];
  assert.match(lineWith(focus(ask('cho moder đeo ấn đồ tể được không'), comps), 'hay đeo'), /hay đeo[^:]*: Mordekaiser/);
});

test('several emblems: the comps that run most of their traits', () => {
  const comps = [comp('Chỉ Rock', ['Swain', 'Camille', 'Olaf']), comp('Cả hai', ['Swain', 'Camille', 'Olaf', 'Lucian', 'Galio'])];
  const line = lineWith(focus(ask('có ấn rock với ấn jazz'), comps), 'nhiều Ấn');
  assert.match(line, /Cả hai/);
  assert.doesNotMatch(line, /Chỉ Rock/);
});

test('a Hero Augment leads to the comp built on it', () => {
  const comps = [comp('Vệ Sĩ Kennen', [['Kennen', ["Rabadon's Deathcap", 'Jeweled Gauntlet', 'Blue Buff']], 'Jax'])];
  assert.match(focus(ask('lõi kennen đánh gì'), comps), /xây quanh lõi này[^\n]*Vệ Sĩ Kennen/);
  assert.doesNotMatch(focus(ask('lõi kennen đánh gì'), comps), /không đội hình meta nào gợi ý lõi này/);
});

test('an augment that hands out an item comes with who holds that item', () => {
  const comps = [comp('Bài Seraphine', [['Seraphine', ["Archangel's Staff", 'Blue Buff']]])];
  assert.match(focus(ask('lõi trượng đại thiên sứ cho ai'), comps), /lõi này cho[^\n]*Quyền Trượng Thiên Thần[^\n]*Seraphine/);
});

test('a champion and an item together: that item’s numbers on that champion', () => {
  const id = champ('Aphelios');
  const row = (i: string, avgPlace: number, pickRate = 10) => ({ id: item(i), avgPlace, top4Rate: 55, pickRate, games: 500 });
  const insights = new Map([[id, { avgPlace: 4.4, items: [row('Infinity Edge', 4.2), row('Last Whisper', 4.6, 2)], builds: [{ items: [item('Last Whisper'), item('Infinity Edge'), item("Guinsoo's Rageblade")], avgPlace: 4.5, top4Rate: 50, pickRate: 0.6, games: 60 }] } as unknown as UnitItemInsight]]);
  const text = focus(ask('aphelios cầm cung xanh ổn không'), [], { insights });
  assert.match(lineWith(text, 'món đang hỏi'), /Cung Xanh[^\n]*4\.60/);
});

test('units in hand early: comps they lead first, then comps that open with them', () => {
  const comps = [
    comp('Bài Ahri', ['Jax', 'Ahri'], { avgPlace: 3.9 }),
    comp('Vệ Sĩ Jax', [['Jax', ['Infinity Edge', 'Blue Buff', "Titan's Resolve"], { stars: 3 }], 'Kennen'], { avgPlace: 4.5 }),
    comp('Mở bằng Yunara', ['Jinx', 'Ahri'], { earlyUnits: [champ('Yunara')] }),
  ];
  const text = focus(ask('vòng 1 ra 2 jax'), comps);
  assert.ok(text.indexOf('Vệ Sĩ Jax') < text.indexOf('Bài Ahri'), text);
  assert.match(lineWith(text, 'Vệ Sĩ Jax'), /chủ lực/);
  assert.match(lineWith(focus(ask('có yunara sớm'), comps), 'mở đầu'), /Mở bằng Yunara/);
});

test('where a champion stands', () => {
  const comps = [comp('Bài Annie', [['Annie', [], { row: 3 }], ['Tibbers', [], { row: 0 }]])];
  assert.match(lineWith(focus(ask('tibbers đứng đâu'), comps), 'Bài Annie'), /hàng đầu/);
  assert.match(lineWith(focus(ask('annie đứng đâu'), comps), 'Bài Annie'), /hàng cuối/);
});

test('a contested lobby: the good comps few people play', () => {
  const comps = [comp('Đông', ['Ahri'], { contested: 'Cao', tier: 'S', avgPlace: 4 }), comp('Vắng', ['Jinx'], { contested: 'Thấp', tier: 'S', avgPlace: 4.2 }), comp('Vắng yếu', ['Zoe'], { contested: 'Thấp', tier: 'D', avgPlace: 5.4 })];
  for (const q of ['bị trùng bài hoài', 'nhiều người tranh quá', 'bai nao it dung hang']) {
    const line = lineWith(focus(ask(q), comps), 'ít người chơi');
    assert.match(line, /Vắng/, q);
    assert.doesNotMatch(line, /Đông|Vắng yếu/, q);
  }
  assert.doesNotMatch(focus(ask('dùng hàng nào'), comps), /ít người chơi/);
});

test('"N tộc" and augments that count traits: the comps with the most active traits', () => {
  const comps = [comp('Ít tộc', ['Ahri']), comp('Nhiều tộc', ['Swain', 'Camille', 'Kayle', 'Lucian', 'Galio', 'Jax', 'Yunara', 'Kennen'])];
  assert.match(lineWith(focus(ask('bài nào kích được 9 tộc'), comps), 'nhiều tộc/hệ nhất'), /: Nhiều tộc/);
  assert.match(focus(ask('lõi thứ hạng tộc hệ'), comps), /nhiều tộc\/hệ nhất/);
});

test('"tộc kim cương": the traits with a prismatic breakpoint', () => {
  const line = lineWith(focus(ask('muốn kích mốc kim cương của tộc'), []), 'mốc Kim Cương');
  assert.match(line, /K\/DA[^;]*21/);
  assert.match(line, /Ionic Spark[^;]*10/);
});

test('a trait comes with how far it goes: champions it has, and the most a listed comp fields', () => {
  const text = focus(ask('làm sao lên mốc 7 pentakill'), [comp('Ba penta', ['Kayle', 'Olaf', 'Viego'])]);
  assert.match(text, /chỉ có 7 tướng/);
  assert.match(text, /nhiều nhất[^\n]*3/);
});

test('artifacts a champion holds', () => {
  const comps = [comp('Bài Morde', ['Mordekaiser'], { artifactUse: [{ itemId: item('Rapid Firecannon'), boards: 19, share: 0.02, lift: 2.5, holders: [{ champId: champ('Mordekaiser'), games: 19 }] }] })];
  assert.match(lineWith(focus(ask('moder hợp tạo tác nào'), comps), 'Tạo Vật hay cầm'), /Đại Bác Liên Thanh/);
});

test('the comp the reader is on, or names, comes in full', () => {
  const comps = [comp('s19-illbeats-draven', [['Draven', ['Infinity Edge', "Titan's Resolve"], { row: 3 }], 'Ekko'], { name: 'Illbeats Draven', contested: 'Cao', bestAugments: [augment('Băng Trộm')], earlyUnits: [champ('Jax')], guide: ['Lên cấp: Cấp 8 @ 4-2'] })];
  for (const text of [focus(ask('lõi'), comps, { path: '/comps/s19-illbeats-draven' }), focus(ask('illbeats draven chơi sao'), comps)]) {
    assert.match(text, /đội hình đang hỏi: Illbeats Draven/);
    assert.match(text, /lõi gợi ý[^\n]*\[Băng Trộm\]\(\/augments\/|lõi gợi ý[^\n]*Băng Trộm \/augments\//);
    assert.match(text, /nhiều người chơi/);
    assert.match(text, /mở đầu[^\n]*Jax/);
  }
});

test('names in one question that go together: the comps that have them all', () => {
  const comps = [comp('Chỉ Jhin', ['Jhin']), comp('Jhin và Nasus', ['Jhin', 'Nasus'])];
  const line = lineWith(focus(ask('jhin chơi chung nasus'), comps), 'có đủ');
  assert.match(line, /Jhin và Nasus/);
  assert.doesNotMatch(line, /Chỉ Jhin/);
});

test('a champion next to a trait it does not have: that trait’s emblem, and whether it wears it', () => {
  const comps = [comp('Jhin đeo ấn', ['Jhin'], { emblemUse: [{ itemId: item('Slayer Emblem'), boards: 30, share: 0.2, holders: [{ unitId: champ('Jhin'), copies: 30, items: [item('Slayer Emblem'), item('Infinity Edge')] }] }] } as unknown as Partial<MetaComp>)];
  const text = focus(ask('jhin đồ tể'), comps);
  assert.match(text, /Ấn Đồ Tể \/items\//);
  assert.match(lineWith(text, 'hay đeo Ấn này'), /Jhin/);
  // Its own trait needs no emblem
  assert.doesNotMatch(focus(ask('jhin cổ điển'), comps), /Ấn Cổ Điển \/items\//);
});

test('"lõi này", "món này": the one of the question before, next to what the new question names', () => {
  const chat = ask('lõi băng trộm hay không', 'kennen có hợp lõi này không');
  assert.deepEqual(readQuestion(chat).augments, [augment('Băng Trộm')]);
  assert.deepEqual(readQuestion(chat).units, [champ('Kennen')]);
  assert.deepEqual(readQuestion(ask('vô cực kiếm ghép sao', 'jinx cầm món này được không')).items, [item('Infinity Edge')]);
  // Nothing to point at, or a name of its own
  assert.deepEqual(readQuestion(ask('kennen có hợp lõi này không')).augments, []);
  assert.deepEqual(readQuestion(ask('lõi băng trộm hay không', 'còn kennen thì sao')).augments, []);
});

test('a trait named after a question about its emblem is still the emblem', () => {
  const chat = ask('đang có ấn hát chính với ấn đồ tể', 'bài đó dùng được hát chính không');
  assert.deepEqual(readQuestion(chat).items, [item('Frontman Emblem')]);
  assert.match(focus(chat, []), /KHÔNG đưa Ấn cho[^\n]*Shyvana/);
  assert.deepEqual(readQuestion(ask('đồ tể mốc mấy', 'còn hát chính thì sao')).items, []);
});

test('"bài này" next to a name: the comp of the last answer', () => {
  const comps = [comp('s19-illbeats-draven', ['Draven', 'Ekko'], { name: 'Illbeats Draven' }), comp('s19-khac', ['Jhin'], { name: 'Bài Khác' })];
  const chat: AssistantChatMessage[] = [
    { role: 'user', content: 'nên chơi gì' },
    { role: 'assistant', content: 'Chơi [Illbeats Draven](/comps/s19-illbeats-draven) nha.' },
    { role: 'user', content: 'jinx có vào bài này được không' },
  ];
  assert.match(focus(chat, comps), /đội hình đang hỏi: Illbeats Draven/);
});

test('a champion on no final board: the comps that add it, else those that run its traits', () => {
  const option = comp('Bài thêm Sona', ['Jhin'], { optionUnits: [{ champId: champ('Sona'), share: 0.2 }] });
  assert.match(lineWith(focus(ask('sona chơi bài nào'), [option]), 'thay hoặc thêm'), /Bài thêm Sona/);
  const rockers = playableChampions.filter((c) => c.nameEn !== 'Varus' && c.traitsEn?.includes('Rock')).slice(0, 4).map((c) => c.nameEn!);
  const line = lineWith(focus(ask('varus chơi bài nào'), [comp('Bài cùng tộc', rockers), comp('Bài lạ', ['Jax'])]), 'cùng tộc/hệ');
  assert.match(line, /Bài cùng tộc/);
  assert.doesNotMatch(line, /Bài lạ/);
});

/* ---------------- Second round: still wrong when the same questions were asked again ---------------- */

test('the prismatic line says plainly which traits have one (read as "none" on the first try)', () => {
  assert.match(lineWith(focus(ask('muốn kích mốc kim cương của tộc'), []), 'mốc Kim Cương'), /^- muốn kích mốc Kim Cương của tộc\/hệ: /);
});

test('the middle rows are named too', () => {
  const comps = [comp('Bài', [['Tibbers', ['Gargoyle Stoneplate', "Warmog's Armor", 'Spirit Visage'], { row: 1 }], ['Annie', ['Jeweled Gauntlet'], { row: 2 }]])];
  assert.match(lineWith(focus(ask('tibbers xếp chỗ nào'), comps), 'trong đội hình'), /đứng hàng 2\/4/);
  assert.match(lineWith(focus(ask('annie xếp chỗ nào'), comps), 'trong đội hình'), /đứng hàng 3\/4/);
});

test('the one comp with everything named comes in full: openers, levels, who holds what', () => {
  const comps = [comp('Bài đủ', [['Jhin', ['Infinity Edge', 'Last Whisper', 'Spear of Shojin']], 'Nasus'], { earlyUnits: [champ('Jax')], guide: ['Lên cấp: Cấp 8 @ 4-2'] }), comp('Bài thiếu', ['Jhin'])];
  const text = focus(ask('đầu game bài jhin nasus thế nào'), comps);
  assert.match(text, /đội hình khớp nhất: Bài đủ/);
  assert.match(text, /mở đầu bằng: Jax/);
  // Nothing has both: no comp is "the one"
  assert.doesNotMatch(focus(ask('jhin với ahri'), comps), /đội hình khớp nhất/);
});

test('an augment for units of one cost: the comps led by that cost', () => {
  const comps = [
    comp('Reroll 1 vàng', [['Kennen', ['Jeweled Gauntlet', 'Spear of Shojin', 'Hextech Gunblade'], { stars: 3 }]], { playstyle: 'Slow Roll 5' as MetaComp['playstyle'] }),
    comp('Reroll 2 vàng', [['Jax', ["Titan's Resolve", 'Spear of Shojin', 'Bloodthirster'], { stars: 3 }]], { playstyle: 'Slow Roll 6' as MetaComp['playstyle'] }),
    comp('Fast 9 xịn', [['Kayle', ['Jeweled Gauntlet', "Guinsoo's Rageblade", 'Spear of Shojin']]], { playstyle: 'Fast 9' as MetaComp['playstyle'] }),
  ];
  // One list per augment, the one of its page, each comp with what on its board makes it fit
  for (const [q, first] of [['lõi bài học sơ khai', 'Reroll 1 vàng'], ['lõi quà sinh nhật', 'Fast 9 xịn']] as const) {
    const lines = focus(ask(q), comps).split('\n').filter((l) => l.includes('hợp lõi này'));
    assert.ok(lines.length <= 1, `${q}: ${lines.length} lists`);
    if (lines[0]?.includes('đội hình meta')) assert.match(lines[0], /; vì /, q);
    else assert.match(lines[0], new RegExp(first), q);
  }
});

test('level 11: what leads there', () => {
  const text = focus(ask('làm sao lên cấp 11'), []);
  assert.match(text, /Cấp 11[^\n]*Cổ Phong/);
  assert.match(text, /Cuộn Quái Thú[^\n]*XP/);
  assert.doesNotMatch(focus(ask('lên cấp 8 lúc nào'), []), /Cuộn Quái Thú/);
});

test('a champion with Exodia: whether an Exodia comp fields it, and its own comp', () => {
  const big = comp('Bàn 5 vàng', ['Janna', 'Lee Sin', 'Miss Fortune'], { playstyle: 'Fast 9' as MetaComp['playstyle'] });
  const own = comp('Bài của Aphelios', [['Aphelios', ["Guinsoo's Rageblade", 'Infinity Edge', 'Last Whisper']]]);
  const line = lineWith(focus(ask('aphelios đánh exodia'), [big, own]), 'không có Aphelios');
  assert.match(line, /Bài của Aphelios/);
  assert.match(lineWith(focus(ask('janna đánh exodia'), [big, own]), 'có Janna'), /Bàn 5 vàng/);
});

test('an augment by a name the site does not know is said to be unknown, not turned into a trait', () => {
  const text = focus(ask('lõi one hundred slay power chơi sao'), []);
  assert.match(text, /không khớp lõi nào/);
  assert.doesNotMatch(text, /tộc\/hệ Đồ Tể/);
  for (const q of ['lõi nào ngon cho jinx', 'đầu trận nên chọn lõi theo đồ không', 'lõi băng trộm', 'lõi anh hùng mạnh nhất', 'chọn lõi vàng hay bạc']) assert.doesNotMatch(focus(ask(q), []), /không khớp lõi nào/, q);
});

test('a bài dị named, or a champion’s: what the site has on it', () => {
  const named = focus(ask('ngộ không bất tử chơi sao'), []);
  assert.match(named, /bài dị đang hỏi: Ngộ Không Bất Tử[^\n]*\/bai-di\?comp=baidi-wukong-prodigy-emblem/);
  assert.match(named, /chủ lực và đồ[^\n]*Ngộ Không/);
  assert.match(lineWith(focus(ask('có bài dị nào của yunara'), []), 'bài dị có Yunara'), /baidi-yunara-reroll/);
  assert.doesNotMatch(focus(ask('chơi yunara đi'), []), /bài dị có/);
});

test('an uncontested comp is listed with its carry, not its first unit with items', () => {
  const quiet = comp('Cổ Phong Xayah', [['Wukong', ['Gargoyle Stoneplate', 'Spirit Visage', 'Crownguard']], ['Xayah', ['Infinity Edge', 'Spear of Shojin', 'Last Whisper']]], { contested: 'Thấp', tier: 'S' });
  assert.match(lineWith(focus(ask('bị tranh bài quá'), [quiet]), 'ít người chơi'), /chủ lực Xayah/);
});

test('"tướng 5 vàng": the champions of that cost, damage and tanks apart', () => {
  const line = lineWith(focus(ask('thêm 2 tướng 5 vàng sát thương được không'), []), 'tướng 5 vàng');
  assert.match(line, /sát thương[^;]*Aphelios/);
  assert.match(line, /đỡ đòn[^;]*Dr. Mundo/);
});

test('the rules tell countering a comp from being contested', () => {
  assert.match(buildAssistantSystemPrompt({ lang: 'vi', knowledge: 'x' }), /khắc chế/i);
});

test('an emblem asked with a champion: only that emblem’s number, no neighbour to mix it up with', () => {
  const insight = {
    unit: champ('Jhin'),
    avgPlace: 4.5,
    items: [
      { id: item('Slayer Emblem'), avgPlace: 3.45, top4Rate: 68, placeDelta: -1, pickRate: 8 },
      { id: item('Hitmaker Emblem'), avgPlace: 3.74, top4Rate: 67, placeDelta: -0.7, pickRate: 11 },
    ],
    builds: [],
  } as unknown as UnitItemInsight;
  for (const q of ['jhin đồ tể', 'jhin cầm ấn đồ tể']) {
    const text = focus(ask(q), [], { insights: new Map([[champ('Jhin'), insight]]) });
    assert.match(text, /Ấn Đồ Tể[^\n]*3\.45/, q);
    assert.doesNotMatch(text, /3\.74/, q);
  }
  assert.match(focus(ask('đồ cho jhin'), [], { insights: new Map([[champ('Jhin'), insight]]) }), /3\.74/);
});

test('an augment about a trait: the comps that run that trait', () => {
  const rockers = playableChampions.filter((c) => c.traitsEn?.includes('Rock')).slice(0, 4).map((c) => c.nameEn!);
  const line = lineWith(focus(ask('lõi rock xuyên màn đêm'), [comp('Bài Rock', rockers), comp('Bài lạ', ['Jax'])]), 'hợp lõi này');
  assert.match(line, /chạy Rock/);
  assert.match(line, /Bài Rock/);
  assert.doesNotMatch(line, /Bài lạ/);
});

test('two champions in hand do not pull the reader into a weak comp only because it has both', () => {
  const comps = [comp('Yếu mà đủ', ['Jax', 'Lucian'], { tier: 'C', avgPlace: 4.7 }), comp('Mạnh', [['Jax', ["Titan's Resolve", 'Spear of Shojin', 'Bloodthirster'], { stars: 3 }]])];
  assert.doesNotMatch(focus(ask('vòng 1 ra jax với lucian'), comps), /đội hình khớp nhất/);
  assert.match(lineWith(focus(ask('vòng 1 ra jax với lucian'), comps), 'Yếu mà đủ'), /^- chỉ bài yếu có đủ Jax \+ Lucian/);
  // Emblems in hand are kept to the end: the comp that uses them counts, weak or not
  assert.match(focus(ask('có ấn hát chính với ấn đồ tể đánh gì'), [comp('Bài hai ấn', ['Swain', 'Elise', 'Camille', 'Viego'], { tier: 'C' })]), /đội hình khớp nhất/);
});

test('a weak comp is not offered as the one to open with', () => {
  const comps = [comp('Mở yếu', ['Ahri'], { tier: 'D', earlyUnits: [champ('Swain')] }), comp('Mở ngon', ['Jinx'], { tier: 'A', earlyUnits: [champ('Swain')] }), comp('Có Swain', ['Swain', 'Jhin'])];
  const text = focus(ask('đầu game có swain'), comps);
  assert.match(lineWith(text, 'mở đầu trận trong'), /Mở ngon/);
  assert.doesNotMatch(text, /Mở yếu/);
});

test('a bài dị’s id pasted in the question', () => {
  assert.match(focus(ask('link "baidi-yunara-reroll" không mở được'), []), /bài dị đang hỏi: [^\n]*comp=baidi-yunara-reroll/);
});

test('emblems asked on a comp’s page that cannot use them all: the comp that can, in full', () => {
  const comps = [comp('s19-dang-xem', ['Jax']), comp('Bài hai ấn', ['Swain', 'Elise', 'Camille', 'Viego'])];
  const text = focus(ask('có ấn hát chính với ấn đồ tể đánh gì'), comps, { path: '/comps/s19-dang-xem' });
  assert.match(text, /đội hình khớp nhất: Bài hai ấn/);
});

test('rewards a trait’s text does not list are said to be missing', () => {
  assert.match(focus(ask('true damage nổ hũ được thưởng gì'), []), /bảng phần thưởng/);
  assert.doesNotMatch(focus(ask('true damage mốc mấy'), []), /bảng phần thưởng/);
});

/* ---------------- Language and rules ---------------- */

test('Vietnamese typed without marks on an English page is answered in Vietnamese', () => {
  for (const q of ['doi hinh nao manh nhat', 'trang bi nao hop cho jinx', 'nen choi bai gi de leo rank']) assert.equal(detectReplyLanguage(q)?.code, 'vi', q);
  for (const q of ['best comp right now', 'how do I play Jinx', 'nao sei qual comp jogar', 'que objetos para Jinx', 'bai bai', 'cho gath items'])
    assert.equal(detectReplyLanguage(q), null, q);
});

test('a bài dị’s path in the prompt is its row of /bai-di', () => {
  const text = buildAssistantKnowledge([], 'vi');
  assert.match(text, /path \/bai-di\?comp=baidi-/);
  assert.doesNotMatch(text + buildAssistantSystemPrompt({ lang: 'vi', knowledge: '' }), /\/\?comp=/);
});

test('the rules cover what the week’s misses needed', () => {
  const p = buildAssistantSystemPrompt({ lang: 'vi', knowledge: 'x' });
  for (const rule of [/contested/i, /home screen|màn hình chính/i, /not in the data|not in DATA/i, /already has the trait/i, /overlay/i]) assert.match(p, rule);
});

/* ---------------- Third round: 66 questions of 27/12–01/01 ---------------- */

test('"kí" and "ký", "sỹ" and "sĩ" are the same name', () => {
  for (const q of ['lõi gói đăng kí hạng sang', 'lõi gói đăng ký hạng sang', 'loi goi dang ki hang sang']) assert.deepEqual(readQuestion(ask(q)).augments, [augment('Gói Đăng Ký Hạng Sang')], q);
  assert.deepEqual(readQuestion(ask('chơi vệ sỹ thì cần ai')).traits, readQuestion(ask('chơi vệ sĩ thì cần ai')).traits);
  assert.deepEqual(readQuestion(ask('quản lí có mạnh không')).traits, readQuestion(ask('quản lý có mạnh không')).traits);
  assert.equal(readQuestion(ask('quản lí có mạnh không')).traits.length, 1);
});

test('an English question: its everyday words are no names', () => {
  for (const q of ['how do I hit level 8 on time', 'should I sell the front line', 'which player has more gold', 'what is the best way to reach top 4', 'when do you lock the shop for free']) {
    const r = readQuestion(ask(q));
    assert.deepEqual([r.units, r.items, r.traits, r.augments], [[], [], [], []], q);
  }
  assert.deepEqual(findFocusChampions(ask('what are good early boards'), '/'), []);
  // In Vietnamese the short form stays, and so does a whole name in English
  assert.deepEqual(readQuestion(ask('ấn hitm cho ai')).items, [item('Hitmaker Emblem')]);
  assert.deepEqual(readQuestion(ask('is Rell good with Hitmaker')).units, [champ('Rell')]);
});

test('"ấn" before a trait written with a slip is its emblem', () => {
  assert.deepEqual(readQuestion(ask('vừa ra ấn heastel')).items, [item('Heartsteel Emblem')]);
  assert.deepEqual(readQuestion(ask('heastel mốc mấy')).items, []);
});

test('emblems alone: one answer on who uses them all, Emblem Lab’s', () => {
  const rare = (names: string[]) => names.map((n) => ({ itemId: item(n), boards: 3, copies: 3, share: 0.002, holders: [{ unitId: champ('Jhin'), copies: 3 }] }));
  const text = focus(ask('có ấn pentakill, ấn rock, ấn heartsteel đánh gì'), [comp('Lâu lâu mới có', ['Jhin', 'Nasus'], { emblemUse: rare(['Pentakill Emblem', 'Rock Emblem', 'Heartsteel Emblem']) } as unknown as Partial<MetaComp>)]);
  assert.match(text, /chưa đội nào hay ghép đủ 3 ấn/);
  assert.doesNotMatch(text, /đội hình có đủ|đội hình khớp nhất/);
});

test('an augment’s comps come with a reason read off their board', () => {
  const comps = [comp('Nhiều 5 vàng', [['Mordekaiser', ['Bloodthirster', 'Edge of Night', "Guinsoo's Rageblade"]], 'Nidalee', 'Rell'], { playstyle: 'Fast 9' as MetaComp['playstyle'] })];
  assert.match(lineWith(focus(ask('lõi gói đăng ký hạng sang chơi bài nào'), comps), 'hợp lõi này'), /Nhiều 5 vàng[^\n]*; vì có tướng 5 vàng: Mordekaiser/);
});

test('"form toàn 4,5 vàng", "4-5v": champions of those costs and the comps with the most of them', () => {
  const rich = comp('Toàn đắt', ['Jhin', 'Mel', 'Ahri', 'Mordekaiser', 'Rell', 'Jax']);
  const cheap = comp('Toàn rẻ', ['Zoe', 'Annie', 'Kennen', 'Jax', 'Ahri']);
  for (const q of ['form flex 4,5 tiền', 'muốn chơi toàn tướng 4-5v', 'bài toàn tướng 4 5 vàng', 'full 4/5 cost']) {
    const text = focus(ask('đồ cho yuumi', q), [cheap, rich], { lang: 'vi' });
    assert.match(lineWith(text, 'nhiều tướng 4–5 vàng nhất'), /Toàn đắt \(5\/6/, q);
    assert.doesNotMatch(text, /Toàn rẻ|- Yuumi /, q);
  }
  for (const q of ['còn 5 vàng có nên roll', 'lên 8 còn 4 vàng', 'có 50 vàng thì làm gì', 'lên cấp 5 lúc nào']) assert.doesNotMatch(focus(ask(q), [cheap, rich]), /- tướng \d vàng/, q);
});

test('"3 lõi kc": only the tier is known, so it asks which', () => {
  assert.match(focus(ask('có 2 lõi kc đánh bài gì'), []), /chưa nói tên lõi nào/);
  for (const q of ['lõi băng trộm kim cương đánh bài gì', 'lõi kim cương nào ngon', 'chơi bài nào bây giờ']) assert.doesNotMatch(focus(ask(q), []), /chưa nói tên lõi nào/, q);
});

test('the page’s item stays out of a question about something else', () => {
  const path = '/items/statikk-shiv';
  const about = (q: string) => /- Dao Điện Statikk \/items/.test(focus(ask(q), [], { path }));
  for (const q of ['chơi bài nào', 'món này cho ai', 'jinx cầm được không', 'lõi này hợp không']) assert.equal(about(q), true, q);
  for (const q of ['lõi quà sinh nhật', 'vô cực kiếm ghép sao', 'có 2 lõi kc đánh bài gì', 'toàn tướng 5 vàng']) assert.equal(about(q), false, q);
  assert.match(focus(ask('lõi quà sinh nhật'), [], { path }), /trang đang xem: \/items\/statikk-shiv/);
});

test('the page’s comp stays out of a question about another champion, or which comp to play', () => {
  const comps = [comp('s19-dang-xem', ['Jax', 'Vayne'], { name: 'Bài đang xem' })];
  const about = (q: string) => /đội hình đang hỏi: Bài đang xem/.test(focus(ask(q), comps, { path: '/comps/s19-dang-xem' }));
  for (const q of ['lên đồ sao', 'vayne cầm gì', 'thay jax bằng jinx được không', 'bài này khắc bài nào', 'reroll lúc nào']) assert.equal(about(q), true, q);
  for (const q of ['draven cầm gì', 'bản này đánh đội nào dễ thở', 'chơi gì để leo rank']) assert.equal(about(q), false, q);
});

test('"luden" is the artifact; one the set does not have is said to be missing', () => {
  assert.deepEqual(readQuestion(ask('có lu đần cho ai cầm')).items, [item("Luden's Tempest")]);
  const text = focus(ask('đồ cho jinx', 'có tạo tác chuông gió cho ai'), []);
  assert.match(text, /một tạo tác không có trong mùa này/);
  assert.doesNotMatch(text, /- Jinx /);
  for (const q of ['tạo tác nào mạnh nhất', 'tạo tác cho jinx', 'tạo tác luden', 'nhặt được tạo tác đại bác hải tặc', 'tạo tác vòng đầu chọn gì']) assert.doesNotMatch(focus(ask(q), []), /một tạo tác không có/, q);
});

test('what an item is made of has nothing to do with the champion asked before', () => {
  const text = focus(ask('đồ cho draven', 'găng ghép gì ra vô cực'), []);
  assert.match(text, /Vô Cực Kiếm[^\n]*= Kiếm B\.F\. \+ Găng Đấu Tập/);
  assert.doesNotMatch(text, /- Draven /);
  assert.match(focus(ask('đồ cho draven', 'vô cực thì sao'), []), /- Draven /);
});

test('opening boards of a bài dị only when the question is about playing it', () => {
  assert.match(focus(ask('draven đầu game chơi sao'), []), /đầu game của bài dị/);
  assert.doesNotMatch(focus(ask('draven cầm gì'), []), /đầu game của bài dị/);
});

test('a comp whose holder is unknown is not given as a holder', () => {
  const use = (holders: Array<{ champId: string; games: number }>) => [{ itemId: item('Rapid Firecannon'), boards: 60, share: 0.1, lift: 3, holders }];
  const comps = [comp('Không rõ ai', ['Jhin'], { artifactUse: use([]) }), comp('Rõ', ['Mordekaiser'], { artifactUse: use([{ champId: champ('Mordekaiser'), games: 50 }]) })];
  assert.doesNotMatch(focus(ask('đại bác liên thanh cho ai'), comps), /: \(trong|; \(trong/);
});

test('artifacts for a champion no board shows with one: said so, and what its role holds', () => {
  const use = (name: string, unit: string) => [{ itemId: item(name), boards: 40, share: 0.1, lift: 3, holders: [{ champId: champ(unit), games: 40 }] }];
  const comps = [comp('Bài Draven', ['Draven'], { artifactUse: use('Fishbones', 'Draven') }), comp('Bài Zeri', ['Zeri'])];
  assert.match(lineWith(focus(ask('tạo tác cho zeri'), comps), 'chưa có số liệu Tạo Vật riêng'), /cùng vai trò hay cầm: Pháo Xương Cá/);
  assert.doesNotMatch(focus(ask('đồ cho zeri'), comps), /chưa có số liệu Tạo Vật riêng/);
  assert.doesNotMatch(focus(ask('tạo tác cho draven'), comps), /chưa có số liệu Tạo Vật riêng/);
});

test('an artifact asked for a comp: its unit with the role of those who hold it elsewhere', () => {
  const comps = [
    comp('Bài Ahri', ['Ahri'], { artifactUse: [{ itemId: item("Luden's Tempest"), boards: 40, share: 0.1, lift: 3, holders: [{ champId: champ('Ahri'), games: 40 }] }] }),
    comp('s19-seraphine', [['Seraphine', ['Blue Buff', 'Void Staff']], ['Kobuko', ['Gargoyle Stoneplate']]], { name: 'Hyperpop Seraphine' }),
  ];
  for (const q of ['bài này có luden cho ai', 'vừa nhặt luden, cho con nào cầm']) assert.match(focus(ask(q), comps, { path: '/comps/s19-seraphine' }), /- Bão Tố Luden trong Hyperpop Seraphine: đưa cho Seraphine \(/, q);
  // Which comp to play with it is another question
  assert.doesNotMatch(focus(ask('có luden thì chơi bài nào'), comps, { path: '/comps/s19-seraphine' }), /trong Hyperpop Seraphine: đưa cho/);
});

/* ---------------- Heartsteel (01/01/2027) ---------------- */

test('"bias" is the Heartsteel mechanic: what the member gains, and that the other champion is not one', () => {
  const text = focus(ask('yone làm bias hay jax khỏe hơn'), []);
  assert.match(text, /Bias là cơ chế của tộc Heartsteel/);
  assert.match(lineWith(text, 'Yone làm Bias:'), /chém thêm 2 lần/);
  assert.match(text, /Jax không phải Heartsteel/);
  assert.match(lineWith(focus(ask("k'sante làm bias được gì"), []), 'làm Bias:'), /Nhận 25 Giáp & Kháng Phép/);
  // Nobody named: what each of the seven gets
  assert.equal(focus(ask('heartsteel chọn bias ai'), []).match(/ làm Bias: \S/g)?.length, 7);
  assert.match(focus(ask('is yone a good bias'), [], { lang: 'en' }), /Yone as the Bias: The ability strikes|Yone as the Bias: \S/);
  for (const q of ['yone hay jax khỏe hơn', 'heartsteel mạnh không']) assert.doesNotMatch(focus(ask(q), []), /cơ chế của tộc Heartsteel/, q);
});

test('Heartsteel: the stat each member gives, for the members the set really has', () => {
  const line = lineWith(focus(ask('tộc heartsteel cho gì'), []), 'cho CẢ ĐỘI');
  const members = playableChampions.filter((c) => c.traitsEn?.includes('Heartsteel')).map((c) => c.name);
  assert.equal(members.length, 7);
  for (const name of members) assert.ok(line.includes(`${name} `), name);
  assert.doesNotMatch(focus(ask('tộc jazz cho gì'), []), /cho CẢ ĐỘI/);
});

test('an emblem for a second trait: who wears it in the comp named, and that one holder starts the trait', () => {
  const emblem = item('Heartsteel Emblem');
  const jazz = comp('Bài Jazz', ['Lucian', 'Galio', 'Bard', 'Smeech', 'Braum'], {
    emblemUse: [
      { itemId: item('Slayer Emblem'), boards: 90, copies: 90, countedBy: 'copy', share: 0.09, holders: [{ unitId: champ('Lucian'), copies: 60 }] },
      { itemId: emblem, boards: 40, copies: 40, countedBy: 'copy', share: 0.04, holders: [{ unitId: champ('Braum'), copies: 12 }, { unitId: champ('Smeech'), copies: 20 }, { unitId: champ('Bard'), copies: 1 }] },
    ] as unknown as MetaComp['emblemUse'],
  });
  const text = focus(ask('dùng ấn heartsteel cho bài jazz kiểu gì'), [jazz, comp('Khác', ['Jax'])]);
  assert.match(lineWith(text, 'Ấn Heartsteel trong Bài Jazz'), /đưa cho Smeech.*không có thì Braum/);
  assert.doesNotMatch(lineWith(text, 'Ấn Heartsteel trong Bài Jazz'), /Bard/);
  assert.match(text, /mốc đầu là 1: đội chưa có tướng Heartsteel nào/);
  assert.doesNotMatch(focus(ask('ấn đồ tể cho ai'), [jazz]), /mốc đầu là 1/);
});

test('League’s name for an artifact is known; an augment’s missing stats are not volunteered', () => {
  assert.deepEqual(readQuestion(ask('vọng âm cho tướng nào cầm')).items, [item("Luden's Tempest")]);
  const text = focus(ask('lõi mũ tử thần đi bài gì'), []);
  assert.match(text, /chỉ nhắc là chưa có số liệu khi câu hỏi hỏi lõi mạnh hay yếu/);
});

test('"A hay B": the same kind of number for each, at the star level named', () => {
  const insight = (avgPlace: number, two: number) => ({ avgPlace, items: [], builds: [], stars: [{ key: 2, share: 70, avgPlace: two }, { key: 3, share: 0.1, avgPlace: 1 }] }) as unknown as UnitItemInsight;
  const insights = new Map([[champ('Jax'), insight(4.6, 4.4)], [champ('Yone'), insight(4.3, 3.9)]]);
  const line = (q: string, lang: 'vi' | 'en' = 'vi') => lineWith(focus(ask(q), [], { insights, lang }), lang === 'vi' ? '- so sánh:' : '- comparison:');
  assert.match(line('jax 2 sao hay yone 2 sao khỏe hơn'), /khi 2 sao: Yone \(\d vàng\) 3\.90, Jax \(\d vàng\) 4\.40 → Yone tốt hơn/);
  assert.match(line('jax hay yone'), /chung: Yone \(\d vàng\) 4\.30, Jax/);
  // Hardly any 3-star boards: the overall average instead
  assert.match(line('jax 3 sao hay yone 3 sao'), /chung: Yone/);
  assert.match(line('is jax or yone better', 'en'), /Yone is better/);
  assert.equal(line('jax với yone đi chung được không'), '');
  assert.equal(line('jax khỏe hơn không'), '');
});
