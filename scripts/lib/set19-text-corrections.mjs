// Reviewed text and stat corrections for the Set 19 dataset that Data Dragon cannot supply, plus the
// PBE → Riot augment code aliases. Shared by scripts/fix-set19-from-riot.mjs (patches the committed JSON
// in place) and scripts/build-set19-provisional.mjs (so a rebuild from the PBE snapshot keeps them).
//
// - scripts/data/set19-midpatch-corrections.json: Riot's 19.1 mid-patch balance changes (2/12, 8/12).
// - scripts/data/set19-patch-19-2-corrections.json: patch 19.2 (16/12) and its 18/12 mid-patch update.
// - scripts/data/set19-client-audit-corrections.json: 28/12 audit against the 19.2 live client: PBE numbers the
//   notes never listed, numbers that change with star level, and augments the snapshot lacks (`addedAugments`).
// - scripts/data/set19-placeholder-fixes.json: PBE text with a lone "?" where the client fills a value
//   at run time; reworded without inventing a number.
// - scripts/data/set19-patch-19-3-corrections.json, 19-4, …: each later patch, found by its name and applied last,
//   because its `from` strings are read off the dataset with everything above already in it.
// - `aliasOf` in scripts/data/set19-riot-ddragon-corrections.json: the PBE snapshot named some augments
//   differently from Riot (DA_BlindBox is Riot's DA_VIPAccess). Matched by identical Riot text, renamed
//   to Riot's code so match data, Data Dragon and the site agree.
//
// Every change is `from` → `to`: applying twice changes nothing, and a `from` that is no longer in the
// text (nor its `to`) throws, because the source drifted and the change needs a fresh review.
import fs from 'node:fs';
import path from 'node:path';

export const TEXT_CORRECTION_FILES = [
  'scripts/data/set19-midpatch-corrections.json',
  'scripts/data/set19-patch-19-2-corrections.json',
  'scripts/data/set19-client-audit-corrections.json',
  'scripts/data/set19-placeholder-fixes.json',
];

const COLLECTIONS = { champion: 'champions', trait: 'traits', item: 'items', augment: 'augments' };

/** Every reviewed file in the order it is applied: the list above, then the later patches, oldest first */
export function textCorrectionFiles(root) {
  const dir = path.join(root, 'scripts/data');
  const patchOf = (rel) => Number(/set19-patch-19-(\d+)-corrections\.json$/.exec(rel)?.[1]);
  const later = (fs.existsSync(dir) ? fs.readdirSync(dir) : [])
    .map((name) => `scripts/data/${name}`)
    .filter((rel) => patchOf(rel) && !TEXT_CORRECTION_FILES.includes(rel))
    .sort((a, b) => patchOf(a) - patchOf(b));
  return [...TEXT_CORRECTION_FILES, ...later];
}

export function readSet19TextCorrections(root) {
  return textCorrectionFiles(root)
    .map((rel) => path.join(root, rel))
    .filter((file) => fs.existsSync(file))
    .map((file) => JSON.parse(fs.readFileSync(file, 'utf-8')));
}

function entityOf(dataset, change) {
  const list = dataset[COLLECTIONS[change.kind]];
  if (!list) throw new Error(`unknown kind "${change.kind}" for ${change.apiName}`);
  const entity = list.find((x) => x.apiName === change.apiName);
  if (!entity) throw new Error(`${change.kind} ${change.apiName} is not in the dataset`);
  return entity;
}

/** "ability.descEn" → [holder object, key] */
function fieldRef(entity, field) {
  const parts = field.split('.');
  let holder = entity;
  for (const part of parts.slice(0, -1)) holder = holder?.[part];
  const key = parts[parts.length - 1];
  if (!holder || typeof holder[key] !== 'string') throw new Error(`${entity.apiName}: no text field ${field}`);
  return [holder, key];
}

function occurrences(text, needle) {
  let n = 0;
  for (let i = text.indexOf(needle); i !== -1; i = text.indexOf(needle, i + needle.length)) n++;
  return n;
}

/**
 * Mutates `dataset`. `docs` is the array readSet19TextCorrections returns.
 * Returns { text, stats, alreadyApplied } counts.
 */
