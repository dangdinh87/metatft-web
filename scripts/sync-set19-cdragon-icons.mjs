#!/usr/bin/env node
/**
 * Fills Set 19 icon gaps (augments, ability icons, a few items) from Riot's own TFT client files,
 * as unpacked by CommunityDragon (explore.communitydragon.org/tft/<channel>/).
 *
 * Why a matcher: CDragon's TFT export only ships textures, no data file that maps an apiName to its
 * icon. So icons are matched by file/folder name, with explicit overrides
 * (scripts/data/set19-cdragon-icon-overrides.json) for names that differ. Anything ambiguous is left
 * unmatched (stays on its placeholder) rather than guessed. Review the contact sheet before committing.
 *
 *   node scripts/sync-set19-cdragon-icons.mjs                 match + download + manifest + review sheet
 *   node scripts/sync-set19-cdragon-icons.mjs --apply         …and patch src/data/tft-set19.json in place
 *   node scripts/sync-set19-cdragon-icons.mjs --channel latest   use the live export once it carries Set 19
 *
 * Outputs
 *   public/art/set19-icons/<kind>/<slug>-<sha8>.webp   self-hosted, content-hashed (cache-safe)
 *   scripts/data/set19-cdragon-icons.json              manifest: icon path + source path + pin + sha256
 *   .cache/set19-cdragon-icons-review.html             contact sheet (matched, unmatched, trait compare)
 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  PRISMATIC_TEXTURE_SOURCE,
  TIER_MATERIAL_VERSION,
  augmentTier,
  decodePng,
  encodePng,
  glyphSimilarity,
  isTierMaskIcon,
  maskFromFlatTile,
  renderTierMaterial,
} from './lib/augment-tier-material.mjs';
import { AUGMENT_PLACEHOLDER, applySet19CdragonIcons, isPlaceholderIcon } from './lib/set19-cdragon-icons.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const APPLY = args.includes('--apply');
const CHANNEL = args.includes('--channel') ? args[args.indexOf('--channel') + 1] : 'pbe';
const BASE = `https://explore.communitydragon.org/tft/${CHANNEL}/`;
const DATASET = path.join(ROOT, 'src/data/tft-set19.json');
const MANIFEST = path.join(ROOT, 'scripts/data/set19-cdragon-icons.json');
const OVERRIDES = path.join(ROOT, 'scripts/data/set19-cdragon-icon-overrides.json');
const REVIEW = path.join(ROOT, '.cache/set19-cdragon-icons-review.html');
const OUT_DIR = '/art/set19-icons';
// Max edge per kind: augments ship at 256px, shown at ≤ 64px CSS (128 covers 2x screens)
const MAX_EDGE = { augments: 128, abilities: 128, items: 128 };

// Radiant items whose gold frame is drawn by the client (no framed texture in the export) use Riot's Data Dragon
// render instead: an override may be such a URL. Its art has a dark outer line the older item icons lack.
const DDRAGON_EDGE = 4;
// An augment the export has no texture for: Data Dragon's finished tile is turned back into a mask and repainted
const isDdragonAugment = (source) => /^https:\/\/ddragon\.leagueoflegends\.com\/cdn\/[\d.]+\/img\/tft-augment\/[\w.]+\.png$/.test(source ?? '');
const isDdragonItem = (source) => /^https:\/\/ddragon\.leagueoflegends\.com\/cdn\/[\d.]+\/img\/tft-item\/\w+\.png$/.test(source ?? '');

const norm = (s) => String(s).toLowerCase().replace(/&/g, 'n').replace(/[^a-z0-9]/g, '');
const slug = (s) => String(s).toLowerCase().replace(/^da_/, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const stem = (file) => file.slice(file.lastIndexOf('/') + 1).replace(/\.png$/, '');

async function fetchOk(url, kind = 'text') {
  const res = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(120_000) });
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  return kind === 'text' ? res.text() : Buffer.from(await res.arrayBuffer());
}

// ---------------------------------------------------------------------------
// 1) Export listing (pinned build id + every unpacked file path), cached per pin
// ---------------------------------------------------------------------------
const pin = JSON.parse(await fetchOk(`${BASE}cdragon/export.json`)).meta?.pin;
if (!pin || !/19\.\d+\.\d+/.test(pin)) throw new Error(`CDragon tft/${CHANNEL} is not a Set 19 build (pin: ${pin})`);
const listingCache = path.join(ROOT, '.cache/cdragon-tft', pin, 'files.exported.txt');
if (!fs.existsSync(listingCache)) {
  fs.mkdirSync(path.dirname(listingCache), { recursive: true });
  fs.writeFileSync(listingCache, await fetchOk(`${BASE}cdragon/files.exported.txt`));
}
const pngs = fs.readFileSync(listingCache, 'utf-8').split('\n').filter((f) => f.endsWith('.png'));
console.log(`CDragon tft/${CHANNEL}: ${pin}, ${pngs.length} png files`);

const dataset = JSON.parse(fs.readFileSync(DATASET, 'utf-8'));
const overrides = JSON.parse(fs.readFileSync(OVERRIDES, 'utf-8'));

// ---------------------------------------------------------------------------
// 2) Matchers
// ---------------------------------------------------------------------------
/** Augment icon files, indexed by their name (minus prefix and tier suffix) and by their folder names. */
const TIER_SUFFIX = /_(silver|gold|prismatic|i_ii|iii|ii|i|1|2|3)$/;
const augmentFiles = pngs
  .filter((f) => /\/t_augmenticon_[^/]+\.png$/.test(f) && !/mode_(npe|doubleup)_shared|\/vfx\//.test(f))
  .map((f) => {
    // "forever_" is a Set 19 art-pass prefix (t_augmenticon_forever_hes_electric = He's Electric)
    const s = stem(f).replace(/^t_augmenticon_/, '').replace(/^forever_/, '');
    const tier = s.match(TIER_SUFFIX)?.[1] ?? '';
    const dirs = f.split('/').slice(-3, -1).map(norm);
    return { file: f, key: norm(s.replace(TIER_SUFFIX, '')), tier, dirs };
  });

/** apiName → bare key: DA_Augment19_Manager_StakeholderMeetingLate → stakeholdermeeting */
function augmentApiKey(apiName) {
  return norm(
    apiName
      .replace(/^DA_/, '')
      .replace(/^Augment19_[A-Za-z]+_/, '')
      .replace(/^19_/, '')
      .replace(/^[A-Za-z]+19_(?!HeroAugment)/, '')
      .replace(/(PlusPlus|Plus|Late|Gold|Silver|Prismatic|III|II|I|[123])$/, '')
  );
}
const augmentNameKey = (nameEn) => norm(nameEn.replace(/\s*(\+|III|II|I)$/u, ''));

/**
 * Extra keys tried after the two above: the apiName with no suffix cut (DA_GainGold: "Gold" is part of the name,
 * not a tier) and with every stacked suffix cut (DA_BandOfThievesIIPlusPlus → bandofthieves).
 */
function augmentFallbackKeys(augment) {
  const bare = augment.apiName.replace(/^DA_/, '').replace(/^Augment19_[A-Za-z]+_/, '').replace(/^19_/, '');
  let stripped = bare;
  for (let prev; prev !== stripped; ) {
    prev = stripped;
    stripped = stripped.replace(/_?(PlusPlus|Plus|Minus|Late|Gold|Silver|Prismatic|III|II|I|[123])$/, '');
  }
  const name = augment.nameEn.replace(/(\s*(\+|III|II|I))+$/u, '');
  return [norm(bare), norm(stripped), norm(name)];
}

/** Tier preference: a gold augment prefers a _gold/_ii file, else the plain one. */
function tierOrder(augment) {
  const n = augment.apiName;
  if (augment.tierLevel === 3 || /Prismatic|III$/.test(n)) return ['prismatic', 'iii', '3', 'gold', 'ii', '', 'silver', 'i'];
  if (augment.tierLevel === 2 || /Gold|II$/.test(n)) return ['gold', 'ii', 'i_ii', '2', '', 'silver', 'i'];
  return ['silver', 'i', 'i_ii', '1', '', 'gold', 'ii'];
}

/** Key from an older icon's file name: .../hexcore/swordsmith_ii.png → swordsmith */
const legacyIconKey = (url) => norm(url.slice(url.lastIndexOf('/') + 1).replace(/\.png$/, '').replace(/[-_]?(iii|ii|i|[123])$/, ''));

function matchAugment(augment, extraKeys = []) {
  const keys = [...new Set([augmentNameKey(augment.nameEn), augmentApiKey(augment.apiName), ...augmentFallbackKeys(augment), ...extraKeys].filter((k) => k.length > 3))];
  for (const key of keys) {
    let hits = augmentFiles.filter((f) => f.key === key);
    // Hero augments: the folder is named after the apiName (set_19/content/augments/elise19_heroaugment/)
    if (!hits.length) hits = augmentFiles.filter((f) => f.dirs.includes(key));
    if (!hits.length) continue;
    const order = tierOrder(augment);
    // Hero augment folders also hold an older generic "<champ>augment_<tier>" tile: real art first
    const generic = (f) => (/^[a-z]+augment$/.test(f.key) ? 1 : 0);
    hits.sort((a, b) => generic(a) - generic(b) || order.indexOf(a.tier) - order.indexOf(b.tier) || a.file.length - b.file.length);
    return hits[0].file;
  }
}

/** Champion folder: set_19/content/champions/<folder>/ — DA_Akali_TrueDamage19 → akalitruedamage */
const championFolders = new Map();
for (const f of pngs) {
  const m = f.match(/set_19\/content\/champions\/([^/]+)\//);
  if (m && !championFolders.has(norm(m[1]))) championFolders.set(norm(m[1]), m[1]);
}
function matchAbility(champion) {
  const folder = championFolders.get(norm(champion.apiName.replace(/^DA_/, '').replace(/19$/, '')));
  if (!folder) return;
  const prefix = `tft/plugins/gamefeatures/set_19/content/champions/${folder}/`;
  const files = pngs.filter((f) => f.startsWith(prefix) && !/\/(vfx|skins?|audio|animprops)\//.test(f));
  const rank = (f) => {
    const s = stem(f);
    if (/spellicon|abilityicon/.test(s)) return 0;
    if (/_ability$/.test(s)) return 1;
    if (/_spell$/.test(s)) return 2;
    return 99;
  };
  return files.filter((f) => rank(f) < 99).sort((a, b) => rank(a) - rank(b))[0];
}

// ---------------------------------------------------------------------------
// 3) Resolve every gap (and every ability) to a source file
// ---------------------------------------------------------------------------
// Re-runs must keep what earlier syncs filled: an entry still counts as a gap if its icon is the one the
// previous manifest gave it (otherwise it would drop out of the manifest and its file would be pruned below).
const previous = fs.existsSync(MANIFEST) ? JSON.parse(fs.readFileSync(MANIFEST, 'utf-8')) : { entries: {} };
// An explicit override also counts: it is a reviewed mapping and may replace wrong-era art (an old-set emblem, say).
const isGap = (kind, x) =>
  isPlaceholderIcon(x.icon) || x.icon === previous.entries?.[kind]?.[x.apiName]?.icon || overrides[kind]?.[x.apiName] != null;
const wanted = { augments: [], abilities: [], items: [] };
// An entry the matcher cannot re-derive keeps the source an earlier (reviewed) sync found, e.g. one matched
// through its old icon's file name, which is gone once the dataset points at the local render.
for (const a of dataset.augments) if (isGap('augments', a)) wanted.augments.push({ apiName: a.apiName, name: a.nameEn, tier: augmentTier(a), source: overrides.augments?.[a.apiName] ?? matchAugment(a) ?? previous.entries?.augments?.[a.apiName]?.source });
// Augments still on an older-set icon from CommunityDragon `latest` move to their Set 19 mask too, so every
// augment shows the same tier-material look. A match on the augment's own name (its client folder/file) is
// authoritative, even when Riot redrew the glyph for Set 19. A match found only through the OLD icon's file name
// is a guess, so it must also draw the same glyph (glyphSimilarity ≥ RESTYLE_MIN_SIMILARITY) or the old icon stays.
const isLegacyCdragonIcon = (icon) => /^https:\/\/raw\.communitydragon\.org\/latest\/.*\.png$/.test(icon ?? '');
for (const a of dataset.augments) {
  if (wanted.augments.some((w) => w.apiName === a.apiName) || !isLegacyCdragonIcon(a.icon)) continue;
  const byName = overrides.augments?.[a.apiName] ?? matchAugment(a);
  const source = byName ?? matchAugment(a, [legacyIconKey(a.icon)]);
  if (source) wanted.augments.push({ apiName: a.apiName, name: a.nameEn, tier: augmentTier(a), source, restyleFrom: a.icon, needsGlyphCheck: !byName });
}
for (const c of dataset.champions) wanted.abilities.push({ apiName: c.apiName, name: `${c.nameEn}: ${c.ability?.nameEn ?? ''}`, source: overrides.abilities?.[c.apiName] ?? matchAbility(c) });
for (const i of dataset.items) if (isGap('items', i)) wanted.items.push({ apiName: i.apiName, name: i.nameEn, source: overrides.items?.[i.apiName] });

// Overrides may mark an entry `null` = "known: no official icon yet, keep the placeholder"
const pngSet = new Set(pngs);
for (const list of Object.values(wanted)) {
  for (const w of list) if (w.source && !isDdragonItem(w.source) && !isDdragonAugment(w.source) && !pngSet.has(w.source)) throw new Error(`${w.apiName}: ${w.source} is not in ${pin}`);
}

// ---------------------------------------------------------------------------
// 4) Download → WebP (content-hashed) → manifest
// ---------------------------------------------------------------------------
const manifest = { source: { host: 'CommunityDragon (Riot TFT client files)', base: BASE, pin, syncedAt: new Date().toISOString() }, entries: {} };
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'set19-icons-'));
let downloaded = 0;
const RESTYLE_MIN_SIMILARITY = 0.6;
const restyleRejected = [];
// Set 19 augment icons are shader masks: they are painted with their tier material before encoding
// (scripts/lib/augment-tier-material.mjs). The prismatic material is the client's own texture.
let prismaticTexture;
const loadPrismatic = async () => (prismaticTexture ??= decodePng(await fetchOk(BASE + PRISMATIC_TEXTURE_SOURCE, 'buffer')));
/** What a cached entry must match to be reused: augments also carry the material they were rendered with. */
const materialKey = (kind, w) => (kind === 'augments' ? { tier: w.tier, version: TIER_MATERIAL_VERSION } : undefined);
const sameMaterial = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

for (const [kind, list] of Object.entries(wanted)) {
  manifest.entries[kind] = {};
  for (const w of list) {
    if (!w.source) continue;
    const prev = previous.entries?.[kind]?.[w.apiName];
    const wantMaterial = materialKey(kind, w);
    const prevMaterial = prev?.material === null ? materialKey(kind, w) : prev?.material; // null = checked: not a mask
    if (prev?.source === w.source && prev.pin === pin && sameMaterial(prevMaterial, wantMaterial) && fs.existsSync(path.join(ROOT, 'public', prev.icon))) {
      const { override: _, ...rest } = prev;
      manifest.entries[kind][w.apiName] = overrides[kind]?.[w.apiName] ? { ...rest, override: true } : rest;
      continue;
    }
    const ddragon = isDdragonItem(w.source);
    const png = await fetchOk(ddragon || isDdragonAugment(w.source) ? w.source : BASE + w.source, 'buffer');
    if (png.subarray(0, 4).toString('hex') !== '89504e47') throw new Error(`not a PNG: ${w.source}`);
    const inFile = path.join(tmp, 'in.png');
    const outFile = path.join(tmp, 'out.webp');
    // Mask → tier material; anything that is not a mask (or not a plain RGB/RGBA PNG) is used as is.
    let material;
    let source = png;
    if (wantMaterial) {
      let decoded;
      try {
        decoded = decodePng(png);
      } catch {
        decoded = undefined;
      }
      const flatTile = decoded && isDdragonAugment(w.source);
      if (flatTile) decoded = maskFromFlatTile(decoded);
      if (w.restyleFrom) {
        // Only swap when the Set 19 mask draws the same glyph as the icon it replaces
        let similarity = 0;
        try {
          if (decoded && isTierMaskIcon(decoded)) similarity = glyphSimilarity(decodePng(await fetchOk(w.restyleFrom, 'buffer')), decoded);
        } catch {
          similarity = 0;
        }
        if (w.needsGlyphCheck && similarity < RESTYLE_MIN_SIMILARITY) {
          restyleRejected.push({ ...w, similarity });
          continue;
        }
        w.similarity = Number(similarity.toFixed(3));
      }
      if (decoded && (flatTile || isTierMaskIcon(decoded))) {
        source = encodePng(renderTierMaterial(decoded, w.tier, w.tier === 3 ? await loadPrismatic() : undefined));
        material = wantMaterial;
      } else material = null;
    }
    fs.writeFileSync(inFile, source);
    const width = Number(execFileSync('sips', ['-g', 'pixelWidth', inFile]).toString().match(/pixelWidth: (\d+)/)?.[1]);
    const resize = width > MAX_EDGE[kind] ? ['-resize', String(MAX_EDGE[kind]), '0'] : [];
    const crop = ddragon ? ['-crop', String(DDRAGON_EDGE), String(DDRAGON_EDGE), String(width - 2 * DDRAGON_EDGE), String(width - 2 * DDRAGON_EDGE)] : [];
    execFileSync('cwebp', ['-quiet', '-q', '90', '-alpha_q', '100', ...crop, ...resize, inFile, '-o', outFile]);
    const bytes = fs.readFileSync(outFile);
    const sha256 = createHash('sha256').update(bytes).digest('hex');
    const icon = `${OUT_DIR}/${kind}/${slug(w.apiName)}-${sha256.slice(0, 8)}.webp`;
    fs.mkdirSync(path.dirname(path.join(ROOT, 'public', icon)), { recursive: true });
    fs.writeFileSync(path.join(ROOT, 'public', icon), bytes);
    manifest.entries[kind][w.apiName] = { icon, source: w.source, pin, sourceSha256: createHash('sha256').update(png).digest('hex'), sha256, ...(material !== undefined ? { material } : {}), ...(w.restyleFrom || prev?.restyle ? { restyle: true, similarity: w.similarity ?? prev?.similarity } : {}), ...(overrides[kind]?.[w.apiName] ? { override: true } : {}) };
    downloaded++;
  }
}
fs.rmSync(tmp, { recursive: true, force: true });
fs.writeFileSync(MANIFEST, `${JSON.stringify(manifest, null, 2)}\n`);

// Remove files from earlier syncs that the manifest no longer points at
const live = new Set(Object.values(manifest.entries).flatMap((m) => Object.values(m).map((e) => e.icon)));
for (const kind of Object.keys(wanted)) {
  const dir = path.join(ROOT, 'public', OUT_DIR, kind);
  if (!fs.existsSync(dir)) continue;
  for (const f of fs.readdirSync(dir)) if (!live.has(`${OUT_DIR}/${kind}/${f}`)) fs.rmSync(path.join(dir, f));
}

// ---------------------------------------------------------------------------
// 5) Review sheet + optional in-place apply
// ---------------------------------------------------------------------------
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const publicUrl = (p) => `file://${path.join(ROOT, 'public', p)}`;
const tile = (img, title, sub) =>
  `<figure><img src="${esc(img)}" alt=""><figcaption><b>${esc(title)}</b><small>${esc(sub)}</small></figcaption></figure>`;
const sections = Object.entries(wanted).map(([kind, list]) => {
  const ok = list.filter((w) => manifest.entries[kind][w.apiName]);
  const missing = list.filter((w) => !manifest.entries[kind][w.apiName]);
  return `<h2>${kind}: ${ok.length} matched, ${missing.length} unmatched</h2>
<div class="grid">${ok.map((w) => tile(publicUrl(manifest.entries[kind][w.apiName].icon), w.name, `${w.apiName}${w.tier ? ` · T${w.tier}` : ''}\n${stem(w.source)}`)).join('')}</div>
${missing.length ? `<h3>Unmatched (placeholder stays)</h3><ul>${missing.map((w) => `<li>${esc(w.apiName)} — ${esc(w.name)}</li>`).join('')}</ul>` : ''}`;
});
const traitMasks = new Map(pngs.filter((f) => f.includes('/_traiticons/iconmask/')).map((f) => [norm(stem(f).replace('t_traiticon_19_', '')), f]));
const traitRows = dataset.traits.map((t) => {
  const official = traitMasks.get(norm(t.nameEn));
  return `<tr><td>${esc(t.nameEn)}</td><td class="dark"><img src="${esc(t.icon.startsWith('/') ? publicUrl(t.icon) : t.icon)}"></td><td class="dark">${official ? `<img src="${esc(BASE + official)}">` : '—'}</td></tr>`;
});
fs.mkdirSync(path.dirname(REVIEW), { recursive: true });
fs.writeFileSync(REVIEW, `<!doctype html><meta charset="utf-8"><title>Set 19 icons review</title>
<style>body{font:13px system-ui;background:#111318;color:#e5e7eb;margin:24px}.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:12px}
figure{margin:0;background:#1b1e26;border-radius:8px;padding:10px;text-align:center}img{width:64px;height:64px;object-fit:contain}
figcaption b{display:block;margin-top:6px}small{display:block;color:#9ca3af;white-space:pre-wrap;word-break:break-all}
table{border-collapse:collapse}td{padding:4px 12px}td.dark{background:#1b1e26}td img{width:40px;height:40px}</style>
<h1>Set 19 icons · ${esc(pin)}</h1>${sections.join('\n')}
<h2>Traits: current (wiki SVG) vs official mask (not applied, compare only)</h2><table><tr><th>Trait</th><th>Current</th><th>Riot mask</th></tr>${traitRows.join('')}</table>`);

const summary = Object.fromEntries(Object.entries(wanted).map(([k, list]) => [k, `${Object.keys(manifest.entries[k]).length}/${list.length}`]));
console.log(`matched ${JSON.stringify(summary)}, downloaded ${downloaded}`);
for (const [kind, list] of Object.entries(wanted)) {
  const missing = list.filter((w) => !manifest.entries[kind][w.apiName]).map((w) => w.apiName);
  if (missing.length) console.log(`  unmatched ${kind}: ${missing.join(', ')}`);
}
fs.writeFileSync(path.join(ROOT, '.cache/set19-restyle-rejected.json'), `${JSON.stringify(restyleRejected.map(({ apiName, name, tier, source, restyleFrom, similarity }) => ({ apiName, name, tier, source, restyleFrom, similarity: Number(similarity.toFixed(3)) })), null, 2)}\n`);
if (restyleRejected.length) {
  console.log(`  kept older icon (glyph mismatch < ${RESTYLE_MIN_SIMILARITY}): ${restyleRejected.map((w) => `${w.apiName} ${w.similarity.toFixed(2)}`).join(', ')}`);
}
console.log(`review: ${REVIEW}`);

if (APPLY) {
  // Icons from the previous sync go back to the placeholder first, so a re-download (new pin/hash) is applied too
  for (const kind of ['augments', 'items']) {
    for (const x of dataset[kind] ?? []) {
      // only where this run has an entry to refill it; otherwise the icon would be lost
      if (x.icon && x.icon === previous.entries?.[kind]?.[x.apiName]?.icon && manifest.entries[kind]?.[x.apiName]) x.icon = AUGMENT_PLACEHOLDER;
    }
  }
  const counts = applySet19CdragonIcons(dataset, manifest);
  fs.writeFileSync(DATASET, JSON.stringify(dataset, null, 2));
  console.log(`applied to src/data/tft-set19.json: ${JSON.stringify(counts)}`);
}
