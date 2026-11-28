/**
 * Tags a comp earns from its observed boards (see clustering/comp-signals.ts), appended to the
 * hand-written ones. Stored in Vietnamese like the editorial tags; `derivedTagsEn` gives the English
 * wording for the language switch. No dependencies: the browser imports this too.
 */

export type DerivedTagKey = 'reroll' | 'level8' | 'level9';

const LABELS: Record<DerivedTagKey, { vi: string; en: string }> = {
  reroll: { vi: 'Reroll', en: 'Reroll' },
  level8: { vi: 'Lên cấp 8', en: 'Fast 8' },
  level9: { vi: 'Lên cấp 9', en: 'Fast 9' },
};

/** An editorial tag that already says the same thing (or, for a level tag, says the comp rerolls instead) makes the derived one redundant */
const EDITORIAL_EQUIVALENT: Record<DerivedTagKey, RegExp> = {
  reroll: /reroll|slow\s*roll/i,
  level8: /fast\s*[89]|lên cấp|reroll|slow\s*roll/i,
  level9: /fast\s*[89]|lên cấp|reroll|slow\s*roll/i,
};

/** `tags` plus the derived ones the editorial tags do not already cover */
export function appendDerivedTags(tags: string[], derived: readonly DerivedTagKey[]): string[] {
  const out = [...tags];
  for (const key of derived) {
    if (tags.some((t) => EDITORIAL_EQUIVALENT[key].test(t))) continue;
    if (!out.includes(LABELS[key].vi)) out.push(LABELS[key].vi);
  }
  return out;
}

/** `base` (English tags) plus the English wording of the derived tags found in the comp's Vietnamese `tags` */
export function appendDerivedTagsEn(base: string[], tags: string[]): string[] {
  const out = [...base];
  for (const tag of tags) {
    const hit = Object.values(LABELS).find((l) => l.vi === tag);
    if (hit && !out.includes(hit.en)) out.push(hit.en);
  }
  return out;
}
