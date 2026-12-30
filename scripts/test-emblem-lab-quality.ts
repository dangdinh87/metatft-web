/**
 * Emblem Lab answers on the frozen 21/12/2026 payloads (scripts/fixtures/), over the comps the page lists (the tier
 * list's: no `isThinComp`). Every expectation below was read off the fixture first (rows keyed by comp.id, never by
 * name): the data rows are the tier list's "Đồ đang có" answer for the same emblems (test-emblem-lab.ts checks that
 * for every pick), so these pin what that answer is. The fixtures' emblemUse is approximated from itemDeltas (see
 * the builder), so refresh the fixtures and re-read these once payloads carry the real field.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { compItemUsage, ITEM_HIT_SHARE } from '../src/components/comps/comp-item-signals';
import { builderBoard, EMBLEM_FINDER, emblemOverview, findEmblemComps, holderBlockForComp } from '../src/lib/emblem-lab/emblem-finder';
import { getEmblemRules } from '../src/lib/emblem-lab/emblem-rules';
import type { EmblemFit } from '../src/lib/emblem-lab/types';
import type { MetaComp } from '../src/types/tft';
import { EMBLEM, FIXTURES } from './emblem-lab-fixtures';

const [VN2, GLOBAL] = FIXTURES;
const rules = getEmblemRules(VN2.setNumber);
const skip = !rules && `Set ${VN2.setNumber} data not loaded: refresh scripts/fixtures for the live set`;

const PENTAKILL_MORDEKAISER = 's19-pentakill19-kayle19';
const PENTAKILL_KAYLE = 's19-pentakill19-demonvision19-kayle19';

const find = (comps: MetaComp[], ...selection: string[]) => findEmblemComps(comps, rules!, selection);
const holderOf = (row: { fits: { holderId?: string }[] }) => row.fits[0].holderId;
/** Data rows, then the "Gợi ý" rows */
const allRows = (result: ReturnType<typeof find>) => [...result.rows, ...result.suggestions];
/** A comp whose items were never counted (no itemDeltas, no emblemUse), as a bracket built before the counts */
const uncounted = ({ emblemUse: _use, itemDeltas: _deltas, ...comp }: MetaComp) => comp as MetaComp;

test('golden VN2: each emblem\'s home comp is #1 with the holder players use and the tier list\'s level', { skip }, () => {
  // Ấn Pentakill: 38% of Pentakill Mordekaiser's boards, worn by Nidalee; 6 Pentakill + 1 reaches 7. Hợp: the
  // tier list keeps Rất hợp for an item on half the boards
  const pentakill = find(VN2.comps, EMBLEM.pentakill);
  assert.equal(pentakill.rows[0].comp.id, PENTAKILL_MORDEKAISER);
  assert.equal(holderOf(pentakill.rows[0]), 'DA_Nidalee19');
  assert.equal(pentakill.rows[0].itemFit?.level, 'good');
  assert.deepEqual(pentakill.rows[0].steps, [{ traitId: 'DA_Pentakill19', from: 5, to: 7 }]);
  // Ấn IllBeats: Kai'Sa on 274 of the 341 boards
  const illbeats = find(VN2.comps, EMBLEM.illbeats);
  assert.equal(illbeats.rows[0].comp.id, 's19-illbeats19-demonvision19-draven19');
  assert.equal(holderOf(illbeats.rows[0]), 'DA_Kaisa19');
  assert.equal(illbeats.rows[0].itemFit?.level, 'good');
  // Ấn Beach Pop: 62% of Beach Pop Taliyah's boards, Yuumi
  const beachPop = find(VN2.comps, EMBLEM.beachPop);
  assert.equal(beachPop.rows[0].comp.id, 's19-oceansong19-zac19-taliyah19');
  assert.equal(holderOf(beachPop.rows[0]), 'DA_Yuumi19');
  assert.equal(beachPop.rows[0].itemFit?.level, 'core');
  // Ấn K/DA: 54% of K/DA Neeko's boards, Seraphine (Indie)
  const kda = find(VN2.comps, EMBLEM.kda);
  assert.equal(kda.rows[0].comp.id, 's19-kda19-neeko19');
  assert.equal(holderOf(kda.rows[0]), 'DA_SeraphineIndie19');
  assert.equal(kda.rows[0].itemFit?.level, 'core');
  // Ấn Hitmaker: Cổ Điển Jhin, Jhin (106 boards) ahead of Smeech (67); on a fifth of the boards = Tạm
  const hitmaker = find(VN2.comps, EMBLEM.hitmaker);
  assert.equal(hitmaker.rows[0].comp.id, 's19-virtuosos19-jhin19-vladimir19');
  assert.equal(holderOf(hitmaker.rows[0]), 'DA_Jhin19');
  assert.equal(hitmaker.rows[0].itemFit?.level, 'ok');
  // Ấn Pháp Sư: no comp carries it on 8% of its boards, none is an Arcanist comp
  assert.equal(find(VN2.comps, EMBLEM.arcanist).status, 'empty');
});

