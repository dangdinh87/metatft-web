import assert from 'node:assert/strict';
import { test } from 'node:test';
import { datasetForSet, getChampionArtForSet, getChampionArtRecordForSet } from '../src/data/gameData';
import { loadSetBundle } from '../src/data/set-datasets';
import {
  CHAMPION_PLACEHOLDER, championAssetContentBase, createChampionAssetRegistry, validateChampionAsset,
  type ChampionAsset, type ChampionAssetRequest,
} from '../src/lib/champion-assets/registry';
import { createAcademyAssetCache, getAcademyAsset } from '../src/lib/roll-academy/academy-assets';

function asset(overrides: Partial<ChampionAsset> = {}): ChampionAsset {
  const sourceVersion = overrides.sourceVersion ?? '19.1.0';
  const base = `https://ddragon.leagueoflegends.com/cdn/${sourceVersion}`;
  const sha256 = 'a'.repeat(64);
  const sourceUrl = `${base}/img/tft-champion/fixture.png`;
  return {
    setNumber: 19, patch: '19.1', channel: 'live', apiId: 'DA_Test19', name: 'Same Name',
    kind: 'splash', sourceId: 'DA_19_Test', sourceUrl, url: `${sourceUrl}?v=${sha256}`, sourceVersion,
    verificationStatus: 'verified', lastVerifiedAt: '2026-11-30', sha256,
    evidenceUrl: `${base}/data/en_US/tft-champion.json`, rightsEvidence: 'https://developer.riotgames.com/docs/tft', ...overrides,
  };
}

const request: ChampionAssetRequest = { setNumber: 19, patch: '19.1', channel: 'live', apiId: 'DA_Test19', kind: 'splash' };

test('canonical IDs, set namespaces and variant IDs are independent of the display name', () => {
  const normal = asset();
  const variant = asset({ variantId: 'headliner' });
  const prior = asset({ setNumber: 18, patch: '18.7', apiId: 'DA_18_Test', sourceVersion: '16.23.1' });
  const registry = createChampionAssetRegistry([normal, variant, prior]);
  assert.equal(registry.resolve(request), normal);
  assert.equal(registry.resolve({ ...request, variantId: 'headliner' }), variant);
  assert.equal(registry.resolve({ ...request, variantId: 'other' }), undefined);
  assert.equal(registry.audit({ ...request, variantId: 'other' }).status, 'wrongVariant');
  assert.equal(registry.audit({ ...request, apiId: 'DA_18_Test' }).status, 'wrongSet');
  assert.equal(registry.resolve({ ...request, setNumber: 18, patch: '18.7', apiId: 'DA_18_Test' }), prior);
  assert.equal(registry.resolve({ ...request, apiId: 'Same Name' }), undefined);
});

test('exact Live, approved compatible patches, opt-in PBE and missing are ordered', () => {
  const exact = asset();
  const older = asset({ patch: '19.0', sourceVersion: '19.0.0', compatiblePatches: ['19.1'] });
  const preview = asset({ channel: 'pbe', verificationStatus: 'provisional' });
  preview.url = `${championAssetContentBase(preview)}.png`;
  const optedIn = { ...request, allowPbePreview: true };
  assert.equal(createChampionAssetRegistry([preview, older, exact]).resolve(optedIn), exact);
  assert.equal(createChampionAssetRegistry([preview, older]).resolve(optedIn), older);
  assert.equal(createChampionAssetRegistry([preview]).resolve(request), undefined);
  assert.equal(createChampionAssetRegistry([preview]).resolve(optedIn), preview);
  // A patch bump falls back to the same Set's newest record instead of blanking the art…
  assert.equal(createChampionAssetRegistry([exact]).resolve({ ...request, patch: '19.2' }), exact);
  // …but never outranks a patch-matched one, and never crosses Sets
  assert.equal(createChampionAssetRegistry([exact, older]).resolve({ ...request, patch: '19.0' }), older);
  assert.equal(createChampionAssetRegistry([exact]).resolve({ ...request, setNumber: 18, patch: '18.7' }), undefined);
  assert.equal(createChampionAssetRegistry([exact]).resolve({ ...optedIn, channel: 'pbe' }), undefined);
  assert.equal(createChampionAssetRegistry([]).audit(request).status, 'missing');
});

