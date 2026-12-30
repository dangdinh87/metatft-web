import matchLineups from '../../data/comp-match-lineups-set19.json';

/**
 * Pairs of comps the merges must leave as two rows (`apart` in comp-match-lineups-set19.json).
 *
 * The merges fold rows sharing a carry and its item holders, which undoes a comp split into winners and losers. Two
 * comps with their own match lineup can look the same to them: Pentakill Mordekaiser + Nidalee (avg place 4.19) and
 * Mordekaiser + Kayle (4.73) share Mordekaiser, Yorick, Viego and their items, so VN2 folded them back into the one mixed
 * row the split was made for (30/12/2026). List a pair only after replaying stored boards shows two comps; MetaTFT counts
 * each of these apart too.
 */
const APART = new Set(matchLineups.apart.flatMap(([a, b]) => [`${a}|${b}`, `${b}|${a}`]));

export const keptApart = (a: string, b: string): boolean => APART.has(`${a}|${b}`);
