/**
 * Cluster / comp ids of Hero Augment comps ("Lõi Anh Hùng"): `live-hero-<unit>`, e.g. `live-hero-elise`.
 *
 * A board whose hero unit is built as a damage dealer (hero-augment.ts `heroBoardClusterId`) is its own comp,
 * whatever lineup it shares with a trait comp: the augment turns a 1–2 cost tank into the carry, so the board
 * plays and places differently (21/12/2026, owner: "các bài dùng ấn như elise, sett đang khá được chơi nhiều nhưng
 * web bị thiếu"). MetaTFT, which reads augments, lists ten such clusters (Elise, Sett, Olaf, Annie, Kennen, Lillia,
 * Renekton ×3), 0.14–0.5% of boards each; ours folded their boards into Ionic Spark Jinx, Heartsteel, Pentakill…
 *
 * Import-free so rare-comp.ts (client bundle) and the merge passes can tell a hero comp from the rest.
 */
export const HERO_COMP_ID_PREFIX = 'live-hero-';

export function isHeroCompId(id: string | null | undefined): boolean {
  return typeof id === 'string' && id.startsWith(HERO_COMP_ID_PREFIX);
}

/** 'DA_Elise19' → 'live-hero-elise' */
export function heroCompIdOf(champId: string): string {
  return `${HERO_COMP_ID_PREFIX}${champId.replace(/^(DA_\d+_|DA_)/i, '').replace(/\d+(_[A-Z]+)?$/i, '').toLowerCase()}`;
}

/** Hero comps never fold into other comps, nor other comps into them: '' for every other comp */
export function heroFoldKey(c: { id: string }): string {
  return isHeroCompId(c.id) ? c.id : '';
}
