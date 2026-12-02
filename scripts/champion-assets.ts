import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mkdir, mkdtemp, open, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import {
  CHAMPION_ART_KINDS, championAssetContentBase, championAssetIdentity, createChampionAssetRegistry, isChampionAssetSource, validateChampionAsset,
  type ChampionAsset, type ChampionAssetChannel, type ChampionArtKind,
} from '../src/lib/champion-assets/registry';

const cacheDir = '.cache/champion-assets';
const liveManifest = 'src/lib/champion-assets/manifest.json';
const previewManifest = 'src/lib/champion-assets/pbe-manifest.json';
const previewContentDir = join(cacheDir, 'preview');
const hash = (data: Uint8Array) => createHash('sha256').update(data).digest('hex');
const json = async <T>(file: string): Promise<T> => JSON.parse(await readFile(file, 'utf8')) as T;

interface Unit { apiName: string; variantId?: string; name: string; nameEn?: string; cost: number }
interface Dataset { setNumber: number; patchLabel: string; champions: Unit[] }
interface Manifest { schemaVersion: 1; entries: ChampionAsset[] }
interface Review {
  setNumber: number;
  patch: string;
  channel: ChampionAssetChannel;
  sourceVersion: string;
  sourceUrl: string;
  metadataUrl?: string;
  bindingRegistryUrl?: string;
  rightsEvidence: string;
  adapter: 'riot-legacy' | 'riot-unreal' | 'cdragon-legacy' | 'cdragon-reviewed';
  compatiblePatches?: string[];
  exclude?: { apiId: string; reason: string }[];
  mappings?: { apiId: string; sourceId: string; variantId?: string; bindingPath?: string;
    kinds?: Partial<Record<ChampionArtKind, string>>; evidence?: string }[];
}
interface RiotUnit { id: string; image?: { group?: string; full?: string; icon?: string } }
interface LegacyUnit { apiName: string; tileIcon?: string; squareIcon?: string }
interface Candidate { unit: Unit; sourceId: string; sourceUrl: string; evidenceUrl: string; kind: ChampionArtKind; reviewNote?: string }

/**
 * Served width per kind, and the smallest source width accepted for it. The resizer only ever
 * shrinks, so a source below the minimum would ship small and look blurry once the UI stretches it:
 * fail the sync instead of letting that through silently.
 */
const ART_SIZE: Record<ChampionArtKind, { width: number; minSourceWidth: number }> = {
  splash: { width: 640, minSourceWidth: 256 },
  hero: { width: 512, minSourceWidth: 512 },
  square: { width: 128, minSourceWidth: 128 },
  portrait: { width: 128, minSourceWidth: 128 },
  board: { width: 128, minSourceWidth: 128 },
};
const isWideArt = (kind: ChampionArtKind) => kind === 'splash';

function getOption(args: string[], name: string) {
  const index = args.indexOf(name);
  return index === -1 ? undefined : args[index + 1];
}

async function loadRoster(setNumber: number): Promise<Dataset> {
  if (!Number.isInteger(setNumber) || setNumber < 1) throw new Error('Expected a numeric TFT Set ID.');
  const data = await json<Dataset>(`src/data/tft-set${setNumber}.json`);
  if (data.setNumber !== setNumber || !Array.isArray(data.champions)) throw new Error(`Invalid Set ${setNumber} roster`);
  return data;
}

