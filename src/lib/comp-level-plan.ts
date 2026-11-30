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