test('golden VN2: Ấn Ngoại Đạo = Beach Pop Taliyah, Tạm, on Taliyah, as the tier list\'s "Đồ đang có" says', { skip }, () => {
  // The owner's report (21/12/2026): the tier list said this and Emblem Lab said nothing. 8% of the boards carry it
  const renegade = find(VN2.comps, 'DA_Renegade19_Emblem');
  assert.deepEqual(renegade.rows.map((row) => row.comp.id), ['s19-oceansong19-zac19-taliyah19']);
  assert.equal(renegade.rows[0].itemFit?.level, 'ok');
  assert.equal(renegade.rows[0].itemFit?.wearers['DA_Renegade19_Emblem']?.[0], 'DA_Taliyah19');
  assert.equal(holderOf(renegade.rows[0]), 'DA_Taliyah19');
  assert.equal(renegade.rows[0].fits[0].holderSource, 'data');
  assert.deepEqual(renegade.suggestions, [], 'no rule row next to it');
});

test('golden VN2: the chip\'s wearer holds it on the tier list row\'s own board (review 21/12/2026)', { skip }, () => {
  const ZERI = 's19-swiftstriker19-jazz19-zeri19';
  const rowOf = (comp: string, ...selection: string[]) => find(VN2.comps, ...selection).rows.find((row) => row.comp.id === comp)!;
  // Ấn K/DA: the chip says Nunu & Willump, whose board build has Thief's Gloves; players give the gloves up for it
  const kda = rowOf(ZERI, EMBLEM.kda);
  assert.equal(kda.itemFit?.wearers[EMBLEM.kda]?.[0], 'DA_Nunu19');
  assert.equal(kda.fits[0].holderId, 'DA_Nunu19');
  assert.deepEqual(kda.board.find((unit) => unit.champId === 'DA_Nunu19')!.items, ['TFT_Item_Morellonomicon', 'TFT_Item_GuardianAngel', EMBLEM.kda]);
  // Ấn Đồ Tể on the same comp: Vi, as its chip says
  const mosher = rowOf(ZERI, EMBLEM.mosher);
  assert.equal(mosher.fits[0].holderId, mosher.itemFit?.wearers[EMBLEM.mosher]?.[0]);
  assert.equal(mosher.fits[0].holderId, 'DA_Vi19');
  // Ấn Ngoại Đạo on Beach Pop Taliyah: Pyke and Yuumi keep their Ấn Beach Pop, every other unit is the tier list's
  const renegade = rowOf('s19-oceansong19-zac19-taliyah19', 'DA_Renegade19_Emblem');
  renegade.board.forEach((unit, i) => {
    const listed = renegade.comp.units[i];
    if (unit.champId === 'DA_Taliyah19') assert.deepEqual(unit.items, [...listed.items.slice(0, 2), 'DA_Renegade19_Emblem']);
    else assert.deepEqual(unit.items, listed.items, unit.champId);
  });
  assert.deepEqual(renegade.steps, [{ traitId: 'DA_Renegade19', from: 2, to: 3 }]);
  // Ấn Hitmaker on Cổ Điển Jhin: the board's copy sits on Smeech, the chip says Jhin: one copy, on Jhin, shown once
  const hitmaker = rowOf('s19-virtuosos19-jhin19-vladimir19', EMBLEM.hitmaker);
  const worn = (row: typeof hitmaker) => row.board.filter((unit) => unit.items.includes(EMBLEM.hitmaker)).map((unit) => unit.champId);
  assert.deepEqual(worn(hitmaker), ['DA_Jhin19']);
  assert.deepEqual(hitmaker.steps, [{ traitId: 'DA_Hitmaker19', from: 0, to: 2 }], 'what the one copy brings');
});

