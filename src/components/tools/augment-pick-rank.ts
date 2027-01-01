/**
 * Augment picker: pure scoring and tie-break. Riot's match API has no augment data, so a pick is judged by
 * the target comp, the stage and the augment's category: no win rate, tier or average place feeds it.
 *
 * The base score alone tied in about 98% of three-augment offers at 2-1 and 3-2 (most offers hold no
 * augment the comp lists), so nothing was ever recommended. Ties are now broken, in order, by:
 *   1. traits and champions of the target comp the augment names (a Heartsteel augment for a Heartsteel comp),
 *   2. traits and champions it names that the comp does NOT play (fewer is better: a Pentakill augment
 *      does little for a K/DA board),
 *   3. the comp's plan: attack-damage or ability-power wording that matches its item holders, XP for a
 *      Fast 8/9 comp, rerolls for a Slow Roll comp,
 *   4. how many meta comps list it as a best augment,
 *   5. being offered at this stage only (a stage-specific augment is tuned for this point of the game),
 *   6. the category that pays off at this stage: economy early, items mid, combat late.
 * Only augments that still match on all six stay tied.
 */
import { englishDesc, englishName } from '../../data/english-text';
import type { Augment } from '../../types/tft';

export type AugStage = '2-1' | '3-2' | '4-2';

export const BASE_SCORE = 56;

/** Category order per stage, most valuable first (the same reasoning the score uses: economy fades by 4-2). */
const CATEGORY_ORDER: Record<AugStage, readonly NonNullable<Augment['category']>[]> = {
  '2-1': ['Kinh tế', 'Trang bị', 'Tộc/Hệ', 'Giao tranh'],
  '3-2': ['Trang bị', 'Tộc/Hệ', 'Giao tranh', 'Kinh tế'],
  '4-2': ['Giao tranh', 'Tộc/Hệ', 'Trang bị', 'Kinh tế'],
};

export type ScoreReason =
  | { kind: 'core' }
  | { kind: 'stage' }
  | { kind: 'lateEconomy' }
  | { kind: 'combatNow' };

export interface AugmentScore {
  score: number;
  shouldReroll: boolean;
  reasons: ScoreReason[];
}

export function scoreAugment(aug: Augment, stage: AugStage, compBestAugments: readonly string[]): AugmentScore {
  let score = BASE_SCORE;
  const reasons: ScoreReason[] = [];
  if (compBestAugments.includes(aug.apiName)) {
    score += 18;
    reasons.push({ kind: 'core' });
  }
  if (aug.stages?.includes(stage)) {
    score += 8;
    reasons.push({ kind: 'stage' });
  } else if (stage === '4-2' && aug.category === 'Kinh tế') {
    score -= 14;
    reasons.push({ kind: 'lateEconomy' });
  }
  if (aug.category === 'Giao tranh' && stage === '4-2') {
    score += 7;
    reasons.push({ kind: 'combatNow' });
  }
  const finalScore = Math.max(20, score);
  // Reroll only when something counts against it (below the neutral base score)
  return { score: finalScore, shouldReroll: finalScore < BASE_SCORE, reasons };
}

export interface CompTrait {
  name: string;
  /** The English name, on every page: what the augment's English text is searched for */
  nameEn?: string;
  /** The name to show when the page is not Vietnamese */
  label?: string;
}

export interface TieBreakContext {
  stage: AugStage;
  /** Traits and champion names of the target comp (same shape: a vi name and an English one) */
  compTraits: readonly CompTrait[];
  /** Every trait and champion name of the set; the ones outside the comp count against an augment */
  setNames?: readonly CompTrait[];
  /** apiName → number of meta comps that list it among their best augments */
  bestAugmentCounts: ReadonlyMap<string, number>;
  /** The comp's plan: damage type of its item holders and its leveling style */
  plan?: CompPlan;
}

export interface CompPlan {
  damage: 'ad' | 'ap' | null;
  tempo: 'fast' | 'reroll' | null;
}

/** Damage type of the units that hold items (by role), and Fast 8/9 vs Slow Roll from the playstyle tag. */
export function compPlan(holderRoles: readonly string[], playstyle: string): CompPlan {
  const ad = holderRoles.filter((r) => /^AD/.test(r)).length;
  const ap = holderRoles.filter((r) => /^AP/.test(r)).length;
  return {
    damage: ad > ap ? 'ad' : ap > ad ? 'ap' : null,
    tempo: /^Fast/i.test(playstyle) ? 'fast' : /Slow Roll|Reroll/i.test(playstyle) ? 'reroll' : null,
  };
}

const AD_WORDS = /\b(attack damage|ad|attack speed|critical strike|crit)\b/i;
const AP_WORDS = /\b(ability power|ap|mana)\b/i;
const XP_WORDS = /\bxp\b/i;
const REROLL_WORDS = /\b(rerolls?|shop refresh(es)?)\b/i;

