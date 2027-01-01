/**
 * Set 19 dataset integrity: Riot's mid-patch numbers are in, PBE placeholders are gone, augments Riot ships
 * under another code are kept. Run: npm run test:set19-data
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import dataset from '../src/data/tft-set19.json';
import midpatch from './data/set19-midpatch-corrections.json';
import patch192 from './data/set19-patch-19-2-corrections.json';
import audit from './data/set19-client-audit-corrections.json';
import placeholders from './data/set19-placeholder-fixes.json';
import riot from './data/set19-riot-ddragon-corrections.json';
import { addSet19Augments, applySet19AugmentAliases, applySet19TextCorrections, applySet19TextCorrectionsToLocale, readSet19TextCorrections, TEXT_CORRECTION_FILES } from './lib/set19-text-corrections.mjs';
import ko from '../src/data/i18n/set19/ko.json';
import ja from '../src/data/i18n/set19/ja.json';
import es from '../src/data/i18n/set19/es.json';
import { entityIdFromSlug } from '../src/lib/seo/entity-slugs';

type Entity = { apiName: string; name?: string; nameEn?: string; desc?: string; descEn?: string; ability?: { desc?: string; descEn?: string }; stats?: Record<string, number> };
type TextEdit = { field: string; from: string; to: string };
type Change = { kind: string; apiName: string; riot?: string[]; client?: string[]; text?: TextEdit[]; stats?: { from: Record<string, number>; to: Record<string, number> } };

const collections: Record<string, Entity[]> = {
  champion: dataset.champions as Entity[],
  trait: dataset.traits as Entity[],
  item: dataset.items as Entity[],
  augment: dataset.augments as Entity[],
};
const find = (kind: string, apiName: string) => collections[kind].find((e) => e.apiName === apiName);
const field = (e: Entity, path: string) => path.split('.').reduce<unknown>((o, k) => (o as Record<string, unknown>)?.[k], e) as string;
const texts = (e: Entity) => [e.name, e.nameEn, e.desc, e.descEn, e.ability?.desc, e.ability?.descEn].filter((s): s is string => typeof s === 'string');
const allEntities = () => Object.values(collections).flat();

const RIOT_NOTES = /^https:\/\/teamfighttactics\.leagueoflegends\.com\/en-us\/news\/game-updates\/teamfight-tactics-patch-19-\d+\/$/;
// Oldest first, as scripts/lib/set19-text-corrections.mjs applies them
type PatchDoc = { sourceUrl: string; changes: Change[] };
/** 19.3 and later (set19-patch-19-N-corrections.json): picked up by name, so a new patch needs no edit here */
const later = readSet19TextCorrections(process.cwd()).slice(TEXT_CORRECTION_FILES.length) as PatchDoc[];
const riotPatches = [midpatch, patch192, ...later] as unknown as PatchDoc[];
const patches = [midpatch, patch192, audit, ...later] as unknown as PatchDoc[];
const pipeline = [midpatch, patch192, audit, placeholders, ...later] as unknown as PatchDoc[];

test('every change since the 19.1 mid-patches is traceable to the Riot patch notes', () => {
  for (const doc of riotPatches) {
    assert.match(doc.sourceUrl, RIOT_NOTES);
    for (const change of doc.changes) {
      assert.ok(change.riot?.length, `${change.apiName} quotes Riot's line`);
      assert.ok(change.text?.length || change.stats, `${change.apiName} changes something`);
    }
  }
});

test('every live-client audit change says what the client shows', () => {
  for (const change of audit.changes as unknown as Change[]) {
    assert.ok(change.client?.length, `${change.apiName} quotes the client value`);
    assert.ok(change.text?.length || change.stats, `${change.apiName} changes something`);
  }
});