test('golden VN2: Pentakill Kayle is no answer for one Ấn Pentakill (3 → 4 reaches no breakpoint); Kayle stays on boards', { skip }, () => {
  const rows = find(VN2.comps, EMBLEM.pentakill).rows;
  assert.ok(!rows.some((row) => row.comp.id === PENTAKILL_KAYLE), 'a "Gợi ý" needs a new breakpoint for a trait-only emblem');
  assert.ok(rows[0].board.some((unit) => unit.champId === 'DA_Kayle19'), 'Pentakill Mordekaiser fields Kayle (no unlock filter)');
  // Two copies reach Pentakill 5 there: the comp comes back as a "Gợi ý" with its step, below the data rows
  const both = find(VN2.comps, EMBLEM.pentakill, EMBLEM.pentakill);
  assert.ok(!both.rows.some((row) => row.comp.id === PENTAKILL_KAYLE));
  const two = both.suggestions.find((row) => row.comp.id === PENTAKILL_KAYLE);
  assert.equal(two?.kind, 'suggestion');
  assert.deepEqual(two?.steps, [{ traitId: 'DA_Pentakill19', from: 3, to: 5 }]);
});

test('golden VN2: Phi Thường Malzahar leads once the payload counts Prodigy under its placeholder id', { skip }, () => {
  // The fixture predates the alias (no Prodigy row anywhere): the server's 19.2 sample has 42% of Prodigy Malzahar's
  // boards, Amumu holding, written under Riot's placeholder id; the finder resolves it through the alias
  assert.equal(find(VN2.comps, EMBLEM.prodigy).status, 'empty', 'no data, and no Gợi ý with a reason to show');
  const comps = VN2.comps.map((comp) => comp.id !== 's19-prodigy19-malzahar19-braum19' ? comp : {
    ...comp,
    emblemUse: [{ itemId: 'TFT_Emblem_CHANGEME', boards: 160, copies: 160, countedBy: 'board' as const, share: 0.42, holders: [{ unitId: 'DA_Amumu19', copies: 120 }] }],
  });
  const row = find(comps, EMBLEM.prodigy).rows[0];
  assert.equal(row.comp.id, 's19-prodigy19-malzahar19-braum19');
  assert.equal(row.fits[0].holderId, 'DA_Amumu19');
  assert.equal(row.fits[0].holderSource, 'data');
});

test('golden VN2: a late-game holder is flagged with a holder for the boards before level 9', { skip }, () => {
  // Ấn Dũng Sĩ in Tốc Kích Zeri: Smeech (7-cost, unlocks at level 9) wears most of them
  const row = find(VN2.comps, EMBLEM.juggernaut).rows.find((entry) => entry.comp.id === 's19-swiftstriker19-jazz19-zeri19')!;
  assert.equal(row.fits[0].holderId, 'DA_Smeech19');
  assert.equal(row.fits[0].lateGame, true);
  // Unstoppable and damage per max Health: a frontliner's or a fighter's (players put 13% of them on a carry), not Zeri's
  assert.equal(row.fits[0].earlyHolderId, 'DA_Leona19');
});

test('golden VN2: no chip wearer → the unit the tier list\'s board shows wearing it; a second copy needs a second holder', { skip }, () => {
  // Rock Vayne carries Ấn Rock on 67% of its boards but no holder passes the floor, so the chip shows no face: the
  // copy goes where the tier list row's own board shows it (Twisted Fate), never a pick of the rules
  const rock = find(VN2.comps, EMBLEM.rock).rows[0];
  assert.equal(rock.comp.id, 's19-demonvision19-vayne19-locke19');
  assert.equal(rock.itemFit?.wearers[EMBLEM.rock], undefined);
  assert.equal(rock.fits[0].holderId, 'DA_TwistedFate19');
  assert.equal(rock.fits[0].holderSource, 'data');
  assert.deepEqual(rock.board.map((unit) => unit.items), rock.comp.units.map((unit) => unit.items), 'the tier list row\'s board, unchanged');
  // Two Ấn Pentakill: Nidalee and Mel (both wear one on the representative board), never one unit twice. The second
  // copy moves holders only: the comps and their order are the tier list's for Ấn Pentakill + Ấn Đồ Tể (its picker
  // holds one copy of an item), so Cổ Điển Jhin, which uses both, leads
  const two = find(VN2.comps, EMBLEM.pentakill, EMBLEM.pentakill, EMBLEM.mosher);
  const single = find(VN2.comps, EMBLEM.pentakill, EMBLEM.mosher);
  assert.deepEqual(two.rows.map((row) => [row.comp.id, row.itemFit]), single.rows.map((row) => [row.comp.id, row.itemFit]));
  const mordekaiser = two.rows.find((row) => row.comp.id === PENTAKILL_MORDEKAISER)!;
  assert.deepEqual(mordekaiser.fits.map((fit) => fit.holderId), ['DA_Nidalee19', 'DA_Mel19', undefined]);
  assert.equal(two.notes.noCompUsesAll, true);
  assert.ok(two.notes.natives.find((entry) => entry.emblemId === EMBLEM.pentakill)!.unitIds.includes('DA_Kayle19'));
});

