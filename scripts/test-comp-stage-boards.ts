/** Suggested boards by level (drawer "Đầu game" tab, comp page), and the board a comp opens on. Run: npm run test:comp-stage-boards */
import test from 'node:test';
import assert from 'node:assert/strict';
import comps from '../src/data/meta-comps-set19.json';
import offbeat from '../src/data/offbeat-comps-set19.json';
import openers from '../src/data/openers-set19.json';
import { champById, tftData } from '../src/data/gameData';
import { defaultBoardUnits, defaultLevelOf } from '../src/components/comps/comp-default-board';
import { getLevelSteps, suggestLv9CapUnits } from '../src/components/comps/comp-detail-data';
import { compCarouselPriority } from '../src/components/comps/ItemBagOptimizer';
import { buildOpenerBoard, buildRerollBoard, buildLevelTabs, buildStageBoards, hasThinRerollBoards, rerollLevelOf, STAGE_LEVELS } from '../src/components/comps/comp-stage-boards';
import { holdRollLevel, holdRollLevelInGuide, MIN_ROLL_ROUNDS, parseLevelPlan } from '../src/lib/comp-level-plan';
import type { BoardUnit, MetaComp } from '../src/types/tft';

const all = comps as unknown as MetaComp[];
const cost = (id: string) => champById.get(id)?.cost ?? 0;
const ids = (units: BoardUnit[]) => units.map((u) => u.champId).sort();
const unit = (champId: string, col: number, row: number, stars: 1 | 2 | 3 = 2, items: string[] = []): BoardUnit => ({ champId, row, col, stars, items });

/** Ngoại Đạo Qiyana as the live list had it on 23/12/2026 (GLOBAL): a level-9 main board on a level-6 reroll */
const eight = ['DA_Aurora19', 'DA_Graves19', 'DA_Evelynn19', 'DA_Qiyana19', 'DA_Ekko19', 'DA_Gragas19', 'DA_Kennen19', 'DA_KSante19'];
const qiyana = {
  id: 'q',
  name: 'Ngoại Đạo Qiyana',
  nameEn: 'Renegade Qiyana',
  playstyle: 'Slow Roll 6',
  guide: ['Lên cấp: Cấp 4 @ 2-3, Cấp 5 @ 3-1, Cấp 6 @ 3-2, Cấp 7 @ 3-5, Cấp 8 @ 4-2, rồi Cấp 9'],
  earlyUnits: ['DA_Qiyana19', 'DA_Taric19'],
  units: [
    unit('DA_Aurora19', 1, 3, 2, ['TFT_Item_JeweledGauntlet', 'TFT_Item_SpearOfShojin', 'TFT_Item_Leviathan']),
    unit('DA_Graves19', 0, 3),
    unit('DA_Qiyana19', 0, 0, 3, ['TFT_Item_UnstableConcoction', 'TFT_Item_GuardianAngel', 'TFT_Item_Deathblade']),
    unit('DA_Evelynn19', 0, 2, 3, ['TFT_Item_Leviathan', 'TFT_Item_RabadonsDeathcap', 'TFT_Item_JeweledGauntlet']),
    unit('DA_Pyke19', 2, 2, 1),
    unit('DA_Ekko19', 6, 0),
    unit('DA_Gragas19', 1, 0, 3),
    unit('DA_Kennen19', 6, 1),
    unit('DA_KSante19', 5, 0),
  ],
  levelBoards: [
    { level: 8, share: 34.9, games: 176, avgPlace: 3.51, variants: [{ units: eight, stars: [2, 2, 3, 3, 2, 3, 2, 2], games: 46, avgPlace: 2.41 }] },
    { level: 9, share: 52.9, games: 267, avgPlace: 2.73, variants: [{ units: [...eight, 'DA_Pyke19'], stars: [2, 2, 3, 3, 2, 3, 2, 2, 2], games: 28, avgPlace: 1.89 }] },
  ],
} as unknown as MetaComp;

