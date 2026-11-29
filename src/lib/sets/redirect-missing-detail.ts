/**
 * Switching sets while a detail page is open (a Set 19 comp, champion, item…) would land on
 * "not found", because the same URL names something the other set does not have. Right after the
 * data swap (before React re-renders), point the URL at the closest list page instead:
 * comp → tier list, champion/item/trait/augment → its hub. Query string (?region=, ?set=) is kept.
 */
import { onActiveSetChange } from '../../data/set-registry';
import { augmentById, champById, itemById, traitById } from '../../data/gameData';
import { META_COMPS } from '../../data/metaComps';
import { buildSitePath, parseSitePath, type EntityHub } from '../seo/site-routes';

const HUB_OF = { unit: 'champions', item: 'items', trait: 'traits', augment: 'augments' } as const satisfies Record<string, EntityHub>;

function existsInActiveSet(kind: string, id: string): boolean {
  switch (kind) {
    case 'comp':
      return META_COMPS.some((c) => c.id === id);
    case 'unit':
      return champById.has(id);
    case 'item':
      return itemById.has(id);
    case 'trait':
      return traitById.has(id);
    case 'augment':
      return augmentById.has(id);
    default:
      return true;
  }
}

/** Kind of the detail segment in a path ("/comps/x" → comp), even when its slug no longer parses. */
const KIND_OF_SEGMENT: Record<string, keyof typeof HUB_OF | 'comp'> = {
  comps: 'comp',
  champions: 'unit',
  items: 'item',
  traits: 'trait',
  augments: 'augment',
};

onActiveSetChange(() => {
  if (typeof window === 'undefined') return;
  const { pathname, search, hash } = window.location;
  const route = parseSitePath(pathname);
  const segs = pathname.split('/').filter(Boolean);
  const lang = route?.lang ?? 'vi';
  // Detail path whose slug the new set cannot resolve at all, or resolves to a missing entity
  const kindSeg = segs.find((s) => s in KIND_OF_SEGMENT);
  const isDetailPath = segs.length >= 2 && kindSeg !== undefined && segs[segs.length - 1] !== kindSeg;
  const missing = route?.detail ? !existsInActiveSet(route.detail.kind, route.detail.id) : isDetailPath && !route;
  if (!missing) return;
  const kind = route?.detail?.kind ?? KIND_OF_SEGMENT[kindSeg!];
  const target =
    kind === 'comp'
      ? buildSitePath({ lang, tab: 'comps', detail: null }).pathname
      : buildSitePath({ lang, tab: 'database', detail: null, hub: HUB_OF[kind as keyof typeof HUB_OF] }).pathname;
  window.history.replaceState(window.history.state, '', `${target}${search}${hash}`);
});
