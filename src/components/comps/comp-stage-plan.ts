/**
 * "Cách chơi từng giai đoạn" of a listed comp, for its quick start (owner 31/12/2026: "màn hình bắt đầu nhanh cần đầy
 * đủ thông tin cho user"). One step per game stage, written from what the site already knows about the comp:
 *  - the leveling plan's tips (comp-detail-data.ts getLevelSteps). They sat in a tooltip a phone never opens;
 *  - stage 2 opens with the units of the "Đầu game" tab's first board;
 *  - the stage the comp rolls in names the units and stars to have (the commit conditions);
 *  - the last stage names who joins at the levels past the lineup.
 * A sentence is said once. Bài dị keep their own hand-written steps (offbeat-opening-steps.tsx).
 */
import { calculateSynergies, champById } from '../../data/gameData';
import type { Language } from '../../lib/i18n/LanguageContext';
import { rollLevelOfPlaystyle } from '../../lib/comp-level-plan';
import { tx } from '../../lib/i18n/tx';
import { orderTraits } from '../../lib/trait-order';
import type { MetaComp } from '../../types/tft';
import { compCommitUnits } from './comp-coaching-lines';
import { getLevelSteps, levelStepTemplate, suggestLv9CapUnits } from './comp-detail-data';
import { buildLevelTabs } from './comp-stage-boards';

/** Where a sentence names its units: the view puts portraits there */
export const UNITS_SLOT = '\u0001';

export interface PlanUnit {
  champId: string;
  /** Said with its stars ("Qiyana 3★") */
  stars?: number;
}

export interface PlanLine {
  /** One sentence; UNITS_SLOT marks where `units` go */
  text: string;
  units?: PlanUnit[];
}

export interface StageStep {
  stage: number;
  lines: PlanLine[];
}

/** The level the comp spends its gold at: "Slow Roll 6" → 6, "Fast 9" → 9, else 8 */
function spendLevel(comp: MetaComp): number {
  return rollLevelOfPlaystyle(comp.playstyle) ?? (Number(/^Fast (\d+)$/.exec(comp.playstyle)?.[1]) || 8);
}

export function buildStagePlan(comp: MetaComp, lang: Language): StageStep[] {
  if (comp.offbeat) return [];
  const steps: Array<{ stage: string; levels: number[]; action: string; tip?: string }> = [...getLevelSteps(comp)];
  if (steps.length === 0) return [];
  // A comp's own plan can stop at its roll level (stage 3 for a reroll at 7): the stages after it come from the usual
  // plan of the playstyle, never one that goes back to a lower level
  const stageOf = (stage: string) => Number(stage.split('-')[0]);
  const covered = new Set(steps.map((s) => stageOf(s.stage)));
  const reachedBy = (n: number) => Math.max(0, ...steps.filter((s) => stageOf(s.stage) < n).flatMap((s) => s.levels));
  steps.push(
    ...levelStepTemplate(comp.playstyle).filter((s) => !covered.has(stageOf(s.stage)) && Math.max(...s.levels) >= reachedBy(stageOf(s.stage)))
  );
  steps.sort((a, b) => a.stage.localeCompare(b.stage));

  const need = compCommitUnits(comp).map((u) => ({ champId: u.champId, stars: u.stars }));
  const spendAt = steps.find((s) => s.levels.includes(spendLevel(comp))) ?? steps[steps.length - 1];
  const stages: StageStep[] = [];
  const said = new Set<string>();
  for (const s of steps) {
    const n = stageOf(s.stage);
    let step = stages.find((x) => x.stage === n);
    if (!step) stages.push((step = { stage: n, lines: [] }));
    const tip = s.tip ?? s.action;
    if (tip && !said.has(tip)) {
      said.add(tip);
      step.lines.push({ text: tip });
    } else if (step.lines.length === 0) {
      // Its tip was said a stage ago ("Có chủ lực 3★ rồi thì…"): the level itself is what is new
      step.lines.push({ text: tx('Level to {n}.', 'Lên cấp {n}.', { n: s.levels[s.levels.length - 1] }) });
    }
    // Named when the rolling starts, not once it is over
    if (s === spendAt && need.length > 0) {
      step.lines.push({ text: tx('What you need: {units}.', 'Cần có {units}.', { units: UNITS_SLOT }), units: need });
    }
  }

  const opener = (buildLevelTabs(comp).early[0]?.units ?? []).map((u) => ({ champId: u.champId }));
  if (opener.length > 0) {
    stages[0].lines.unshift({ text: tx('Open with {units}.', 'Mở bằng {units}.', { units: UNITS_SLOT }), units: opener });
  }

  const last = stages[stages.length - 1];

  const added = new Map<number, PlanUnit[]>();
  for (const { champ, level } of suggestLv9CapUnits(comp, orderTraits(calculateSynergies(comp.units), comp.name), lang)) {
    if (level) added.set(level, [...(added.get(level) ?? []), { champId: champ.apiName }]);
  }
  for (const [level, units] of [...added].sort((a, b) => a[0] - b[0])) {
    last.lines.push({ text: tx('Level {n}: add {units}.', 'Cấp {n} thêm {units}.', { n: level, units: UNITS_SLOT }), units });
  }
  return stages.map((s) => ({ ...s, lines: s.lines.filter((l) => !l.units || l.units.every((u) => champById.has(u.champId))) }));
}