test('one full board per level 4–7, no hex used twice, costs a shop has at that level', () => {
  assert.ok(all.length > 20);
  for (const comp of [...all, qiyana]) {
    const boards = buildStageBoards(comp);
    assert.deepEqual(boards.map((b) => b.level), [...STAGE_LEVELS]);
    for (const { level, units } of boards) {
      const at = `${comp.id} level ${level}`;
      assert.equal(units.length, level, `${at}: ${units.length} units`);
      assert.equal(new Set(units.map((u) => `${u.row}-${u.col}`)).size, level, `${at}: two units on one hex`);
      assert.equal(new Set(ids(units)).size, level, `${at}: a unit twice`);
      // 13/12/2026: a 4-cost on a level-5 board is why the guessed early rows were removed
      assert.ok(units.every((u) => cost(u.champId) <= (level === 7 ? 4 : 3)), `${at}: too dear`);
      if (level === 4) assert.ok(units.filter((u) => cost(u.champId) === 3).length <= 1, `${at}: 3-costs`);
      if (level === 5) assert.ok(units.filter((u) => cost(u.champId) === 3).length <= 2, `${at}: 3-costs`);
      if (level === 7) assert.ok(units.filter((u) => cost(u.champId) === 4).length <= 2, `${at}: 4-costs`);
    }
  }
});

/** First level a quest without a level gate is done by, on real level 4–7 boards (26/12/2026); any other such quest: 6 */
const QUEST_LEVEL: Record<string, number> = { DA_Kobuko19: 4, DA_Ashe19: 4, DA_SeraphineIndie19: 4, DA_Lulu19: 5, DA_Tristana19: 5, DA_Samira19: 5 };

test('a locked unit is only on a board of a level that unlocks it', () => {
  for (const comp of [...all, qiyana]) {
    const seen = new Set<string>();
    for (const { level, units } of buildStageBoards(comp)) {
      for (const u of units) {
        const c = champById.get(u.champId)!;
        if (!c.unlockCondition || seen.has(u.champId)) continue;
        const at = `${comp.id} level ${level}: ${u.champId}`;
        const gate = /Lvl\s*(\d+)/i.exec(c.unlockConditionEn ?? '');
        const need = /^(\d+) unique (.+) champions$/.exec(c.unlockConditionEn ?? '');
        // "Req. Lvl 7 - 6 unique star levels of … champions" (Yasuo): the level is what holds it back
        if (gate) assert.ok(Number(gate[1]) <= level, `${at} unlocks at ${gate[1]}`);
        else if (need) {
          const traits = need[2].split(' or ');
          const have = units.filter((x) => x.champId !== u.champId && champById.get(x.champId)!.traitsEn?.some((t) => traits.includes(t)));
          assert.ok(have.length >= Number(need[1]), `${at} is still locked`);
        } else assert.ok(level >= (QUEST_LEVEL[u.champId] ?? 6), `${at} needs a quest`);
      }
      units.forEach((u) => seen.add(u.champId));
    }
  }
});

test('an early quest does not keep a unit off the boards players have it on', () => {
  const named = (part: string) => all.filter((c) => c.units.some((u) => u.champId === part && u.stars === 3) && rerollLevelOf(c) !== null);
  // Hyperpop at its reroll level is Kobuko, Seraphine, Lulu…, not four stand-ins (it had 1 of the 5 units players field)
  const pop = named('DA_Kobuko19');
  assert.ok(pop.length > 0);
  for (const comp of pop) assert.ok(ids(buildRerollBoard(comp, rerollLevelOf(comp)!)).includes('DA_Kobuko19'), comp.id);
  for (const comp of named('DA_SeraphineIndie19')) assert.ok(ids(buildRerollBoard(comp, rerollLevelOf(comp)!)).includes('DA_SeraphineIndie19'), comp.id);
});

