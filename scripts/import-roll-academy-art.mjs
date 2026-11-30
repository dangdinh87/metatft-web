import { createHash } from 'node:crypto';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const repoPath = (path) => fileURLToPath(new URL(`../${path}`, import.meta.url));
const verifiedDirectory = 'public/art/roll-academy/verified';
const manifestPath = 'src/lib/roll-academy/asset-manifest.json';
const fields = {
  trait: ['trait', 'full'], item: ['item', 'full'],
};
const identifier = /^[a-zA-Z0-9_]+$/;
const pngSignature = Buffer.from('89504e470d0a1a0a', 'hex');
const hash = (buffer) => createHash('sha256').update(buffer).digest('hex');

async function fetchOfficial(url, accept) {
  const response = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(20000) });
  if (!response.ok || !accept.test(response.headers.get('content-type') ?? '')) {
    throw new Error(`${response.status} or unexpected content type at ${url}`);
  }
  return response;
}

const [reviewPath, ...flags] = process.argv.slice(2);
if (!reviewPath || flags.some(flag => flag !== '--apply')) {
  console.error('Usage: node scripts/import-roll-academy-art.mjs REVIEW.json [--apply]');
  process.exitCode = 1;
} else {
  await run(reviewPath, flags.includes('--apply')).catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}

async function run(path, apply) {
  const review = JSON.parse(await readFile(path, 'utf8'));
  const { setNumber, patch, version, rightsEvidence, signedOffBy, mappings } = review;
  const dataset = JSON.parse(await readFile(repoPath('src/data/tft-set19.json'), 'utf8'));
  if (setNumber !== dataset.setNumber || patch !== dataset.patchLabel.match(/\d+\.\d+/)?.[0]
    || !/^\d+\.\d+\.\d+$/.test(version) || !version.startsWith(`${patch}.`)
    || typeof rightsEvidence !== 'string' || !/^https:\/\//.test(rightsEvidence)
    || typeof signedOffBy !== 'string' || !signedOffBy.trim() || !Array.isArray(mappings) || !mappings.length) {
    throw new Error('A matching Academy set/patch, version, rights evidence, reviewer and explicit mappings are required.');
  }

  const allowed = {
    trait: new Set(dataset.traits.map(trait => trait.apiName)),
    item: new Set(dataset.items.map(item => item.apiName)),
  };
  const base = `https://ddragon.leagueoflegends.com/cdn/${version}`;
  const documents = new Map();
  const downloads = new Map();
  const keys = new Set();
  const aliases = new Map();
  const staged = [];
  for (const mapping of mappings) {
    const { apiId, riotId, type } = mapping;
    const field = Object.hasOwn(fields, type) ? fields[type] : null;
    if (!field || !identifier.test(apiId) || !identifier.test(riotId) || !allowed[field[0]].has(apiId)) {
      throw new Error(`Unknown Academy asset mapping ${apiId}/${type}`);
    }
    const [kind, imageKey] = field;
    const key = `${apiId}/${type}`;
    const alias = `${kind}/${riotId}`;
    if (keys.has(key) || (aliases.has(alias) && aliases.get(alias) !== apiId)) throw new Error(`Ambiguous asset mapping ${key}`);
    keys.add(key);
    aliases.set(alias, apiId);

    const group = `tft-${kind}`;
    const evidence = `${base}/data/en_US/${group}.json`;
    if (!documents.has(kind)) {
      const snapshot = await (await fetchOfficial(evidence, /json/i)).json();
      if (snapshot.version !== version || !snapshot.data || typeof snapshot.data !== 'object') {
        throw new Error(`Source version or schema mismatch in ${evidence}`);
      }
      documents.set(kind, snapshot.data);
    }
    const document = documents.get(kind);
    const record = Object.hasOwn(document, riotId) ? document[riotId] : null;
    const filename = record?.image?.[imageKey];
    if (!record || (record.id !== undefined && record.id !== riotId) || record.image?.group !== group
      || typeof filename !== 'string' || !/^[\w.-]+\.png$/i.test(filename)) {
      throw new Error(`No matching official ${group}.${imageKey} for ${riotId}`);
    }
    const source = `${base}/img/${group}/${filename}`;
    if (!downloads.has(source)) {
      const asset = Buffer.from(await (await fetchOfficial(source, /^image\/png/i)).arrayBuffer());
      if (asset.length < 33 || asset.length > 4_000_000 || !asset.subarray(0, 8).equals(pngSignature)
        || asset.toString('ascii', 12, 16) !== 'IHDR' || !asset.readUInt32BE(16) || !asset.readUInt32BE(20)) {
        throw new Error(`Unexpected PNG image at ${source}`);
      }
      downloads.set(source, asset);
    }
    const assetHash = hash(downloads.get(source));
    const url = `/art/roll-academy/verified/${assetHash}.png`;
    staged.push({ setNumber, patch, apiId, type, source, version, status: 'verified', url, riotId, evidence, rightsEvidence, signedOffBy });
  }

  const current = JSON.parse(await readFile(repoPath(manifestPath), 'utf8'));
  if (current.schemaVersion !== 1 || !Array.isArray(current.entries)) throw new Error('Unexpected Academy manifest schema');
  const entries = [...current.entries.filter(entry => entry.setNumber !== setNumber || entry.patch !== patch), ...staged];
  const coverage = Object.fromEntries(Object.entries(fields).map(([type, [kind]]) => {
    const missing = [...allowed[kind]].filter(apiId => !keys.has(`${apiId}/${type}`));
    return [type, { verified: allowed[kind].size - missing.length, total: allowed[kind].size, missing }];
  }));
  console.log(JSON.stringify({ mode: apply ? 'write' : 'verify', setNumber, patch, version, coverage }, null, 2));
  if (!apply) return;

  await mkdir(repoPath(verifiedDirectory), { recursive: true });
  await Promise.all([...downloads.values()].map(asset => writeFile(repoPath(`${verifiedDirectory}/${hash(asset)}.png`), asset)));
  const tempPath = repoPath(`${manifestPath}.${process.pid}.tmp`);
  await writeFile(tempPath, `${JSON.stringify({ schemaVersion: 1, entries }, null, 2)}\n`, { flag: 'wx' });
  await rename(tempPath, repoPath(manifestPath));
}