test('golden VN2 and GLOBAL: every first row has a reason players or the board give; the rest is empty', { skip }, () => {
  for (const fixture of [VN2, GLOBAL]) {
    for (const emblem of rules!.emblems) {
      const top = allRows(find(fixture.comps, emblem.id))[0];
      if (!top) continue;
      const label = `${fixture.region} ${emblem.id} ${top.comp.id}`;
      if (top.kind === 'data') assert.ok((compItemUsage(top.comp).get(emblem.id)?.share ?? 0) >= ITEM_HIT_SHARE, label);
      else {
        assert.ok(top.comp.tags.some((tag) => rules!.traitByName.get(tag)?.apiName === emblem.traitId), `${label}: own trait`);
        assert.ok(top.steps.length > 0 || emblem.ownEffect, `${label}: a breakpoint, or the emblem's own bonus`);
      }
    }
  }
  // VN2 has nothing to say for these: no comp uses them on 8% of its boards (Prodigy: the fixture predates its
  // alias) and no listed comp where the emblem reaches a new breakpoint or puts its bonus on a carry (Hyperpop and
  // True Damage sit at their top breakpoint; Frontman Renekton and Manager Xayah are comps the tier list hides).
  // Arcanist has no comp of its trait.
  const empty = rules!.emblems.filter((emblem) => find(VN2.comps, emblem.id).status === 'empty').map((emblem) => emblem.id);
  assert.deepEqual(empty.sort(), [
    'DA_Arcanist19_Emblem', 'DA_Frontman19_Emblem', 'DA_GlitterBomb19_Emblem', 'DA_Manager19_Emblem', 'DA_Prodigy19_Emblem',
    // Its one suggestion wore it on Galio, a tank (owner 31/12/2026: "tank mà đeo ấn dame")
    'DA_Swiftstriker19_Emblem', 'DA_TrueDamage19_Emblem',
  ]);
  // Choreographer: 9% of Heartsteel Alune's boards, on Leona (under the old 30-board floor, a hit for the tier list)
  const choreographer = find(VN2.comps, 'DA_Choreographer19_Emblem').rows[0];
  assert.equal(choreographer?.comp.id, 's19-heartsteel19-alune19');
  assert.equal(holderOf(choreographer), 'DA_Leona19');
});

test('a "Gợi ý" for a trait-only emblem always reaches a new breakpoint (Ionic Spark, True Damage, Hyperpop…)', { skip }, () => {
  for (const fixture of [VN2, GLOBAL]) {
    for (const emblem of rules!.emblems.filter((entry) => !entry.ownEffect)) {
      for (const copies of [1, 2]) {
        const selection = Array<string>(copies).fill(emblem.id);
        for (const row of allRows(find(fixture.comps, ...selection))) {
          if (!row.fits.some((fit) => fit.source === 'rule')) continue;
          assert.ok(row.steps.some((step) => step.traitId === emblem.traitId), `${fixture.region} ${emblem.id} ×${copies} ${row.comp.id}`);
        }
      }
    }
  }
  // The examples reviewers met: Ionic Spark 3 → 4 on Ionic Spark Jazz Jinx (3/5/7), True Damage and Hyperpop at 5 → 6
  const offered = (id: string) => allRows(find(VN2.comps, id)).map((row) => row.comp.id);
  assert.ok(!offered(EMBLEM.ionicSpark).includes('s19-ionicspark19-jazz19-jinx19'));
  assert.deepEqual(offered(EMBLEM.trueDamage), []);
  assert.deepEqual(offered(EMBLEM.hyperpop), []);
});