test('from level 6 the units most games field come first, cheaper leftovers after', () => {
  const comp = { ...qiyana, coreUnits: [['DA_KSante19', 97], ['DA_Ekko19', 96], ['DA_Kennen19', 95]].map(([champId, share]) => ({ champId, share })), flexUnits: [{ champId: 'DA_Graves19', share: 12 }] } as unknown as MetaComp;
  const at = (c: MetaComp, level: number) => ids(buildStageBoards(c).find((b) => b.level === level)!.units);
  assert.ok(['DA_KSante19', 'DA_Ekko19', 'DA_Kennen19'].every((id) => at(comp, 7).includes(id)));
  assert.ok(!at(comp, 6).includes('DA_Graves19'));
});

test('a reroll level with only a handful of real games shows the suggested board', () => {
  const six = ['DA_Qiyana19', 'DA_Evelynn19', 'DA_Gragas19', 'DA_Ekko19', 'DA_Kennen19', 'DA_KSante19'];
  const withGames = (games: number) =>
    ({ ...qiyana, levelBoards: [{ level: 6, share: 6, games: games * 2, avgPlace: 6.8, variants: [{ units: six, stars: six.map(() => 2), games, avgPlace: 6.8 }] }, ...qiyana.levelBoards!] }) as unknown as MetaComp;
  const tab = (games: number) => buildLevelTabs(withGames(games)).levels.find((l) => l.reroll)!;
  assert.equal(tab(5).suggested?.length, 6);
  assert.equal(tab(5).share, 6);
  assert.equal(tab(20).suggested, undefined);
  // The comp page reads the same rule; a bài dị has no suggested board to put in its place
  assert.equal(hasThinRerollBoards(withGames(5)), true);
  assert.equal(hasThinRerollBoards(withGames(20)), false);
  assert.equal(hasThinRerollBoards({ ...withGames(5), offbeat: true } as MetaComp), false);
});

test('Qiyana: Evelynn from level 4 with the units that unlock her, then the comp grows one unit a level', () => {
  const at = (level: number) => ids(buildStageBoards(qiyana).find((b) => b.level === level)!.units);
  assert.deepEqual(at(4), ['DA_Evelynn19', 'DA_Gragas19', 'DA_Lillia19', 'DA_Qiyana19']);
  assert.deepEqual(at(5), ['DA_Ekko19', 'DA_Evelynn19', 'DA_Gragas19', 'DA_Kennen19', 'DA_Qiyana19']);
  assert.deepEqual(at(6), [...at(5), 'DA_KSante19'].sort());
  assert.ok(at(6).every((id) => at(7).includes(id)));
});

/** Cổ Điển Jhin Vladimir as the live list had it on 26/12/2026 (VN2, Fast 8) */
const jhin = {
  id: 'j',
  name: 'Cổ Điển Jhin Vladimir',
  nameEn: 'Classic Jhin Vladimir',
  playstyle: 'Fast 8',
  guide: [],
  levelBoards: [],
  units: [
    unit('DA_Lucian19', 0, 3),
    unit('DA_Nasus19', 1, 0),
    unit('DA_Galio19', 2, 0),
    unit('DA_KSante19', 3, 0),
    unit('DA_Jhin19', 6, 3, 2, ['TFT_Item_InfinityEdge', 'TFT_Item_Deathblade', 'TFT_Item_LastWhisper']),
    unit('DA_Mel19', 5, 3),
    unit('DA_Thresh19', 4, 0, 2, ['TFT_Item_GargoyleStoneplate', 'TFT_Item_WarmogsArmor', 'TFT_Item_DragonsClaw']),
    unit('DA_Vladimir19', 3, 1),
    unit('DA_Smeech19', 6, 1, 1),
  ],
} as unknown as MetaComp;

