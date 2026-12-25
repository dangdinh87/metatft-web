/**
 * "Khi bị tranh bài" on the comp page, from the comp's lobbies (lobby-signals.ts): how often another player plays the
 * same comp and what that costs. Renders nothing under CONTEST_COST_MIN_GAMES contested boards.
 */
import React from 'react';
import { useLanguage } from '../../lib/i18n/LanguageContext';
import { tx } from '../../lib/i18n/tx';
import type { MetaComp } from '../../types/tft';
import { CONTEST_COST_MIN_GAMES } from '../../lib/clustering/lobby-signals';
import { contestAdvice } from '../comps/comp-play-notes';
import { placeColor, SectionHead } from './detail-ui';

const WELL = 'rounded-[8px] bg-[#111318]';
const LABEL = 'text-[12px] text-[#8B919C]';

export const hasContestSection = (comp: Pick<MetaComp, 'contestStats'>) =>
  (comp.contestStats?.contestedGames ?? 0) >= CONTEST_COST_MIN_GAMES;

export const CompLobbySection: React.FC<{ comp: MetaComp }> = ({ comp }) => {
  const { lang } = useLanguage();
  const c = comp.contestStats;
  if (!c || !hasContestSection(comp)) return null;
  const advice = contestAdvice(c);
  return (
    <section className="max-w-[420px]">
      <SectionHead lang={lang} title={tx('When contested', 'Khi bị tranh bài')} />
      <p className="mt-3 text-[13px] text-[#D1D5DB]">
        {tx('Another player also plays it in', 'Có nhà khác cùng chơi đội hình này ở')}{' '}
        <span className="font-mono-num font-semibold text-[#F3F4F6]">{Math.round(c.rate)}%</span> {tx('of games.', 'số trận.')}
      </p>
      <div className="mt-2 grid grid-cols-2 gap-1.5">
        <div className={`${WELL} px-3 py-2`}>
          <div className={LABEL}>{tx('Contested', 'Bị tranh')}</div>
          <div className="font-mono-num text-[18px] font-semibold" style={{ color: placeColor(c.avgContested) }}>
            {c.avgContested.toFixed(2)}
          </div>
        </div>
        <div className={`${WELL} px-3 py-2`}>
          <div className={LABEL}>{tx('Alone', 'Chơi một mình')}</div>
          <div className="font-mono-num text-[18px] font-semibold" style={{ color: placeColor(c.avgAlone) }}>
            {c.avgAlone.toFixed(2)}
          </div>
        </div>
      </div>
      {advice && <p className="mt-2 text-[12px] leading-relaxed text-[#9CA3AF]">{advice}</p>}
    </section>
  );
};
