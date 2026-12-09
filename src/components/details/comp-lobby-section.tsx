/**
 * "Tranh bài và đối thủ" on the comp page, from the comp's lobbies (lobby-signals.ts): how often another
 * player plays the same comp and what that costs, then the comps it places worse / better against once
 * their general strength is taken out (MetaTFT's contest rate and Counters). Renders nothing without data.
 */
import React from 'react';
import { useLanguage } from '../../lib/i18n/LanguageContext';
import { tx } from '../../lib/i18n/tx';
import type { MetaComp } from '../../types/tft';
import type { CompMatchup } from '../../lib/clustering/lobby-signals';
import { EntityLink } from '../common/EntityLink';
import { HintTooltip } from '../common/TftTooltip';
import { MetallicTierBadge } from '../primitives/MetallicTierBadge';
import { placeColor, SectionHead } from './detail-ui';

const CARD = 'rounded-[10px] bg-[#181B22] p-4';
const WELL = 'rounded-[8px] bg-[#111318]';
const LABEL = 'text-[12px] text-[#8B919C]';

/** A contested comp that loses this much (places) is worth leaving early */
const CONTEST_COSTLY = 0.5;
const CONTEST_FINE = 0.2;

const MatchupList: React.FC<{
  title: string;
  hint: string;
  rows: CompMatchup[];
  compsById: ReadonlyMap<string, MetaComp>;
  nameOf: (c: MetaComp) => string;
}> = ({ title, hint, rows, compsById, nameOf }) => {
  const shown = rows.filter((m) => compsById.has(m.compId));
  if (shown.length === 0) return null;
  return (
    <div>
      <div className={LABEL}>
        <HintTooltip title={title} text={hint}>
          <span className="cursor-help underline decoration-dotted underline-offset-2">{title}</span>
        </HintTooltip>
      </div>
      <ul className="mt-1.5 space-y-1">
        {shown.map((m) => {
          const other = compsById.get(m.compId)!;
          const worse = m.delta > 0;
          return (
            <li key={m.compId}>
              <EntityLink kind="comp" id={m.compId} className={`${WELL} flex cursor-pointer items-center gap-2.5 px-2.5 py-2 hover:bg-[#151820]`}>
                <MetallicTierBadge tier={other.tier} size="sm" />
                <span className="min-w-0 flex-1 truncate text-[13px] font-semibold text-[#F3F4F6]">{nameOf(other)}</span>
                <span className="shrink-0 text-right leading-tight">
                  <span className={`block font-mono-num text-[13px] font-semibold ${worse ? 'text-[#F87171]' : 'text-[#2DD4BF]'}`}>
                    {worse ? '+' : '−'}
                    {Math.abs(m.delta).toFixed(2)}
                    <span className="ml-1 font-sans text-[12px] font-normal">{tx('places', 'hạng')}</span>
                  </span>
                  <span className="block whitespace-nowrap font-mono-num text-[12px] text-[#8B919C]">
                    {tx('{n} games', '{n} trận', { n: m.games })}
                  </span>
                </span>
              </EntityLink>
            </li>
          );
        })}
      </ul>
    </div>
  );
};

export const CompLobbySection: React.FC<{ comp: MetaComp; comps: MetaComp[]; nameOf: (c: MetaComp) => string; flat?: boolean }> = ({
  comp,
  comps,
  nameOf,
  flat = false,
}) => {
  const { lang } = useLanguage();
  const compsById = React.useMemo(() => new Map(comps.map((c) => [c.id, c])), [comps]);
  const c = comp.contestStats;
  const hard = comp.hardMatchups ?? [];
  const easy = comp.easyMatchups ?? [];
  if (!c && hard.length === 0 && easy.length === 0) return null;

  const cost = c ? c.avgContested - c.avgAlone : 0;
  return (
    <section className={flat ? '' : CARD}>
      <SectionHead
        lang={lang}
        title={tx('Contest and matchups', 'Tranh bài và đối thủ')}
        sub={tx('From the 8 boards of each ranked lobby this comp played in', 'Từ 8 bàn cờ của mỗi trận rank có đội hình này')}
      />
      <div className="mt-3 grid gap-4 lg:grid-cols-2 lg:[&>*:only-child]:col-span-2">
        {c && (
          <div>
            <div className="text-[13px] text-[#D1D5DB]">
              {tx('Another player also plays it in', 'Có nhà khác cùng chơi đội hình này ở')}{' '}
              <span className="font-mono-num font-semibold text-[#F3F4F6]">{Math.round(c.rate)}%</span>{' '}
              {tx('of games.', 'số trận.')}
            </div>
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
            <p className="mt-2 text-[12px] leading-relaxed text-[#9CA3AF]">
              {cost >= CONTEST_COSTLY
                ? tx(
                    'Contested, it loses {n} places on average: if you see another player on it early, switch.',
                    'Bị tranh thì tụt trung bình {n} hạng: thấy nhà khác cùng đi từ sớm thì nên đổi hướng.',
                    { n: cost.toFixed(2) }
                  )
                : cost <= CONTEST_FINE
                  ? tx('It holds up when contested: a second player on it costs little.', 'Bị tranh vẫn trụ được: có nhà khác cùng chơi cũng không tụt nhiều.')
                  : tx(
                      'Contested, it loses {n} places on average: play it if your items and units fit better.',
                      'Bị tranh thì tụt trung bình {n} hạng: vẫn theo được nếu đồ và tướng của bạn hợp hơn.',
                      { n: cost.toFixed(2) }
                    )}
            </p>
          </div>
        )}
        <div className="space-y-3">
          <MatchupList
            title={tx('Hard to face', 'Khó chịu khi gặp')}
            hint={tx(
              'Places this comp loses when that comp is in the lobby, after taking out what that comp does to every player.',
              'Số hạng đội hình này mất khi trong sảnh có đội kia, đã trừ phần đội kia làm tụt hạng mọi người.'
            )}
            rows={hard}
            compsById={compsById}
            nameOf={nameOf}
          />
          <MatchupList
            title={tx('Comfortable against', 'Dễ thở khi gặp')}
            hint={tx(
              'Places this comp gains when that comp is in the lobby, beyond what that comp does to every player.',
              'Số hạng đội hình này được thêm khi trong sảnh có đội kia, ngoài phần đội kia ảnh hưởng mọi người.'
            )}
            rows={easy}
            compsById={compsById}
            nameOf={nameOf}
          />
        </div>
      </div>
    </section>
  );
};
