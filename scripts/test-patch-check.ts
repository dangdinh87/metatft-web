import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { comparableText, ddragonReleases, riotText } from './lib/riot-ddragon.mjs';
import { TEXT_CORRECTION_FILES, textCorrectionFiles } from './lib/set19-text-corrections.mjs';
import {
  NOTES_URL, NOTHING_OUTSIDE, addDays, bumpLabels, comparePatch, defaultPatch, diffAugments, diffRoster, patchSteps,
  readRepo, readSchedule, startCorrections, uncoveredChanges,
  type OutsideEvidence, type PatchStep, type RepoEvidence,
} from './patch-lib';

const ROOT = process.cwd();
const NEXT = { patch: '19.3', date: '2027-01-06', sure: true };
const LATER = '2027-01-20';

/** A site where everything of 19.3 is in, and the outside world that goes with it. Tests break one thing at a time. */
function ready(): { repo: RepoEvidence; out: OutsideEvidence } {
  const text = 'Gain 3 gold.';
  const one = (id: string, name: string, nameEn: string) => ({ [id]: { name: nameEn, description: text, vi: name } });
  const table = (x: Record<string, { name: string; description: string; vi: string; cost?: number }>, vi = false) =>
    Object.fromEntries(Object.entries(x).map(([id, e]) => [id, { name: vi ? e.vi : e.name, description: e.description, cost: e.cost }]));
  const augments = one('DA_Gift', 'Quà', 'Gift');
  const champion = { DA_19_Ahri: { name: 'Ahri', vi: 'Ahri', description: '', cost: 4 } };
  const item = { ...one('DA_SunfireCape', 'Áo Choàng Lửa', 'Sunfire Cape'), ...one('DA_RedBuff', 'Bùa Đỏ', 'Red Buff') };
  const trait = one('DA_Trait_Jazz', 'Jazz', 'Jazz');
  const comps = [{ id: 'ahri', ids: ['ahri'], name: 'Ahri Jazz', pickRate: 5, units: ['DA_Ahri19', 'DA_Sona19'] }];
  return {
    repo: {
      setNumber: 19,
      schedule: [{ patch: '19.2', date: '2026-12-16', sure: true }, NEXT, { patch: '19.4', date: '2027-01-27', sure: true }],
      labels: { 'src/data/set-registry.ts': '19.3', 'src/data/tft-set19.json': '19.3' },
      dataset: {
        setNumber: 19, patchLabel: 'Bản 19.3 • Mùa 19', patchLabelEn: 'Patch 19.3 • Set 19',
        champions: [{ apiName: 'DA_Ahri19', name: 'Ahri', nameEn: 'Ahri', cost: 4 }],
        traits: [{ apiName: 'DA_Trait_Jazz', name: 'Jazz', nameEn: 'Jazz' }],
        items: [{ apiName: 'TFT_Item_RedBuff', name: 'Áo Choàng Lửa', nameEn: 'Sunfire Cape' }],
        augments: [{ apiName: 'DA_Gift', name: 'Quà', nameEn: 'Gift', descEn: text }],
      },
      augmentSource: { version: '17.1.1', checkedAt: '2027-01-06' },
      riotTextIds: [],
      hiddenAugments: [],
      corrections: [{ sourceUrl: NOTES_URL('19.3'), checkedAt: '2027-01-06', changes: [{ kind: 'unit', apiName: 'DA_Ahri19' }], notApplied: [] }],
      correctionsError: '',
      missingIcons: [],
      roleItemsClient: '17.1',
      roleItemsDate: '2027-01-06',
      rulesPatch: '19.3',
      cheatSheetPatch: '19.3',
      pictures: ['wide-vi', 'wide-en', 'tall-vi', 'tall-en'].map((x) => `tft-set-19-patch-19-3-${x}.jpg`),
      cheatSheetDate: '2027-01-07T01:00:00.000Z',
      picturesDate: '2027-01-07T01:00:00.000Z',
      articles: [
        { slug: 'ban-cap-nhat-dtcl-19-3', category: 'patch', patch: '19.3', languages: 8 },
        { slug: 'doi-hinh-dtcl-mua-19-manh-nhat', category: 'guide', patch: '19.3', languages: 8 },
      ],
      guideMentions: [{ file: 'a.ts', patch: '19.3' }],
      unsortedAugments: [],
      augmentPicks: { DA_Gift: ['ahri'] },
      augmentPicksDate: '2027-01-11T00:00:00.000Z',
      openersDate: '2027-01-10',
      cosmeticsDate: '2027-01-06',
      templates: { ahri: ['DA_Ahri19', 'DA_Sona19'] },
    },
    out: {
      notesPublished: true,
      livePatch: '19.3',
      leagueClient: '17.1',
      riotData: {
        version: '17.1.1', publishedAt: '2027-01-05T21:00:00.000Z',
        en: { augments: table(augments), champion: table(champion), item: table(item), trait: table(trait) },
        vi: { augments: table(augments, true), champion: table(champion, true), item: table(item, true), trait: table(trait, true) },
        before: { augments: ['DA_Gift'], champion: ['DA_19_Ahri'], item: ['DA_SunfireCape', 'DA_RedBuff'], trait: ['DA_Trait_Jazz'] },
      },
      site: { patch: '19.3', articleOnline: true, changes: { patch: '19.3', rows: [{ kind: 'unit', id: 'DA_Ahri19', from: '100', to: '110' }] }, comps },
    },
  };
}

