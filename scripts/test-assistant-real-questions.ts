/**
 * Choncc grounding for questions real readers asked between 09/12 and 14/12/2026 (D1 assistant_chats)
 * that it answered badly: Exodia slang, the page's own item/augment/trait, emblems and artifacts,
 * abbreviated or misspelt second names, Smeech's trait-count unlock, comp augments, link label language.
 * Run: npm run test:assistant-real-questions
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { playableChampions, tftData } from '../src/data/gameData';
import type { MetaComp } from '../src/types/tft';
import { findFocusChampions } from '../src/lib/assistant/assistant-focus';
import {
  activeNonUniqueTraits,
  asksExodia,
  buildExodiaBlock,
  entityOfPath,
  findFocusItemsAnyKind,
  traitCountUnlockLine,
  traitOfEmblem,
} from '../src/lib/assistant/assistant-entity-focus';
import { buildFocusText } from '../src/lib/assistant/assistant-api-handlers';
import { buildAssistantKnowledge } from '../src/lib/assistant/assistant-knowledge';
import { buildAssistantSystemPrompt } from '../src/lib/assistant/assistant-prompt';
import { compIdsInText, stripStandaloneCompLinks } from '../src/components/assistant/AssistantCompCard';
import { isExodiaComp } from '../src/lib/exodia';
import { repairCompLinks } from '../src/lib/assistant/comp-link-repair';
import { repairCompStats } from '../src/lib/assistant/comp-stat-repair';

const ask = (content: string) => [{ role: 'user' as const, content }];
const champ = (nameEn: string) => {
  const c = playableChampions.find((x) => x.nameEn === nameEn);
  assert.ok(c, `champion ${nameEn}`);
  return c.apiName;
};
const item = (nameEn: string) => {
  const i = tftData.items.find((x) => x.nameEn === nameEn);
  assert.ok(i, `item ${nameEn}`);
  return i.apiName;
};

/** Minimal comp: a board of champions (by English name), optional held items per unit */
function comp(id: string, names: string[], extra: Partial<MetaComp> = {}): MetaComp {
  return {
    id,
    name: id,
    subtitle: '',
    tier: 'A',
    playstyle: 'Fast 9',
    difficulty: 'Khó',
    avgPlace: 4.1,
    top4Rate: 55,
    winRate: 12,
    pickRate: 2,
    units: names.map((n, i) => ({ champId: champ(n), row: 0, col: i % 7, stars: 2, items: [] })),
    earlyUnits: [],
    carouselPriority: [],
    bestAugments: [],
    guide: [],
    tags: [],
    gamesSampled: 900,
    ...extra,
  } as MetaComp;
}

test('the page the reader is on resolves to its item / augment / trait', () => {
  assert.deepEqual(entityOfPath('/items/mittens'), { kind: 'item', id: item('Mittens') });
  assert.deepEqual(entityOfPath('/items/gambler-s-blade'), { kind: 'item', id: item("Gambler's Blade") });
  assert.equal(entityOfPath('/en/augments/strange-duet-ii')?.kind, 'augment');
  assert.equal(entityOfPath('/traits/hitmaker')?.kind, 'trait');
  assert.equal(entityOfPath('/comps/s19-x'), null);
  assert.equal(entityOfPath('/'), null);
});

test('emblems, artifacts and items with "của" dropped are found in the question', () => {
  assert.deepEqual(findFocusItemsAnyKind(ask('kiếm của tay bạc chơi đội hình nào')), [item("Gambler's Blade")]);
  assert.deepEqual(findFocusItemsAnyKind(ask('kiem tay bac')), [item("Gambler's Blade")]);
  assert.deepEqual(findFocusItemsAnyKind(ask('sở hữu ấn hát chính nên chơi đội hình gì')), [item('Frontman Emblem')]);
  assert.deepEqual(findFocusItemsAnyKind(ask('Găng Đấu Sĩ\nTạo tác chơi bài nào')), [item('Mittens')]);
  assert.deepEqual(findFocusItemsAnyKind(ask('Bản này chơi đội hình nào dễ leo rank?')), []);
  // a trait named alone is the trait, not its emblem
  assert.deepEqual(findFocusItemsAnyKind(ask('Pentakill cần mấy tướng, gồm ai?')), []);
  assert.deepEqual(findFocusItemsAnyKind(ask('Pháp sư')), []);
});

