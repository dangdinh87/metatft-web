/**
 * Re-derive stored participant rows (units_json / traits_json / augments_json / cluster_id) from each
 * match's raw_json with the current resolvers — needed after an id alias fix (e.g. Riot sending
 * DA_19_Ahri for DA_Ahri19), since stored rows keep whatever ids were resolved at ingest time.
 *
 *   npm run renormalize -- <matches.json> <participants.json> <out.sql>
 *
 * Inputs are `wrangler d1 execute --json` dumps:
 *   matches.json:      SELECT match_id, raw_json FROM matches WHERE tft_set_number = <live set>
 *   participants.json: SELECT match_id, puuid, cluster_id, units_json, traits_json, augments_json FROM participants
 *                      WHERE match_id IN (SELECT match_id FROM matches WHERE tft_set_number = <live set>)
 * Writes UPDATEs only for rows that change. Apply with
 *   npx wrangler d1 execute metatft-db --remote --file <out.sql>
 * then rebuild the analytics: POST /api/tft/sync {"region":"<R>","rebuild":true} per region.
 */
import fs from 'node:fs';
import { decodeRawMatch } from '../src/lib/db/raw-match-codec';
import { normalizeBoardParticipant } from '../src/lib/clustering/meta-engine';
import type { RiotMatchDto } from '../src/lib/riot/client';

type Row = Record<string, string | null>;
const readRows = (file: string): Row[] => JSON.parse(fs.readFileSync(file, 'utf8'))[0].results;
const sqlText = (s: string) => `'${s.replace(/'/g, "''")}'`;

const [matchesFile, participantsFile, outFile] = process.argv.slice(2);
if (!matchesFile || !participantsFile || !outFile) {
  console.error('usage: renormalize-participants <matches.json> <participants.json> <out.sql>');
  process.exit(1);
}

const stored = new Map<string, Row>();
for (const r of readRows(participantsFile)) stored.set(`${r.match_id}|${r.puuid}`, r);

const updates: string[] = [];
let boards = 0;
for (const m of readRows(matchesFile)) {
  const match = await decodeRawMatch<RiotMatchDto>(m.raw_json ?? '');
  for (const p of match.info?.participants ?? []) {
    const old = stored.get(`${m.match_id}|${p.puuid}`);
    if (!old) continue;
    boards++;
    const norm = normalizeBoardParticipant(p, m.match_id!);
    const next = {
      cluster_id: norm.clusterId,
      units_json: JSON.stringify(norm.units),
      traits_json: JSON.stringify(norm.traits),
      augments_json: JSON.stringify(norm.augments),
    };
    const changed = (Object.keys(next) as Array<keyof typeof next>).filter((k) => old[k] !== next[k]);
    if (changed.length === 0) continue;
    const sets = changed.map((k) => `${k} = ${sqlText(next[k])}`).join(', ');
    updates.push(
      `UPDATE participants SET ${sets} WHERE match_id = ${sqlText(m.match_id!)} AND puuid = ${sqlText(p.puuid)};`
    );
  }
}

fs.writeFileSync(outFile, updates.join('\n') + '\n');
console.log(`boards checked ${boards}, rows to update ${updates.length} → ${outFile}`);
