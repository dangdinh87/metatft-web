import { tftData } from '../../data/gameData';
import type { TftItem } from '../../types/tft';
import type { SiteLang } from './site-config';

/**
 * "Ghép đồ theo từng mảnh" on /items: what each component builds into, in words. One source for the server HTML
 * (page-seo) and the page (RecipeByComponent). vi/en, like the tool guides.
 *
 * Why (01/01/2027): players search "cách ghép đồ đtcl"; the rendered page never said "ghép đồ", its recipes were two
 * 16 px icons with no text, and Google's first results were tables of Sets 14 and 15.
 */
export interface RecipeGroup {
  component: TftItem;
  /** Craftable items first, then emblems; each with the component to add */
  recipes: Array<{ other: TftItem; result: TftItem }>;
}

export interface RecipeGuideCopy {
  heading: string;
  /** "Kiếm B.F. ghép ra gì" */
  groupHeading: (component: string) => string;
}

const COPY: Partial<Record<SiteLang, RecipeGuideCopy>> = {
  vi: { heading: 'Ghép đồ theo từng mảnh', groupHeading: (c) => `${c} ghép ra gì` },
  en: { heading: 'Recipes by component', groupHeading: (c) => `What ${c} builds into` },
};

export const recipeGuideCopy = (lang: SiteLang): RecipeGuideCopy | null => COPY[lang] ?? null;

/** Spatula and Frying Pan make the emblems: they close the list, after the eight stat components */
const EMBLEM_MAKERS = ['TFT_Item_Spatula', 'TFT_Item_FryingPan'];

export function recipeGroups(): RecipeGroup[] {
  const byId = new Map(tftData.items.map((it) => [it.apiName, it]));
  const built = tftData.items.filter((it) => (it.category === 'craftable' || it.category === 'emblem') && it.composition.length === 2);
  const last = (it: TftItem) => EMBLEM_MAKERS.indexOf(it.apiName);
  return tftData.items
    .filter((it) => it.category === 'component')
    .map((component) => ({
      component,
      recipes: built
        .filter((it) => it.composition.includes(component.apiName))
        .flatMap((result) => {
          const [a, b] = result.composition;
          const other = byId.get(a === component.apiName ? b : a);
          return other ? [{ other, result }] : [];
        })
        .sort((x, y) => Number(x.result.category === 'emblem') - Number(y.result.category === 'emblem')),
    }))
    .filter((g) => g.recipes.length > 0)
    .sort((x, y) => last(x.component) - last(y.component));
}

/** Emblems of the live set: how many can be built, and the ones that cannot */
export function emblemRecipes(): { built: TftItem[]; notBuilt: TftItem[] } {
  const emblems = tftData.items.filter((it) => it.category === 'emblem');
  return { built: emblems.filter((it) => it.composition.length === 2), notBuilt: emblems.filter((it) => it.composition.length !== 2) };
}