function judge(change: (x: { repo: RepoEvidence; out: OutsideEvidence }) => void = () => {}, today = LATER): Record<string, PatchStep> {
  const x = ready();
  change(x);
  return Object.fromEntries(patchSteps(NEXT, x.repo, x.out, today).map((s) => [s.id, s]));
}

test('everything in: every step is done and says nothing is left', () => {
  for (const s of Object.values(judge())) {
    assert.equal(s.status, 'done', `${s.id}: ${s.detail}`);
    assert.equal(s.next, '', s.id);
  }
});

test('step ids stay the same, because the admin page keys on them', () => {
  assert.deepEqual(Object.keys(judge()), [
    'notes', 'game-live', 'patch-label', 'site-label', 'augment-text', 'balance-numbers', 'roster', 'icons', 'role-items',
    'game-rules', 'cheat-sheet', 'cheat-sheet-pictures', 'patch-article', 'augment-groups', 'cosmetics', 'next-date',
    'augment-comps', 'openers', 'match-lineups', 'climb-guide',
  ]);
});

test('one thing left behind: its step alone goes back to not done', () => {
  const cases: Record<string, (x: { repo: RepoEvidence; out: OutsideEvidence }) => void> = {
    notes: ({ out }) => { out.notesPublished = false; },
    'patch-label': ({ repo }) => { repo.labels['src/data/tft-set19.json'] = '19.2'; },
    'augment-text': ({ repo }) => { repo.dataset.augments[0].descEn = 'Gain 2 gold.'; },
    'balance-numbers': ({ repo }) => { repo.corrections = []; },
    roster: ({ repo }) => { repo.dataset.champions[0].cost = 3; },
    icons: ({ repo }) => { repo.missingIcons = ['DA_Gift']; },
    'role-items': ({ repo }) => { repo.roleItemsClient = '16.24'; },
    'game-rules': ({ repo }) => { repo.rulesPatch = '19.2'; },
    'cheat-sheet-pictures': ({ repo }) => { repo.pictures.pop(); },
    'augment-groups': ({ repo }) => { repo.unsortedAugments = ['DA_Gift']; },
    cosmetics: ({ repo }) => { repo.cosmeticsDate = '2026-12-21'; },
    'next-date': ({ repo }) => { repo.schedule[2].sure = false; },
    'augment-comps': ({ repo }) => { repo.augmentPicks.DA_Gift = ['gone-comp']; },
    openers: ({ repo }) => { repo.openersDate = '2027-01-08'; },
    'match-lineups': ({ repo }) => { repo.templates.ahri = ['DA_Kaisa19']; },
    'climb-guide': ({ repo }) => { repo.guideMentions[0].patch = '19.2'; },
  };
  for (const [id, change] of Object.entries(cases)) {
    const left = Object.values(judge(change)).filter((s) => s.status !== 'done');
    assert.deepEqual(left.map((s) => [s.id, s.status]), [[id, 'todo']]);
    assert.notEqual(left[0].next, '', id);
  }
});