test('a comp that does not reroll opens on the cheap units its final traits share, sold later (owner 26/12/2026)', () => {
  const at = (level: number) => ids(buildStageBoards(jhin).find((b) => b.level === level)!.units);
  // 98–100% of real level-5 boards of this comp field Katarina, Nasus, Renata Glasc and Samira; its own Galio and
  // K'Sante, the first units on the board until then, 0–27%
  assert.ok(['DA_Nasus19', 'DA_Katarina19', 'DA_RenataGlasc19', 'DA_Samira19'].every((id) => at(5).includes(id)), at(5).join());
  assert.ok(!at(5).includes('DA_Galio19') && !at(5).includes('DA_KSante19'));

  // One unit added a level up to 6: nobody sells the board they just built
  for (const comp of [...all, jhin].filter((c) => rerollLevelOf(c) === null)) {
    const [four, five, six] = buildStageBoards(comp).map((b) => ids(b.units));
    assert.ok(four.every((id) => five.includes(id)) && five.every((id) => six.includes(id)), `${comp.id}: a unit left between levels 4 and 6`);
  }
});

test("a comp whose traits give it no opener opens on the patch's strong cheap units (owner 26/12/2026)", () => {
  // Encore Ahri, the comp most players field on VN2: no cheap unit shares a trait with three of its units, and the
  // board was its own Lucian, Galio, Illaoi and K'Sante, 0 of the 4, 5 and 6 units players have there
  const encore = {
    ...jhin,
    id: 'e',
    name: 'Encore Ahri',
    units: ['DA_Lucian19', 'DA_KSante19', 'DA_Galio19', 'DA_Yuumi19', 'DA_Leona19', 'DA_Ahri19', 'DA_Illaoi19', 'DA_Garen19'].map((id, i) => unit(id, i % 7, Math.floor(i / 7))),
  } as unknown as MetaComp;
  const five = ids(buildStageBoards(encore)[1].units);
  assert.ok(five.includes('DA_Annie19') && five.includes('DA_Olaf19'), five.join());
  assert.ok(five.filter((id) => (openers.share as Record<string, number>)[id] >= 10).length >= 4, five.join());
  // A whole package, not the popular units one by one: 3 Pentakill beside Annie
  const pentakill = ['DA_Olaf19', 'DA_Karthus19', 'DA_Gnar19'];
  assert.ok(pentakill.every((id) => five.includes(id)), five.join());

  // Country Aurora: Varus and Camille share Rock with three of her units, but she is not Rock: nobody opens on them.
  // Heartsteel Ahri: three Choreographers, and only two cheap ones to open on
  const lineup = (id: string, name: string, carry: string, units: string[]) =>
    ({ ...encore, id, name, nameEn: name, units: units.map((u, i) => unit(u, i % 7, Math.floor(i / 7), 2, u === carry ? ['TFT_Item_JeweledGauntlet', 'TFT_Item_RabadonsDeathcap', 'TFT_Item_SpearOfShojin'] : [])) }) as unknown as MetaComp;
  const aurora = lineup('a', 'Country Aurora', 'DA_Aurora19', ['DA_Swain19', 'DA_Bard19', 'DA_Galio19', 'DA_Alistar19', 'DA_Aurora19', 'DA_Locke19', 'DA_Pyke19', 'DA_Mel19']);
  const ahri = lineup('h', 'Heartsteel Ahri', 'DA_Ahri19', ['DA_KSante19', 'DA_Alune19', 'DA_Leona19', 'DA_Yone19', 'DA_Garen19', 'DA_Ahri19', 'DA_Viego19', 'DA_Malzahar19']);
  for (const comp of [aurora, ahri]) {
    const four = ids(buildStageBoards(comp)[0].units);
    assert.ok(four.every((id) => (openers.share as Record<string, number>)[id] >= 10), `${comp.name}: ${four}`);
  }
  // Heartsteel Aphelios: three links, but Heartsteel is his own trait and has the cheap units for it
  const aphelios = lineup('p', 'Heartsteel Aphelios', 'DA_Aphelios19', ['DA_KSante19', 'DA_Alune19', 'DA_Aphelios19', 'DA_Leona19', 'DA_Garen19', 'DA_Nidalee19', 'DA_Rell19', 'DA_TwistedFate19']);
  const four = ids(buildStageBoards(aphelios)[0].units);
  assert.ok(['DA_Kayn19', 'DA_Sett19', 'DA_Ezreal19'].every((id) => four.includes(id)), four.join());

  // A comp with an opener of its own does not take them
  assert.ok(!ids(buildStageBoards(jhin)[1].units).includes('DA_Annie19'));
});

