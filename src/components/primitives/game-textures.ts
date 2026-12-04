/**
 * Riot TFT client textures (via CommunityDragon) so traits and champions look the way they do in game.
 * Files live in public/art/tft-ui/:
 * - trait-{bronze,silver,gold,unique,chromatic,none,empty}.png — Team Planner active-trait hexes
 *   (plugins/rcp-fe-lol-tft-team-planner/.../cteamplanner_activetrait_k*.png, 45×51).
 * Owned by Riot Games, used under Riot's "Legal Jibber Jabber" policy (see the site footer notice).
 */

const BASE = '/art/tft-ui';

/** Trait hex for a breakpoint style (CDragon TraitEffect.style: 1 bronze · 3 silver · 4 unique · 5 gold · 6 prismatic). */
export function traitTierTexture(style: number): string {
  switch (style) {
    case 1:
      return `${BASE}/trait-bronze.png`;
    case 3:
      return `${BASE}/trait-silver.png`;
    case 4:
      return `${BASE}/trait-unique.png`;
    case 5:
      return `${BASE}/trait-gold.png`;
    case 6:
      return `${BASE}/trait-chromatic.png`;
    default:
      return `${BASE}/trait-none.png`;
  }
}

/** Hex for a trait as a whole (no breakpoint reached / tier lists): the game's inactive hex. */
export const TRAIT_NEUTRAL_TEXTURE = `${BASE}/trait-none.png`;

/** Width : height of the trait hex textures (45×51). */
export const TRAIT_HEX_RATIO = 51 / 45;
