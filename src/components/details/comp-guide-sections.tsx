/**
 * Comp page sections built from the comp's ranked boards (stars, final levels, units added at 9/10) and
 * from its own augment links. Nothing here is a template: a section with no data renders nothing.
 */
import React, { useMemo } from 'react';
import { augmentById, champById, tftData } from '../../data/gameData';
import { withoutRepeatedVersions } from '../../lib/augment-comps';
import { useLanguage } from '../../lib/i18n/LanguageContext';
import { tx } from '../../lib/i18n/tx';
import {
  augmentOwnerId,
  augmentsForComp,
  endLevelAdvice,
  starBreakpoints,
  unitPresenceMap,
  type CompAugmentReason,
} from '../../lib/comp-guide-facts';
import { compHeroAugment } from '../../lib/hero-augment';
import { useDisabledAugments } from '../../lib/use-disabled-augments';
import type { Champion, MetaComp, UnitPresence } from '../../types/tft';
import { PlaceDelta } from '../primitives/PlaceDelta';
import { ChampPortrait } from '../common/ChampPortrait';
import { EntityLink } from '../common/EntityLink';
import { AugmentTooltipTrigger, HintTooltip } from '../common/TftTooltip';
import { DisabledAugmentPill } from '../common/disabled-augment-note';
import { deltaColor, placeColor, SectionHead } from './detail-ui';

const CARD = 'rounded-[10px] bg-[#181B22] p-4';
const WELL = 'rounded-[8px] bg-[#111318]';
const LABEL = 'text-[12px] text-[#8B919C]';
const STAR = '★';

const fmtPlace = (n: number) => n.toFixed(2);
const fmtPct = (n: number) => (n < 1 ? '<1%' : `${Math.round(n)}%`);

/* ------------------------------------------------------------------ stars */

/**
 * Every regular unit with how often it ends at 1★/2★/3★ and the comp's avg place at each. The most
 * common star level is bold; a star level on under 5% of boards is greyed (too few games to read).
 */