test('openers-set19.json: known units of 1–2 gold, the most played first', () => {
  const rows = Object.entries(openers.share);
  assert.ok(rows.length >= 15);
  for (const [id, share] of rows) assert.ok(cost(id) >= 1 && cost(id) <= 2 && share >= 3 && share <= 100, `${id}: ${share}`);
  assert.deepEqual(rows.map((r) => r[1]), rows.map((r) => r[1]).sort((a, b) => b - a));
});

test("until the carry and the tank are there, a tank holds the tank's item and a unit of the carry's damage type the carry's", () => {
  for (const { units } of buildStageBoards(jhin).slice(0, 3)) {
    const holder = (item: string) => units.find((u) => u.items.includes(item))?.champId;
    // Not Katarina (a melee fighter) and Renata Glasc (magic damage)
    assert.equal(holder('TFT_Item_GargoyleStoneplate'), 'DA_Nasus19');
    assert.equal(holder('TFT_Item_InfinityEdge'), 'DA_Lucian19');
  }
});

test('an emblem stays on the unit that holds it in the comp, never on a stand-in', () => {
  for (const comp of all) {
    for (const { units } of buildStageBoards(comp)) {
      for (const u of units) {
        if (!u.items.some((i) => /_Emblem/i.test(i))) continue;
        const own = comp.units.find((x) => x.champId === u.champId)?.items ?? [];
        assert.ok(own.some((i) => /_Emblem/i.test(i)), `${comp.id}: ${u.champId} wears an emblem it does not hold in the comp`);
      }
    }
  }
});

test('the comp page shows the same boards as the "Đầu game" tab', () => {
  for (const comp of all) {
    const boards = buildStageBoards(comp);
    assert.deepEqual(buildOpenerBoard(comp), boards[1].units);
    const level = rerollLevelOf(comp);
    if (level === null) continue;
    const board = buildRerollBoard(comp, level);
    assert.deepEqual(board, boards.find((b) => b.level === level)!.units);
    assert.ok(board.some((u) => u.stars === 3) || !comp.units.some((u) => u.stars === 3 && cost(u.champId) <= 3), `${comp.id}: no 3★ target`);
  }
});

test('every level sits in one place, and the reroll level has a tab of its own (owner 26/12/2026)', () => {
  const at = (comp: MetaComp) => {
    const { early, levels } = buildLevelTabs(comp);
    return [early.map((b) => b.level), levels.map((l) => l.level)];
  };
  // The reported comp (Slow Roll 6): level 6 is its key stage, "Đầu game" stops before it
  assert.deepEqual(at(qiyana), [[4, 5], [6, 7, 8, 9]]);
  const [six, seven, eightTab] = buildLevelTabs(qiyana).levels;
  assert.equal(six.reroll, true);
  assert.equal(six.suggested?.length, 6);
  assert.equal(seven.suggested?.length, 7);
  assert.ok(!seven.reroll && !eightTab.reroll && !eightTab.suggested);
  // Any other playstyle: rows up to the first level players end on
  assert.deepEqual(at({ ...qiyana, playstyle: 'Fast 8' } as MetaComp), [[4, 5, 6, 7], [8, 9]]);

  // Real boards at the reroll level and at 7: their own tabs, nothing suggested
  const variant = (units: string[]) => ({ units, stars: units.map(() => 2), games: 20, avgPlace: 5 });
  const low = {
    ...qiyana,
    levelBoards: [
      { level: 6, share: 11, games: 50, avgPlace: 6.8, variants: [variant(['DA_Qiyana19', 'DA_Evelynn19', 'DA_Gragas19', 'DA_Ekko19', 'DA_Kennen19', 'DA_KSante19'])] },
      { level: 7, share: 28, games: 130, avgPlace: 5.6, variants: [variant(eight.slice(0, 7))] },
      ...qiyana.levelBoards!,
    ],
  } as unknown as MetaComp;
  assert.deepEqual(at(low), [[4, 5], [6, 7, 8, 9]]);
  assert.ok(buildLevelTabs(low).levels.every((l) => !l.suggested && l.share !== undefined));
  // The same real level-6 boards on a comp that does not roll there: a row, not a tab
  assert.deepEqual(at({ ...low, playstyle: 'Fast 8' } as MetaComp), [[4, 5, 6], [7, 8, 9]]);

  // No level data: the comp's own board is the last tab. Bài dị without a written opening: no board made up for it
  assert.deepEqual(at({ ...qiyana, levelBoards: [] } as MetaComp), [[4, 5], [6, 7, 8]]);
  assert.deepEqual(at({ ...qiyana, offbeat: true } as MetaComp), [[], [8, 9]]);

  for (const comp of all) {
    const { early, levels } = buildLevelTabs(comp);
    const every = [...early, ...levels].map((l) => l.level);
    assert.deepEqual(every, [...new Set(every)].sort((a, b) => a - b), `${comp.id}: ${every}`);
    const reroll = rerollLevelOf(comp);
    if (reroll !== null && !comp.offbeat) assert.equal(levels.find((l) => l.reroll)?.level, reroll, `${comp.id}: no tab for reroll level ${reroll}`);
    const opens = defaultLevelOf(comp);
    if (opens !== undefined) assert.ok(levels.some((l) => l.level === opens), `${comp.id}: opens on ${opens}, not a tab`);
  }
});

