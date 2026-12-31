/**
 * The "Cách chơi từng giai đoạn" list of the quick start: one row per game stage, units named with their portrait.
 * Drawn for a listed comp from its own plan (comp-stage-plan.ts) and for a bài dị from its guide
 * (offbeat-opening-steps.tsx), so both read the same.
 */
import React, { useMemo } from 'react';
import { champById } from '../../data/gameData';
import { useLanguage } from '../../lib/i18n/LanguageContext';
import { tx } from '../../lib/i18n/tx';
import type { MetaComp } from '../../types/tft';
import { ChampionImage } from '../common/ChampionImage';
import { DrawerSectionTitle } from './comp-list-ui';
import { buildStagePlan, UNITS_SLOT, type PlanLine } from './comp-stage-plan';
import { levelingPlanLabel } from './leveling-plan-label';

/** "[portrait] Qiyana 3★" inside a sentence */
export const UnitWord: React.FC<{ champId: string; name: string; stars?: number; portrait?: boolean }> = ({ champId, name, stars, portrait = true }) => (
  <span className="whitespace-nowrap font-semibold text-[#F3F4F6]">
    {portrait && <ChampionImage championId={champId} alt="" className="mr-1 inline-block h-[18px] w-[18px] rounded-[4px] object-cover align-[-4px]" />}
    {name}
    {stars ? <span className="text-[#F5C451]"> {stars}★</span> : null}
  </span>
);

export const StageStepList: React.FC<{ steps: Array<{ stage: number | string; body: React.ReactNode }>; note?: string; className?: string }> = ({
  steps,
  note,
  className = '',
}) => (
  <section className={`space-y-3 ${className}`}>
    <DrawerSectionTitle note={note}>{tx('How to play each stage', 'Cách chơi từng giai đoạn')}</DrawerSectionTitle>
    <ol className="space-y-2.5">
      {steps.map((s) => (
        <li key={s.stage} className="grid grid-cols-1 gap-x-4 gap-y-0.5 sm:grid-cols-[84px_minmax(0,1fr)]">
          <span className="text-[13px] font-semibold leading-[1.6] text-[#F5C451]">{tx('Stage {n}', 'Giai đoạn {n}', { n: s.stage })}</span>
          <p className="min-w-0 text-[13px] leading-[1.6] text-[#C9CDD4]">{s.body}</p>
        </li>
      ))}
    </ol>
  </section>
);

const PlanSentence: React.FC<{ line: PlanLine }> = ({ line }) => {
  const { locName } = useLanguage();
  if (!line.units) return <>{line.text}</>;
  const [before, after = ''] = line.text.split(UNITS_SLOT);
  return (
    <>
      {before}
      {line.units.map((u, i) => {
        const champ = champById.get(u.champId);
        return (
          <React.Fragment key={u.champId}>
            {i > 0 && ', '}
            <UnitWord champId={u.champId} name={champ ? locName(champ) : ''} stars={u.stars} />
          </React.Fragment>
        );
      })}
      {after}
    </>
  );
};

/** Renders nothing for a bài dị (its guide has its own steps) */
export const CompStagePlan: React.FC<{ comp: MetaComp; className?: string }> = ({ comp, className }) => {
  const { lang } = useLanguage();
  const plan = useMemo(() => buildStagePlan(comp, lang), [comp, lang]);
  if (plan.length === 0) return null;
  return (
    <StageStepList
      className={className}
      // Gold and levels follow the playstyle, not this comp's own games: said here, once
      note={tx('the usual {plan} plan', 'lộ trình chung của lối chơi {plan}', { plan: levelingPlanLabel(comp.playstyle) })}
      steps={plan.map((s) => ({
        stage: s.stage,
        body: s.lines.map((line, i) => (
          <React.Fragment key={i}>
            {i > 0 && ' '}
            <PlanSentence line={line} />
          </React.Fragment>
        )),
      }))}
    />
  );
};