test('the dataset carries Riot\'s current numbers (19.1 mid-patches, 19.2, then each later patch)', () => {
  const all = patches.flatMap((doc) => doc.changes);
  all.forEach((change, i) => {
    const entity = find(change.kind, change.apiName);
    assert.ok(entity, `${change.kind} ${change.apiName} exists`);
    // A number an entry set may be changed again by a later one, which is then the one the dataset must show
    const later = all.slice(i + 1).filter((c) => c.kind === change.kind && c.apiName === change.apiName);
    for (const edit of change.text ?? []) {
      const value = field(entity, edit.field);
      const again = later.some((c) => (c.text ?? []).some((e) => e.field === edit.field && value.includes(e.to)));
      assert.ok(value.includes(edit.to) || again, `${change.apiName} ${edit.field} has "${edit.to}"`);
      if (!edit.to.includes(edit.from)) assert.ok(!value.includes(edit.from), `${change.apiName} ${edit.field} lost "${edit.from}"`);
    }
    for (const [k, v] of Object.entries(change.stats?.to ?? {})) {
      if (later.some((c) => c.stats && k in c.stats.to)) continue;
      assert.equal(entity.stats?.[k], v, `${change.apiName} ${k}`);
    }
  });
  // Spot checks against the audit (Riot's numbers, not the PBE ones)
  assert.match(field(find('champion', 'DA_Yone19')!, 'ability.descEn'), /235\/350\/1500/);
  assert.match(field(find('champion', 'DA_Vayne19')!, 'ability.descEn'), /40% Durability/);
  assert.match(field(find('champion', 'DA_Zeri19')!, 'ability.descEn'), /ignoring 35% of their Armor/);
  assert.equal(find('champion', 'DA_Sona19')!.stats!.mana, 240);
  assert.match(find('trait', 'DA_Pentakill19')!.descEn!, /\(5\) 35% .*\n\(7\) 40% /);
  assert.match(find('trait', 'DA_Illbeats19')!.descEn!, /50% stronger/);
  // 28/12 audit: PBE numbers no patch note mentions, and values that change with star level
  assert.match(field(find('champion', 'DA_Camille19')!, 'ability.descEn'), /255\/380\/610/);
  assert.match(field(find('champion', 'DA_Tristana19')!, 'ability.desc'), /155\/230\/345/);
  assert.equal(find('champion', 'DA_Locke19')!.stats!.hp, 1000);
  assert.match(find('item', 'DA_Artifact_GoldCollector')!.descEn!, /25% chance/);
});

test('re-applying every reviewed correction to the committed dataset changes nothing', () => {
  const copy = structuredClone(dataset);
  const aliases = applySet19AugmentAliases(copy, riot);
  assert.deepEqual(addSet19Augments(copy, [audit]), { added: 0 });
  const counts = applySet19TextCorrections(copy, pipeline);
  assert.deepEqual(aliases, { renamed: 0, dropped: 0 });
  assert.equal(counts.text, 0);
  assert.equal(counts.stats, 0);
  assert.deepEqual(copy, dataset);
});

test('the pipeline applies the reviewed files in the order these tests use', () => {
  const names = readSet19TextCorrections(process.cwd()).map((doc) => doc.changes);
  assert.deepEqual(names, pipeline.map((doc) => doc.changes));
});