test('a reroll comp opens on 7–8 units, its level-9 board stays in its own tab (owner 23/12/2026)', () => {
  assert.equal(defaultLevelOf(qiyana), 8);
  assert.deepEqual(ids(defaultBoardUnits(qiyana)), [...eight].sort());
  for (const comp of all) {
    const shown = defaultBoardUnits(comp);
    if (rerollLevelOf(comp) === null) assert.equal(shown, comp.units, `${comp.id}: only reroll comps change`);
    else assert.ok(shown.length <= 8, `${comp.id}: ${shown.length} units`);
  }
  // No level data: still 8 units, the reroll and the named units kept
  const bare = defaultBoardUnits({ ...qiyana, levelBoards: [] } as MetaComp);
  assert.equal(bare.length, 8);
  assert.ok(['DA_Qiyana19', 'DA_Evelynn19', 'DA_Gragas19'].every((id) => ids(bare).includes(id)));
  // Any other playstyle keeps the level most games end on
  assert.equal(defaultLevelOf({ ...qiyana, playstyle: 'Fast 8' } as MetaComp), 9);
});

test('a reroll comp stays on its roll level long enough to roll', () => {
  const round = (stage: string) => Number(stage[0]) * 7 + Number(stage[2]);
  assert.deepEqual(getLevelSteps(qiyana).map((t) => t.stage), ['2-3', '3-1', '3-2', '4-5', '5-5', '6-5']);
  assert.ok(getLevelSteps(qiyana).every((t) => t.gold !== ''));
  for (const comp of all) {
    const roll = rerollLevelOf(comp);
    const plan = holdRollLevel(parseLevelPlan(comp.guide), comp.playstyle);
    for (let i = 1; i < plan.length; i++) assert.ok(round(plan[i].stage) > round(plan[i - 1].stage), `${comp.id}: ${plan[i].stage} not after ${plan[i - 1].stage}`);
    const [at, next] = [plan.find((p) => p.lv === roll), plan.find((p) => p.lv === (roll ?? 0) + 1)];
    if (roll !== null && at && next) assert.ok(round(next.stage) - round(at.stage) >= MIN_ROLL_ROUNDS, `${comp.id}: leaves level ${roll} at ${next.stage}`);
    if (roll === null) assert.deepEqual(plan, parseLevelPlan(comp.guide));
  }
  assert.equal(
    holdRollLevelInGuide(qiyana.guide, 'Slow Roll 6')[0],
    'Lên cấp: Cấp 4 @ 2-3, Cấp 5 @ 3-1, Cấp 6 @ 3-2, Cấp 7 @ 4-5, Cấp 8 @ 5-5, rồi Cấp 9'
  );
  assert.deepEqual(holdRollLevelInGuide(qiyana.guide, 'Fast 8'), qiyana.guide);
});