export function applySet19TextCorrections(dataset, docs) {
  const counts = { text: 0, stats: 0, alreadyApplied: 0 };
  // A later patch may change a number an earlier entry set: once applied, neither the earlier `from` nor `to` is left
  const all = (docs || []).flatMap((doc) => doc.changes || []);
  const changedAgain = (change, field, text) =>
    all.slice(all.indexOf(change) + 1).some((later) => later.apiName === change.apiName && later.kind === change.kind
      && (later.text || []).some((e) => e.field === field && text.includes(e.to)));
  for (const doc of docs || []) {
    for (const change of doc.changes || []) {
      const entity = entityOf(dataset, change);
      for (const edit of change.text || []) {
        const [holder, key] = fieldRef(entity, edit.field);
        const found = occurrences(holder[key], edit.from);
        if (found === 1) {
          holder[key] = holder[key].replace(edit.from, edit.to);
          counts.text++;
        } else if (found === 0 && (holder[key].includes(edit.to) || changedAgain(change, edit.field, holder[key]))) {
          counts.alreadyApplied++;
        } else {
          throw new Error(`${change.apiName} ${edit.field}: expected "${edit.from}" once (found ${found}) or "${edit.to}"; review the correction`);
        }
      }
      if (change.stats) {
        const stats = entity.stats;
        if (!stats) throw new Error(`${change.apiName}: no stats`);
        const isTo = Object.entries(change.stats.to).every(([k, v]) => stats[k] === v);
        const isFrom = Object.entries(change.stats.from).every(([k, v]) => stats[k] === v);
        if (isTo) counts.alreadyApplied++;
        else if (isFrom) {
          Object.assign(stats, change.stats.to);
          counts.stats++;
        } else {
          throw new Error(`${change.apiName} stats: expected ${JSON.stringify(change.stats.from)} or ${JSON.stringify(change.stats.to)}, found ${JSON.stringify(stats)}`);
        }
      }
    }
  }
  return counts;
}

/**
 * Inserts augments a later patch added (docs[].addedAugments: { after, augment }), once. Run before
 * applySet19RiotCorrections, which writes Riot's name and text onto the new entry. Returns { added }.
 */
export function addSet19Augments(dataset, docs) {
  const counts = { added: 0 };
  for (const { after, augment } of (docs || []).flatMap((doc) => doc.addedAugments || [])) {
    if (dataset.augments.some((a) => a.apiName === augment.apiName)) continue;
    const at = dataset.augments.findIndex((a) => a.apiName === after);
    dataset.augments.splice(at < 0 ? dataset.augments.length : at + 1, 0, structuredClone(augment));
    counts.added++;
  }
  return counts;
}

/**
 * Mutates one src/data/i18n/set19/{locale}.json table. Locale trait/item/augment descriptions keep Riot's
 * English breakpoint lines ("(5) 30% (AD + AP), 3 enemies") after the translated summary, so the English
 * edits (`descEn`) apply to them as they are. Text that was translated does not contain `from` and is left
 * alone (no throw: a locale table is optional). Returns { text, alreadyApplied }.
 */
export function applySet19TextCorrectionsToLocale(table, docs) {
  const counts = { text: 0, alreadyApplied: 0 };
  for (const doc of docs || []) {
    for (const change of doc.changes || []) {
      const entry = table?.[COLLECTIONS[change.kind]]?.[change.apiName];
      if (!entry || typeof entry.desc !== 'string') continue;
      for (const edit of change.text || []) {
        if (edit.field !== 'descEn') continue;
        if (occurrences(entry.desc, edit.from) === 1) {
          entry.desc = entry.desc.replace(edit.from, edit.to);
          counts.text++;
        } else if (!entry.desc.includes(edit.from) && entry.desc.includes(edit.to)) counts.alreadyApplied++;
      }
    }
  }
  return counts;
}

/**
 * Renames PBE augment codes to Riot's (corrections.augments[riotCode].aliasOf = pbeCode).
 * When both codes are present the PBE entry is dropped. Run before applySet19RiotCorrections, which then
 * writes Riot's name and text onto the renamed entry. Returns { renamed, dropped }.
 */
export function applySet19AugmentAliases(dataset, riotCorrections) {
  const counts = { renamed: 0, dropped: 0 };
  const aliases = Object.entries(riotCorrections?.augments || {}).filter(([, fix]) => fix.aliasOf);
  if (!aliases.length) return counts;
  const present = new Set(dataset.augments.map((a) => a.apiName));
  const drop = new Set();
  for (const [riotCode, { aliasOf }] of aliases) {
    if (!present.has(aliasOf)) continue;
    if (present.has(riotCode)) {
      drop.add(aliasOf);
      counts.dropped++;
      continue;
    }
    const augment = dataset.augments.find((a) => a.apiName === aliasOf);
    augment.apiName = riotCode;
    present.delete(aliasOf);
    present.add(riotCode);
    counts.renamed++;
  }
  if (drop.size) dataset.augments = dataset.augments.filter((a) => !drop.has(a.apiName));
  return counts;
}

/** PBE codes that the alias step replaces; locale tables keyed by them are stale. */
export function set19AugmentAliasSources(riotCorrections) {
  return Object.values(riotCorrections?.augments || {}).map((fix) => fix.aliasOf).filter(Boolean);
}
