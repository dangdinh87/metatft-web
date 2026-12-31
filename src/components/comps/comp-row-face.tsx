/**
 * The face of a tier list row: tier strip, name, trait crests, badges and the lineup. Everything here is independent of
 * the row being open, so it is memoized apart from the row's shell: a tap that opens or closes a row redraws the ring
 * and the chevron, not ten portraits with their items and tooltips (28/12/2026: closing a row held a phone 408 ms).
 * Phones and wider screens have their own lineup and crest line: only the one this screen shows is built.
 */
import React, { useMemo } from 'react';
import { calculateSynergies } from '../../data/gameData';
import { isExodiaComp } from '../../lib/exodia';
import { compHeroAugment, heroAugmentShare } from '../../lib/hero-augment';
import { useLanguage } from '../../lib/i18n/LanguageContext';
import { tx } from '../../lib/i18n/tx';
import { orderTraits } from '../../lib/trait-order';
import { useBelowSm } from '../../lib/ui/use-below-sm';
import { usePhoneCrestFit } from '../../lib/ui/use-phone-crest-fit';
import type { BoardUnit, MetaComp } from '../../types/tft';
import { calculateBoardGoldCost } from '../../utils/tftGold';
import { ChampionImage } from '../common/ChampionImage';
import { ChampPortrait } from '../common/ChampPortrait';
import { EntityLink } from '../common/EntityLink';
import { TftGoldStackIcon } from '../common/TftIcons';
import { TraitBadge } from '../common/TraitBadge';
import { CopyTeamCodeButton } from '../common/copy-team-code-button';
import { PinIcon } from '../common/ui-icons';
import { CuratedBadge, DifficultyBadge, ExodiaBadge, HeroAugmentChip, PlaystyleBadge } from './comp-badges';
import { sortUnitsCarryFirst, splitCoreFlexUnits } from './comp-detail-data';
import { ItemFitChip, TraitFitChip } from './comp-fit-chips';
import type { CompItemFit } from './comp-item-signals';
import { OffbeatStrip, TierMoveIcon, TierStrip } from './comp-list-ui';
import { CompPeekTrigger } from './comp-peek-card';
import type { CompMatch, UnitPlace } from './comp-query';
import type { searchRow } from './comp-search-board';
import { placeLabel, SearchMatchChips } from './comp-search-note';
import type { CompTraitFit } from './comp-trait-filter';
import { compCoreRoles } from './ItemBagOptimizer';
import { OffbeatLikeButton } from './offbeat-likes';
import { TraitHoneycomb } from './trait-honeycomb';
import { TraitMatchMark } from './trait-match-mark';

export interface CompRowFaceProps {
  comp: MetaComp;
  localized: { name: string; whenToPlay: string[]; guide: string[] };
  /** The board the row draws (Emblem Lab: with the picked emblems on their holders) */
  headerUnits: BoardUnit[];
  found?: ReturnType<typeof searchRow>;
  searchMatch?: CompMatch;
  traitFit?: CompTraitFit;
  itemFit?: CompItemFit;
  matchedTraits?: readonly string[];
  wearers?: ReadonlyMap<string, readonly string[]>;
  traitMarks?: ReadonlyMap<string, { icon: string; name: string }>;
  generatedStrip?: React.ReactNode;
  copyPlace: string;
  isPinned?: boolean;
  /** Pinned rows: what moved since the last visit, or which pinned comp this one stands in for */
  pinNote?: string;
  likeCount: number;
  liked: boolean;
  onToggleLike?: (id: string) => void;
}