test('rerollLevelOf reads only Slow Roll playstyles', () => {
  assert.equal(rerollLevelOf({ playstyle: 'Slow Roll 6' } as MetaComp), 6);
  assert.equal(rerollLevelOf({ playstyle: 'Fast 8' } as MetaComp), null);
});

const OFFBEAT_COMPS = offbeat.comps as unknown as MetaComp[];
/** Team slots a board takes: Baron Nashor counts for two */
const slotsOf = (ids: readonly string[]) => [...new Set(ids)].reduce((n, id) => n + (champById.get(id)?.slots ?? 1), 0);
/** Names the stage texts shorten */
const SHORT_ITEM_NAMES: Record<string, string[]> = { TFT_Item_GuinsoosRageblade: ['Cuồng Đao'], TFT_Item_TearOfTheGoddess: ['Nước Mắt'] };

test('every bài dị tells how to play the early game (owner 31/12/2026: "user ko biết đầu game chơi gì")', () => {
  assert.ok(OFFBEAT_COMPS.length > 0);
  for (const comp of OFFBEAT_COMPS) {
    const opening = comp.offbeat?.opening;
    assert.ok(opening, `${comp.id}: no opening`);
    const levels = opening.boards.map((b) => b.level);
    const upTo = Math.min(8, slotsOf(comp.units.map((u) => u.champId)) - 1);
    assert.deepEqual(levels, Array.from({ length: upTo - 3 }, (_, i) => i + 4), `${comp.id}: boards at ${levels}`);
    for (const b of opening.boards) {
      assert.equal(slotsOf(b.units), b.level, `${comp.id}: ${b.units.length} units at level ${b.level}`);
      const threes = b.units.filter((id) => champById.get(id)?.cost === 3).length;
      assert.ok(b.level > 4 || threes <= 2, `${comp.id}: ${threes} 3-costs at level 4`);
      for (const id of b.units) {
        const c = champById.get(id);
        assert.ok(c, `${comp.id}: ${id} is not in the set`);
        const gate = Number(/Lvl\s*(\d+)/i.exec(c.unlockConditionEn ?? '')?.[1] ?? 0);
        assert.ok(gate <= b.level, `${comp.id}: ${id} at level ${b.level} unlocks at ${gate}`);
        // Mordekaiser's unlock asks for Pentakill star levels, not for a level: the board his comp plays most at 7 has him
        assert.ok(c.cost <= (b.level >= 8 ? 7 : b.level >= 6 ? 4 : 3) || (id === 'DA_Mordekaiser19' && b.level === 7), `${comp.id}: ${c.cost}-cost ${id} at level ${b.level}`);
        // Thresh's quest is done by level 6 on real boards of Classical comps; no other 4-cost
        assert.ok(b.level > 6 || c.cost < 4 || ['DA_Thresh19', 'DA_Yone19', 'DA_Xayah19'].includes(id), `${comp.id}: ${id} at ${b.level}`);
      }
      const units = buildStageBoards(comp).find((x) => x.level === b.level)!.units;
      assert.equal(new Set(units.map((u) => `${u.row}-${u.col}`)).size, b.units.length, `${comp.id}: two units on one hex at ${b.level}`);
      assert.ok(units.some((u) => u.items.length > 0), `${comp.id}: nobody holds an item at ${b.level}`);
    }
    for (const id of [...opening.carry, ...opening.tank]) {
      assert.ok([...comp.units.map((u) => u.champId), ...opening.boards.flatMap((b) => b.units)].includes(id), `${comp.id}: holder ${id} is on no board`);
    }
    assert.deepEqual(opening.steps.slice(0, 3).map((s) => s.stage), [2, 3, 4], comp.id);
    // Board and words agree: the stage-2 text names units of the level 4–5 boards
    const early = opening.boards.filter((b) => b.level <= 5).flatMap((b) => b.units);
    const named = early.filter((id) => opening.steps[0].vi.includes(champById.get(id)!.name.split(' ')[0]));
    assert.ok(new Set(named).size >= 3, `${comp.id}: stage 2 names ${named}`);
    for (const s of opening.steps) assert.ok(s.vi.length > 30 && s.en.length > 30 && s.vi !== s.en, comp.id);
    // Its own levels, not the general template ("Cấp 7 @ 4-1" beside "3-5 lên cấp 7")
    assert.ok(parseLevelPlan(comp.guide).length >= 4, `${comp.id}: no level plan`);
    assert.ok(buildLevelTabs(comp).early.length > 0, `${comp.id}: no "Đầu game" tab`);
  }
});