test('outside sources that cannot be read never count as done', () => {
  const steps = judge(({ repo, out }) => { Object.assign(out, NOTHING_OUTSIDE); repo.articles.shift(); repo.roleItemsDate = '2026-12-14'; });
  for (const id of ['notes', 'game-live', 'site-label', 'augment-text', 'balance-numbers', 'roster', 'icons', 'role-items', 'patch-article', 'augment-groups', 'match-lineups']) {
    assert.equal(steps[id].status, 'unknown', id);
  }
});

test("Riot's data of the patch before counts as nothing done, however well the site matches it", () => {
  const steps = judge(({ out }) => { out.riotData!.publishedAt = '2026-12-15T21:29:00.000Z'; });
  for (const id of ['augment-text', 'roster', 'icons', 'augment-groups']) assert.equal(steps[id].status, 'todo', id);
  assert.match(steps['augment-text'].detail, /17\.1\.1/);
});

test('steps that need games of the patch stay open until there are four days of them', () => {
  assert.equal(judge(undefined, '2027-01-09')['match-lineups'].status, 'todo');
  assert.equal(judge(undefined, '2027-01-10')['match-lineups'].status, 'done');
  assert.equal(judge()['match-lineups'].from, undefined);
  assert.equal(judge(({ repo }) => { repo.openersDate = null; }).openers.from, '2027-01-10');
});

test('pictures taken before the last change to the cheat sheet are stale', () => {
  const s = judge(({ repo }) => { repo.cheatSheetDate = '2027-01-08T00:00:00.000Z'; })['cheat-sheet-pictures'];
  assert.equal(s.status, 'todo');
});

test('an article waits for all its languages; without a file the one the site wrote counts', () => {
  assert.equal(judge(({ repo }) => { repo.articles[0].languages = 3; })['patch-article'].command, 'npm run translate-articles');
  assert.equal(judge(({ repo }) => { repo.articles.shift(); })['patch-article'].status, 'done');
  assert.equal(judge(({ repo, out }) => { repo.articles.shift(); out.site.articleOnline = false; })['patch-article'].status, 'todo');
});

test('augments: changed text comes with the line to paste, new and dropped ones are named', () => {
  const steps = judge(({ repo, out }) => {
    out.riotData!.en.augments.DA_Gift.description = 'Gain 4 gold.';
    out.riotData!.en.augments.DA_New = { name: 'New', description: 'x' };
    repo.dataset.augments.push({ apiName: 'DA_Old', name: 'Cũ', nameEn: 'Old' });
  });
  assert.match(steps['augment-text'].next, /^DA_Gift: \{\}, \/\/ Gift$/m);
  const { repo, out } = ready();
  repo.dataset.augments.push({ apiName: 'DA_Old', name: 'Cũ', nameEn: 'Old' });
  assert.deepEqual(diffAugments(repo, out.riotData!).gone, ['DA_Old']);
  repo.hiddenAugments = ['DA_Old', 'DA_Gift'];
  assert.deepEqual(diffAugments(repo, out.riotData!), { changed: [], added: [], gone: [], back: ['DA_Gift'] });
});

test('roster: ids are matched across the two spellings, and an old id that names another item is not a rename', () => {
  const { repo, out } = ready();
  assert.deepEqual(diffRoster(repo, out.riotData!), []);
  out.riotData!.en.item.DA_NewSword = { name: 'New Sword' };
  out.riotData!.vi.item.DA_NewSword = { name: 'Kiếm Mới' };
  out.riotData!.before.trait.push('DA_Trait_Punk');
  repo.dataset.traits.push({ apiName: 'DA_Trait_Punk', name: 'Punk', nameEn: 'Punk' }, { apiName: 'DA_Trait_Own', name: 'Riêng', nameEn: 'Own' });
  const found = diffRoster(repo, out.riotData!);
  assert.equal(found.length, 2, found.join('; '));
  assert.match(found[0], /DA_Trait_Punk.*không còn/);
  assert.match(found[1], /DA_NewSword.*mới/);
  repo.corrections[0].notApplied = [{ apiName: 'DA_Trait_Punk' }, { apiName: 'DA_NewSword' }];
  assert.deepEqual(diffRoster(repo, out.riotData!), [], 'kept on purpose');
});