test('an emblem with a bonus of its own is suggested on a damage carry, never on a tank', { skip }, () => {
  // Ấn Ngoại Đạo (+40% crit damage) went to Gragas (three tank items), Ấn Tốc Kích to Dr. Mundo
  const tanks = ['DA_Gragas19', 'DA_DrMundo19', 'DA_Amumu19'];
  for (const fixture of [VN2, GLOBAL]) {
    for (const emblem of rules!.emblems.filter((entry) => entry.ownEffect)) {
      for (const row of find(fixture.comps, emblem.id).suggestions) {
        assert.ok(!tanks.includes(row.fits[0].holderId!), `${fixture.region} ${emblem.id} ${row.comp.id} → ${row.fits[0].holderId}`);
      }
    }
  }
});

test('a comp carrying the emblem on ≥ 25% of its boards leads (data check, not a rule of the finder)', { skip }, () => {
  let checked = 0;
  for (const fixture of [VN2, GLOBAL]) {
    for (const emblem of rules!.emblems) {
      const home = fixture.comps.filter((comp) => (compItemUsage(comp).get(emblem.id)?.share ?? 0) >= 0.25);
      if (!home.length) continue;
      checked++;
      const top = find(fixture.comps, emblem.id).rows.slice(0, 3).map((row) => row.comp.id);
      assert.ok(home.some((comp) => top.includes(comp.id)), `${fixture.region} ${emblem.id}`);
    }
  }
  assert.ok(checked >= 6, `checked ${checked}`);
});

test('GLOBAL: Pentakill Mordekaiser #1 with no holder named, like the tier list chip (the payload and board name none)', { skip }, () => {
  const row = find(GLOBAL.comps, EMBLEM.pentakill).rows[0];
  assert.equal(row.comp.id, PENTAKILL_MORDEKAISER);
  assert.equal(row.fits[0].source, 'data');
  assert.equal(row.itemFit?.wearers[EMBLEM.pentakill], undefined);
  assert.equal(row.fits[0].holderId, undefined);
  assert.ok(row.board.every((unit) => unit.emblemIds.length === 0), 'nothing placed, nothing ringed');
  assert.deepEqual(row.steps, [], 'no breakpoint claimed for a copy on nobody');
  assert.equal(find(GLOBAL.comps, EMBLEM.beachPop).rows[0].fits[0].holderId, 'DA_Yuumi19');
});

test('no item counted anywhere = "no-data-yet", never "empty"; measured and unused = "empty"', { skip }, () => {
  const unmeasured = VN2.comps.map(uncounted);
  const pending = find(unmeasured, EMBLEM.arcanist);
  assert.equal(pending.status, 'no-data-yet');
  const pentakill = find(unmeasured, EMBLEM.pentakill, EMBLEM.jazz);
  assert.equal(pentakill.status, 'no-data-yet');
  assert.ok(allRows(pentakill).length > 0, 'something to show');
  // The tier list's fallback: a listed build counts, never as a share of boards; its holder is the unit the listed
  // build puts it on, or nobody (no chip wearer without counted boards), never a pick of the rules
  for (const row of pentakill.rows) {
    for (const fit of row.fits) {
      assert.equal(fit.share, undefined, row.comp.id);
      if (fit.source !== 'data' || !fit.holderId) continue;
      assert.equal(fit.holderSource, 'data', row.comp.id);
      assert.ok(row.comp.units.find((unit) => unit.champId === fit.holderId)?.items.includes(fit.emblemId), `${row.comp.id} ${fit.holderId}`);
    }
  }
  // A copy with no place never reads "few players use it" when nobody counted
  assert.ok(allRows(pentakill).every((row) => row.fits.every((fit) => fit.source !== 'none' || fit.reason === 'not-measured')));
  // emblemUse alone counts too: only a comp with neither is "not measured"
  const emblemOnly = VN2.comps.map(({ itemDeltas: _deltas, ...comp }) => comp as MetaComp);
  assert.notEqual(find(emblemOnly, EMBLEM.arcanist).status, 'no-data-yet');
  assert.equal(emblemOverview(unmeasured, rules!).status, 'no-data-yet');
  assert.equal(find(VN2.comps).status, 'ok', 'nothing selected: no rows, the page shows the overview');
  assert.equal(find(VN2.comps).rows.length, 0);
});

