/**
 * The comps Emblem Lab ranks for one server × rank: the live payload merged with the bundled guides as the tier list
 * does (mergeStaticAndLiveComps), minus the comps the tier list hides (isThinComp). EmblemLabPage ranks exactly this
 * list, and the comp drawer's "Ấn hay ghép" (comp-emblem-use.tsx) ranks the same one, so the drawer names an emblem
 * on a comp only where Emblem Lab and the tier list's "Đồ đang có" send a player with it (owner 22/12/2026: "ví dụ ấn
 * ngoại đạo ở ngoài rcm 1 kiểu ở trong 1 kiểu z").
 *
 * The pages that render the drawer (tier list, Emblem Lab, comp page) build it from the comps they already fetched and
 * hand it down through EmblemPoolContext. No pool (bundled guides only, a failed request, another set) = no block:
 * lines that may disagree with Emblem Lab are worse than none. Main-bundle safe: no finder code here.
 */
import { createContext } from 'react';
import { isThinComp } from '../../lib/consensus/rare-comp';
import type { MetaComp } from '../../types/tft';
import { mergeStaticAndLiveComps } from './merge-live-comps';

/** Emblem Lab's comps for a live `/api/tft/comps` payload's comps (never the bundled guides: those are no pool) */
export function emblemLabPool(liveComps: MetaComp[]): MetaComp[] {
  return mergeStaticAndLiveComps(liveComps).filter((comp) => !isThinComp(comp));
}

/** The pool of the drawer comp's server × rank; null when the page has no live comps to rank */
export const EmblemPoolContext = createContext<readonly MetaComp[] | null>(null);
