#!/usr/bin/env node
/**
 * Riot's own "recommended items" per champion role, as the TFT client ships them (TFTCharacterRoleData.items in
 * map22, unpacked by CommunityDragon). This is the list the game shows on a unit's role card; it is per role, not per
 * champion, so every Attack Fighter gets the same list.
 *
 * Set 19 runs on the new Unreal client, whose export carries textures and text only (no data tables), so the role
 * lists come from the latest League-client TFT build. Set 19 uses the same role names (Attack/Magic/Hybrid x
 * Fighter/Tank/Caster/Marksman/Assassin/Specialist); scripts/lib/set19-role-items.mjs maps them.
 *
 *   node scripts/sync-riot-role-items.mjs            fetch + write scripts/data/riot-role-items.json
 *   node scripts/sync-riot-role-items.mjs --apply    …and patch recommendedItems in src/data/tft-set19.json
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { applySet19RoleItems } from './lib/set19-role-items.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'scripts/data/riot-role-items.json');
const DATASET = path.join(ROOT, 'src/data/tft-set19.json');
const CHANNEL = 'latest';
const BASE = `https://raw.communitydragon.org/${CHANNEL}/`;

async function fetchJson(url) {
  const res = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(300_000) });
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  return res.json();
}

const version = (await fetchJson(`${BASE}content-metadata.json`)).version;
const map22 = await fetchJson(`${BASE}game/data/maps/shipping/map22/map22.bin.json`);

const roles = {};
for (const rec of Object.values(map22)) {
  if (!rec || rec.__type !== 'TFTCharacterRoleData' || !rec.name) continue;
  // "TFT_CharacterRole_RolesRevamped_ADMarksman_Name" -> "ADMarksman": the role name players see
  const revamped = /RolesRevamped_([A-Za-z]+)_Name$/.exec(rec.RolesRevampedCharacterRoleNameTra ?? '')?.[1] ?? null;
  const items = (rec.items ?? []).map((p) => String(p).split('/').pop()).filter((id) => id.startsWith('TFT_Item_'));
  if (items.length === 0) continue;
  roles[rec.name] = { revamped, items };
}
if (Object.keys(roles).length < 10) throw new Error(`Only ${Object.keys(roles).length} role records found: export changed?`);

fs.writeFileSync(
  OUT,
  JSON.stringify(
    {
      source: `CommunityDragon ${CHANNEL} game/data/maps/shipping/map22/map22.bin.json (TFTCharacterRoleData.items)`,
      clientVersion: version,
      fetchedAt: new Date().toISOString().slice(0, 10),
      roles,
    },
    null,
    2
  ) + '\n'
);
console.log(`${Object.keys(roles).length} roles (client ${version}) -> ${path.relative(ROOT, OUT)}`);

if (process.argv.includes('--apply')) {
  const dataset = JSON.parse(fs.readFileSync(DATASET, 'utf-8'));
  const counts = applySet19RoleItems(dataset, JSON.parse(fs.readFileSync(OUT, 'utf-8')));
  fs.writeFileSync(DATASET, JSON.stringify(dataset, null, 2));
  console.log(`  recommendedItems from Riot role lists: ${JSON.stringify(counts)}`);
}