test('an emblem maps to its trait', () => {
  assert.equal(traitOfEmblem(item('Frontman Emblem'))?.nameEn, 'Frontman');
  assert.equal(traitOfEmblem(item('Renegade Emblem'))?.nameEn, 'Renegade');
  assert.equal(traitOfEmblem(item('Mittens')), null);
});

test('a misspelt second name next to an exact one, and abbreviated names', () => {
  const zeriSmeech = findFocusChampions(ask('đội hình zeri thì sao mở được smech vậy'), '/');
  assert.ok(zeriSmeech.includes(champ('Zeri')) && zeriSmeech.includes(champ('Smeech')), String(zeriSmeech));
  assert.deepEqual(findFocusChampions(ask('đội hình aphe'), '/'), [champ('Aphelios')]);
  assert.deepEqual(findFocusChampions(ask('Đại bác liên thanh hợp với xaya không'), '/'), [champ('Xayah')]);
});

test('ordinary questions name no champion', () => {
  for (const q of [
    'Bản này chơi đội hình nào dễ leo rank?',
    'Mới chơi thì nên đánh đội hình nào dễ?',
    'tạo cho tôi 1 web',
    'Đội hình nào mạnh nhất bây giờ?',
    'Có bài dị nào đáng thử không?',
    'Tôi có 3 ấn',
    'theo cặp tách biệt là sao',
    'vậy bao nhiêu mới roll',
    'Exodia',
  ]) {
    assert.deepEqual(findFocusChampions(ask(q), '/'), [], q);
  }
});

test('"Exodia" slang in its spellings', () => {
  for (const q of ['Exodia', 'Tạo 1 đội hình exo mạnh', 'Bài này thấy yếu vãi cho tôi 1 form exodiaa', 'zeri exodia', 'Exo']) {
    assert.ok(asksExodia(ask(q)), q);
  }
  for (const q of ['expo', 'đội hình ezreal', 'exotic']) assert.ok(!asksExodia(ask(q)), q);
});

