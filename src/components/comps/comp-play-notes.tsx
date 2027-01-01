/**
 * Two things to know before committing to a comp, on the open comp ("Bắt đầu nhanh") and the comp page:
 *  - "Cần mở khóa": how to unlock each locked unit of its board. The padlock on a portrait only said that something
 *    has to be done; the condition sat in a tooltip, which a phone never opens (38 of 43 comps field such a unit).
 *  - "Khi bị tranh bài": the places it loses when another player runs it too. Only a gap past its chance spread
 *    (lobby-signals.ts contestCost): 6 of 43 comps on 26/12/2026, Vệ Sĩ Jax and Illbeats Draven about a place each.
 */
import React, { useMemo } from 'react';
import { champById } from '../../data/gameData';
import { contestCost, type CompContest } from '../../lib/clustering/lobby-signals';
import { useLanguage } from '../../lib/i18n/LanguageContext';
import { tx } from '../../lib/i18n/tx';
import type { Champion, MetaComp } from '../../types/tft';
import { SMEECH_ID, smeechOpener } from '../../lib/smeech/smeech-unlock';
import { ChampPortrait } from '../common/ChampPortrait';
import { EntityLink } from '../common/EntityLink';
import { DrawerSectionTitle } from './comp-list-ui';
import { plannedUnits } from './comp-stage-plan';

/** A contested comp that loses this much (places) is worth leaving early */
const CONTEST_COSTLY = 0.5;

/**
 * The units a player has to unlock, cheapest first (the order they come up in a game): the board's, and those the
 * stage plan says to add ("Cấp 10 thêm Rakan": 24 of 98 comps named one without saying how to get it, 01/01/2027). An
 * offbeat guide is written by hand and says the order itself: Vladimir (5 cost) comes before Thresh (4), who needs his
 * casts.
 */
export function lockedUnitsOf(
  comp: Pick<MetaComp, 'units'> & Partial<Pick<MetaComp, 'offbeat' | 'guide'>>,
  planned: readonly string[] = []
): Champion[] {
  const seen = new Set<string>();
  const steps = comp.offbeat ? (comp.guide ?? []).join('\n') : '';
  const stepOf = (c: Champion) => (steps.includes(c.name) ? steps.indexOf(c.name) : steps.length);
  return [...comp.units.map((u) => u.champId), ...planned]
    .map((id) => champById.get(id))
    .filter((c): c is Champion => Boolean(c?.unlockCondition) && !seen.has(c!.apiName) && Boolean(seen.add(c!.apiName)))
    .sort((a, b) => stepOf(a) - stepOf(b) || a.cost - b.cost || a.apiName.localeCompare(b.apiName));
}

/** How this very comp gets its nine traits, with the way to every other board that does */
const SmeechOpenHint: React.FC<{ comp: Pick<MetaComp, 'units' | 'earlyUnits'> }> = ({ comp }) => {
  const { locName } = useLanguage();
  const opener = useMemo(() => smeechOpener(comp.units, { owned: comp.earlyUnits }), [comp.units, comp.earlyUnits]);
  const names = (ids: string[]) =>
    ids
      .map((id) => champById.get(id))
      .map((c) => (c ? locName(c) : ''))
      .join(', ');
  return (
    <>
      <br />
      {opener && (
        <span className="text-[#F3F4F6]">
          {opener.removed.length
            ? tx('With this comp: sell {out}, buy {in}.', 'Với đội này: bán {out}, mua {in}.', { out: names(opener.removed), in: names(opener.added) })
            : opener.added.length
              ? tx('With this comp: add {in}.', 'Với đội này: thêm {in}.', { in: names(opener.added) })
              : tx('This comp already has enough traits.', 'Đội này có sẵn đủ tộc/hệ.')}{' '}
        </span>
      )}
      <EntityLink kind="unit" id={SMEECH_ID} className="underline underline-offset-2 decoration-[#4B5563] hover:text-white focus-ring-brand">
        {tx('All boards that unlock Smeech', 'Mọi đội mở khóa Smeech')}
      </EntityLink>
    </>
  );
};

export const CompUnlockNeeds: React.FC<{ comp: MetaComp; className?: string }> = ({ comp, className = '' }) => {
  const { lang, locName } = useLanguage();
  const locked = useMemo(() => lockedUnitsOf(comp, plannedUnits(comp, lang)), [comp, lang]);
  if (locked.length === 0) return null;
  return (
    <section className={`space-y-2.5 ${className}`}>
      <DrawerSectionTitle>{tx('Units to unlock', 'Tướng cần mở khóa')}</DrawerSectionTitle>
      <ul className="space-y-2">
        {locked.map((c) => (
          <li key={c.apiName} className="flex items-center gap-2.5">
            <ChampPortrait champId={c.apiName} size="xs" />
            <p className="min-w-0 flex-1 text-[13px] leading-snug text-[#C9CDD4]">
              <span className="font-semibold text-[#F3F4F6]">{locName(c)}</span>
              <br />
              {lang === 'vi' ? c.unlockCondition : c.unlockConditionEn || c.unlockCondition}
              {c.apiName === SMEECH_ID && <SmeechOpenHint comp={comp} />}
            </p>
          </li>
        ))}
      </ul>
    </section>
  );
};

/** What being contested costs, in one line; null when the boards do not show a clear cost */
export function contestAdvice(c: CompContest | undefined): string | null {
  const cost = contestCost(c);
  if (cost === null) return null;
  const n = cost.toFixed(1);
  return cost >= CONTEST_COSTLY
    ? tx(
        'Contested, it loses about {n} places: if you see another player on it early, switch.',
        'Có người chơi cùng bài thì tụt khoảng {n} hạng: thấy từ sớm thì nên đổi bài.',
        { n }
      )
    : tx(
        'Contested, it loses about {n} places: stay on it only if your items and units fit better.',
        'Có người chơi cùng bài thì tụt khoảng {n} hạng: chỉ nên theo khi đồ và tướng của bạn hợp hơn.',
        { n }
      );
}

export const CompContestNote: React.FC<{ comp: Pick<MetaComp, 'contestStats'>; className?: string }> = ({ comp, className = '' }) => {
  const advice = contestAdvice(comp.contestStats);
  if (!advice) return null;
  return (
    <section className={`space-y-1.5 ${className}`}>
      <DrawerSectionTitle>{tx('When contested', 'Khi bị tranh bài')}</DrawerSectionTitle>
      <p className="text-[13px] leading-snug text-[#C9CDD4]">{advice}</p>
    </section>
  );
};
