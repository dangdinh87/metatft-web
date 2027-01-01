/**
 * The comp page, top to bottom in the order a player asks: is it good (name, tier, four numbers), what does it look like
 * at each level, how to play it, who holds what, which augments, which units and stars, what to switch to. Everything is
 * open and the contents bar jumps between sections (01/01/2027; before, four tabs hid all but the items).
 */
import { AnimatePresence } from 'framer-motion';
import React, { useCallback, useMemo, useState } from 'react';
import { calculateSynergies, mirrorBoardUnits } from '../../data/gameData';
import { sameUnits } from '../../lib/clustering/real-board';
import { compAugmentGroups } from '../../lib/comp-augment-groups';
import { isGeneratedGuideLine } from '../../lib/comp-guide-facts';
import { pivotComps } from '../../lib/comps/pivot-comps';
import { compHeroAugment, heroAugmentShare } from '../../lib/hero-augment';
import { useLanguage } from '../../lib/i18n/LanguageContext';
import { tx } from '../../lib/i18n/tx';
import { keepLoneUnitsApart } from '../../lib/lone-unit-positioning';
import { hasObservedSample } from '../../lib/observed-stats';
import { track } from '../../lib/track';
import { orderTraits } from '../../lib/trait-order';
import { copyText } from '../../lib/ui/copy-text';
import { useIsPhone } from '../../lib/ui/use-is-phone';
import { regionToUrlParam, type BoardUnit, type MetaComp } from '../../types/tft';
import { buildOgImageUrl } from '../../utils/apiClient';
import { encodeBoardState } from '../../utils/boardCodec';
import { ChampionImage } from '../common/ChampionImage';
import { CopyTeamCodeButton } from '../common/copy-team-code-button';
import { ShareCardDialog } from '../common/share-card-dialog';
import { HintTooltip } from '../common/TftTooltip';
import { ChevronIcon } from '../common/ui-icons';
import { CompAugmentGroups } from '../comps/comp-augment-groups';
import { DifficultyBadge, ExodiaBadge, HeroAugmentChip, PlaystyleBadge } from '../comps/comp-badges';
import { defaultBoardUnits } from '../comps/comp-default-board';
import { buildCompItemDeltas } from '../comps/comp-detail-data';
import { buildCompItemHolders } from '../comps/comp-item-holders';
import { CompItemsPanel } from '../comps/comp-items-panel';
import { compNamedUnits } from '../comps/comp-lineup';
import { TIER_ORDER } from '../comps/comp-list-order';
import { PatchTrendChip } from '../comps/comp-signals-ui';
import { EmblemPoolContext } from '../comps/emblem-pool';
import { compCoreRoles } from '../comps/ItemBagOptimizer';
import { useStageBoards } from '../comps/use-stage-boards';
import { MetallicTierBadge } from '../primitives/MetallicTierBadge';
import { LoadFailedNotice } from '../primitives/TacticalStateView';
import { TftSelect, type TftSelectOption } from '../primitives/TftSelect';
import { getCompLocalizedBundle } from './comp-localized-text';
import { CompPlaySection } from './comp-play-section';
import { CompSectionNav, PageSection } from './comp-section-nav';
import { CompPivotSection } from './comp-pivot-section';
import { CompStageSection } from './comp-stage-section';
import { CompUnitsSection, hasUnitsSection } from './comp-units-section';
import { placeColor } from './detail-ui';
import type { DetailPageCommonProps } from './detailTypes';

const BTN =
  'h-8 px-3 rounded-[8px] bg-[#1F222B] hover:bg-[#262A34] text-xs font-semibold text-[#E5E7EB] whitespace-nowrap shrink-0 inline-flex items-center justify-center gap-1.5 cursor-pointer';

/** Comps in the switcher: the best of the list, the open one always among them */
const SWITCHER_COMPS = 12;

const HeroStat: React.FC<{ label: string; children: React.ReactNode }> = ({ label, children }) => (
  <div className="min-w-0">
    <dt className="whitespace-nowrap text-[12px] leading-none text-[#9CA3AF]">{label}</dt>
    <dd className="mt-2 whitespace-nowrap font-mono-num text-[18px] font-semibold leading-none text-[#F3F4F6] sm:text-[22px]">{children}</dd>
  </div>
);

