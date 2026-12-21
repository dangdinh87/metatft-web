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

/** 'DA_Elise19' → 'live-hero-elise' (the hero's base id; one comp when its boards are one lineup) */
export function heroCompIdOf(champId: string): string {
  return `${HERO_COMP_ID_PREFIX}${champId.replace(/^(DA_\d+_|DA_)/i, '').replace(/\d+(_[A-Z]+)?$/i, '').toLowerCase()}`;
}

/**
 * A hero's boards split by the trait comp they are built on, as MetaTFT's clusters do (21/12/2026, owner: "tách
 * Renekton … theo đội nền như MetaTFT"): Renekton is played in Beach Pop (Zac, Taliyah), Swiftstriker / EDM (K'Sante,
 * Jax, Vi, Bard) and Frontman (Illaoi, Renata) boards that place 4.98 / 4.10 / 5.57 (6k matches, 6 servers). The
 * stored cluster is `<base>--<main trait>`; rebuilds fold the branches of one hero whose lineups are the same comp.
 */
export const HERO_BRANCH_SEPARATOR = '--';

/** 'live-hero-renekton--oceansong' → 'live-hero-renekton' */
export function heroCompBaseId(id: string): string {
  const i = id.indexOf(HERO_BRANCH_SEPARATOR);
  return i < 0 ? id : id.slice(0, i);
}

/** The board's main trait: the active trait with the highest style, then the most units (unique traits aside) */
export function boardMainTrait(traits: ReadonlyArray<{ apiName: string; style: number; numUnits: number }>): string {
  return (
    [...traits]
      .filter((t) => t.style > 0 && !/UniqueTrait|IndieTrait/.test(t.apiName))
      .sort((x, y) => y.style * 10 + y.numUnits - (x.style * 10 + x.numUnits))[0]?.apiName ?? ''
  );
}

/** 'DA_OceanSong19' → 'oceansong' */
export function traitKeyOf(apiName: string): string {
  return apiName.replace(/^(DA_\d+_|DA_)/i, '').replace(/\d+$/, '').toLowerCase();
}

/** Hero comps never fold into other comps, nor other comps into them: '' for every other comp */
export function heroFoldKey(c: { id: string }): string {
  return isHeroCompId(c.id) ? c.id : '';
}