export const CompStarTable: React.FC<{ comp: MetaComp; flat?: boolean }> = ({ comp, flat = false }) => {
  const { lang, locName } = useLanguage();
  const rows = useMemo(() => {
    const rates = comp.starRates ?? {};
    const presence = [...(comp.coreUnits ?? []), ...(comp.flexUnits ?? [])];
    const ids = presence.length > 0 ? presence.map((p) => p.champId) : comp.units.map((u) => u.champId);
    const byId = new Map(presence.map((p) => [p.champId, p]));
    return ids
      .filter((id) => rates[id]?.length && champById.has(id))
      .map((id) => ({ champ: champById.get(id) as Champion, presence: byId.get(id), stars: rates[id] }));
  }, [comp]);
  // Units on 10-30% of the boards: what players swap in, with the avg place when they do
  const options = useMemo(
    () =>
      (comp.optionUnits ?? [])
        .filter((o) => champById.has(o.champId) && o.avgPlace !== undefined)
        .sort((a, b) => (a.avgPlace ?? 9) - (b.avgPlace ?? 9)),
    [comp.optionUnits]
  );

  if (rows.length === 0 && options.length === 0) return null;
  const boards = comp.analysedBoards ?? 0;
  // Phones: 46px number columns leave the name ~80px at 360px wide ("Seraphine" fits, not "Gra…")
  const COLS = 'grid grid-cols-[minmax(0,1fr)_repeat(3,46px)] sm:grid-cols-[minmax(0,1fr)_repeat(3,84px)] items-center gap-x-1.5 sm:gap-x-2';

  return (
    <section className={flat ? '' : CARD}>
      <SectionHead
        lang={lang}
        title={tx('Units and star levels', 'Tướng và số sao')}
        sub={tx(
          'How often each unit is on the board and at each star level, and the comp\'s avg place when it is; ▲ = the comp places better with the unit (ranked games)',
          '% số trận có tướng, thường lên mấy sao, và hạng TB của đội khi đó · ▲ có tướng thì đội về hạng cao hơn (trận rank)'
        )}
      />
      <div className="mt-3">
        <div className={`${COLS} px-2 pb-1.5 ${LABEL}`}>
          <span className="truncate">
            {tx('Unit', 'Tướng')}
            <span className="max-sm:hidden">{tx(' · on boards', ' · có mặt')}</span>
          </span>
          {[1, 2, 3].map((s) => (
            <span key={s} className="text-right text-[#F5C451]">
              {STAR.repeat(s)}
            </span>
          ))}
        </div>
        <ul className="space-y-1">
          {rows.map(({ champ, presence, stars }) => {
            const by = new Map(stars.map((s) => [s.stars, s]));
            const mostCommon = [...stars].sort((a, b) => b.rate - a.rate)[0]?.stars;
            return (
              <li key={champ.apiName} className={`${WELL} ${COLS} px-2 py-1.5`}>
                <div className="flex min-w-0 items-center gap-1.5 sm:gap-2">
                  <ChampPortrait champId={champ.apiName} size="xs" />
                  <div className="min-w-0">
                    <EntityLink
                      kind="unit"
                      id={champ.apiName}
                      className="block cursor-pointer truncate text-[13px] font-semibold text-[#F3F4F6] hover:text-white"
                    >
                      {locName(champ)}
                    </EntityLink>
                    {presence && <PresenceLine p={presence} />}
                  </div>
                </div>
                {([1, 2, 3] as const).map((s) => {
                  const st = by.get(s);
                  if (!st || st.rate < 1) {
                    return (
                      <span key={s} className="text-right font-mono-num text-[12px] text-[#848B98]">
                        —
                      </span>
                    );
                  }
                  // under 5% of boards, or under 8 boards: too few games to read
                  const thin = st.rate < 5 || (boards > 0 && (st.rate / 100) * boards < 8);
                  return (
                    <span key={s} className="flex flex-col items-end leading-tight">
                      <span
                        className={`font-mono-num text-[13px] ${s === mostCommon ? 'font-semibold' : ''}`}
                        style={{ color: thin ? '#848B98' : placeColor(st.avgPlace) }}
                      >
                        {fmtPlace(st.avgPlace)}
                      </span>
                      <span className={`font-mono-num text-[12px] ${thin ? 'text-[#848B98]' : 'text-[#8B919C]'}`}>
                        {fmtPct(st.rate)}
                      </span>
                    </span>
                  );
                })}
              </li>
            );
          })}
        </ul>
      </div>
      {options.length > 0 && (
        <div className="mt-4">
          <div className={LABEL}>
            {tx('Other options (on 10–30% of boards)', 'Lựa chọn khác (có trong 10–30% số trận)')}
          </div>
          <ul className="mt-1.5 grid grid-cols-1 gap-1 sm:grid-cols-2">
            {options.map((o) => {
              const champ = champById.get(o.champId) as Champion;
              return (
                <li key={o.champId} className={`${WELL} flex items-center gap-2 px-2 py-1.5`}>
                  <ChampPortrait champId={o.champId} size="xs" />
                  <div className="min-w-0">
                    <EntityLink
                      kind="unit"
                      id={o.champId}
                      className="block cursor-pointer truncate text-[13px] font-semibold text-[#F3F4F6] hover:text-white"
                    >
                      {locName(champ)}
                    </EntityLink>
                    <PresenceLine p={o} />
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </section>
  );
};

/** "77% · TB 3.56 ▲0.24": on-board share, then the comp's avg place with the unit and its gap to the comp */
const PresenceLine: React.FC<{ p: UnitPresence }> = ({ p }) => (
  <span className="flex flex-wrap items-baseline gap-x-1.5 font-mono-num text-[12px] text-[#8B919C]">
    <span>{fmtPct(p.share)}</span>
    {/* A core unit is on nearly every board: its gap is ~0 by definition, so under 0.05 nothing is shown */}
    {p.avgPlace !== undefined && p.placeDelta !== undefined && Math.abs(p.placeDelta) >= 0.05 && (
      <span className="inline-flex items-baseline gap-1 whitespace-nowrap" title={tx('Avg place with this unit · vs the comp average', 'Hạng TB khi có tướng · so với hạng TB của đội')}>
        <span style={{ color: placeColor(p.avgPlace) }}>{fmtPlace(p.avgPlace)}</span>
        <span style={{ color: deltaColor(p.placeDelta) }}>
          <PlaceDelta delta={p.placeDelta} />
        </span>
      </span>
    )}
  </span>
);

/* -------------------------------------------------------------- augments */

const traitIdOf = (id: string) => {
  const low = id.toLowerCase();
  return tftData.traits.find((t) => t.apiName.toLowerCase() === low)?.apiName;
};
const unitIdOf = (id: string) => (champById.has(id) ? id : undefined);
export const augmentOwner = (augmentId: string) => augmentOwnerId(augmentId, traitIdOf, unitIdOf);

const AUG_LEVEL_TEXT: Record<number, string> = { 3: 'text-[#D7B8F5]', 2: 'text-[#F5C451]', 1: 'text-[#CBD5E1]' };

/**
 * The comp's augments: the guide's picks, then the augments of its active traits and its Hero Augment, each
 * with the stages it is offered at. Riot's match data carries no augments, so there are no numbers here.
 */
export const CompAugmentList: React.FC<{
  comp: MetaComp;
  activeTraitIds: ReadonlySet<string>;
  /** In a half-width column: one augment per row */
  singleColumn?: boolean;
  /** Inside a tab: no card, no description line (the tooltip has it), up to three per row */
  flat?: boolean;
  className?: string;
}> = ({ comp, activeTraitIds, singleColumn = false, flat = false, className = '' }) => {
  const { lang, t, locName, locDesc } = useLanguage();
  const { ids: disabledIds } = useDisabledAugments();
  const list = useMemo(() => {
    const hero = compHeroAugment(comp.units);
    return augmentsForComp(
      withoutRepeatedVersions(comp.bestAugments),
      tftData.augments.map((a) => a.apiName),
      activeTraitIds,
      new Set(hero ? [hero.champId] : []),
      augmentOwner
    )
      .map((x) => ({ ...x, aug: augmentById.get(x.id)! }))
      .filter((x) => x.aug)
      .sort((a, b) => Number(disabledIds.has(a.id)) - Number(disabledIds.has(b.id)));
  }, [comp, activeTraitIds, disabledIds]);

  if (list.length === 0) return null;

  const reasonLabel = (reason: CompAugmentReason, ownerId?: string): string => {
    if (reason === 'pick') return tx('Guide pick', 'Theo hướng dẫn');
    const owner =
      reason === 'trait' ? tftData.traits.find((tr) => tr.apiName === ownerId) : ownerId ? champById.get(ownerId) : undefined;
    const name = owner ? locName(owner) : '';
    return reason === 'trait' ? tx('{name} augment', 'Lõi tộc {name}', { name }) : tx('{name} hero augment', 'Lõi tướng {name}', { name });
  };

  return (
    <section className={`${flat ? '' : CARD} ${className}`}>
      <SectionHead
        lang={lang}
        title={t('comps.drawer.augments')}
        sub={tx(
          "The guide's picks, plus the augments of this comp's traits",
          'Lõi theo hướng dẫn, cùng lõi của tộc/hệ trong đội hình'
        )}
      />
      <ul className={`mt-3 grid gap-1.5 md:grid-cols-2 ${flat ? 'lg:grid-cols-3' : singleColumn ? 'lg:grid-cols-1' : ''}`}>
        {list.map(({ id, aug, reason, ownerId }) => {
          const off = disabledIds.has(id);
          return (
            <li key={id}>
              <AugmentTooltipTrigger augmentId={id} className="block h-full">
                <EntityLink kind="augment" id={id} className={`${WELL} flex h-full cursor-pointer items-start gap-2.5 p-2.5 hover:bg-[#151820]`}>
                  <img
                    data-tooltip-hotspot
                    src={aug.icon}
                    alt={locName(aug)}
                    className={`h-9 w-9 shrink-0 rounded-[6px] bg-[#181B22] object-cover ${off ? 'opacity-40' : ''}`}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                      <span className="truncate text-[13px] font-semibold text-[#F3F4F6]">{locName(aug)}</span>
                      <span className={`text-[12px] font-semibold ${AUG_LEVEL_TEXT[aug.tierLevel] ?? AUG_LEVEL_TEXT[1]}`}>
                        {t(`aug.level.${aug.tierLevel}` as const)}
                      </span>
                      {off && <DisabledAugmentPill />}
                    </div>
                    <div className="mt-0.5 text-[12px] text-[#8B919C]">
                      {reasonLabel(reason, ownerId)}
                      {aug.stages?.length ? (
                        <>
                          {' · '}
                          <span className="font-mono-num text-[#D1D5DB]">{aug.stages.join(' / ')}</span>
                        </>
                      ) : null}
                    </div>
                    {!flat && <p className="mt-1 line-clamp-2 text-[12px] leading-snug text-[#9CA3AF]">{locDesc(aug)}</p>}
                  </div>
                </EntityLink>
              </AugmentTooltipTrigger>
            </li>
          );
        })}
      </ul>
    </section>
  );
};

/* -------------------------------------------------------------- game plan */

const Bullet: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <li className="flex items-start gap-2 text-[13px] leading-relaxed text-[#D1D5DB]">
    <span aria-hidden="true" className="mt-[9px] h-1 w-1 shrink-0 rounded-full bg-[#848B98]" />
    <span>{children}</span>
  </li>
);

const Num: React.FC<{ v: number; place?: boolean }> = ({ v, place }) => (
  <span className="font-mono-num font-semibold" style={place ? { color: placeColor(v) } : undefined}>
    {place ? fmtPlace(v) : fmtPct(v)}
  </span>
);

/**
 * How to play the comp: the facts its ranked boards show (star breakpoints, the level to stop at, units
 * added past the lineup), then the guide's own conditions and notes.
 */
export const CompGamePlan: React.FC<{
  comp: MetaComp;
  whenToPlay: string[];
  notes: string[];
  capUnits: Array<{ champ: Champion; level?: number }>;
  /** Inside a tab: no card */
  flat?: boolean;
  className?: string;
}> = ({ comp, whenToPlay, notes, capUnits, flat = false, className = '' }) => {
  const { lang, t, locName } = useLanguage();
  const breakpoints = useMemo(
    () =>
      starBreakpoints(comp.starRates, comp.analysedBoards ?? 0, 3, {
        presence: unitPresenceMap(comp),
        onBoard: new Set(comp.units.map((u) => u.champId)),
      }),
    [comp]
  );
  const levels = useMemo(() => endLevelAdvice(comp.levelBoards), [comp.levelBoards]);
  const capsByLevel = useMemo(() => {
    const m = new Map<number, Champion[]>();
    for (const c of capUnits) if (c.level) m.set(c.level, [...(m.get(c.level) ?? []), c.champ]);
    return [...m.entries()].sort((a, b) => a[0] - b[0]);
  }, [capUnits]);
  const name = (id: string) => locName(champById.get(id));
  const lv = tx('Lv', 'Cấp');

  const facts: React.ReactNode[] = [];
  for (const b of breakpoints) {
    facts.push(
      <>
        <b className="whitespace-nowrap font-semibold text-[#F3F4F6]">
          {name(b.champId)} {STAR.repeat(b.stars)}
        </b>
        {': '}
        {tx('avg place', 'hạng TB')} <Num v={b.avgPlace} place /> ({tx('{pct} of games', '{pct} số trận', { pct: fmtPct(b.gameShare ?? b.rate) })})
        {', '}
        {tx('only', 'còn')} <Num v={b.belowAvgPlace} place /> <span className="whitespace-nowrap">{tx('at', 'khi')} {STAR.repeat(b.stars - 1)}.</span>
      </>
    );
  }
  if (levels) {
    // Where most games end, never "games that reach level 10 place 1.7": reaching a level is the result of
    // being healthy, not advice (15/12/2026)
    const { common } = levels;
    facts.push(
      <>
        {tx('Most games end at', 'Đa số trận kết thúc ở')} {lv} <span className="font-mono-num">{common.level}</span> (
        <Num v={common.share} />
        ).
      </>
    );
  }
  for (const [level, champs] of capsByLevel) {
    facts.push(
      <>
        {lv} <span className="font-mono-num">{level}</span>: {tx('add', 'thêm')}{' '}
        <b className="font-semibold text-[#F3F4F6]">{champs.map((c) => locName(c)).join(', ')}</b>.
      </>
    );
  }

  if (facts.length === 0 && whenToPlay.length === 0 && notes.length === 0) return null;

  return (
    <section className={`${flat ? '' : CARD} ${className}`}>
      <SectionHead lang={lang} title={tx('Game plan', 'Hướng dẫn chơi')} />
      <div className="mt-3 space-y-4">
        {facts.length > 0 && (
          <div>
            <div className={LABEL}>
              <HintTooltip
                title={tx('From ranked games', 'Từ trận rank')}
                text={tx(
                  'Read from this comp\'s ranked boards: a higher star level or level also means the game went well, so treat these as targets, not guarantees.',
                  'Lấy từ các trận rank của đội hình. Trận nào lên được sao cao, cấp cao thì vốn đang thuận, nên coi đây là mục tiêu, không phải bảo đảm.'
                )}
              >
                <span className="cursor-help underline decoration-dotted underline-offset-2">
                  {tx('Key points from ranked games', 'Rút ra từ trận rank')}
                </span>
              </HintTooltip>
            </div>
            <ul className="mt-1.5 space-y-1">
              {facts.map((f, i) => (
                <Bullet key={i}>{f}</Bullet>
              ))}
            </ul>
          </div>
        )}
        {whenToPlay.length > 0 && (
          <div>
            <div className={LABEL}>{t('comps.drawer.whenToPlay')}</div>
            <ul className="mt-1.5 space-y-1">
              {whenToPlay.map((w, i) => (
                <Bullet key={i}>{w}</Bullet>
              ))}
            </ul>
          </div>
        )}
        {notes.length > 0 && (
          <div>
            <div className={LABEL}>{tx('Notes', 'Ghi chú')}</div>
            <ul className="mt-1.5 space-y-1">
              {notes.map((n, i) => (
                <Bullet key={i}>{n}</Bullet>
              ))}
            </ul>
          </div>
        )}
      </div>
    </section>
  );
};
