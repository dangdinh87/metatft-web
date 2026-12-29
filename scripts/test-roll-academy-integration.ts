import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createElement, Fragment } from 'react';
import { renderToStaticMarkup } from 'react-dom/server.edge';
import { AcademyLootArt } from '../src/components/roll-academy/AcademyLootArt';
import { adoptObservedPatch, champById, tftData } from '../src/data/gameData';
import { META_COMPS } from '../src/data/metaComps';
import { getAcademyCompPreset, getAcademyRoster } from '../src/data/roll-academy';
import { getActiveSetNumber, LIVE_SET_NUMBER, SETS, subscribeActiveSet, switchActiveSet } from '../src/data/set-registry';
import { createAcademyAssetCache, getAcademyAsset, indexAcademyAssets, type AcademyAsset } from '../src/lib/roll-academy/academy-assets';
import { entityHref } from '../src/lib/seo/entity-link';
import { buildLocaleSitemapXml, buildPageSeo } from '../src/lib/seo/page-seo';
import { buildRollAcademyLink, readRollAcademyPreset } from '../src/lib/seo/roll-academy-link';
import { buildSitePath, canonicalRedirectPath, parseSitePath } from '../src/lib/seo/site-routes';

test('the blue ground orb uses its own shell and mark with unique paint servers per drop', () => {
  const markup = renderToStaticMarkup(createElement(Fragment, null,
    createElement(AcademyLootArt, { appearance: 'orb-blue' }),
    createElement(AcademyLootArt, { appearance: 'orb-blue' }),
    createElement(AcademyLootArt, { appearance: 'orb-blue', form: 'inventory' }),
    createElement(AcademyLootArt, { appearance: 'orb-silver' }),
  ));
  const sprites = [...markup.matchAll(/<svg\b.*?<\/svg>/g)].map(match => match[0]);
  const blueGround = sprites.filter(sprite => sprite.includes('data-blue-orb-shell'));
  assert.equal(sprites.length, 4);
  assert.equal(blueGround.length, 2);
  const usedIds = new Set<string>();
  for (const sprite of blueGround) {
    assert.match(sprite, /data-blue-orb-mark/);
    const localIds = new Set([...sprite.matchAll(/\bid="([^"]+)"/g)].map(match => match[1]));
    assert.ok(localIds.size > 0);
    for (const id of localIds) {
      assert.ok(!usedIds.has(id), 'separate orbs must not share paint IDs');
      usedIds.add(id);
    }
    const references = [...sprite.matchAll(/url\(#([^)]+)\)/g)];
    assert.ok(references.length > 0);
    for (const [, reference] of references) {
      assert.ok(localIds.has(reference), 'each orb must resolve its own gradient');
    }
  }
});

test('the auxiliary asset index requires exact set, patch, API ID, type and verified provenance', () => {
  const candidate: AcademyAsset = { setNumber: 19, patch: '19.1', apiId: 'DA_KDA', type: 'trait',
    url: '/art/roll-academy/verified/test-fixture.png', source: 'https://ddragon.leagueoflegends.com/cdn/19.1.0/test.png',
    version: '19.1.0', status: 'verified' };
  const index = indexAcademyAssets([candidate, { ...candidate, apiId: 'pending', status: 'pending' },
    { ...candidate, apiId: 'untrusted', source: 'https://ddragon.leagueoflegends.com.attacker.test/test.png' },
    { ...candidate, apiId: 'invalid-path', url: '/art/roll-academy/verified/../wrong.png' }]);
  assert.deepEqual([...index.values()], [candidate]);
  for (const key of [[18, '19.1', candidate.apiId, 'trait'], [19, '19.2', candidate.apiId, 'trait'],
    [19, '19.1', 'K/DA', 'trait'], [19, '19.1', candidate.apiId, 'item']]) {
    assert.ok(!index.has(JSON.stringify(key)));
  }
  assert.throws(() => indexAcademyAssets([candidate, candidate]), /Duplicate/);
  assert.equal(getAcademyAsset(18, '19.1', candidate.apiId, 'trait'), undefined);
});

test('asset decode failure persists across repeated offers with no new load request', async () => {
  let requests = 0;
  const cache = createAcademyAssetCache(async url => {
    requests++;
    if (url === 'missing.png') throw new Error('Decode failure');
    return true;
  });
  assert.deepEqual(await Promise.all([cache.load('missing.png'), cache.load('missing.png'), cache.load('valid.png')]), [false, false, true]);
  assert.deepEqual(await Promise.all([cache.load('missing.png'), cache.load('valid.png')]), [false, true]);
  assert.equal(requests, 2);
  assert.ok(cache.hasFailed('missing.png'));
  assert.ok(!cache.hasFailed('valid.png'));
});

test('Set 19 preview projects exactly the 62 normal shop units by canonical ID', () => {
  const roster = getAcademyRoster();
  assert.equal(roster.length, 62);
  assert.equal(new Set(roster.map(({ id }) => id)).size, roster.length);
  assert.deepEqual([1, 2, 3, 4, 5].map((cost) => roster.filter((champ) => champ.cost === cost).length), [14, 13, 14, 13, 8]);
  for (const entry of roster) {
    assert.equal(entry.setNumber, 19);
    const champion = champById.get(entry.id);
    assert.ok(champion);
    assert.equal(champion.cost, entry.cost);
    assert.ok(!champion.isSummon && !champion.unlockCondition && !champion.unlockConditionEn);
    assert.equal(champion.slots ?? 1, 1);
  }
  assert.ok(!roster.some(({ id }) => id === 'DA_AkaliKDA19' || id === 'DA_18_Ahri'));
});

test('a newer patch label (registry bump or adopted from live games) keeps the Set 19 roster', () => {
  const before = getAcademyRoster().map(({ id }) => id);
  const live = SETS.find((s) => s.setNumber === 19)!;
  const registryPatch = live.patch;
  const next = `19.${Number(registryPatch.split('.')[1]) + 1}`;
  const labels = [tftData.patchLabel, tftData.patchLabelEn];
  try {
    // The deploy that bumps SETS to the next patch, whatever the current one is…
    (live as { patch: string }).patch = next;
    assert.deepEqual(getAcademyRoster().map(({ id }) => id), before);
    // …and the label the server adopts from ranked games
    assert.equal(adoptObservedPatch(next), true);
    assert.ok(tftData.patchLabel.includes(next));
    assert.deepEqual(getAcademyRoster().map(({ id }) => id), before);
    assert.equal(before.length, 62);
  } finally {
    (live as { patch: string }).patch = registryPatch;
    [tftData.patchLabel, tftData.patchLabelEn] = labels as [string, string | undefined];
  }
});

test('comp training link keeps localized labels and only eligible unique targets', () => {
  const source = META_COMPS[0];
  assert.ok(source);
  const comp = {
    playstyle: 'Fast 9' as const,
    units: [...source.units, ...source.units, { ...source.units[0], champId: 'DA_18_Ahri' }],
  };
  const preset = getAcademyCompPreset(comp, 'Chủ lực & chống chịu');
  assert.ok(preset);
  assert.equal(preset.level, 9);
  assert.ok(preset.excludedCount > 0);
  assert.ok(!preset.championIds.includes('DA_18_Ahri'));
  assert.equal(new Set(preset.championIds).size, preset.championIds.length);
  const url = new URL(buildRollAcademyLink('en', preset), 'http://localhost');
  assert.equal(url.pathname, '/en/roll-academy');
  assert.deepEqual(readRollAcademyPreset(url.search), preset);
});

test('unsupported and malformed presets are safe for the setup screen', () => {
  assert.equal(readRollAcademyPreset('?set=18'), undefined);
  assert.deepEqual(readRollAcademyPreset('?raUnits=DA_Ahri19,DA_Ahri19,invalid-id&raLevel=999&raExcluded=-3'), {
    championIds: ['DA_Ahri19'],
    level: undefined,
    label: undefined,
    excludedCount: undefined,
  });
  assert.equal(getAcademyCompPreset({ units: [], playstyle: 'Standard' }, ''), null);
});

test('comp level suggestion can roll every included champion tier', () => {
  const expensive = getAcademyRoster().find(({ cost }) => cost === 5);
  assert.ok(expensive);
  const comp = {
    playstyle: 'Slow Roll 6' as const,
    units: [{ ...META_COMPS[0].units[0], champId: expensive.id }],
  };
  const preset = getAcademyCompPreset(comp, 'Late unit');
  assert.ok(preset);
  assert.equal(preset.level, 7);
});

test('shared routes resolve the Academy and leave existing tools and comp URLs intact', () => {
  for (const path of ['/roll-academy', '/en/roll-academy', '/ja/roll-academy']) {
    const route = parseSitePath(path);
    assert.ok(route);
    assert.equal(route.tab, 'rollAcademy');
    assert.equal(buildSitePath(route).pathname, path);
  }
  assert.equal(canonicalRedirectPath('/vi/roll-academy/'), '/roll-academy');
  assert.equal(parseSitePath('/en/tools')?.tab, 'tools');
  assert.equal(parseSitePath(`/comps/${META_COMPS[0].id}`)?.detail?.kind, 'comp');
});

test('secondary Akali details keep the exact champion ID in a reloadable link', () => {
  const primaryId = 'DA_AkaliKDA19';
  const secondaryId = 'DA_Akali_TrueDamage19';
  assert.equal(entityHref('unit', primaryId), '/champions/akali');
  assert.deepEqual(parseSitePath('/champions/akali')?.detail, { kind: 'unit', id: primaryId });

  // True Damage Akali has her own slug (split by her distinct trait), so the link is a real page
  assert.equal(entityHref('unit', secondaryId), '/champions/akali-true-damage');
  assert.deepEqual(parseSitePath('/champions/akali-true-damage')?.detail, { kind: 'unit', id: secondaryId });
  assert.equal(buildSitePath({ lang: 'vi', tab: 'database', detail: { kind: 'unit', id: secondaryId } }).fallbackDetail ?? false, false);
});

test('set switching: an unregistered set is a no-op, and switching sets clears the previous unit query', { timeout: 10000 }, async () => {
  const origin = 'http://localhost';
  const originalWindow = Object.getOwnPropertyDescriptor(globalThis, 'window');
  const originalDocument = Object.getOwnPropertyDescriptor(globalThis, 'document');
  const browser = {
    location: new URL('/database?detail=unit&id=DA_Akali_TrueDamage19', origin),
    localStorage: { setItem: () => undefined },
    history: { pushState: (_state: unknown, _title: string, url: string) => { browser.location = new URL(url, origin); } },
  };
  const goToSet = (setNumber: number) => new Promise<void>((resolve) => {
    const unsubscribe = subscribeActiveSet(() => { unsubscribe(); resolve(); });
    switchActiveSet(setNumber);
  });
  Object.defineProperty(globalThis, 'window', { value: browser, configurable: true });
  Object.defineProperty(globalThis, 'document', { value: {}, configurable: true });
  try {
    // Set 18 was dropped from the site: asking for it changes nothing (no URL rewrite, no re-render)
    let notified = false;
    const unsubscribe = subscribeActiveSet(() => { notified = true; });
    switchActiveSet(18);
    await new Promise((resolve) => setTimeout(resolve, 20));
    unsubscribe();
    assert.equal(notified, false);
    assert.equal(getActiveSetNumber(), LIVE_SET_NUMBER);
    assert.equal(browser.location.search, '?detail=unit&id=DA_Akali_TrueDamage19');
    // Live-set champion links never carry ?set=
    assert.equal(entityHref('unit', 'DA_Akali_TrueDamage19'), '/champions/akali-true-damage');

    // When a second set is registered (PBE or archive), switching to it must drop the unit query,
    // because a champion ID belongs to exactly one set
    const other = SETS.find((s) => s.setNumber !== LIVE_SET_NUMBER);
    if (other) {
      await goToSet(other.setNumber);
      assert.equal(browser.location.searchParams.get('detail'), null);
      assert.equal(browser.location.searchParams.get('id'), null);
      await goToSet(LIVE_SET_NUMBER);
      assert.equal(browser.location.searchParams.get('set'), null);
    }
  } finally {
    if (getActiveSetNumber() !== LIVE_SET_NUMBER) await goToSet(LIVE_SET_NUMBER);
    if (originalWindow) Object.defineProperty(globalThis, 'window', originalWindow);
    else Reflect.deleteProperty(globalThis, 'window');
    if (originalDocument) Object.defineProperty(globalThis, 'document', originalDocument);
    else Reflect.deleteProperty(globalThis, 'document');
  }
});

test('shared SSR and sitemap advertise VI and EN Academy pages with stable canonical URLs', () => {
  const origin = 'https://metatft.cc';
  const vi = buildPageSeo({ pathname: '/roll-academy', origin });
  const en = buildPageSeo({ pathname: '/en/roll-academy', origin });
  assert.equal(vi.status, 200);
  assert.equal(vi.canonical, `${origin}/roll-academy`);
  assert.match(vi.bodyHtml, /<h1[^>]*>Luyện roll<\/h1>/);
  assert.match(vi.description, /bể tướng chung/);
  assert.deepEqual(vi.hreflangLangs, ['vi', 'en']);
  assert.equal(en.canonical, `${origin}/en/roll-academy`);
  assert.match(en.bodyHtml, /<h1[^>]*>Roll Academy<\/h1>/);
  assert.match(buildPageSeo({ pathname: '/ja/roll-academy', origin }).robots, /^noindex/);
  assert.match(buildLocaleSitemapXml(origin, 'vi') ?? '', /<loc>https:\/\/metatft\.cc\/roll-academy<\/loc>/);
  assert.match(buildLocaleSitemapXml(origin, 'en') ?? '', /<loc>https:\/\/metatft\.cc\/en\/roll-academy<\/loc>/);
  assert.doesNotMatch(buildLocaleSitemapXml(origin, 'ja') ?? '', /\/roll-academy/);
});