test('the Exodia block lists the comps the site badges Exodia, nothing else', () => {
  const carried = (c: MetaComp, name: string): MetaComp => ({
    ...c,
    units: c.units.map((u) => (u.champId === champ(name) ? { ...u, items: [item('Infinity Edge'), item('Last Whisper'), item('Deathblade')] } : u)),
  });
  const five = ['Zeri', 'Vi', 'Taliyah', 'Akali', 'Jinx'];
  const big = carried(comp('big', five), 'Zeri');
  // four 5-costs around a 4-cost carry (Cổ Phong Xayah), a Fast 8 board, and one with two 5-costs
  const cheapCarry = carried(comp('cheapcarry', five), 'Jinx');
  const fast8 = carried(comp('fasteight', five, { playstyle: 'Fast 8' }), 'Zeri');
  const small = carried(comp('small', ['Jinx', 'Zeri']), 'Zeri');
  assert.deepEqual([big, cheapCarry, fast8, small].map(isExodiaComp), [true, false, false, false]);
  const block = buildExodiaBlock([small, fast8, cheapCarry, big], 'vi');
  assert.match(block, /Fast 9/);
  assert.match(block, /big \(/);
  assert.doesNotMatch(block, /small \(|cheapcarry \(|fasteight \(/);
});

test("Smeech's trait-count unlock points at the boards with the most active traits", () => {
  const a = comp('a', ['Zeri', 'Vi', 'Taliyah', 'Akali', 'Jinx', 'Kayle', 'Mel', 'Yorick', 'Olaf']);
  assert.ok(activeNonUniqueTraits(a) >= 1);
  const line = traitCountUnlockLine(champ('Smeech'), [a], 'vi');
  assert.match(line, /tộc\/hệ/);
  assert.equal(traitCountUnlockLine(champ('Zeri'), [a], 'vi'), '');
});

test('the page entity reaches FOCUS: Mittens asked on its page', () => {
  const text = buildFocusText(ask('Găng Đấu Sĩ\nTạo tác chơi bài nào'), '/items/mittens', [], [], new Map(), 'vi');
  assert.match(text, /Tạo Vật/);
  assert.match(text, /hiệu ứng/);
  assert.match(text, /trang đang xem: \/items\/mittens/);
});

test('an emblem question lists the comps running its trait', () => {
  const frontman = tftData.traits.find((t) => t.nameEn === 'Frontman')!;
  const members = playableChampions.filter((c) => c.traits.includes(frontman.name)).map((c) => c.nameEn!).slice(0, 4);
  assert.ok(members.length >= 2);
  const runs = comp('runs-frontman', members);
  const other = comp('no-frontman', ['Kayle']);
  const text = buildFocusText(ask('sở hữu ấn hát chính nên chơi đội hình gì'), '/', [], [other, runs], new Map(), 'vi');
  assert.match(text, /đội hình meta chạy tộc\/hệ này: runs-frontman/);
  assert.doesNotMatch(text, /no-frontman \(/);
});

test("an emblem question gets Emblem Lab's comps and holder, and the link to the page", () => {
  const emblem = item('Frontman Emblem');
  const holder = champ('Zeri');
  const worn = (cid: string, boards: number) =>
    comp(cid, ['Zeri', 'Kayle'], {
      analysedBoards: 500, gamesSampled: 500,
      itemDeltas: [{ itemId: item('Infinity Edge'), games: 300, avgPlace: 4.2, placeDelta: 0 }],
      emblemUse: [{ itemId: emblem, boards, copies: boards, countedBy: 'board', holders: [{ unitId: holder, copies: boards }], holderRoles: [] }],
    } as never);
  const text = buildFocusText(ask('sở hữu ấn hát chính nên chơi đội hình gì'), '/', [], [worn('some', 60), worn('stray', 5), worn('core', 200)], new Map(), 'vi');
  assert.match(text, /đội hợp ấn này, hợp nhất trước: core \(Zeri cầm [^,]+, có trong 40% số trận của đội/);
  assert.ok(text.indexOf('core (') < text.indexOf('some (') && !text.includes('stray ('), text);
  assert.ok(text.includes(`/emblem-lab?emblem=${emblem}`));
  const pair = buildFocusText(ask('có ấn hát chính với ấn ngoại đạo thì chơi gì'), '/', [], [worn('core', 200)], new Map(), 'vi');
  assert.match(pair, /chưa đội nào hay ghép cả hai ấn; đội gợi ý dùng cả hai: \/emblem-lab\?emblem=[^ ,]+,[^ ]+&view=build/);
});

test("a comp's guide augments are in DATA", () => {
  const aug = tftData.augments[0];
  const c = comp('with-aug', ['Kayle'], { bestAugments: [aug.apiName] });
  assert.match(buildAssistantKnowledge([c], 'vi'), new RegExp(`lõi gợi ý: ${aug.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`));
});

test('the comp link label follows the reply language', () => {
  const vi = buildAssistantSystemPrompt({ lang: 'vi', knowledge: '' });
  const en = buildAssistantSystemPrompt({ lang: 'en', knowledge: '' });
  const ja = buildAssistantSystemPrompt({ lang: 'en', replyLanguage: 'Japanese', knowledge: '' });
  assert.match(vi, /\[Xem đội hình →\]\(\/comps\/<id>\)/);
  assert.match(en, /\[View comp →\]\(\/comps\/<id>\)/);
  assert.doesNotMatch(en, /Xem đội hình/);
  assert.match(ja, /translate the link text "View comp →" into Japanese/);
});

test('a comp link follows the comp its bullet names (live answer 14/12: Tốc Kích Zeri → Ionic Spark Zeri link)', () => {
  const comps = [
    { id: 's19-ionicspark19-jinx19-shyvana19', name: 'Ionic Spark Jinx Shyvana', nameEn: 'Ionic Spark Jinx Shyvana' },
    { id: 's19-sp-ionicspark19-gwen19-vi19', name: 'Ionic Spark Zeri', nameEn: 'Ionic Spark Zeri' },
    { id: 's19-swiftstriker19-jazz19-zeri19', name: 'Tốc Kích Zeri', nameEn: 'Swiftstriker Zeri' },
    { id: 's19-heavenscale19-xayah19-leona19', name: 'Cổ Phong Xayah Leona', nameEn: 'Gu Feng Xayah Leona' },
    { id: 's19-heavenscale19-xayah19-missfortune19', name: 'Cổ Phong Xayah Miss Fortune', nameEn: 'Gu Feng Xayah Miss Fortune' },
  ];
  const live = [
    '- Ionic Spark Jinx Shyvana, hạng B, hạng trung bình 3.53.',
    '[Xem đội hình →](/comps/s19-ionicspark19-jinx19-shyvana19)',
    '- Tốc Kích Zeri, hạng B, hạng trung bình 4.56. Tướng 5-7 vàng gồm Dr. Mundo, Nunu & Willump, Vi, Zeri, Rell.',
    '[Xem đội hình →](/comps/s19-sp-ionicspark19-gwen19-vi19)',
  ].join('\n');
  const fixed = repairCompLinks(live, comps);
  assert.match(fixed, /Rell\.\n\[Xem đội hình →\]\(\/comps\/s19-swiftstriker19-jazz19-zeri19\)$/);
  assert.match(fixed, /3\.53\.\n\[Xem đội hình →\]\(\/comps\/s19-ionicspark19-jinx19-shyvana19\)/, 'a right link stays');

  // Link inline after the name, English name in a Vietnamese answer, made-up id
  assert.equal(
    repairCompLinks('- **Swiftstriker Zeri** (Vi, Zeri) [Xem đội hình →](/comps/s19-zeri-made-up)', comps),
    '- **Swiftstriker Zeri** (Vi, Zeri) [Xem đội hình →](/comps/s19-swiftstriker19-jazz19-zeri19)',
  );
  // The label is the comp name
  assert.equal(
    repairCompLinks('[Cổ Phong Xayah Miss Fortune](/comps/s19-heavenscale19-xayah19-leona19)', comps),
    '[Cổ Phong Xayah Miss Fortune](/comps/s19-heavenscale19-xayah19-missfortune19)',
  );
  // Two links on one line: each follows its own label
  assert.equal(
    repairCompLinks('So [Tốc Kích Zeri](/comps/s19-sp-ionicspark19-gwen19-vi19) với [Ionic Spark Zeri](/comps/s19-sp-ionicspark19-gwen19-vi19)', comps),
    'So [Tốc Kích Zeri](/comps/s19-swiftstriker19-jazz19-zeri19) với [Ionic Spark Zeri](/comps/s19-sp-ionicspark19-gwen19-vi19)',
  );
  // Two comps named in the bullet, or none: unchanged
  const both = '- Tốc Kích Zeri mạnh hơn Ionic Spark Zeri. [Xem đội hình →](/comps/s19-sp-ionicspark19-gwen19-vi19)';
  assert.equal(repairCompLinks(both, comps), both);
  // A longer comp name we do not have (an older name of the comp): unchanged
  const older = '- [Tốc Kích Zeri Rell](/comps/s19-sp-ionicspark19-gwen19-vi19) hạng B';
  assert.equal(repairCompLinks(older, comps), older);
  const none = '- Đội này dễ chơi. [Xem đội hình →](/comps/s19-sp-ionicspark19-gwen19-vi19)';
  assert.equal(repairCompLinks(none, comps), none);
});

test('a tier / avg placement the model invented for a named comp is put back (live answer 14/12: Tốc Kích Zeri A 4.48, given B 4.55)', () => {
  const comps = [
    { id: 'zs', name: 'Tốc Kích Zeri', nameEn: 'Swiftstriker Zeri', tier: 'B', avgPlace: 4.55 },
    { id: 'zi', name: 'Ionic Spark Zeri', nameEn: 'Ionic Spark Zeri', tier: 'B', avgPlace: 4.21 },
    { id: 'js', name: 'Ionic Spark Jinx Shyvana', nameEn: 'Ionic Spark Jinx Shyvana', tier: 'B', avgPlace: 3.53 },
    { id: 'kp', name: 'Pentakill Rock Kayle', nameEn: 'Pentakill Rock Kayle', tier: 'S', avgPlace: 2.74 },
  ] as never[];
  const live =
    'Nếu bạn muốn chơi Zeri thì bài Tốc Kích Zeri là ngon nhất, hạng A, hạng trung bình 4.48. Đội hình này cần Ngọn Giáo Shojin cho Zeri.\n\n' +
    'So với bài Ionic Spark Zeri (hạng B, hạng trung bình 4.21) thì bài Tốc Kích ổn định hơn.';
  const fixed = repairCompStats(live, comps);
  assert.match(fixed, /Tốc Kích Zeri là ngon nhất, hạng B, hạng trung bình 4\.55\. Đội hình này/);
  assert.match(fixed, /Ionic Spark Zeri \(hạng B, hạng trung bình 4\.21\)/, 'right numbers stay');

  // Each comp of a line keeps its own numbers; a bullet list
  assert.equal(
    repairCompStats('- Ionic Spark Jinx Shyvana, hạng A, hạng trung bình 3.20. - Tốc Kích Zeri, hạng B, TB 4.10.', comps),
    '- Ionic Spark Jinx Shyvana, hạng B, hạng trung bình 3.53. - Tốc Kích Zeri, hạng B, TB 4.55.',
  );
  // English, and the S+ / comma forms
  assert.equal(
    repairCompStats('Pentakill Rock Kayle is tier S+ with an avg placement of 3,10.', comps),
    'Pentakill Rock Kayle is tier S with an avg placement of 2,74.',
  );
  // A champion's own number after the comp name is not the comp's
  const champ = 'Tốc Kích Zeri dựa vào Zeri, Zeri có hạng trung bình 3.86 khi ra sân.';
  assert.equal(repairCompStats(champ, comps), champ);
  // "hạng ba" (3rd place) is not a tier; no comp named → unchanged; no stats given → unchanged
  const third = 'Tốc Kích Zeri thường về hạng ba.';
  assert.equal(repairCompStats(third, comps), third);
  const none = 'Đội này hạng A, hạng trung bình 4.48.';
  assert.equal(repairCompStats(none, comps), none);
  assert.equal(repairCompStats(live, []), live);
});

test('a comp id holding "_" is a comp link like any other: card, own line dropped, wrong link repaired (26/12)', () => {
  const id = 'live-alistar19_uniquetrait-alistar';
  const reply = `Đồng Quê Aurora\n[Xem đội hình →](/comps/${id})`;
  assert.deepEqual(compIdsInText(reply), [id]);
  assert.equal(stripStandaloneCompLinks(reply, [id]), 'Đồng Quê Aurora');
  const pair = [
    { id, name: 'Đồng Quê Aurora', nameEn: 'Country Aurora' },
    { id: 's19-kda19-neeko19', name: 'K/DA Neeko', nameEn: 'K/DA Neeko' },
  ];
  assert.equal(
    repairCompLinks(`- **K/DA Neeko** [Xem đội hình →](/comps/${id})`, pair),
    '- **K/DA Neeko** [Xem đội hình →](/comps/s19-kda19-neeko19)'
  );
});