export const CompDetailBody: React.FC<
  DetailPageCommonProps & {
    comp: MetaComp;
    comps: MetaComp[];
    emblemPool: MetaComp[] | null;
    /** Set when the live numbers failed to load: what is on screen stays, with a retry line */
    retryLive?: () => void;
  }
> = ({ comp, comps, emblemPool, retryLive, region, onNavigateDetail, onBack, onOpenInBuilder }) => {
  const { lang } = useLanguage();
  const isPhone = useIsPhone();
  const [mirrored, setMirrored] = useState(false);
  const [linkCopied, setLinkCopied] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const observed = hasObservedSample(comp);

  const text = useMemo(() => getCompLocalizedBundle(comp, lang), [comp, lang]);
  const notes = useMemo(() => text.guide.filter((line) => !isGeneratedGuideLine(line)), [text]);
  const roles = useMemo(() => compCoreRoles(comp), [comp]);
  const carryId = roles.primaryCarry?.champId;
  const heroAug = useMemo(() => compHeroAugment(comp.units), [comp]);

  const ownUnits = useMemo(() => defaultBoardUnits(comp), [comp]);
  const ownBoard = useCallback((units: readonly BoardUnit[]) => sameUnits(units, ownUnits.map((u) => u.champId)), [ownUnits]);
  const stages = useStageBoards(comp, lang);
  const picked = stages.active?.units ?? ownUnits;
  // Mirroring and the suggested boards change which hexes touch: keep Amumu (Emo) clear of allies
  const board = useMemo(() => keepLoneUnitsApart(mirrored ? mirrorBoardUnits(picked) : picked), [picked, mirrored]);
  const traits = useMemo(() => orderTraits(calculateSynergies(board), comp.name).filter((s) => s.style > 0), [board, comp.name]);

  // Item holders and builds: one source with the comp drawer's "Trang bị" tab (comp-item-holders.ts)
  const itemHolders = useMemo(() => buildCompItemHolders(comp), [comp]);
  const itemDeltaRows = useMemo(() => buildCompItemDeltas(comp), [comp]);
  const hasAugments = useMemo(() => compAugmentGroups(comp, { kinds: 4 }).length > 0, [comp]);
  const pivots = useMemo(() => pivotComps(comp, comps, defaultBoardUnits), [comp, comps]);

  const switcher = useMemo<TftSelectOption<string>[]>(() => {
    const top = comps
      .filter((c) => c.id === comp.id || (hasObservedSample(c) && !c.lowSample))
      .sort((a, b) => TIER_ORDER[a.tier] - TIER_ORDER[b.tier] || a.avgPlace - b.avgPlace);
    const shown = top.slice(0, SWITCHER_COMPS);
    return (shown.some((c) => c.id === comp.id) ? shown : [...shown, comp]).map((c) => {
      const name = getCompLocalizedBundle(c, lang).name;
      // The same tier tile as the tier list rows and the page header (owner 16/12/2026: "style loạn xạ, đồng bộ website")
      return { value: c.id, label: name, textLabel: name, icon: <MetallicTierBadge tier={c.tier} size="sm" /> };
    });
  }, [comps, comp, lang]);

  const ogCardUrl = useMemo(
    () => buildOgImageUrl({ compId: comp.id, build: encodeBoardState(ownUnits), title: text.name, tier: comp.tier, region, lang }),
    [comp, ownUnits, text.name, region, lang]
  );
  const shareUrl = useCallback(() => {
    const url = new URL(window.location.href);
    // The path already names the comp: a ?comp= copy only made the link twice as long
    url.searchParams.delete('comp');
    // The shared link always names its server, VN2 included: opened abroad, the visitor's IP default
    // (JP1, NA1…) must not swap in another server's numbers (audit 10/12/2026 P2-31)
    url.searchParams.set('region', regionToUrlParam(region) ?? region);
    return url.toString();
  }, [region]);
  const copyShareUrl = useCallback(async () => {
    if (!(await copyText(shareUrl()))) return;
    track('comp_share', { place: 'comp_page', item: comp.id });
    setLinkCopied(true);
    window.setTimeout(() => setLinkCopied(false), 2000);
  }, [comp.id, shareUrl]);
  const closeShare = useCallback(() => setShareOpen(false), []);

  const pct = (n: number) => `${n.toFixed(1)}%`;
  // Seeded comps with no ranked boards behind them carry placeholder numbers: a dash
  const stat = (value: React.ReactNode) => (observed ? value : <span className="text-[#848B98]">—</span>);

  const sections = [
    { id: 'cach-choi', label: tx('How to play', 'Cách chơi'), content: <CompPlaySection comp={comp} whenToPlay={text.whenToPlay} notes={notes} /> },
    ...(itemHolders.length > 0 || observed
      ? [
          {
            id: 'trang-bi',
            label: tx('Items', 'Trang bị'),
            content: (
              <EmblemPoolContext.Provider value={emblemPool}>
                <CompItemsPanel comp={comp} holders={itemHolders} itemDeltaRows={itemDeltaRows} statsUnavailable={Boolean(retryLive)} />
              </EmblemPoolContext.Provider>
            ),
          },
        ]
      : []),
    ...(hasAugments ? [{ id: 'loi', label: tx('Augments to take', 'Lõi nên lấy'), content: <CompAugmentGroups comp={comp} kinds={4} titled={false} /> }] : []),
    ...(hasUnitsSection(comp) ? [{ id: 'tuong', label: tx('Units & stars', 'Tướng & sao'), content: <CompUnitsSection comp={comp} /> }] : []),
    ...(pivots.length > 0
      ? [
          {
            id: 'doi-de-doi-sang',
            label: tx('Comps to switch to', 'Đội dễ đổi sang'),
            content: <CompPivotSection pivots={pivots} nameOf={(c) => getCompLocalizedBundle(c, lang).name} />,
          },
        ]
      : []),
  ];

  return (
    <div data-copy-lineup className="space-y-3">
      {/* Top row: back, comp switcher, actions */}
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <button type="button" onClick={onBack} className={BTN}>
            <ChevronIcon direction="right" className="h-3.5 w-3.5 rotate-180" />
            <span className="max-sm:sr-only">{tx('Back', 'Quay lại')}</span>
          </button>
          <TftSelect
            size="sm"
            value={comp.id}
            options={switcher}
            onChange={(id) => {
              if (id !== comp.id) onNavigateDetail({ kind: 'comp', id });
            }}
            prefix={tx('Comp:', 'Đội hình:')}
            ariaLabel={tx('Switch comp', 'Chuyển đội hình')}
            className="max-w-[280px] sm:max-w-[360px]"
          />
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <HintTooltip
            title={tx('Copy game code', 'Chép mã game')}
            text={tx(
              'In TFT, open Team Planner and paste the code to load this comp.',
              'Mở game, vào Chuẩn Bị Đội Hình rồi bấm Dán Đội.'
            )}
          >
            <CopyTeamCodeButton units={ownUnits} place="comp_page" compId={comp.id} primary className="h-8 px-3.5 text-xs" iconClassName="h-3.5 w-3.5" />
          </HintTooltip>
          <button type="button" onClick={() => setShareOpen(true)} className={BTN}>
            {tx('Share', 'Chia sẻ')}
          </button>
          {/* No "Luyện roll đội hình này" (owner 17/12/2026: "bỏ action này") */}
          <button type="button" onClick={() => onOpenInBuilder(board, text.name)} className={BTN}>
            {tx('Open builder', 'Mở Xếp bài')}
          </button>
        </div>
      </div>

      {/* Live numbers failed: the guide, board and items below need none of them and stay */}
      {retryLive && (
        <LoadFailedNotice
          onRetry={retryLive}
          text={
            observed
              ? tx('New stats did not load.', 'Chưa tải được số liệu mới.')
              : tx(
                  'Stats did not load: this is the guide without ranked numbers.',
                  'Chưa tải được số liệu: đang hiện hướng dẫn, chưa có số liệu xếp hạng.'
                )
          }
        />
      )}

      {/* Name, tier, badges, the four numbers; then the boards by level */}
      <section className="relative overflow-hidden rounded-[10px] bg-[#181B22] p-4 sm:p-5">
        {roles.carryChamp && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute right-0 top-0 h-44 w-full select-none sm:w-3/5"
            style={{
              maskImage: 'radial-gradient(ellipse at top right, #000 0%, transparent 72%)',
              WebkitMaskImage: 'radial-gradient(ellipse at top right, #000 0%, transparent 72%)',
            }}
          >
            <ChampionImage
              championId={roles.carryChamp.apiName}
              kind="hero"
              hideMissing
              alt=""
              className="h-full w-full object-cover object-[50%_28%] opacity-20"
            />
          </div>
        )}

        <div className="relative z-10 space-y-5">
          <div className="flex flex-col gap-x-8 gap-y-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex min-w-0 items-center gap-3">
              <MetallicTierBadge tier={comp.tier} size="xl" />
              <div className="min-w-0">
                {/* Hero Augment comps: the same icon and explanation as the tier list row, after the name */}
                <div className="flex items-center gap-2">
                  <h1 className="font-tft-display text-2xl leading-tight text-[#F3F4F6] sm:text-[28px]">{text.name}</h1>
                  {heroAug && <HeroAugmentChip hero={heroAug} share={heroAugmentShare(comp, heroAug.champId)} />}
                </div>
                <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                  <PlaystyleBadge playstyle={comp.playstyle} levelBoards={comp.levelBoards} />
                  <ExodiaBadge comp={comp} />
                  <DifficultyBadge difficulty={comp.difficulty} />
                </div>
              </div>
            </div>

            <dl className="flex justify-between gap-x-3 sm:justify-start sm:gap-x-9 lg:shrink-0">
              <HeroStat label={tx('Avg place', 'Hạng TB')}>
                {stat(
                  <span className="inline-flex items-baseline gap-1.5">
                    <span style={{ color: placeColor(comp.avgPlace) }}>{comp.avgPlace.toFixed(2)}</span>
                    {comp.patchTrend && (
                      <span className="hidden sm:inline">
                        <PatchTrendChip trend={comp.patchTrend} />
                      </span>
                    )}
                  </span>
                )}
              </HeroStat>
              <HeroStat label="Top 4">{stat(pct(comp.top4Rate))}</HeroStat>
              <HeroStat label={tx('Win', 'Top 1')}>{stat(pct(comp.winRate))}</HeroStat>
              <HeroStat label={tx('Pick rate', 'Tỉ lệ chọn')}>{stat(pct(comp.pickRate))}</HeroStat>
            </dl>
          </div>

          <CompStageSection
            comp={comp}
            carryId={carryId}
            stages={stages}
            board={board}
            traits={traits}
            ownBoard={ownBoard}
            mirrored={mirrored}
            onMirror={() => setMirrored((v) => !v)}
            onNavigateDetail={onNavigateDetail}
          />
        </div>
      </section>

      <CompSectionNav
        sections={sections}
        action={
          <CopyTeamCodeButton
            units={ownUnits}
            place="comp_page_bar"
            compId={comp.id}
            primary
            variant={isPhone ? 'icon' : 'label'}
            className={isPhone ? 'h-8 w-8 rounded-[8px]' : 'h-8 px-3.5 text-xs'}
            iconClassName={isPhone ? 'h-4 w-4' : 'h-3.5 w-3.5'}
          />
        }
      />
      {sections.map((s) => (
        <PageSection key={s.id} id={s.id} title={s.label}>
          {s.content}
        </PageSection>
      ))}

      <AnimatePresence>
        {shareOpen && (
          <ShareCardDialog
            title={text.name}
            units={ownUnits}
            carryId={compNamedUnits(comp)[0]}
            imageUrl={ogCardUrl}
            fileName={`metatft-${comp.id}.png`}
            linkUrl={shareUrl()}
            linkCopied={linkCopied}
            onCopyLink={() => void copyShareUrl()}
            onClose={closeShare}
            place="comp_page"
          />
        )}
      </AnimatePresence>
    </div>
  );
};