test('some played comps not counted yet (GLOBAL borrows): no data row is "no-data-yet", not "no comp uses it"', { skip }, () => {
  // A comp borrowing a GLOBAL row stored before the count has no emblemUse; seeded comps (no games) never block
  const played = VN2.comps.map((comp, index) => ({ ...(index % 2 && comp.id !== PENTAKILL_MORDEKAISER ? uncounted(comp) : comp), gamesSampled: 500 }));
  assert.equal(find(played, EMBLEM.arcanist).status, 'no-data-yet');
  assert.equal(find(played, EMBLEM.pentakill).status, 'ok', 'a data row answers anyway');
  const seeded = played.map((comp) => (comp.itemDeltas ? comp : { ...comp, gamesSampled: 0 }));
  assert.equal(find(seeded, EMBLEM.arcanist).status, 'empty');
});

test('a copy with no place says why: rare here, or no holder the numbers name for an extra copy', { skip }, () => {
  // Beach Pop Taliyah: Yuumi and Illaoi take two copies; the data names nobody else for a third (62% of its boards
  // carry one). Never "no unit left to take it": units may well take it, the numbers just do not say who
  const triple = find(VN2.comps, EMBLEM.beachPop, EMBLEM.beachPop, EMBLEM.beachPop);
  const beach = triple.rows.find((row) => row.comp.id === 's19-oceansong19-zac19-taliyah19')!;
  assert.deepEqual(beach.fits.map((fit) => fit.reason), [undefined, undefined, 'no-extra-holder']);
  // Copies of one emblem are one emblem: "no comp uses all n emblems" is for two different emblems or more
  assert.equal(triple.notes.noCompUsesAll, false);
  assert.equal(find(VN2.comps, EMBLEM.pentakill, EMBLEM.pentakill).notes.noCompUsesAll, false);
  const rock = find(VN2.comps, EMBLEM.rock, EMBLEM.pentakill).rows.find((row) => row.comp.id === PENTAKILL_MORDEKAISER)!;
  assert.deepEqual(rock.fits.map((fit) => fit.source === 'none' && fit.reason), ['rare', false]);
});

test('several picks: only data counts as "players run every pick", a Gợi ý copy groups only with a breakpoint', { skip }, () => {
  // [Rock, Pentakill]: no comp's data covers both; the note explaining the order must show
  const pair = find(VN2.comps, EMBLEM.rock, EMBLEM.pentakill);
  assert.equal(pair.notes.noCompUsesAll, true);
  for (const row of pair.rows) {
    const counted = row.fits.filter((fit) => fit.source === 'data' || (fit.source === 'rule' && row.steps.some((step) => step.traitId === rules!.emblemById.get(fit.emblemId)!.traitId)));
    assert.equal(row.usable, counted.length, row.comp.id);
  }
  // [Hitmaker, Mosher]: Cổ Điển Jhin's data covers both, on Jhin
  const jhin = find(VN2.comps, EMBLEM.hitmaker, EMBLEM.mosher);
  assert.equal(jhin.notes.noCompUsesAll, false);
  assert.deepEqual(jhin.rows[0].fits.map((fit) => fit.holderId), ['DA_Jhin19', 'DA_Jhin19']);
});

test('one answer everywhere: overview, drawer block and finder name the same comp and holder', { skip }, () => {
  const overview = emblemOverview(VN2.comps, rules!);
  assert.equal(overview.rows.length, rules!.emblems.length);
  for (const { emblem, top } of overview.rows) {
    const first = find(VN2.comps, emblem.id).rows.find((row) => row.kind === 'data');
    assert.equal(top?.comp.id, first?.comp.id, emblem.id);
    if (!top) continue;
    // The drawer names only holders players use, never the rules' pick
    const line = holderBlockForComp(top.comp, rules!, VN2.comps).find((entry) => entry.emblemId === emblem.id);
    assert.equal(line?.holderId, top.fits[0].holderSource === 'data' ? top.fits[0].holderId : undefined, `${emblem.id} drawer`);
  }
  for (const comp of VN2.comps) {
    const lines = holderBlockForComp(comp, rules!, VN2.comps);
    assert.ok(lines.every((line, index) => !index || lines[index - 1].share >= line.share), comp.id);
    // The tier list's hit and share: the drawer and "Đồ đang có" read one usage
    assert.ok(lines.every((line) => line.share >= ITEM_HIT_SHARE && line.share === compItemUsage(comp).get(line.emblemId)?.share), comp.id);
  }
  assert.deepEqual(holderBlockForComp(uncounted(VN2.comps[0]), rules!, VN2.comps), [], 'a listed build is no "players add it"');
});

