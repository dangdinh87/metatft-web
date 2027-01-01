/**
 * "Cách chơi" on the comp page, in the order a player asks: what to have before committing, what to take on the
 * carousel, what to do when someone else plays it, then what to do at each level (comp-stage-steps.tsx).
 */
import React, { useMemo } from 'react';
import { CONTEST_COST_MIN_GAMES } from '../../lib/clustering/lobby-signals';
import { useLanguage } from '../../lib/i18n/LanguageContext';
import { tx } from '../../lib/i18n/tx';
import type { MetaComp } from '../../types/tft';
import { ChampPortrait } from '../common/ChampPortrait';
import { ChevronIcon } from '../common/ui-icons';
import { compCommitUnits } from '../comps/comp-coaching-lines';
import { CompHeroAugmentNeed, compNeededHeroAugment } from '../comps/comp-hero-augment-need';
import { buildCarouselPlan } from '../comps/comp-item-holders';
import { ItemLink } from '../comps/comp-item-link';
import { DrawerSectionTitle } from '../comps/comp-list-ui';
import { contestAdvice } from '../comps/comp-play-notes';
import { CompLevelStrip } from '../comps/comp-stage-steps';
import { placeColor } from './detail-ui';

/** "Qiyana 3★": said by the portraits already */
const UNIT_LINE = /\s[123]★\s*$/;
/** The Hero Augment in words: CompHeroAugmentNeed shows it */
const HERO_LINE = /^(Cần Lõi Anh Hùng|Needs the Hero Augment)/i;

const CommitBlock: React.FC<{ comp: MetaComp; lines: string[] }> = ({ comp, lines }) => {
  const { t } = useLanguage();
  const units = useMemo(() => compCommitUnits(comp), [comp]);
  const hero = compNeededHeroAugment(comp);
  const rest = lines.filter((l) => !UNIT_LINE.test(l) && !(hero && HERO_LINE.test(l)));
  if (units.length === 0 && rest.length === 0) return null;
  return (
    <div className="space-y-2">
      <DrawerSectionTitle>{t('comps.drawer.whenToPlay')}</DrawerSectionTitle>
      {units.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {units.map((u) => (
            <ChampPortrait key={u.champId} champId={u.champId} stars={u.stars as 1 | 2 | 3} size="sm8" showName />
          ))}
        </div>
      )}
      {rest.map((line) => (
        <p key={line} className="text-[13px] leading-snug text-[#C9CDD4]">
          {line}
        </p>
      ))}
    </div>
  );
};

/** Components in the order to take them, each with the comp's items it goes into */
const CarouselBlock: React.FC<{ comp: MetaComp }> = ({ comp }) => {
  const { t } = useLanguage();
  const plan = useMemo(() => buildCarouselPlan(comp), [comp]);
  if (plan.length === 0) return null;
  return (
    <div className="space-y-2.5">
      <DrawerSectionTitle note={tx('and what each builds here', 'và món ghép ra cho đội')}>{t('comps.drawer.carousel')}</DrawerSectionTitle>
      <ol className="grid w-fit grid-cols-2 gap-x-7 gap-y-2.5">
        {plan.map(({ itemId, buildsInto }, i) => (
          <li key={itemId} className="flex items-center gap-1.5">
            <span className="w-3 font-mono-num text-[12px] text-[#8B919C]">{i + 1}</span>
            <ItemLink itemId={itemId} size="md" />
            {buildsInto.length > 0 && (
              <>
                <ChevronIcon direction="right" className="h-3 w-3 shrink-0 text-[#848B98]" />
                {buildsInto.map((id) => (
                  <ItemLink key={id} itemId={id} size="xs" />
                ))}
              </>
            )}
          </li>
        ))}
      </ol>
    </div>
  );
};

/** How often another player plays the same comp and what that costs; nothing until enough contested games */
const ContestBlock: React.FC<{ comp: MetaComp }> = ({ comp }) => {
  const c = comp.contestStats;
  if (!c || (c.contestedGames ?? 0) < CONTEST_COST_MIN_GAMES) return null;
  const advice = contestAdvice(c);
  const place = (label: string, avg: number) => (
    <div>
      <dt className="text-[12px] text-[#8B919C]">{label}</dt>
      <dd className="font-mono-num text-[18px] font-semibold leading-tight" style={{ color: placeColor(avg) }}>
        {avg.toFixed(2)}
      </dd>
    </div>
  );
  return (
    <div className="space-y-2">
      <DrawerSectionTitle note={tx('another player is on it in {pct}% of games', '{pct}% số trận có người chơi cùng', { pct: Math.round(c.rate) })}>
        {tx('When contested', 'Khi bị tranh bài')}
      </DrawerSectionTitle>
      <dl className="flex gap-8">
        {place(tx('Avg, contested', 'Hạng TB khi bị tranh'), c.avgContested)}
        {place(tx('Avg, alone', 'Khi chơi một mình'), c.avgAlone)}
      </dl>
      {advice && <p className="text-[13px] leading-snug text-[#C9CDD4]">{advice}</p>}
    </div>
  );
};

export const CompPlaySection: React.FC<{ comp: MetaComp; whenToPlay: string[]; notes: string[] }> = ({ comp, whenToPlay, notes }) => (
  <div className="space-y-6">
    <CompHeroAugmentNeed comp={comp} />
    <div className="grid grid-cols-1 gap-x-10 gap-y-6 md:grid-cols-[repeat(auto-fit,minmax(290px,1fr))]">
      <CommitBlock comp={comp} lines={whenToPlay} />
      <CarouselBlock comp={comp} />
      <ContestBlock comp={comp} />
    </div>
    <CompLevelStrip comp={comp} />
    {notes.length > 0 && (
      <div className="space-y-1.5">
        <DrawerSectionTitle>{tx('Notes', 'Ghi chú')}</DrawerSectionTitle>
        {notes.map((n) => (
          <p key={n} className="max-w-[80ch] text-[13px] leading-relaxed text-[#C9CDD4]">
            {n}
          </p>
        ))}
      </div>
    )}
  </div>
);