/** +1 when the English text fits the comp's plan, −1 when it only serves the other damage type, else 0. */
function planFit(aug: Augment, plan: CompPlan | undefined): number {
  if (!plan) return 0;
  const text = `${englishName(aug)} ${englishDesc(aug)}`;
  let fit = 0;
  const adWords = AD_WORDS.test(text);
  const apWords = AP_WORDS.test(text);
  if (plan.damage && adWords !== apWords) fit += (adWords ? 'ad' : 'ap') === plan.damage ? 1 : -1;
  if (plan.tempo === 'fast' && XP_WORDS.test(text)) fit += 1;
  if (plan.tempo === 'reroll' && REROLL_WORDS.test(text)) fit += 1;
  return fit;
}

const fold = (text: string) => text.toLowerCase();

/** Traits of the comp whose name appears in the augment's name or description (either language). */
export function matchingTraits(aug: Augment, traits: readonly CompTrait[]): CompTrait[] {
  const vi = fold(`${aug.name}\n${aug.desc}`);
  // The English text, not the page's: ロック (Rock) is also inside ブロック. The Vietnamese names match on every page
  const en = fold(`${englishName(aug)}\n${englishDesc(aug)}`);
  return traits.filter((t) => {
    const name = fold(t.name);
    const nameEn = t.nameEn ? fold(t.nameEn) : '';
    // Short names ("K/DA" is 4 characters) still match; one-letter noise cannot be a trait name
    return (name.length > 2 && vi.includes(name)) || (nameEn.length > 2 && en.includes(nameEn));
  });
}

export type TieBreakReason =
  | { kind: 'trait'; trait: CompTrait }
  /** The others name traits or champions this comp does not play */
  | { kind: 'generic' }
  /** Fits the comp's damage type or leveling style better */
  | { kind: 'plan' }
  | { kind: 'popular'; comps: number }
  | { kind: 'stageOnly' }
  | { kind: 'category' };

/** Lexicographic keys, larger is better, with the reason each key stands for. */
export function tieBreakKeys(aug: Augment, ctx: TieBreakContext): { keys: number[]; reasons: TieBreakReason[] } {
  const traits = matchingTraits(aug, ctx.compTraits);
  const own = new Set(ctx.compTraits.map((t) => t.name));
  const foreign = ctx.setNames ? matchingTraits(aug, ctx.setNames.filter((t) => !own.has(t.name))).length : 0;
  const plan = planFit(aug, ctx.plan);
  const comps = ctx.bestAugmentCounts.get(aug.apiName) ?? 0;
  const stageOnly = aug.stages?.length === 1 && aug.stages[0] === ctx.stage ? 1 : 0;
  const order = CATEGORY_ORDER[ctx.stage];
  const category = aug.category ? order.length - order.indexOf(aug.category) : 0;
  const reasons: TieBreakReason[] = [
    ...(traits[0] ? [{ kind: 'trait' as const, trait: traits[0] }] : []),
    { kind: 'generic' as const },
    { kind: 'plan' as const },
    ...(comps > 0 ? [{ kind: 'popular' as const, comps }] : []),
    ...(stageOnly ? [{ kind: 'stageOnly' as const }] : []),
    { kind: 'category' as const },
  ];
  return { keys: [traits.length, -foreign, plan, comps, stageOnly, category], reasons };
}

function compareKeys(a: readonly number[], b: readonly number[]): number {
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const d = (a[i] ?? 0) - (b[i] ?? 0);
    if (d !== 0) return d;
  }
  return 0;
}

export interface RankedSlot {
  idx: number;
  aug: Augment | null;
  score: number;
  shouldReroll: boolean;
}

/**
 * The slot to recommend: the highest score among augments that are not rerolls; on a tie, the tie-break
 * keys decide. Returns the winning index and the tie-break reason that separated it (null when the score
 * alone decided), or -1 when nothing qualifies or the leaders match on every key.
 */
export function pickBestSlot(
  slots: readonly RankedSlot[],
  ctx: TieBreakContext,
): { idx: number; decidedBy: TieBreakReason | null } {
  const ranked = slots.filter((s): s is RankedSlot & { aug: Augment } => s.aug !== null && !s.shouldReroll)
    .sort((a, b) => b.score - a.score);
  if (ranked.length === 0) return { idx: -1, decidedBy: null };
  const leaders = ranked.filter((s) => s.score === ranked[0].score);
  if (leaders.length === 1) return { idx: leaders[0].idx, decidedBy: null };
  const keyed = leaders.map((s) => ({ s, ...tieBreakKeys(s.aug, ctx) }))
    .sort((a, b) => compareKeys(b.keys, a.keys));
  const [first, second] = keyed;
  if (compareKeys(first.keys, second.keys) === 0) return { idx: -1, decidedBy: null };
  // The first key that differs from the runner-up names the reason
  const level = first.keys.findIndex((k, i) => k !== second.keys[i]);
  const kind = (['trait', 'generic', 'plan', 'popular', 'stageOnly', 'category'] as const)[level];
  return { idx: first.s.idx, decidedBy: first.reasons.find((r) => r.kind === kind) ?? null };
}