/** Emblem Lab with one emblem picked alone over `comps`: comp id → its data row's fit */
const soloFits = (comps: MetaComp[], emblemId: string) => new Map(find(comps, emblemId).rows.map((row) => [row.comp.id, row.fits[0]]));
/** The holder a drawer line must carry for that fit: the row's, when players use it */
const lineHolder = (fit: EmblemFit) =>
  fit.holderSource === 'data' ? { holderId: fit.holderId, lateGame: fit.lateGame, earlyHolderId: fit.earlyHolderId } : {};

test('the drawer names an emblem only on a comp Emblem Lab lists for it picked alone, with that row\'s holder (VN2, GLOBAL)', { skip }, (t) => {
  for (const fixture of FIXTURES) {
    const fixtureRules = getEmblemRules(fixture.setNumber)!;
    const solo = new Map(fixtureRules.emblems.map((emblem) => [emblem.id, soloFits(fixture.comps, emblem.id)]));
    let lines = 0;
    for (const comp of fixture.comps) {
      for (const line of holderBlockForComp(comp, fixtureRules, fixture.comps)) {
        lines++;
        const label = `${fixture.region} ${comp.id} ${line.emblemId}`;
        const fit = solo.get(line.emblemId)?.get(comp.id);
        assert.ok(fit, `${label}: no Emblem Lab row for the emblem picked alone`);
        assert.equal(fit.source, 'data', label);
        const holder = lineHolder(fit);
        assert.equal(line.holderId, holder.holderId, `${label} holder`);
        assert.equal(line.lateGame, holder.lateGame, `${label} late game`);
        assert.equal(line.earlyHolderId, holder.earlyHolderId, `${label} early holder`);
        // The share stays the comp's own (what "Đồ đang có" reads)
        assert.equal(line.share, compItemUsage(comp).get(line.emblemId)?.share, `${label} share`);
      }
    }
    // Converse: every row Emblem Lab fills from players' data is a drawer line; the rest (no unit the data names can
    // take it, or a listed build with no counted boards) is counted, not shown
    let rows = 0;
    let unshown = 0;
    for (const [emblemId, fits] of solo) {
      for (const [compId, fit] of fits) {
        rows++;
        const comp = fixture.comps.find((entry) => entry.id === compId)!;
        const shown = holderBlockForComp(comp, fixtureRules, fixture.comps).some((line) => line.emblemId === emblemId);
        const counted = fit.source === 'data' && (compItemUsage(comp).get(emblemId)?.games ?? 0) > 0;
        assert.equal(shown, counted, `${fixture.region} ${compId} ${emblemId}: converse`);
        if (!shown) unshown++;
      }
    }
    assert.ok(lines > 0, `${fixture.region}: some drawer lines checked`);
    t.diagnostic(`${fixture.region}: ${lines} drawer lines, every one an Emblem Lab row with its holder; ${rows} Emblem Lab rows for single emblems, ${unshown} with no drawer line`);
  }
});