test('a number in the notes must be written down or put aside with a reason, in a file of this patch', () => {
  const { repo } = ready();
  repo.dataset.champions.push({ apiName: 'DA_Lux19', name: 'Lux', nameEn: 'Lux' });
  const rows = [
    { kind: 'unit', id: 'DA_Lux19', from: '10', to: '12' },
    { kind: 'augment', id: 'DA_Gift', from: '2', to: '3' },
    { kind: 'unit', id: 'DA_Lux19' },
  ];
  assert.deepEqual(uncoveredChanges(repo, rows, NEXT), ['Lux']);
  repo.corrections.push({ checkedAt: '2026-12-23', changes: [{ kind: 'unit', apiName: 'DA_Lux19' }] });
  assert.deepEqual(uncoveredChanges(repo, rows, NEXT), ['Lux'], "an older patch's file");
  repo.corrections[0].checkedAt = '2027-01-05'; // started the evening before, or on UTC time
  repo.corrections[0].notApplied = [{ entity: 'Ashe / Lux' }];
  assert.deepEqual(uncoveredChanges(repo, rows, NEXT), []);
});

test('an empty corrections file, as patch:prepare leaves it, is not done', () => {
  assert.equal(judge(({ repo }) => { repo.corrections[0].changes = []; })['balance-numbers'].status, 'todo');
});

test('the default patch is the one at hand until its late steps are over', () => {
  const schedule = ready().repo.schedule;
  assert.equal(defaultPatch(schedule, '2026-12-29')?.patch, '19.3');
  assert.equal(defaultPatch(schedule, '2027-01-16')?.patch, '19.3');
  assert.equal(defaultPatch(schedule, '2027-01-17')?.patch, '19.4');
  assert.equal(defaultPatch(schedule, '2027-06-01'), undefined);
  assert.ok(comparePatch('19.10', '19.9') > 0);
  assert.equal(addDays('2026-12-30', 4), '2027-01-03');
});

test('the schedule file: real days in order, events with a title, and a guess never without a note', () => {
  const file = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/data/tft-schedule.json'), 'utf8'));
  const day = (d: string) => assert.equal(new Date(`${d}T00:00:00Z`).toISOString().slice(0, 10), d);
  const patches = readSchedule(ROOT);
  patches.forEach((p, i) => {
    day(p.date);
    assert.match(p.patch, /^\d+\.\d+$/);
    if (i) assert.ok(patches[i - 1].date < p.date && comparePatch(patches[i - 1].patch, p.patch) < 0, p.patch);
    if (!p.sure) assert.ok(p.noteVi, `${p.patch} has no note`);
  });
  assert.equal(new Set(file.events.map((e: { id: string }) => e.id)).size, file.events.length);
  for (const e of file.events) {
    day(e.date);
    if (e.end) { day(e.end); assert.ok(e.end >= e.date, e.id); }
    assert.ok(e.titleVi, e.id);
    if (!e.sure) assert.ok(e.noteVi, `${e.id} has no note`);
  }
});

