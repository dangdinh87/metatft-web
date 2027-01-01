/**
 * How to play a comp, in its quick start: the "Lên cấp" strip of every comp (comp-stage-plan.ts), and the written steps
 * of a bài dị from its guide (offbeat-opening-steps.tsx).
 */
import React, { useMemo } from 'react';
import { useLanguage } from '../../lib/i18n/LanguageContext';
import { tx } from '../../lib/i18n/tx';
import type { MetaComp } from '../../types/tft';
import { ChampionImage } from '../common/ChampionImage';
import { ChampPortrait } from '../common/ChampPortrait';
import { levelStepLabel } from './comp-detail-data';
import { DrawerSectionTitle } from './comp-list-ui';
import { buildLevelPlan, type PlanGroup } from './comp-stage-plan';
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

const unitsLabel = (kind: PlanGroup['kind']): string =>
  kind === 'open' ? tx('Open with', 'Mở bằng') : kind === 'need' ? tx('You need', 'Cần có') : tx('Add', 'Thêm');

/**
 * One column per level on a computer: the three rows (level, advice, units) line up across the columns, so the strip
 * reads like a table. On a phone each level is two short lines, the units beside their label.
 */
export const CompLevelStrip: React.FC<{ comp: MetaComp; className?: string }> = ({ comp, className = '' }) => {
  const { lang } = useLanguage();
  const plan = useMemo(() => buildLevelPlan(comp, lang), [comp, lang]);
  if (plan.length === 0) return null;
  return (
    <section className={`space-y-2.5 ${className}`}>
      <DrawerSectionTitle>{tx('Leveling: {plan}', 'Lên cấp: {plan}', { plan: levelingPlanLabel(comp.playstyle) })}</DrawerSectionTitle>
      <ol
        className="grid gap-y-3.5 rounded-[10px] bg-[#111419] px-3.5 py-3 lg:grid-cols-[var(--cols)] lg:grid-rows-[auto_auto_auto] lg:gap-x-4 lg:gap-y-0 lg:px-4"
        // The first column holds four portraits
        style={{ '--cols': `minmax(156px,1.2fr) repeat(${plan.length - 1}, minmax(0,1fr))` } as React.CSSProperties}
      >
        {plan.map((c) => (
          <li key={c.levels.join()} className="lg:row-span-3 lg:grid lg:grid-rows-subgrid">
            <div className="flex items-baseline gap-x-2.5 leading-tight lg:block">
              <div className="text-[13px] font-semibold text-[#F3F4F6]">{levelStepLabel(c.levels)}</div>
              {c.round && <div className="font-mono-num text-[12px] text-[#C9CDD4] lg:mt-0.5">{c.round}</div>}
              {c.gold && <div className="font-mono-num text-[12px] text-[#F5C451] max-lg:ml-auto lg:mt-0.5">{c.gold}</div>}
            </div>
            <div className="text-[12px] leading-[1.45] text-[#9CA3AF] not-empty:mt-0.5 lg:not-empty:mt-2">
              {c.notes.map((n) => (
                <p key={n}>{n}</p>
              ))}
            </div>
            <div>
              {c.groups.map((g) => {
                const starred = g.units.some((u) => u.stars);
                return (
                  <div key={g.kind} className="mt-1.5 flex items-end gap-x-3 lg:mt-2 lg:block">
                    {/* h-9 = the portraits: on a phone the label stands in the middle of them, not of their stars */}
                    <div className="text-[12px] leading-none text-[#9CA3AF] max-lg:flex max-lg:h-9 max-lg:min-w-[52px] max-lg:items-center">
                      {unitsLabel(g.kind)}
                    </div>
                    {/* Side by side, the portraits keep one line whether or not they carry stars */}
                    <div className={`flex flex-wrap gap-1 ${starred ? '' : 'lg:pt-3'}`}>
                      {g.units.map((u) => (
                        <ChampPortrait key={u.champId} champId={u.champId} stars={u.stars ?? (starred ? 1 : undefined)} size="xs" />
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
};