test('augments a later patch added sit after their neighbour, with real art and text', () => {
  for (const { after, augment } of audit.addedAugments) {
    const at = dataset.augments.findIndex((a) => a.apiName === augment.apiName);
    assert.ok(at > 0, `${augment.apiName} is in the dataset`);
    assert.equal(dataset.augments[at - 1].apiName, after);
    assert.match(dataset.augments[at].icon, /^\/art\/set19-icons\/augments\//);
    assert.ok(dataset.augments[at].desc && dataset.augments[at].descEn);
  }
});

test('no lone "?" placeholder, no doubled percentage, in any name or description', () => {
  for (const e of allEntities()) {
    for (const s of texts(e)) {
      assert.doesNotMatch(s, /(?<![\w?])\?(?![\w?])/, `${e.apiName}: lone "?" in "${s.slice(0, 80)}"`);
      assert.doesNotMatch(s, /\d+%\d+%/, `${e.apiName}: doubled percentage in "${s.slice(0, 80)}"`);
    }
  }
});

test('no ability text prints a number twice in a row ("25" in a tag after "25" read "2525")', () => {
  const twice = dataset.champions.flatMap((c) =>
    [c.ability?.desc, c.ability?.descEn].flatMap((t) => (t?.match(/(?<![\d.,])(\d{2,3})\1(?!\d)/g) ?? []).filter((n) => !/^9+$/.test(n)).map((n) => `${c.name}: ${n}`))
  );
  assert.deepEqual(twice, []);
});

test('every champion has Health, except the reviewed gaps that still lack a Riot source', () => {
  const known = new Set<string>(placeholders.knownGaps.championHpZero.ids);
  for (const c of dataset.champions) {
    if (known.has(c.apiName)) assert.equal(c.stats.hp, 0, `${c.apiName} got Health: drop it from knownGaps`);
    else assert.ok(c.stats.hp > 0, `${c.apiName} has Health 0`);
  }
});

test('augments Riot ships under another code are kept, under Riot\'s code and text', () => {
  const augments = new Map((dataset.augments as Entity[]).map((a) => [a.apiName, a]));
  const aliases = Object.entries(riot.augments as Record<string, { aliasOf?: string; name: string; nameEn: string; descEn: string }>)
    .filter(([, fix]) => fix.aliasOf);
  assert.equal(aliases.length, 11);
  for (const [code, fix] of aliases) {
    const a = augments.get(code);
    assert.ok(a, `${code} (${fix.nameEn}) is in the dataset`);
    assert.ok(!augments.has(fix.aliasOf!), `PBE code ${fix.aliasOf} is gone`);
    assert.equal(a.nameEn, fix.nameEn);
    assert.equal(a.name, fix.name);
    assert.equal(a.descEn, fix.descEn);
  }
  for (const { apiName } of riot.augmentsNotInGame) assert.ok(!augments.has(apiName), `${apiName} stays out`);
  // /augments/blind-box was a 404
  assert.match(entityIdFromSlug('augment', 'blind-box', 'en') ?? '', /^DA_VIPAccess/);
  assert.match(entityIdFromSlug('augment', 'strange-duet', 'en') ?? '', /^DA_DangerousDuet$/);
  assert.equal(entityIdFromSlug('augment', 'keeping-tempo', 'en'), 'DA_Steamroll');
});

test('a correction whose source text drifted fails loudly instead of silently skipping', () => {
  const doc = { changes: [{ kind: 'champion', apiName: 'X', text: [{ field: 'ability.descEn', from: 'deals 10', to: 'deals 12' }] }] };
  const make = (descEn: string) => ({ champions: [{ apiName: 'X', ability: { descEn } }], traits: [], items: [], augments: [] });
  const fresh = make('It deals 10 damage.');
  assert.deepEqual(applySet19TextCorrections(fresh, [doc]), { text: 1, stats: 0, alreadyApplied: 0 });
  assert.equal(fresh.champions[0].ability.descEn, 'It deals 12 damage.');
  assert.deepEqual(applySet19TextCorrections(fresh, [doc]), { text: 0, stats: 0, alreadyApplied: 1 });
  assert.throws(() => applySet19TextCorrections(make('It deals 11 damage.'), [doc]), /review the correction/);
  assert.throws(() => applySet19TextCorrections(make('deals 10, then deals 10'), [doc]), /found 2/);
  const stats = { changes: [{ kind: 'champion', apiName: 'X', stats: { from: { hp: 1200 }, to: { hp: 1300 } } }] };
  assert.throws(() => applySet19TextCorrections({ champions: [{ apiName: 'X', stats: { hp: 1100 } }] }, [stats]), /stats/);
});

test('alias step renames the PBE code, or drops it when Riot\'s code is already there', () => {
  const corrections = { augments: { DA_VIPAccess: { aliasOf: 'DA_BlindBox' }, DA_Steamroll: { aliasOf: 'DA_KeepingTempo' } } };
  const d = { augments: [{ apiName: 'DA_BlindBox' }, { apiName: 'DA_KeepingTempo' }, { apiName: 'DA_Steamroll' }] };
  assert.deepEqual(applySet19AugmentAliases(d, corrections), { renamed: 1, dropped: 1 });
  assert.deepEqual(d.augments.map((a) => a.apiName), ['DA_VIPAccess', 'DA_Steamroll']);
});

test('locale trait text keeps Riot\'s English breakpoint lines: the mid-patch numbers apply there too', () => {
  for (const [locale, table] of Object.entries({ ko, ja, es })) {
    const copy = structuredClone(table) as { traits: Record<string, { desc?: string }> };
    applySet19TextCorrectionsToLocale(copy, [midpatch]);
    const penta = copy.traits.DA_Pentakill19?.desc ?? '';
    if (!penta) continue;
    assert.match(penta, /\(5\) 35% \(AD \+ AP\)/, `${locale} Pentakill`);
    assert.doesNotMatch(penta, /\(5\) 30% \(AD \+ AP\)/, `${locale} Pentakill`);
    assert.deepEqual(applySet19TextCorrectionsToLocale(copy, [midpatch]).text, 0, `${locale}: idempotent`);
  }
});

test('committed locale tables carry the mid-patch numbers and Riot names of the restored augments', () => {
  for (const [locale, table] of Object.entries({ ko, ja, es })) {
    const t = table as { traits: Record<string, { desc?: string }>; augments: Record<string, { name?: string }> };
    const penta = t.traits.DA_Pentakill19?.desc ?? '';
    if (penta) assert.match(penta, /\(5\) 35% \(AD \+ AP\)/, `${locale} Pentakill`);
    const aliases = Object.entries((riot as { augments: Record<string, { aliasOf?: string; locales?: Record<string, string> }> }).augments).filter(
      ([, fix]) => fix.aliasOf && fix.locales?.[locale]
    );
    for (const [apiName, fix] of aliases) {
      assert.equal(t.augments[apiName]?.name, fix.locales![locale], `${locale} ${apiName}`);
      assert.equal(t.augments[fix.aliasOf!], undefined, `${locale}: PBE code ${fix.aliasOf} dropped`);
    }
  }
});

test('a locale rebuild drops the PBE codes of aliased augments too', async () => {
  const { applySet19RiotLocaleCorrections } = await import('./lib/set19-riot-corrections.mjs');
  const alias = Object.entries((riot as { augments: Record<string, { aliasOf?: string }> }).augments).find(([, f]) => f.aliasOf);
  assert.ok(alias);
  const [, fix] = alias!;
  const table = { augments: { [fix.aliasOf!]: { name: 'PBE name' } } };
  applySet19RiotLocaleCorrections(table, 'ko', riot);
  assert.equal((table.augments as Record<string, unknown>)[fix.aliasOf!], undefined);
});