test('registry rejects malformed URLs, LoL defaults, copied cache pointers, and duplicate keys', () => {
  const basic = asset();
  for (const invalid of [
    asset({ sourceUrl: 'https://ddragon.leagueoflegends.com/cdn/19.1.0/img/champion/Ahri.png' }),
    asset({ sourceUrl: 'https://raw.communitydragon.org/latest/game/assets/characters/tft18_xayah/old.png' }),
    asset({ sourceUrl: 'https://ddragon.leagueoflegends.com.example.test/cdn/19.1.0/img/tft-champion/x.png' }),
    asset({ url: '/art/tiles/DA_Test19.webp' }),
    asset({ verificationStatus: 'provisional' }),
    asset({ patch: '19.2' }),
    asset({ compatiblePatches: ['18.7'] }),
  ]) {
    assert.ok(validateChampionAsset(invalid));
    assert.equal(createChampionAssetRegistry([invalid]).audit({ ...request, patch: invalid.patch }).status, 'invalid');
  }
  assert.equal(createChampionAssetRegistry([basic, { ...basic }]).audit(request).status, 'invalid');
});

test('versioned cache separates new image bytes from a failed old URL', async () => {
  const first = asset();
  const updated = asset({ sha256: 'b'.repeat(64), url: `${first.sourceUrl}?v=${'b'.repeat(64)}` });
  let requests = 0;
  const cache = createAcademyAssetCache(async url => { requests++; return url === updated.url; });
  assert.equal(await cache.load(first.url), false);
  assert.equal(await cache.load(first.url), false);
  assert.equal(await cache.load(updated.url), true);
  assert.equal(requests, 2);
});

test('website and Academy use the same Set 19 identity; switching to an archive cannot supply another set', async () => {
  // Set 18 was dropped from the site: no archive bundle can load, so it cannot supply Set 19 art or data
  assert.equal(await loadSetBundle(18), undefined);
  assert.equal(datasetForSet(18), undefined);
  const id = 'DA_Ezreal19';
  const archiveId = 'DA_18_Ezreal';
  const official = getChampionArtRecordForSet(19, id, 'splash');
  assert.deepEqual(getAcademyAsset(19, '19.1', id, 'shop'), official);
  assert.equal(getChampionArtForSet(19, archiveId, 'splash'), CHAMPION_PLACEHOLDER);
  assert.equal(getChampionArtForSet(18, id, 'portrait'), CHAMPION_PLACEHOLDER);
  // Provisional live Set 19 ships its reviewed PBE art, and keeps it across a patch bump
  assert.ok(official && official.url !== CHAMPION_PLACEHOLDER && official.url.startsWith('/art/champion-assets/19/'));
  assert.equal(getChampionArtForSet(19, id, 'splash', undefined, '19.2'), official!.url);
  for (const set of [19]) {
    const dataset = datasetForSet(set);
    assert.ok(dataset && dataset.champions.length > 0, `Set ${set} dataset is loaded`);
    for (const unit of dataset.champions) {
      assert.equal(unit.squareIcon, getChampionArtForSet(set, unit.apiName, 'square'));
      assert.equal(unit.tileIcon, getChampionArtForSet(set, unit.apiName, 'portrait'));
      assert.equal(unit.splashIcon, getChampionArtForSet(set, unit.apiName, 'splash'));
      assert.doesNotMatch(unit.splashIcon, /\/art\/splash\/|\/img\/champion\//);
    }
  }
});

test('browser build manifests (slimmed, prevalidated) resolve exactly like the full manifests', async () => {
  const { buildSlimChampionManifests } = await import('../server/slim-champion-manifest-plugin');
  const { championAssetEntries } = await import('../src/lib/champion-assets/registry');
  const slimFiles = Object.values(buildSlimChampionManifests());
  const slimEntries = slimFiles.flatMap((f, i) =>
    (i === 0 ? f.entries.filter(a => a.channel === 'live') : f.entries)) as unknown as ChampionAsset[];
  const full = createChampionAssetRegistry(championAssetEntries);
  const slim = createChampionAssetRegistry(slimEntries, { prevalidated: true });
  let checked = 0;
  for (const a of championAssetEntries) {
    for (const patch of [a.patch, `${a.setNumber}.99`]) {
      for (const channel of ['live', 'pbe'] as const) {
        for (const allowPbePreview of [false, true]) {
          const request = { setNumber: a.setNumber, patch, channel, apiId: a.apiId, variantId: a.variantId, kind: a.kind, allowPbePreview };
          const want = full.resolve(request);
          const got = slim.resolve(request);
          assert.equal(got?.url, want?.url, JSON.stringify(request));
          assert.equal(got?.channel, want?.channel, JSON.stringify(request));
          checked++;
        }
      }
    }
  }
  assert.ok(checked > 1000, `checked ${checked} requests`);
  // and the slim files really dropped provenance
  assert.ok(slimFiles.every(f => f.entries.every(e => !('sourceUrl' in e) && !('sha256' in e))));
});
