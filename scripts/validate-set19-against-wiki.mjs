/**
 * Cross-check the provisional Set 19 dataset (src/data/tft-set19.json) against the
 * League of Legends Wiki TFT data modules (CC BY-SA 3.0, https://wiki.leagueoflegends.com),
 * an independent community source that is filled in as PBE data is datamined.
 *
 * Usage: npm run validate-set19
 * Compares per unit: cost, traits, role, unlock presence; per trait: breakpoints, origin/class.
 * Read-only: prints a report, never edits the dataset (adjust scripts/build-set19-provisional.mjs).
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATASET = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/data/tft-set19.json'), 'utf-8'));
const WIKI = 'https://wiki.leagueoflegends.com/en-us/Module:';
const UA = 'metatft-local-validator/0.1';
const SET = 19;

async function fetchModule(name) {
  const res = await fetch(`${WIKI}${name}?action=raw`, { headers: { 'User-Agent': UA } });
  if (!res.ok) throw new Error(`${name}: HTTP ${res.status}`);
  const text = await res.text();
  // Keep the latest snapshot so scripts/build-set19-provisional.mjs uses fresh wiki data
  const cacheDir = path.join(ROOT, '.cache/set19-wiki');
  fs.mkdirSync(cacheDir, { recursive: true });
  fs.writeFileSync(path.join(cacheDir, `${name.split('/')[0]}.lua`), text);
  return text;
}

/** Split a Lua data table into top-level entries and return the `[SET] = {...}` block of each. */
function setBlocks(lua, indent, inner) {
  const parts = lua.split(new RegExp(`\\n${indent}\\["([^"]+)"\\] = \\{`));
  const out = new Map();
  for (let i = 1; i < parts.length; i += 2) {
    const m = parts[i + 1].match(new RegExp(`\\n${inner}\\[${SET}\\] = \\{([\\s\\S]*?)\\n${inner}\\},`));
    if (m) out.set(parts[i], m[1]);
  }
  return out;
}
const field = (block, key) => (block.match(new RegExp(`\\["${key}"\\] = ([^\\n]+)`)) || [])[1]?.trim().replace(/,$/, '') ?? '';
const list = (raw) => [...raw.matchAll(/"([^"]*)"/g)].map((m) => m[1]).filter(Boolean);
const norm = (s) => String(s).toLowerCase().replace(/[^a-z0-9]/g, '');

const issues = [];
let unitsChecked = 0;
let traitsChecked = 0;

// ---- Units -------------------------------------------------------------------------------
const units = setBlocks(await fetchModule('TFTUnitData/data'), '  ', '      ');
for (const [wikiName, b] of units) {
  const base = wikiName.replace(/ True Damage$/, '');
  const cands = DATASET.champions.filter((c) => norm(c.nameEn) === norm(base));
  const ours =
    wikiName.endsWith('True Damage') ? cands.find((c) => /TrueDamage/.test(c.apiName))
    : base === 'Akali' ? cands.find((c) => /KDA/.test(c.apiName))
    : cands[0];
  if (!ours) { issues.push(`unit ${wikiName}: missing in dataset`); continue; }
  unitsChecked++;
  const cost = Number(field(b, 'tier') || field(b, 'cost'));
  if (cost && cost !== ours.cost) issues.push(`unit ${wikiName}: cost wiki ${cost} vs ours ${ours.cost}`);
  const wt = new Set([...list(field(b, 'origin')), ...list(field(b, 'class'))].map(norm));
  const ot = new Set((ours.traitsEn || []).map(norm));
  const tDiff = [...wt].filter((t) => !ot.has(t)).concat([...ot].filter((t) => !wt.has(t)));
  if (tDiff.length) issues.push(`unit ${wikiName}: traits differ (${tDiff.join(', ')})`);
  const role = field(b, 'role').replace(/"/g, '');
  if (role && norm(role) !== norm(ours.roleLabelEn)) issues.push(`unit ${wikiName}: role wiki "${role}" vs ours "${ours.roleLabelEn}"`);
  if (/\["unlockable"\]/.test(b) !== Boolean(ours.unlockCondition)) issues.push(`unit ${wikiName}: unlockable mismatch`);
  // Base stats + ability name (wiki field -> dataset field)
  const STAT_MAP = { hp: 'hp', ad: 'damage', as: 'attackSpeed', range: 'range', arm: 'armor', mr: 'magicResist', mana: 'mana', startmana: 'initialMana' };
  for (const [wk, ok] of Object.entries(STAT_MAP)) {
    const raw = field(b, wk);
    if (raw === '' || Number.isNaN(Number(raw))) continue;
    const w = Number(raw);
    const o = Number(ours.stats?.[ok]);
    if (Math.abs(w - o) > 0.001) issues.push(`unit ${wikiName}: ${wk} wiki ${w} vs ours ${o}`);
  }
  const abilityName = field(b, 'abilityname').replace(/"/g, '');
  if (abilityName && norm(abilityName) !== norm(ours.ability?.nameEn)) {
    issues.push(`unit ${wikiName}: ability name wiki "${abilityName}" vs ours "${ours.ability?.nameEn}"`);
  }
}

// ---- Traits ------------------------------------------------------------------------------
const traits = setBlocks(await fetchModule('TFTTraitData/data'), '\t', '\t\t');
for (const [wikiName, b] of traits) {
  const ours = DATASET.traits.find((t) => norm(t.nameEn) === norm(wikiName));
  if (!ours) { issues.push(`trait ${wikiName}: missing in dataset`); continue; }
  traitsChecked++;
  const levels = [...b.matchAll(/\[(\d+)\] = "/g)].map((m) => Number(m[1])).sort((x, y) => x - y);
  const ourLevels = ours.effects.map((e) => e.minUnits);
  if (levels.length > 1 && levels.join('|') !== ourLevels.join('|')) {
    issues.push(`trait ${wikiName}: breakpoints wiki ${levels.join('|')} vs ours ${ourLevels.join('|')}`);
  }
  const type = (b.match(/\["type"\] = "([^"]+)"/) || [])[1];
  if (type && ours.kind && levels.length > 1 && type.toLowerCase() !== ours.kind) {
    issues.push(`trait ${wikiName}: type wiki ${type} vs ours ${ours.kind}`);
  }
}

console.log(`Wiki coverage: ${units.size}/${DATASET.champions.length} units, ${traits.size}/${DATASET.traits.length} traits (Set ${SET})`);
console.log(`Checked ${unitsChecked} units, ${traitsChecked} traits -> ${issues.length} difference(s)`);
for (const i of issues) console.log(`  - ${i}`);
console.log('Source: League of Legends Wiki, CC BY-SA 3.0');
