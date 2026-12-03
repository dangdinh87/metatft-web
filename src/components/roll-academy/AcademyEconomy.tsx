import type { ReactNode } from 'react';
import { tx } from '../../lib/i18n/tx';
import { interestFor } from '../../lib/roll-academy/rules';
import type { Session } from '../../lib/roll-academy/types';
import { TftGoldCoinIcon } from '../common/TftIcons';
import { ODDS_COLORS } from './academy-display';
import type { AcademySettings } from './academy-storage';

const RING_RADIUS = 20;
const DEFAULT_PIPS = 5;

/**
 * The row above the shop: level inside its XP ring, XP bar, odds per cost, and the gold with its interest pips.
 * `goldShown` is the tweened number; the real balance stays in a screen-reader-only element that scripts read.
 */
export function AcademyEconomy({ session, settings, motion, goldShown, goldChange, previousLevel, children }: {
  session: Session;
  settings: AcademySettings;
  motion: boolean;
  goldShown: number;
  goldChange: { delta: number; id: number } | null;
  /** The level before the latest change, for a short cross-fade of the odds. */
  previousLevel: number | null;
  /** Right-hand slot, used for the "back to your board" button while scouting. */
  children?: ReactNode;
}) {
  const { player, rules } = session;
  const level = player.level;
  const need = rules.xpToNextLevel[level];
  const ratio = need ? Math.min(1, player.xp / need) : 1;
  const interest = interestFor(player.gold, rules);
  const pips = rules.economy?.interestMax ?? DEFAULT_PIPS;
  const oddsLabel = rules.experimental
    ? tx('Estimated shop odds', 'Tỉ lệ shop ước tính')
    : tx('Shop odds', 'Tỉ lệ shop');
  const oddsRow = (forLevel: number, ghost = false) => <div className="ra2-odds" key={forLevel} aria-hidden={ghost || undefined} data-ghost={ghost || undefined}>
    {rules.oddsByLevel[forLevel]?.map((rate, index) => <span key={index} style={{ color: ODDS_COLORS[index] }}>{rate}%</span>)}
  </div>;
  return (
    <div className="ra2-economy">
      <div className="ra2-eco-left">
        <div className="ra2-level">
          <span>{tx('Level', 'Cấp')}</span>
          <span className="ra2-level-ring">
            <svg viewBox="0 0 46 46" aria-hidden="true">
              <circle className="ra2-ring-track" cx="23" cy="23" r={RING_RADIUS} />
              {ratio > 0 && <circle className="ra2-ring-fill" cx="23" cy="23" r={RING_RADIUS} pathLength="100" strokeDasharray="100" strokeDashoffset={100 * (1 - ratio)} />}
            </svg>
            <b key={level} data-academy-level data-pop={previousLevel !== null}>{level}</b>
          </span>
        </div>
        <div className="ra2-xp" title={tx('Each Buy XP gives +{n} XP', 'Mỗi lần mua XP được +{n} XP', { n: rules.xpPerPurchase })}>
          <span>XP {player.xp}/{need ?? '—'}</span>
          <span className="ra2-meter" aria-hidden="true"><i style={{ transform: `scaleX(${ratio})` }} /></span>
        </div>
        {settings.showOdds && <div className="ra2-odds-stack" data-academy-odds role="group" aria-label={oddsLabel} title={oddsLabel}>
          {rules.experimental && <span className="ra2-odds-label" aria-hidden="true">{oddsLabel}</span>}
          {previousLevel !== null && motion && oddsRow(previousLevel, true)}
          {oddsRow(level)}
        </div>}
      </div>
      <div className="ra2-eco-center">
        <div className="ra2-gold">
          <TftGoldCoinIcon className="ra2-gold-coin" />
          <strong aria-hidden="true">{goldShown}</strong>
          <strong className="ra2-sr" data-academy-gold>{player.gold}</strong>
          {goldChange && settings.effects && <span key={goldChange.id} className="ra2-gold-change" data-positive={goldChange.delta > 0} aria-hidden="true"
            style={goldChange.delta > 0 && motion ? { animationDelay: '200ms' } : undefined}>
            {goldChange.delta > 0 ? '+' : ''}{goldChange.delta}
          </span>}
        </div>
        <span className="ra2-pips" aria-hidden="true">{Array.from({ length: pips }, (_, n) => <i key={n} data-on={n < interest} />)}</span>
        <span className="ra2-interest" title={tx('Interest next round: 1 gold per 10 saved, max 5', 'Lãi vòng sau: cứ 10 vàng được 1, tối đa 5')}>
          {tx('+{n} interest', '+{n} lãi', { n: interest })}
        </span>
      </div>
      <div className="ra2-eco-right">{children}</div>
    </div>
  );
}