const CompRowFaceComponent: React.FC<CompRowFaceProps> = ({
  comp,
  localized,
  headerUnits,
  found,
  searchMatch,
  traitFit,
  itemFit,
  matchedTraits,
  wearers,
  traitMarks,
  generatedStrip,
  copyPlace,
  isPinned = false,
  pinNote,
  likeCount,
  liked,
  onToggleLike,
}) => {
  const { locName } = useLanguage();
  const isPhone = useBelowSm();
  const generated = generatedStrip !== undefined;
  const curated = comp.curated === true;
  const offbeat = comp.offbeat !== undefined;
  // Emblem wearers: the portrait ringed amber, the emblem framed amber among its items
  const wearerOf = (champId: string) => wearers?.get(champId);
  // Ringed: an emblem's wearer, or a unit the search asked for
  const lit = (champId: string) => Boolean(wearerOf(champId)) || found?.asked.has(champId) === true;
  // A crest, with the emblem that adds to it on its top-right corner (Emblem Lab): the trait counts read "after the
  // emblem". The corner a pointy-top hex leaves empty, so the icon covers no art; it replaces the match tick there
  const crestOf = (syn: ReturnType<typeof calculateSynergies>[number]) => {
    const mark = traitMarks?.get(syn.trait.apiName);
    if (!mark) return <TraitBadge activeTrait={syn} crest className="shrink-0" />;
    return (
      <span className="relative inline-flex shrink-0">
        <TraitBadge activeTrait={syn} crest className="shrink-0" />
        <img
          src={mark.icon}
          alt={mark.name}
          title={mark.name}
          className="pointer-events-none absolute -right-[3px] -top-[2px] z-10 h-[13px] w-[13px] rounded-[3px] border border-[#111318] object-cover"
        />
      </span>
    );
  };
  const compGoldCost = useMemo(() => calculateBoardGoldCost(headerUnits), [headerUnits]);
  // Hero Augment the lineup is built on (Riot sends no augments: read off the hero unit's damage items)
  const heroAug = useMemo(() => compHeroAugment(comp.units), [comp.units]);
  const heroBadge = (champId: string) =>
    heroAug && heroAug.champId === champId ? { icon: heroAug.augment.icon, name: locName(heroAug.augment) } : undefined;
  const coreRoles = useMemo(() => compCoreRoles(comp), [comp]);
  const synergies = useMemo(() => orderTraits(calculateSynergies(headerUnits), comp.name), [headerUnits, comp.name]);
  // Row crests: the traits that make the comp first (lib/trait-order.ts). A one-champion unique trait (style 4, count 1) is on
  // by default and says nothing about the comp, so it goes last (still listed under "+N"). Traits picked
  // in the Tộc/Hệ filter that this comp plays go before all of them, so their marks never hide in "+N".
  const matchedSet = useMemo(() => new Set(matchedTraits ?? []), [matchedTraits]);
  const phoneCrests = usePhoneCrestFit();
  const activeSynergies = useMemo(() => {
    const active = synergies.filter((s) => s.style > 0);
    const solo = (s: (typeof active)[number]) => (s.style === 4 && s.count <= 1 ? 1 : 0);
    const picked = (s: (typeof active)[number]) => (matchedSet.has(s.trait.apiName) ? 0 : 1);
    return [...active].sort((a, b) => picked(a) - picked(b) || solo(a) - solo(b));
  }, [synergies, matchedSet]);

  const sortedUnits = useMemo(
    () => sortUnitsCarryFirst(headerUnits, coreRoles.primaryCarry?.champId),
    [headerUnits, coreRoles.primaryCarry]
  );
  // The lineup splits into core units ("Tướng chính") and swappable ones ("Có thể thay").
  // The unit wearing a picked emblem is never one to swap out.
  const { coreUnits, flexUnits } = useMemo(() => {
    const split = splitCoreFlexUnits(comp, sortedUnits, coreRoles.primaryCarry?.champId, coreRoles.primaryTank?.champId);
    const worn = wearers ? split.flexUnits.filter((unit) => wearers.has(unit.champId)) : [];
    return worn.length ? { coreUnits: [...split.coreUnits, ...worn], flexUnits: split.flexUnits.filter((unit) => !worn.includes(unit)) } : split;
  }, [comp, sortedUnits, coreRoles.primaryCarry, coreRoles.primaryTank, wearers]);

  const exodia = isExodiaComp(comp);
  const asideGroups = useMemo(() => {
    const groups = new Map<UnitPlace, string[]>();
    for (const { champId, where } of found?.extras ?? []) groups.set(where, [...(groups.get(where) ?? []), champId]);
    return [...groups];
  }, [found]);
  // Ten portraits do not fit the lineup column at full size: the last one was cut
  const portraitSize = asideGroups.length > 0 && headerUnits.length + (found?.extras.length ?? 0) >= 10 ? 'sm8' : 'sm9';

  return (
    <>
      {/* Faded carry splash art on the right, masked from transparent (left) to ~22% (right). Inside the
          header (isolated, art at -z-10) so it is exactly as tall as the header at every width and never
          ends in a visible edge; the header's own dimming covers it. */}
      {coreRoles.carryChamp && (
        <div aria-hidden="true" className={`pointer-events-none absolute inset-y-0 right-0 -z-10 ${curated ? 'w-[58%]' : 'w-[46%]'} overflow-hidden`}>
          <ChampionImage
            championId={coreRoles.carryChamp.apiName}
            kind="hero"
            hideMissing
            alt=""
            loading="lazy"
            decoding="async"
            // 20-38 KB of 13%-opacity backdrop a row: after the champions' faces, not among them
            fetchPriority="low"
            className={`w-full h-full object-cover object-[50%_28%] ${curated ? 'opacity-[0.3]' : 'opacity-[0.13]'}`}
            style={{
              maskImage: 'linear-gradient(to right, transparent 0%, #000 70%)',
              WebkitMaskImage: 'linear-gradient(to right, transparent 0%, #000 70%)',
            }}
          />
        </div>
      )}
      {generated ? generatedStrip : offbeat ? <OffbeatStrip /> : <TierStrip tier={comp.tier} />}
      {/* Name · traits · playstyle (the tier letter lives in the strip on the row's left edge) */}
      <div className="flex items-center gap-2.5 min-w-0">
        <div className="min-w-0 flex-1">
          {/* Hover the name (mouse): when to play + core items, without opening the row */}
          {/* Hero Augment: its icon right after the name (owner 16/12/2026: "to hơn chút và sau tên comp"), outside
              the name's hover peek so the two hovers don't fight; the same icon sits on the hero unit's portrait */}
          <div className="flex items-center gap-1.5 min-w-0">
            {generated ? (
              <h2 className="min-w-0 text-[14px] font-semibold text-[#F3F4F6] leading-snug line-clamp-2 break-words">{localized.name}</h2>
            ) : (
              <CompPeekTrigger comp={comp} name={localized.name} whenToPlay={localized.whenToPlay} units={sortedUnits} className="block min-w-0">
                {/* One line, never wrapped (owner 23/12/2026: "ko được xuống dòng mà"): a name too long for the column ends
                    in "…", the tier arrow stays right after it */}
                <h2 className="flex min-w-0 items-center text-[14px] font-semibold text-[#F3F4F6] leading-snug">
                  {/* The name opens the comp's page (owner 27/12/2026); the rest of the row still opens the drawer. A
                      bài dị has no page: its name opens the row like everything else */}
                  {offbeat ? (
                    <span className="min-w-0 truncate" title={localized.name}>{localized.name}</span>
                  ) : (
                    <EntityLink
                      kind="comp"
                      id={comp.id}
                      className="min-w-0 truncate underline-offset-4 decoration-[#F3F4F6]/40 hover:text-white hover:underline focus-visible:underline outline-none"
                    >
                      {localized.name}
                    </EntityLink>
                  )}
                  {comp.tierMove && (
                    <span className="shrink-0 flex items-center">
                      <TierMoveIcon move={comp.tierMove} />
                    </span>
                  )}
                </h2>
              </CompPeekTrigger>
            )}
            {heroAug && <HeroAugmentChip hero={heroAug} share={heroAugmentShare(comp, heroAug.champId)} />}
          </div>
          {/* One line of trait crests (as many as fit); the rest collapse into "+N" (measured, never clipped).
              Two lines made every row ~40px taller than the big sites' 100px rows. */}
          {/* Big game crests in a honeycomb (6 + 5 shifted half a crest since 16/12; Định 08/12: "xếp giống ảnh tôi gửi");
              the tier texture gives the breakpoint, the tooltip the count, the rest goes into "+N". */}
          {/* sm+: the honeycomb (6 + 5). Phones: one line of as many crests as fit, then "+N" (owner 26/12/2026: "còn chỗ trống tộc hệ thì cứ show ra"; 14/12/2026: one comp filled
              the screen, then "sao mất hết … tộc hệ": the crests stay, on one line) */}
          <TraitHoneycomb
            // Bài dị on phones: two buttons beside the name, so the crests start below them instead of under the heart
            className={!isPhone ? 'mt-1.5' : onToggleLike ? 'mt-3' : 'mt-1'}
            singleLine={isPhone ? phoneCrests : undefined}
            items={activeSynergies.map((syn, i) => (
              <TraitMatchMark
                key={syn.trait.apiName}
                matched={matchedSet.has(syn.trait.apiName)}
                order={i}
                tick={!traitMarks?.has(syn.trait.apiName)}
              >
                {crestOf(syn)}
              </TraitMatchMark>
            ))}
            // "+N": a plain list (icon · name · count) of the traits that did not fit
            renderHidden={(from) => (
              <span className="mt-1.5 grid gap-1">
                {activeSynergies.slice(from).map((syn) => (
                  <span key={syn.trait.apiName} className="flex items-center gap-2 text-[12.5px] text-[#E5E7EB]">
                    {syn.trait.icon && <img src={syn.trait.icon} alt="" className="w-4 h-4 object-contain" />}
                    <span className="flex-1 truncate">{locName(syn.trait)}</span>
                    <span className="font-mono-num text-[#9CA3AF]">{syn.count}</span>
                  </span>
                ))}
              </span>
            )}
          />
          {/* Exodia rows hold one badge more: tighter gaps keep the gold cost on the same line. With "120" the line needs
              220px of the column's 224; at 4px gaps it needed 224.7, wrapped, and the row grew from 149 to 171px (30/12/2026) */}
          <div className={`flex flex-wrap items-center ${exodia ? 'gap-x-[3px]' : 'gap-x-1.5'} gap-y-1 mt-1.5 text-[11px] text-[#8B919C] min-w-0`}>
            {/* Phones have no pin button on a closed row: the pin says why the comp sits on top */}
            {isPhone && isPinned && (
              <span role="img" aria-label={tx('Pinned', 'Đã ghim')} className="text-[#F5A623]">
                <PinIcon className="h-3.5 w-3.5" filled />
              </span>
            )}
            {/* Playstyle + difficulty badges (solid fill, no outline); hover explains each */}
            {curated && <CuratedBadge />}
            <PlaystyleBadge playstyle={comp.playstyle} levelBoards={comp.levelBoards} />
            <ExodiaBadge comp={comp} />
            <DifficultyBadge difficulty={comp.difficulty} />
            <span
              className={`inline-flex items-center ${exodia ? 'gap-0.5' : 'gap-1'} font-mono-num text-[#F5C451]`}
              title={tx('Total board cost: {cost} gold', 'Tổng giá đội hình: {cost} vàng', { cost: compGoldCost })}
            >
              <TftGoldStackIcon className="w-3.5 h-3.5" />
              {compGoldCost}
            </span>
            {traitFit && <TraitFitChip fit={traitFit} />}
            {itemFit && <ItemFitChip fit={itemFit} />}
            {searchMatch && <SearchMatchChips match={searchMatch} row={found} />}
          </div>
          {pinNote && <p className="mt-1 text-[12px] leading-snug text-[#C9CDD4]">{pinNote}</p>}
        </div>
        {/* Phones: "copy game code" beside the name, always there (the other buttons wait for the open row;
            owner 14/12/2026: "sao mất hết copy") */}
        {(isPhone || generated) && (
          <div className={`-mr-1 flex shrink-0 items-center gap-1 self-start ${generated ? 'xl:hidden' : ''}`} onClick={(e) => e.stopPropagation()}>
            {/* Bài dị: the heart, without its count (owner 27/12/2026: "mobile cần show tym, ko show số liệu vì khá ít") */}
            {onToggleLike && <OffbeatLikeButton count={likeCount} liked={liked} onToggle={() => onToggleLike(comp.id)} compact />}
            {/* Open: the gold button in the bar takes over. By CSS, so opening a row does not draw its face again */}
            <span className="inline-flex transition-[opacity,visibility] duration-150 [[data-open=true]_&]:invisible [[data-open=true]_&]:opacity-0">
              <CopyTeamCodeButton units={headerUnits} place={copyPlace} compId={comp.id} variant="icon" primary />
            </span>
          </div>
        )}
      </div>

      {/* Phones: the whole lineup on one line of 30px portraits (stars and items kept, names in the open row and
          the portrait's tooltip), flex units dimmed. Owner 14/12/2026: "tối ưu cho mobile … chỉ hiện đủ 1 comp";
          a row was ~360px tall with two lines of 46px named portraits, now ~165px (4 comps a screen). */}
      {/* Equal columns that shrink with the card (a 360px phone clipped the 9th portrait of a flex row) */}
      {/* Lineup: Core | Flex (sm+; phones use the one-line list above). 12px of padding inside, given back by a negative
          margin (the units stay where they were, the track width is the same): a wearer's amber ring and glow (Emblem
          Lab) on the first or last unit were cut off by the scroll box's edge */}
      {isPhone ? (
        <div className="grid grid-flow-col [grid-auto-columns:minmax(0,1fr)] items-end gap-[2px] min-w-0">
          {(found?.extras ?? []).map(({ champId }) => (
            <ChampPortrait key={`m-x-${champId}`} champId={champId} size="xxs" shape="circle" highlight className="min-w-0 justify-self-stretch" />
          ))}
          {[...coreUnits, ...flexUnits].map((u, i) => (
            <ChampPortrait
              key={`m-${u.champId}-${u.row}-${u.col}`}
              champId={u.champId}
              stars={u.stars}
              items={u.items}
              luxElement={u.luxElement}
              size="xxs"
              shape="circle"
              starsFrom={3}
              heroAugment={heroBadge(u.champId)}
              highlight={lit(u.champId)}
              markedItems={wearerOf(u.champId)}
              className={`min-w-0 justify-self-stretch ${!lit(u.champId) && i >= coreUnits.length ? 'opacity-70' : ''}`}
            />
          ))}
        </div>
      ) : (
        <div className={`flex items-end ${asideGroups.length > 0 ? 'gap-2' : 'gap-3'} -mx-3 px-3 overflow-x-auto overflow-y-hidden scroll-row min-w-0`}>
          {/* Searched units the drawn board lacks come first: a long lineup scrolls, and its end would hide them */}
          {asideGroups.map(([where, ids]) => (
            <div key={where} className="shrink-0">
              <div className="mb-0.5 text-[11px] text-[#E9C86F] whitespace-nowrap">{placeLabel(where)}</div>
              <div className="flex items-end gap-1 xl:gap-[3px]">
                {ids.map((id) => (
                  <ChampPortrait key={id} champId={id} size={portraitSize} shape="circle" showName highlight className="shrink-0" />
                ))}
              </div>
            </div>
          ))}
          {/* Labeled groups: "Core" / "Flex" (label only: the owner bans hairlines) */}
          <div className="shrink-0">
            <div className="mb-0.5 text-[11px] text-[#9CA3AF]">
              {tx('Core', 'Tướng chính')}
            </div>
          <div className="flex items-end gap-1 xl:gap-[3px] shrink-0">
            {coreUnits.map((u) => (
              <ChampPortrait
                key={`${u.champId}-${u.row}-${u.col}`}
                champId={u.champId}
                stars={u.stars}
                items={u.items}
                luxElement={u.luxElement}
                size={portraitSize}
                shape="circle"
                starsFrom={3}
                showName
                heroAugment={heroBadge(u.champId)}
                highlight={lit(u.champId)}
                markedItems={wearerOf(u.champId)}
                className="shrink-0"
              />
            ))}
          </div>
          </div>
          {flexUnits.length > 0 && (
            <div className="shrink-0">
            <div className="mb-0.5 text-[11px] text-[#9CA3AF]">
              {tx('Swappable', 'Có thể thay')}
            </div>
            <div className="flex items-end gap-1 xl:gap-[3px] shrink-0">
              {flexUnits.map((u) => (
                <ChampPortrait
                  key={`${u.champId}-${u.row}-${u.col}`}
                  champId={u.champId}
                  stars={u.stars}
                  items={u.items}
                  luxElement={u.luxElement}
                  size={portraitSize}
                  shape="circle"
                  starsFrom={3}
                  showName
                  highlight={lit(u.champId)}
                  markedItems={wearerOf(u.champId)}
                  className={`shrink-0 ${lit(u.champId) ? '' : 'opacity-80'}`}
                />
              ))}
            </div>
            </div>
          )}
        </div>
      )}
    </>
  );
};

export const CompRowFace = React.memo(CompRowFaceComponent);