test('an item that changes hands is on its first holder until the other one joins (Syndra: Blue Buff, Malzahar then Baron)', () => {
  const syndra = OFFBEAT_COMPS.find((c) => c.id === 'baidi-syndra-baron')!;
  // Baron takes two slots: her 8 units are a level-9 board, and 7 of them fill level 8
  assert.deepEqual(buildLevelTabs(syndra).levels.map((l) => l.level), [7, 8, 9]);
  for (const comp of OFFBEAT_COMPS) {
    const pass = comp.offbeat!.opening!.handOver;
    if (!pass) continue;
    assert.ok(comp.units.find((u) => u.champId === pass.to)?.items.includes(pass.item), `${comp.id}: ${pass.to} ends without ${pass.item}`);
    for (const { level, units } of buildStageBoards(comp)) {
      const holders = units.filter((u) => u.items.includes(pass.item)).map((u) => u.champId);
      assert.deepEqual(holders, [units.some((u) => u.champId === pass.to) ? pass.to : pass.from], `${comp.id} at level ${level}`);
    }
  }
});

test('"Đi chợ nên lấy" of a bài dị starts with what its stage text says to take (Nunu: icons said Tear, text said Guinsoo, 01/01/2027)', () => {
  let read = 0;
  for (const comp of OFFBEAT_COMPS) {
    const shown = compCarouselPriority(comp);
    for (const { vi } of comp.offbeat!.opening!.steps) {
      const line = /(?:^|\. )((?:Vòng đi chợ|Đi chợ)[^.]*)/.exec(vi)?.[1];
      if (!line) continue;
      const said = tftData.items
        .filter((it) => it.category === 'component' || it.category === 'craftable')
        .flatMap((it) => [it.name, ...(SHORT_ITEM_NAMES[it.apiName] ?? [])].map((name) => ({ it, at: line.indexOf(name) })))
        .filter((x) => x.at >= 0)
        .sort((a, b) => a.at - b.at)[0];
      assert.ok(said, `${comp.id}: no item in "${line}"`);
      const want = said.it.category === 'component' ? [said.it.apiName] : said.it.composition ?? [];
      assert.ok(want.includes(shown[0]), `${comp.id}: text says ${said.it.name}, icons start with ${shown[0]}`);
      read += 1;
    }
  }
  assert.ok(read >= 5, `read ${read} carousel lines`);
});

test('add-on units come at the level after the lineup, the ones named by hand first (Nunu: "Cấp 9 · Aphelios" beside 9 units)', () => {
  for (const comp of OFFBEAT_COMPS) {
    for (const { champ, level } of suggestLv9CapUnits(comp, [], 'vi')) {
      assert.ok(level! > comp.units.length && level! <= 10, `${comp.id}: ${champ.name} at level ${level}, lineup has ${comp.units.length}`);
    }
  }
  const nunu = OFFBEAT_COMPS.find((c) => c.id === 'baidi-nunu-lan-cau')!;
  assert.deepEqual(suggestLv9CapUnits(nunu, [], 'vi').map((x) => [x.champ.apiName, x.level]), [['DA_MissFortune19', 10]]);
});