test('the repo still has everything where the check reads it', () => {
  const repo = readRepo(ROOT);
  const live = repo.labels['src/data/set-registry.ts'];
  assert.ok(repo.schedule.some((p) => p.patch === live), `${live} is not in the schedule`);
  for (const [file, patch] of Object.entries(repo.labels)) assert.equal(patch, live, file);
  for (const key of ['rulesPatch', 'cheatSheetPatch', 'openersDate', 'cosmeticsDate', 'roleItemsClient', 'roleItemsDate'] as const) assert.ok(repo[key], key);
  assert.match(repo.augmentSource.version ?? '', /^\d+\.\d+\.\d+$/);
  assert.equal(repo.correctionsError, '');
  assert.ok(repo.hiddenAugments.length > 0 && repo.riotTextIds.length > 0 && repo.corrections.length > 0);
  assert.ok(repo.articles.some((a) => a.category === 'patch' && a.languages > 0), 'patch articles with translations');
  assert.ok(repo.articles.some((a) => a.slug === 'doi-hinh-dtcl-mua-19-manh-nhat' && a.patch), 'climb guide');
  assert.ok(repo.guideMentions.length > 0, 'links to the climb guide');
  assert.ok(Object.values(repo.augmentPicks).flat().every((id) => repo.templates[id]), 'every hand-picked comp has a template');
});

test('patch:prepare writes the number in all three files, once, and leaves the rest of them alone', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'patch-check-'));
  try {
    const files = ['src/data/set-registry.ts', 'src/data/tft-set19.json', 'scripts/build-set19-provisional.mjs'];
    const read = (root: string) => files.map((f) => fs.readFileSync(path.join(root, f), 'utf8'));
    for (const f of files) {
      fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true });
      fs.copyFileSync(path.join(ROOT, f), path.join(dir, f));
    }
    const before = read(dir);
    const live = readRepo(ROOT).labels['src/data/set-registry.ts']!;
    assert.deepEqual(bumpLabels(dir, 19, '19.99'), files);
    assert.deepEqual(bumpLabels(dir, 19, '19.99'), [], 'a second run has nothing to do');
    const after = read(dir);
    assert.match(after[0], /setNumber: 19, patch: '19\.99', status: 'live'/);
    const data = JSON.parse(after[1]);
    assert.equal(data.patchLabel, 'Bản 19.99 • Mùa 19');
    assert.equal(data.patchLabelEn, 'Patch 19.99 • Set 19');
    assert.deepEqual(after.map((t) => t.replaceAll('19.99', live)), before);

    fs.writeFileSync(path.join(dir, files[2]), '// no label here');
    assert.throws(() => bumpLabels(dir, 19, live), /build-set19-provisional/);
    assert.equal(read(dir)[0], after[0], 'nothing is written when one file has changed shape');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('correction files of later patches are picked up by name, in patch order, after the known ones', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'patch-check-'));
  try {
    fs.mkdirSync(path.join(dir, 'scripts/data'), { recursive: true });
    for (const patch of ['19.10', '19.9']) assert.ok(startCorrections(dir, 19, patch, '2027-04-01'));
    assert.equal(startCorrections(dir, 19, '19.9', '2027-04-02'), null, 'never overwrites');
    const found = textCorrectionFiles(dir) as string[];
    assert.deepEqual(found.slice(0, TEXT_CORRECTION_FILES.length), TEXT_CORRECTION_FILES);
    assert.deepEqual(found.slice(TEXT_CORRECTION_FILES.length).map((f) => /19-\d+/.exec(f)?.[0]), ['19-9', '19-10']);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('Data Dragon releases: newest first by number, across the new year', () => {
  assert.deepEqual(ddragonReleases(['16.24.1', '16.3.1', '17.1.1', 'lolpatch_7.20', '16.23.1', '0.151.2']), ['17.1.1', '16.24.1', '16.23.1', '16.3.1', '0.151.2']);
});

test("Data Dragon text since 1 December 2026: \\r\\n, tags and inline pictures come out as the site's text", () => {
  const raw = '<Rules>Combat start:</Rules>\r\nGain <img id="GoldCoin"/> 3 gold  now.\r\n\r\nSpace Gods Tactician\'s Crown, 2026';
  assert.equal(riotText(raw), 'Combat start:\nGain 3 gold now.');
  assert.equal(comparableText('Deal damage (max: 0/3)'), comparableText('deal damage (max 3)'));
  assert.equal(comparableText('Riot’s  Gift'), comparableText("Riot's Gift"));
  assert.notEqual(comparableText('Gain 3 gold'), comparableText('Gain 4 gold'));
});