async function request(url: string, limit: number, isImage: boolean, offline: boolean): Promise<Buffer> {
  const file = join(cacheDir, `${hash(Buffer.from(url))}.${isImage ? 'img' : 'json'}`);
  if (offline) return readFile(file);
  const response = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(25000), headers: { Accept: isImage ? 'image/*' : 'application/json' } });
  const type = response.headers.get('content-type') ?? '';
  if (!response.ok || !(isImage ? /^image\//i : /(?:json|octet-stream)/i).test(type)) throw new Error(`HTTP ${response.status} / ${type}: ${url}`);
  const size = Number(response.headers.get('content-length'));
  if (size > limit) throw new Error(`Payload too large: ${url}`);
  const bytes = Buffer.from(await response.arrayBuffer());
  if (bytes.length > limit) throw new Error(`Payload too large: ${url}`);
  await mkdir(cacheDir, { recursive: true });
  await writeFile(file, bytes);
  return bytes;
}

function pngDimensions(bytes: Buffer) {
  if (bytes.length < 33 || bytes.subarray(0, 8).toString('hex') !== '89504e470d0a1a0a'
    || bytes.toString('ascii', 12, 16) !== 'IHDR' || !bytes.includes(Buffer.from('IEND'))) throw new Error('Expected a complete PNG');
  const width = bytes.readUInt32BE(16);
  const height = bytes.readUInt32BE(20);
  if (width < 32 || height < 32 || width > 4096 || height > 4096) throw new Error('Unreasonable art dimensions');
  return { width, height };
}

function hasUnrealBinding(table: string, root: string, apiId: string, path: string): boolean {
  const needle = path.toLowerCase();
  const lowerId = apiId.toLowerCase();
  if (!needle.startsWith(root.toLowerCase()) || !needle.endsWith(`/${lowerId}`) || !/^[/\w]+$/.test(path)) return false;
  let offset = table.indexOf(needle);
  while (offset >= 0) {
    const end = offset + needle.length;
    if (!/[a-z0-9_]/.test(table[end] ?? '') || table.startsWith(lowerId, end)) return true;
    offset = table.indexOf(needle, end);
  }
  return false;
}

function candidateFiles(review: Review, roster: Dataset, source: unknown, bindingTable?: string): Candidate[] {
  const exclude = new Set(review.exclude?.map(row => row.apiId));
  const aliases = new Map(review.mappings?.map(row => [row.apiId, row]));
  for (const id of [...exclude, ...aliases.keys()]) {
    if (!roster.champions.some(unit => unit.apiName === id)) throw new Error(`Unknown mapped or excluded ID ${id}`);
  }
  if (aliases.size !== (review.mappings?.length ?? 0)) throw new Error('Duplicate API ID in review mappings');
  const riot = source as { version?: string; data?: Record<string, RiotUnit> };
  const cdragon = source as { sets?: Record<string, { champions?: LegacyUnit[] }>; meta?: { game?: string; pin?: string } };
  const legacy = review.adapter === 'riot-legacy';
  const isRiot = legacy || review.adapter === 'riot-unreal';
  if (isRiot && (riot.version !== review.sourceVersion || !riot.data)) throw new Error('Riot data version/schema mismatch');
  if (review.adapter === 'cdragon-legacy' && !cdragon.sets?.[review.setNumber]?.champions) throw new Error('CommunityDragon roster lacks this Set');

  const rosterCandidates = roster.champions.flatMap((unit): Candidate[] => {
    if (exclude.has(unit.apiName)) return [];
    const mapping = aliases.get(unit.apiName);
    if (mapping && mapping.variantId !== unit.variantId) throw new Error(`Wrong variant for ${unit.apiName}`);
    const sourceId = mapping?.sourceId ?? unit.apiName;
    const attach = (kind: ChampionArtKind, sourceUrl: string): Candidate => ({
      unit, sourceId, sourceUrl, evidenceUrl: review.sourceUrl, kind, reviewNote: mapping?.evidence,
    });
    if (isRiot) {
      const candidates = Object.entries(riot.data ?? {}).filter(([key, record]) => record.id === sourceId && (legacy
        ? new RegExp(`/TFTSet${review.setNumber}/(?:Shop|Characters)/`, 'i').test(key) : key === sourceId));
      if (candidates.length > 1) throw new Error(`Ambiguous Riot record for ${sourceId}`);
      const art = candidates[0]?.[1].image;
      if (!art || art.group !== 'tft-champion') return [];
      const url = (file: string) => new URL(`../../img/tft-champion/${file}`, review.sourceUrl).href;
      const image = (file: string | undefined) => file && /^[\w.-]+\.png$/i.test(file) ? url(file) : undefined;
      const splash = image(art.full);
      const square = legacy ? undefined : image(art.icon);
      return [...(splash ? [attach('splash', splash)] : []), ...(square
        ? [attach('square', square), attach('portrait', square), attach('board', square)] : [])];
    }
    if (review.adapter === 'cdragon-legacy') {
      const records = cdragon.sets?.[review.setNumber]?.champions?.filter(record => record.apiName === sourceId) ?? [];
      if (records.length > 1) throw new Error(`Ambiguous CommunityDragon record for ${sourceId}`);
      // The legacy extract puts the square client texture in tileIcon.
      const art = records[0]?.tileIcon?.toLowerCase();
      if (!art || !new RegExp(`^assets/characters/tft${review.setNumber}[_/][/\\w.-]+\\.tex$`).test(art)) return [];
      const square = new URL(`../../game/${art.replace(/\.tex$/, '.png')}`, review.sourceUrl).href;
      return [attach('square', square), attach('portrait', square), attach('board', square)];
    }
    if (!mapping?.kinds || !mapping.evidence?.trim()) return [];
    const reviewOrigin = new URL(review.sourceUrl);
    const base = `${reviewOrigin.origin}/tft/${review.patch}.0/`;
    if (!review.sourceUrl.startsWith(base) || cdragon.meta?.game !== 'tft' || cdragon.meta.pin !== review.sourceVersion
      || !review.sourceVersion.startsWith(`tft-${review.channel}-`)) {
      throw new Error('Standalone CommunityDragon export version mismatch');
    }
    if (bindingTable !== undefined) {
      const root = `/Set_${review.setNumber}/Champions/${sourceId}/`;
      const path = mapping.bindingPath ?? `${root}${unit.apiName}`;
      if (!hasUnrealBinding(bindingTable, root, unit.apiName, path)) throw new Error(`No exact Unreal binding for ${unit.apiName}: ${path}`);
    }
    return CHAMPION_ART_KINDS.flatMap(kind => {
      const url = mapping.kinds?.[kind];
      if (!url) return [];
      const path = new URL(url).pathname;
      if (!url.startsWith(base) || !/^[a-z0-9_]+$/.test(sourceId)
        || !path.toLowerCase().includes(`/set_${review.setNumber}/content/champions/${sourceId}/`)) {
        throw new Error(`Wrong patch, Set or variant namespace for ${unit.apiName}/${kind}`);
      }
      return [attach(kind, url)];
    });
  });
  const sourceOwners = new Map<string, string>();
  for (const candidate of rosterCandidates) {
    if (!isChampionAssetSource(candidate.sourceUrl, 'image')) throw new Error(`Unapproved image path ${candidate.sourceUrl}`);
    const previous = sourceOwners.get(candidate.sourceUrl);
    if (previous && previous !== candidate.unit.apiName) throw new Error(`Duplicate art URL for ${previous} and ${candidate.unit.apiName}`);
    sourceOwners.set(candidate.sourceUrl, candidate.unit.apiName);
  }
  return rosterCandidates;
}

async function sync(file: string, args: string[]) {
  const review = await json<Review>(file);
  const dataset = await loadRoster(review.setNumber);
  if (dataset.patchLabel.match(/\d+\.\d+[a-z]?/i)?.[0] !== review.patch || !['live', 'pbe'].includes(review.channel)
    || !['riot-legacy', 'riot-unreal', 'cdragon-legacy', 'cdragon-reviewed'].includes(review.adapter)
    || !isChampionAssetSource(review.sourceUrl, 'evidence')) throw new Error('Review source, Set or patch not valid for the local roster');
  if (review.adapter === 'riot-unreal' && !review.sourceVersion.startsWith(`${review.patch}.`)) throw new Error('Riot Unreal source version must match the reviewed patch');
  const isApply = args.includes('--apply');
  const isMirror = args.includes('--mirror');
  const offline = args.includes('--offline');
  const source = JSON.parse((await request(review.sourceUrl, 32_000_000, false, offline)).toString('utf8')) as unknown;
  if (review.adapter === 'cdragon-legacy') {
    const expected = new URL('../../content-metadata.json', review.sourceUrl).href;
    if (review.metadataUrl !== expected) throw new Error('Expected the pinned CommunityDragon metadata URL');
    const metadata = JSON.parse((await request(expected, 100_000, false, offline)).toString('utf8')) as { version?: string };
    if (metadata.version !== review.sourceVersion) throw new Error('CommunityDragon content version mismatch');
  }
  let bindingTable: string | undefined;
  if (review.adapter === 'cdragon-reviewed' && review.channel === 'pbe') {
    const expected = new URL('../tft/assetregistry.bin', review.sourceUrl).href;
    const index = getOption(args, '--binding-index');
    if (review.bindingRegistryUrl !== expected || !index) throw new Error(`Provide --binding-index with the Unreal name table downloaded from ${expected}`);
    bindingTable = (await readFile(index)).toString('latin1').toLowerCase();
  }
  const candidates = candidateFiles(review, dataset, source, bindingTable);
  if (!candidates.length) throw new Error('No exact unit and image bindings found');
  const temp = isMirror ? await mkdtemp(join(cacheDir, 'sync-')) : undefined;
  const payloads = new Map<string, Buffer>();
  const photos = new Map<string, Promise<{ bytes: Buffer; sourceSha256: string; ext: string }>>();
  const verifiedAt = new Date().toISOString();
  let cursor = 0;

  try {
    const entries: ChampionAsset[] = new Array(candidates.length);
    const errors: string[] = [];
    async function worker() {
      for (let index = cursor++; index < candidates.length; index = cursor++) {
        const candidate = candidates[index];
        const size = ART_SIZE[candidate.kind];
        const plan = `${candidate.sourceUrl}|${size.width}`;
        let work = photos.get(plan);
        if (!work) {
          work = request(candidate.sourceUrl, 5_000_000, true, offline).then(async original => {
            const { width, height } = pngDimensions(original);
            // Riot's square textures are sometimes off by one (Akali True Damage mobile is 512×513)
            if (!isWideArt(candidate.kind) && Math.abs(width - height) > 1) throw new Error(`Expected a square texture, received ${width}×${height}`);
            if (width < size.minSourceWidth) throw new Error(`Source ${width}×${height} is below the ${size.minSourceWidth}px minimum for ${candidate.kind}`);
            const sourceSha256 = hash(original);
            if (!temp) return { bytes: original, sourceSha256, ext: 'png' };
            const input = join(temp, `${sourceSha256}.png`);
            const output = join(temp, `${sourceSha256}-${size.width}.webp`);
            await writeFile(input, original);
            execFileSync(process.env.CHAMPION_ASSET_PYTHON ?? 'python', ['scripts/resize-champion-asset.py', input, output, String(size.width)]);
            return { bytes: await readFile(output), sourceSha256, ext: 'webp' };
          });
          photos.set(plan, work);
        }
        try {
          const photo = await work;
          const sha256 = hash(photo.bytes);
          const content = { setNumber: review.setNumber, patch: review.patch, channel: review.channel, sourceVersion: review.sourceVersion, sha256 };
          const usesLocalCopy = Boolean(temp || review.channel === 'pbe');
          const url = usesLocalCopy ? `${championAssetContentBase(content)}.${photo.ext}`
            : `${candidate.sourceUrl}?v=${sha256}`;
          const asset: ChampionAsset = {
            ...content,
            apiId: candidate.unit.apiName, variantId: candidate.unit.variantId, kind: candidate.kind,
            name: candidate.unit.nameEn ?? candidate.unit.name, sourceId: candidate.sourceId,
            sourceUrl: candidate.sourceUrl, evidenceUrl: candidate.evidenceUrl,
            rightsEvidence: review.rightsEvidence, verificationStatus: review.channel === 'live' ? 'verified' : 'provisional',
            lastVerifiedAt: verifiedAt, sourceSha256: photo.sourceSha256,
            url, compatiblePatches: review.compatiblePatches, reviewNote: candidate.reviewNote, bindingRegistryUrl: review.bindingRegistryUrl,
          };
          const problem = validateChampionAsset(asset);
          if (problem) throw new Error(problem);
          entries[index] = asset;
          if (usesLocalCopy) payloads.set(url, photo.bytes);
        } catch (error) {
          errors.push(`${candidate.unit.apiName}/${candidate.kind}: ${String(error)}`);
        }
      }
    }
    await Promise.all(Array.from({ length: 10 }, worker));
    const owners = new Map<string, string>();
    for (const entry of entries) {
      if (!entry) continue;
      const key = `${entry.kind}/${entry.sourceSha256 ?? entry.sha256}`;
      const previous = owners.get(key);
      if (previous && previous !== entry.apiId) errors.push(`${entry.apiId}/${entry.kind}: duplicate image bytes with ${previous}`);
      owners.set(key, entry.apiId);
    }
    if (errors.length) throw new Error(`${errors.length} assets failed validation\n${errors.join('\n')}`);

    const manifestPath = review.channel === 'pbe' ? previewManifest : liveManifest;
    const replacementKeys = new Set(entries.map(championAssetIdentity));
    const kinds = new Set(candidates.map(candidate => candidate.kind));
    if (isApply) {
      for (const [url, bytes] of payloads) {
        const path = localAssetFile(url);
        await mkdir(dirname(path), { recursive: true });
        try {
          await writeFile(path, bytes, { flag: 'wx' });
        } catch (error) {
          if ((error as NodeJS.ErrnoException).code !== 'EEXIST' || hash(await readFile(path)) !== hash(bytes)) throw error;
        }
      }
    }
    const lockPath = `${manifestPath}.lock`;
    const lock = isApply ? await open(lockPath, 'wx') : undefined;
    try {
      const current = await json<Manifest>(manifestPath);
      if (current.schemaVersion !== 1 || !Array.isArray(current.entries)) throw new Error('Unsupported manifest');
      const merged = current.entries.filter(asset => !replacementKeys.has(championAssetIdentity(asset)) && !(asset.setNumber === review.setNumber
        && asset.patch === review.patch && asset.channel === review.channel && asset.evidenceUrl === review.sourceUrl && kinds.has(asset.kind)));
      const manifest = { schemaVersion: 1, entries: [...merged, ...entries].sort((a, b) => championAssetIdentity(a).localeCompare(championAssetIdentity(b))) };
      const other = await json<Manifest>(review.channel === 'pbe' ? liveManifest : previewManifest);
      console.log(JSON.stringify({ mode: isApply ? 'apply' : 'dry-run', imported: entries.length, images: photos.size, skipped: review.exclude ?? [],
        coverage: coverage(dataset, [...manifest.entries, ...other.entries], review.patch) }, null, 2));
      if (!isApply) return;
      const staging = `${manifestPath}.${process.pid}.tmp`;
      await writeFile(staging, `${JSON.stringify(manifest, null, 2)}\n`, { flag: 'wx' });
      await rename(staging, manifestPath);
    } finally {
      if (lock) {
        await lock.close();
        await rm(lockPath);
      }
    }
  } finally {
    if (temp) await rm(temp, { recursive: true, force: true });
  }
}

function localAssetFile(url: string): string {
  return url.startsWith('/__dev/champion-art/') ? join(previewContentDir, url.split('/').at(-1)!) : `public${url}`;
}

function coverage(data: Dataset, entries: ChampionAsset[], patch: string) {
  const registry = createChampionAssetRegistry(entries);
  return Object.fromEntries(CHAMPION_ART_KINDS.map(kind => {
    const rows = data.champions.map(unit => ({ id: unit.apiName, status: registry.audit({ setNumber: data.setNumber, patch,
      channel: 'live', allowPbePreview: true, apiId: unit.apiName, variantId: unit.variantId, kind }).status }));
    return [kind, { total: rows.length, verified: rows.filter(row => row.status === 'verified').length,
      provisional: rows.filter(row => row.status === 'provisional').length,
      missing: rows.filter(row => row.status !== 'verified' && row.status !== 'provisional') }];
  }));
}

async function audit(mode: string, args: string[]) {
  const manifests = await Promise.all([liveManifest, previewManifest].map(path => json<Manifest>(path)));
  if (manifests.some(manifest => manifest.schemaVersion !== 1)) throw new Error('Unsupported manifest schema');
  const entries = manifests.flatMap(manifest => manifest.entries);
  const datasets = await Promise.all([18, 19].map(loadRoster));
  const known = new Map(datasets.map(dataset => [dataset.setNumber, dataset]));
  const ids = new Set<string>();
  const hashes = new Map<string, string>();
  const checked = new Map<string, Promise<Buffer>>();
  const errors: string[] = [];
  for (const entry of entries) {
    const id = championAssetIdentity(entry);
    const dataset = known.get(entry.setNumber);
    const champion = dataset?.champions.find(row => row.apiName === entry.apiId);
    const problem = validateChampionAsset(entry);
    if (problem) errors.push(`${id} ${problem}`);
    if (!dataset) errors.push(`${id} wrong Set`);
    else if (!champion) errors.push(`${id} not on roster`);
    else if (champion.variantId !== entry.variantId) errors.push(`${id} wrong variant`);
    const ownerKey = JSON.stringify([entry.setNumber, entry.patch, entry.channel, entry.kind, entry.sourceSha256 ?? entry.sha256]);
    const owner = hashes.get(ownerKey);
    if (owner && owner !== entry.apiId) errors.push(`${id} duplicate image bytes with ${owner}`);
    hashes.set(ownerKey, entry.apiId);
    if (ids.has(id)) errors.push(`${id} duplicate identity`);
    ids.add(id);
    if (mode !== 'validate' || problem) continue;
    try {
      if (entry.url.startsWith('/')) {
        const bytes = await readFile(localAssetFile(entry.url));
        const validContainer = entry.url.endsWith('.png') ? Boolean(pngDimensions(bytes))
          : bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP';
        if (hash(bytes) !== entry.sha256 || !validContainer) {
          throw new Error('unexpected local image format or content digest');
        }
      }
      if (args.includes('--online') || args.includes('--cached')) {
        let pending = checked.get(entry.sourceUrl);
        if (!pending) {
          pending = request(entry.sourceUrl, 5_000_000, true, args.includes('--cached'));
          checked.set(entry.sourceUrl, pending);
        }
        const bytes = await pending;
        pngDimensions(bytes);
        if (hash(bytes) !== (entry.sourceSha256 ?? entry.sha256)) throw new Error('source bytes changed');
      }
    } catch (error) { errors.push(`${id} ${String(error)}`); }
  }
  const output = { mode, errors, sets: datasets.map(data => ({ setNumber: data.setNumber,
    coverage: coverage(data, entries, data.patchLabel.match(/\d+\.\d+[a-z]?/i)?.[0] ?? '') })) };
  const report = getOption(args, '--report');
  if (report) {
    await mkdir(dirname(report), { recursive: true });
    await writeFile(report, `${JSON.stringify(output, null, 2)}\n`);
  }
  console.log(JSON.stringify({ ...output, sets: output.sets.map(set => ({ ...set, coverage: Object.fromEntries(Object.entries(set.coverage)
    .map(([kind, entry]) => [kind, { ...entry, missing: entry.missing.length }])) })) }, null, 2));
  if (errors.length) process.exitCode = 1;
}

const [mode, ...args] = process.argv.slice(2);
try {
  if (mode === 'sync') {
    const path = getOption(args, '--review');
    if (!path?.endsWith('.json')) throw new Error('Provide --review <review.json>. Use --apply only after a successful dry run.');
    await sync(path, args);
  } else if (mode === 'audit' || mode === 'validate') await audit(mode, args);
  else throw new Error('Expected assets command audit, sync or validate');
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