test('an emblem on 8%+ of a comp\'s boards that the tier list ranks under its floor is no drawer line (VN2 Ấn Hitmaker, 22/12/2026)', { skip }, () => {
  // Prod VN2 22/12/2026: Ionic Spark Jazz Jinx carried Ấn Hitmaker on 10% of its boards (Smeech) and its drawer named
  // it, while Emblem Lab and the tier list's "Đồ đang có" list only Cổ Điển Jhin (score 0.6, floor 0.3 × that)
  const JAZZ_JINX = 's19-ionicspark19-jazz19-jinx19';
  const jinx = VN2.comps.find((comp) => comp.id === JAZZ_JINX)!;
  const boards = Math.round((jinx.analysedBoards ?? 0) * 0.1);
  const hitmaker = { itemId: EMBLEM.hitmaker, boards, copies: boards, countedBy: 'board' as const, share: 0.1, holders: [{ unitId: 'DA_Smeech19', copies: Math.round(boards * 0.6) }] };
  const withHitmaker: MetaComp = { ...jinx, emblemUse: [...(jinx.emblemUse ?? []), hitmaker] };
  const pool = VN2.comps.map((comp) => (comp.id === JAZZ_JINX ? withHitmaker : comp));
  assert.ok((compItemUsage(withHitmaker).get(EMBLEM.hitmaker)?.share ?? 0) >= ITEM_HIT_SHARE, 'its own boards carry it on 8%+');
  assert.deepEqual(find(pool, EMBLEM.hitmaker).rows.map((row) => row.comp.id), ['s19-virtuosos19-jhin19-vladimir19']);
  assert.equal(holderBlockForComp(withHitmaker, rules!, pool).some((line) => line.emblemId === EMBLEM.hitmaker), false);
  // Ranked over a pool where it leads, the same comp gets the line, with Emblem Lab's holder: the pool decides
  const alone = [withHitmaker];
  const row = find(alone, EMBLEM.hitmaker).rows[0];
  assert.equal(row.comp.id, JAZZ_JINX);
  const line = holderBlockForComp(withHitmaker, rules!, alone).find((entry) => entry.emblemId === EMBLEM.hitmaker);
  assert.equal(line?.holderId, 'DA_Smeech19');
  assert.equal(line?.holderId, row.fits[0].holderId);
  // A page with no comps to rank shows no block
  assert.deepEqual(holderBlockForComp(withHitmaker, rules!, []), []);
});

test('rows say when the numbers are pooled from every server', { skip }, () => {
  const rows = find(VN2.comps, EMBLEM.rock).rows;
  const rockVayne = rows.find((row) => row.comp.id === 's19-demonvision19-vayne19-locke19')!;
  assert.equal(rockVayne.globalData, true);
  assert.equal(find(VN2.comps, EMBLEM.pentakill).rows[0].globalData, false);
});

test('"Mở Xếp bài" opens the board the row shows: every emblem on its holder, three items at most', { skip }, () => {
  // Ấn Đồ Tể on Cổ Điển Jhin goes to Jhin, whose three slots are full: it takes the last item's place, in the row and
  // in the builder alike (never three items plus a badge)
  const row = find(VN2.comps, EMBLEM.mosher).rows.find((entry) => entry.comp.id === 's19-virtuosos19-jhin19-vladimir19')!;
  const jhin = row.board.find((unit) => unit.champId === 'DA_Jhin19')!;
  assert.deepEqual(jhin.emblemIds, [EMBLEM.mosher]);
  assert.deepEqual(jhin.items, ['TFT_Item_InfinityEdge', 'TFT_Item_LastWhisper', EMBLEM.mosher]);
  assert.deepEqual(builderBoard(row).map((unit) => unit.items), row.board.map((unit) => unit.items));
  // The server lists a holder's build most-held first, so the emblem comes last: two picked emblems on one holder
  // must both survive (the builder dropped one when it cut the build before adding the emblems)
  const serverOrder = (comps: MetaComp[]) => comps.map((comp) => ({
    ...comp,
    emblemUse: comp.emblemUse?.map((use) => ({
      ...use,
      holders: use.holders.map((holder) => holder.items ? { ...holder, items: [...holder.items.filter((id) => id !== use.itemId), use.itemId] } : holder),
    })),
  }));
  for (const fixture of [VN2, GLOBAL]) {
    for (const selection of [[EMBLEM.hitmaker, EMBLEM.mosher], [EMBLEM.illbeats, EMBLEM.rock, EMBLEM.rock], [EMBLEM.pentakill, EMBLEM.pentakill, EMBLEM.mosher], [EMBLEM.kda]]) {
      for (const entry of find(serverOrder(fixture.comps), ...selection).rows) {
        for (const [index, unit] of builderBoard(entry).entries()) {
          assert.ok(unit.items.length <= 3);
          for (const id of entry.board[index].emblemIds) assert.ok(unit.items.includes(id), `${fixture.region} ${entry.comp.id} ${unit.champId} ${id}`);
        }
      }
    }
  }
});
