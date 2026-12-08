import { champById } from '../../data/gameData';
import type { MetaComp } from '../../types/tft';

/**
 * The champion a comp is named after: the lineup unit whose name comes first in the comp's name
 * ("Dũng Sĩ Graves" → Graves, "Cổ Phong Xayah Galio" → Xayah). Undefined when the name holds no unit.
 *
 * 08/12/2026 Định: "Dũng Sĩ Graves mà ảnh thì champ khác". Names come from MetaTFT's clusters, the
 * portrait came from whoever held the most items in our games (Vayne, Zac…): 24 of 55 VN2 comps showed a
 * champion the name never mentions. Names now lead with the REAL carry (comp-real-carry, applied in
 * comp-name-tidy), and getCompCoreRoles puts this unit first, so portrait, unit order and carry items agree.
 * Vietnamese name first, then English (other locales are built from the English one).
 */
/** Lineup units named in the comp's name, in name order (Vietnamese name first, else English) */
export function namedUnitIds(comp: Pick<MetaComp, 'name' | 'nameEn' | 'units'>): string[] {
  for (const [label, key] of [
    [comp.name, 'name'],
    [comp.nameEn, 'nameEn'],
  ] as const) {
    if (!label) continue;
    const padded = ` ${label.toLocaleLowerCase('vi')} `;
    const found: { id: string; at: number }[] = [];
    for (const u of comp.units ?? []) {
      const n = champById.get(u.champId)?.[key];
      if (!n) continue;
      const at = padded.indexOf(` ${n.toLocaleLowerCase('vi')} `);
      if (at >= 0 && !found.some((f) => f.id === u.champId)) found.push({ id: u.champId, at });
    }
    if (found.length) return found.sort((a, b) => a.at - b.at).map((f) => f.id);
  }
  return [];
}

export function namedCarryId(comp: Pick<MetaComp, 'name' | 'nameEn' | 'units'>): string | undefined {
  return namedUnitIds(comp)[0];
}
