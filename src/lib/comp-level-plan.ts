/**
 * Every comp carries its own leveling plan in its guide, e.g.
 *   "Lên cấp: Cấp 4 @ 2-3, Cấp 5 @ 3-1, Cấp 6 @ 3-2, Cấp 7 @ 5-1"   (VI)
 *   "Leveling: Lv 4 @ 2-3, …"                                         (EN coaching)
 * The comp drawer's economy stepper and the comp page's leveling plan both read it from here, so the
 * steps shown always match the comp (a per-playstyle template used to contradict it).
 */
const LEVEL_PLAN_RE = /(?:Cấp|Lv)\s*(\d+)\s*@\s*(\d-\d)/g;

export interface LevelPlanStep {
  lv: number;
  stage: string;
}

/** The first guide line with at least two "Lv N @ s-r" steps, in order; [] when there is none. */
export function parseLevelPlan(guide: readonly string[] | undefined): LevelPlanStep[] {
  for (const line of guide ?? []) {
    const steps = [...line.matchAll(LEVEL_PLAN_RE)].map((m) => ({ lv: Number(m[1]), stage: m[2] }));
    if (steps.length >= 2) return steps;
  }
  return [];
}

/** Rounds a reroll comp stays on its roll level at least: about one stage, or there is no time to roll */
export const MIN_ROLL_ROUNDS = 6;
/**
 * When a reroll comp levels past its roll level, used when its own plan leaves too early: the stage of the 1st, 2nd…
 * level after it. A guide written for a Fast 8 board keeps its stages when ranked games turn the comp into a reroll:
 * "Reroll ở Cấp 6" then said level 7 at 3-5 and 8 at 4-2, three rounds after reaching 6 (Ngoại Đạo Qiyana, Beach Pop
 * Ashe; True Damage Senna at 7; 23/12/2026).
 */
const AFTER_ROLL_STAGES: Readonly<Record<number, readonly string[]>> = {
  5: ['4-2', '5-1', '5-5', '6-5'],
  6: ['4-5', '5-5', '6-5'],
  7: ['5-1', '6-1'],
};

/** "3-2" → rounds since 1-1, at 7 rounds a stage */
const roundOf = (stage: string): number => {
  const [s, r] = stage.split('-').map(Number);
  return s * 7 + r;
};

/** "Slow Roll 6" → 6, null for any other playstyle */
export function rollLevelOfPlaystyle(playstyle: string): number | null {
  const m = /^Slow Roll (\d+)$/.exec(playstyle);
  return m ? Number(m[1]) : null;
}

/** The level a comp spends its gold at: "Slow Roll 6" → 6, "Fast 9" → 9, else 8 */
export function spendLevelOfPlaystyle(playstyle: string): number {
  return rollLevelOfPlaystyle(playstyle) ?? (Number(/^Fast (\d+)$/.exec(playstyle)?.[1]) || 8);
}

/** The plan with the levels after the roll level moved back when it leaves that level too early; else unchanged. */
export function holdRollLevel(plan: readonly LevelPlanStep[], playstyle: string): LevelPlanStep[] {
  const roll = rollLevelOfPlaystyle(playstyle);
  const at = roll === null ? undefined : plan.find((p) => p.lv === roll);
  const next = roll === null ? undefined : plan.find((p) => p.lv === roll + 1);
  const after = roll === null ? undefined : AFTER_ROLL_STAGES[roll];
  if (roll === null || !at || !next || !after || roundOf(next.stage) - roundOf(at.stage) >= MIN_ROLL_ROUNDS) return [...plan];
  return plan.map((p) => (p.lv > roll && after[p.lv - roll - 1] ? { lv: p.lv, stage: after[p.lv - roll - 1] } : p));
}

/** Rounds between two levels a reroll comp adds past the end of its plan */
const ROUNDS_PER_LATE_LEVEL = 5;

/**
 * The plan of a reroll comp up to the level most of its games end at. The levels past its plan come a few rounds
 * apart: the generic step put level 9 one round after level 8.
 */
export function rerollPlanTo(plan: readonly LevelPlanStep[], playstyle: string, endLevel: number | null): LevelPlanStep[] {
  const roll = rollLevelOfPlaystyle(playstyle);
  const out = holdRollLevel(plan, playstyle);
  if (roll === null || endLevel === null || out.length === 0) return out;
  for (let lv = out[out.length - 1].lv + 1; lv <= endLevel; lv++) {
    const usual = AFTER_ROLL_STAGES[roll]?.[lv - roll - 1];
    const round = Math.max(roundOf(out[out.length - 1].stage) + ROUNDS_PER_LATE_LEVEL, usual ? roundOf(usual) : 0);
    out.push({ lv, stage: `${Math.floor((round - 1) / 7)}-${((round - 1) % 7) + 1}` });
  }
  return out;
}

/** Guide lines with the same correction written into the level line ("Cấp 7 @ 3-5" → "Cấp 7 @ 4-5") */
export function holdRollLevelInGuide(guide: readonly string[], playstyle: string): string[] {
  const plan = parseLevelPlan(guide);
  const held = new Map(holdRollLevel(plan, playstyle).map((p) => [p.lv, p.stage]));
  if (plan.every((p) => held.get(p.lv) === p.stage)) return [...guide];
  return guide.map((line) =>
    line.replace(LEVEL_PLAN_RE, (step, lv: string, stage: string) => step.replace(stage, held.get(Number(lv)) ?? stage))
  );
}
