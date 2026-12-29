/**
 * /tao-tac and /anh-sang: which artifact or radiant to take when a round offers a few of them, and who should hold it.
 * Tier rows of big item art; the picked item opens beside the list (a sheet below 1024px). "Bạn đang có tướng nào?"
 * puts one champion's best items on top. Ranking rule: lib/stats/special-item-tiers.ts.
 */
import React, { useCallback, useDeferredValue, useEffect, useId, useMemo, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { champById, itemById, playableChampions } from '../../../data/gameData';
import { ACTIVE_SET_NUMBER, LIVE_SET_NUMBER } from '../../../data/set-registry';
import { useLanguage } from '../../../lib/i18n/LanguageContext';
import { tx } from '../../../lib/i18n/tx';
import { radiantBaseId } from '../../../lib/radiant-base';
import { rankBySearch, searchRank } from '../../../lib/search/fold-search';
import { loadChampionPicks } from '../../../lib/stats/special-items-client';
import { LOCKED_ARTIFACTS, MIN_GRADED_GAMES, TIER_ORDER, type SpecialItemKind, type SpecialItemStat } from '../../../lib/stats/special-item-tiers';
import { useDebouncedSearch } from '../../../lib/ui/use-debounced-search';
import { useMinLg } from '../../../lib/ui/use-min-lg';
import type { TftItem } from '../../../types/tft';
import { EntityLink } from '../../common/EntityLink';
import { MobileSheet } from '../../common/mobile-sheet';
import { useStickyRail } from '../../players/player-profile/use-sticky-rail';
import { DelayedReveal, LoadingStatus, Skeleton } from '../../primitives/loading-states';
import { MetallicTierBadge } from '../../primitives/MetallicTierBadge';
import { LoadFailedState, TacticalStateView } from '../../primitives/TacticalStateView';
import { TftSearchInput } from '../../primitives/TftSearchInput';
import { TftSegmented } from '../../primitives/TftSegmented';
import { ChampionStrip } from './champion-strip';
import { SpecialItemDetail } from './special-item-detail';
import { ChampionFace, SpecialItemTile, placeValue } from './special-item-tile';
import { useBaseHolders, useChampionPicks, useSpecialItems, type PicksState } from './use-special-items';

const EASE_OUT: [number, number, number, number] = [0.23, 1, 0.32, 1];
const GRID = 'grid min-w-0 flex-1 grid-cols-[repeat(auto-fill,minmax(64px,1fr))] gap-x-0.5 gap-y-1.5 sm:grid-cols-[repeat(auto-fill,minmax(100px,1fr))] sm:gap-x-1 sm:gap-y-2';
/** Faces in the row before it scrolls on a wide screen; the search box finds the others */
const STRIP_SIZE = 25;

/** One band of the list: the tier (or the champion's face) on the left, its items beside it, rising in one after another */
const Band: React.FC<{ index: number; label: string; mark: React.ReactNode; children: React.ReactNode }> = ({ index, label, mark, children }) => {
  const reduce = useReducedMotion();
  return (
    <motion.section
      aria-label={label}
      initial={reduce ? false : { opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.32, ease: EASE_OUT, delay: index * 0.045 }}
      className="flex gap-1.5 bg-[#181B22] px-2 py-2 sm:gap-4 sm:px-4 sm:py-3"
    >
      <div className="w-10 shrink-0 pt-2">{mark}</div>
      {children}
    </motion.section>
  );
};

/** Bands of the usual size, so the page does not jump when the numbers land */
const ListSkeleton: React.FC = () => (
  <DelayedReveal className="min-h-svh">
    <LoadingStatus label={tx('Loading stats', 'Đang tải số liệu')} />
    <div className="space-y-1 overflow-hidden rounded-[12px]">
      {[3, 6, 12, 10, 3].map((n, row) => (
        <div key={row} className="flex gap-1.5 bg-[#181B22] px-2 py-2 sm:gap-4 sm:px-4 sm:py-3">
          <div className="w-10 shrink-0 pt-2"><Skeleton className="size-10 rounded-[8px]" /></div>
          <div className={GRID}>
            {Array.from({ length: n }, (_, i) => (
              <div key={i} className="flex h-[137px] flex-col items-center py-1.5 sm:h-[152px]">
                <Skeleton className="size-[54px] rounded-[10px] sm:size-[64px]" />
                <Skeleton className="mt-2.5 h-3 w-3/4 rounded-full" />
                <Skeleton className="mt-4 h-3 w-1/3 rounded-full" />
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  </DelayedReveal>
);

export interface SpecialItemsTabProps {
  kind: SpecialItemKind;
  onKindChange: (kind: SpecialItemKind) => void;
}

export const SpecialItemsTab: React.FC<SpecialItemsTabProps> = ({ kind: tab, onKindChange }) => {
  // The switch answers the tap at once; the forty tiles behind it are drawn right after
  const kind = useDeferredValue(tab);
  const { t, locName, locale } = useLanguage();
  const isWide = useMinLg();
  const ringId = useId();
  const [setRail, railTop] = useStickyRail();
  const { data, tiers, byId, failed, retry } = useSpecialItems(kind);
  const baseHolders = useBaseHolders(byId);

  const [query, setQuery] = useState('');
  const q = useDebouncedSearch(query).trim();
  const [champion, setChampion] = useState<string | null>(null);
  const [chosen, setChosen] = useState<string | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);

  /** On its own page a radiant is known by its plain name: "Bàn Tay Công Lý", not "… Ánh Sáng" thirty times over */
  const shortName = useCallback((item: TftItem) => {
    const base = itemById.get(radiantBaseId(item.apiName) ?? '');
    return locName(base ?? item);
  }, [locName]);

  const holdersOf = useCallback(
    (stat: SpecialItemStat) => (stat.holders.length > 0 ? stat.holders : baseHolders.get(stat.id) ?? []).map((h) => h.id),
    [baseHolders]
  );

  const itemHits = useMemo(() => {
    if (!q) return null;
    const items = [...byId.keys()].flatMap((id) => itemById.get(id) ?? []);
    return new Set(rankBySearch(q, items, (i) => searchRank(q, i, [locName(i), i.name, i.nameEn])).map((i) => i.apiName));
  }, [q, byId, locName]);

  const strip = useMemo(() => {
    if (q) return rankBySearch(q, playableChampions, (c) => searchRank(q, c, [locName(c), c.name, c.nameEn])).slice(0, STRIP_SIZE);
    const held = new Map<string, number>();
    for (const stat of byId.values()) for (const h of stat.holders) held.set(h.id, (held.get(h.id) ?? 0) + h.games);
    // Then those named from the normal versions, the ones on more items first (one point an item: behind every count)
    for (const holders of baseHolders.values()) for (const h of holders) held.set(h.id, (held.get(h.id) ?? 0) + 1);
    const list = [...held].sort((a, b) => b[1] - a[1]).slice(0, STRIP_SIZE).flatMap(([id]) => champById.get(id) ?? []);
    const picked = champion && !held.has(champion) ? champById.get(champion) : undefined;
    return picked ? [picked, ...list] : list;
  }, [q, byId, baseHolders, champion, locName]);

  // A name typed that no item carries is a champion's: its items show without another tap
  const championId = champion ?? (itemHits?.size === 0 && strip.length > 0 ? strip[0].apiName : null);
  const picks = useChampionPicks(championId, kind);

  const firstId = tiers && TIER_ORDER.flatMap((tier) => tiers.graded[tier])[0]?.id;
  const openId = chosen && byId.has(chosen) ? chosen : firstId;
  const openItem = openId ? itemById.get(openId) : undefined;
  const openStat = openId ? byId.get(openId) : undefined;

  const onSelect = useCallback((id: string) => {
    setChosen(id);
    setSheetOpen(true);
  }, []);
  const onPick = useCallback((id: string) => {
    setQuery('');
    setChampion((now) => (now === id ? null : id));
  }, []);
  // Resting on a face loads its numbers; sweeping across the row asks for none
  const resting = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const onPreload = useCallback((id: string) => {
    clearTimeout(resting.current);
    resting.current = setTimeout(() => void loadChampionPicks(id, []), 150);
  }, []);
  useEffect(() => () => clearTimeout(resting.current), []);

  if (ACTIVE_SET_NUMBER !== LIVE_SET_NUMBER) {
    return <TacticalStateView variant="empty-cache" title={tx('Not enough games yet', 'Chưa đủ trận')} />;
  }

  const tile = (stat: SpecialItemStat, value = placeValue(stat.avgPlace)) => {
    const item = itemById.get(stat.id);
    return item ? (
      <SpecialItemTile
        key={stat.id}
        item={item}
        name={shortName(item)}
        {...value}
        holders={stat.tier ? holdersOf(stat) : undefined}
        selected={isWide && stat.id === openId}
        ringId={`${ringId}-${kind}`}
        onSelect={onSelect}
      />
    ) : null;
  };
  const shown = (stats: readonly SpecialItemStat[]) => (itemHits && itemHits.size > 0 ? stats.filter((s) => itemHits.has(s.id)) : stats);
  const count = (n: number) => n.toLocaleString(locale === 'vi' ? 'vi-VN' : 'en-US');
  const thin = tiers ? shown(tiers.thin) : [];
  const nothing = itemHits?.size === 0 && strip.length === 0;
  const locked = kind === 'artifact' ? LOCKED_ARTIFACTS.flatMap((id) => itemById.get(id) ?? []) : [];

  return (
    <div className="space-y-3">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <TftSegmented<SpecialItemKind>
          value={tab}
          onChange={(next) => { setChosen(null); setSheetOpen(false); onKindChange(next); }}
          size="md"
          options={[
            { value: 'artifact', label: tx('Artifacts', 'Tạo tác') },
            { value: 'radiant', label: tx('Radiant items', 'Đồ Ánh Sáng') },
          ]}
          ariaLabel={t('item.cat.artifact')}
          className="max-sm:flex max-sm:w-full max-sm:[&>button]:flex-1"
        />
        <TftSearchInput
          value={query}
          onChange={(v) => { setQuery(v); setChampion(null); }}
          size="sm"
          wrapperClassName="w-full sm:w-72"
          placeholder={tx('Find an item or champion', 'Tìm món hoặc tướng')}
          aria-label={tx('Find an item or champion', 'Tìm món hoặc tướng')}
        />
      </div>

      {failed && !data ? (
        <LoadFailedState onRetry={retry} className="min-h-[60svh]" />
      ) : (
        <>
          <ChampionStrip champions={strip} pickedId={championId} onPick={onPick} onPreload={onPreload} />
          <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_320px] lg:items-start lg:gap-4">
            <div className="min-w-0">
              {!tiers || !data ? (
                <ListSkeleton />
              ) : (
                <>
                  <div key={kind} className="space-y-1 overflow-hidden rounded-[12px]">
                    {championId && picks && (
                      <ChampionBand key={championId} championId={championId} picks={picks} shortName={shortName} openId={isWide ? (openId ?? undefined) : undefined} ringId={ringId} onSelect={onSelect} />
                    )}
                    {nothing && <p className="bg-[#181B22] px-4 py-6 text-[13px] text-[#9CA3AF]">{tx('No item matches.', 'Không có trang bị nào khớp.')}</p>}
                    {TIER_ORDER.map((tier, i) => {
                      const stats = shown(tiers.graded[tier]);
                      return stats.length > 0 ? (
                        <Band key={tier} index={i} label={tx('Tier {tier}', 'Bậc {tier}', { tier })} mark={<MetallicTierBadge tier={tier} size="xl" />}>
                          <div className={GRID}>{stats.map((s) => tile(s))}</div>
                        </Band>
                      ) : null;
                    })}
                    {thin.length > 0 && (
                      <Band
                        index={TIER_ORDER.length}
                        label={tx('Not enough games yet', 'Chưa đủ trận')}
                        mark={null}
                      >
                        <div className="min-w-0 flex-1">
                          <h2 className="pt-1.5 text-[14px] font-semibold text-[#E5E7EB]">{tx('Not enough games yet', 'Chưa đủ trận')}</h2>
                          <p className="mb-1.5 text-[12px] text-[#9CA3AF]">{tx('An item needs {n} games to get a tier.', 'Món phải có từ {n} trận mới được xếp bậc.', { n: MIN_GRADED_GAMES })}</p>
                          <div className={GRID}>{thin.map((s) => tile(s, { value: tx('{n} games', '{n} trận', { n: count(s.games) }), valueColor: '#9CA3AF' }))}</div>
                        </div>
                      </Band>
                    )}
                  </div>
                  <div className="mt-3 space-y-1 text-[12px] leading-snug text-[#9CA3AF]">
                    <p>
                      {tx(
                        'The number is the average place, lower is better: {matches} ranked games of the last {days} days on {servers} servers, Gold and up.',
                        'Số dưới tên là hạng trung bình, càng thấp càng tốt. Tính từ {matches} trận xếp hạng trong {days} ngày gần nhất ở {servers} máy chủ, hạng Vàng trở lên.',
                        { matches: count(data.matches), days: data.days, servers: data.answers.length }
                      )}
                    </p>
                    {locked.length > 0 && (
                      <p>
                        {tx('Not ranked, because only one trait or champion can have them:', 'Không xếp chung vì chỉ một tộc hoặc một tướng mới có:')}{' '}
                        {locked.map((item, i) => (
                          <React.Fragment key={item.apiName}>
                            {i > 0 && ', '}
                            <EntityLink kind="item" id={item.apiName} className="text-[#C3C8D0] underline decoration-white/25 underline-offset-2 hover:text-white">{locName(item)}</EntityLink>
                          </React.Fragment>
                        ))}
                        .
                      </p>
                    )}
                  </div>
                </>
              )}
            </div>
            {isWide && (
              <aside ref={setRail} style={{ top: railTop }} className="sticky">
                {openItem && openStat ? (
                  <motion.div
                    key={openItem.apiName}
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    transition={{ duration: 0.16, ease: EASE_OUT }}
                    className="rounded-[12px] bg-[#181B22] p-4"
                  >
                    <SpecialItemDetail item={openItem} stat={openStat} base={baseHolders.get(openItem.apiName)} />
                  </motion.div>
                ) : (
                  <div className="h-[560px] rounded-[12px] bg-[#181B22]" />
                )}
              </aside>
            )}
          </div>
        </>
      )}

      {!isWide && (
        <MobileSheet open={sheetOpen && !!openItem} onClose={() => setSheetOpen(false)} title={openItem ? locName(openItem) : ''}>
          {openItem && openStat && <SpecialItemDetail item={openItem} stat={openStat} base={baseHolders.get(openItem.apiName)} hideName />}
        </MobileSheet>
      )}
    </div>
  );
};

/** The picked champion's best items, on top of the tiers */
const ChampionBand: React.FC<{
  championId: string;
  picks: PicksState;
  shortName: (item: TftItem) => string;
  openId?: string;
  ringId: string;
  onSelect: (id: string) => void;
}> = ({ championId, picks, shortName, openId, ringId, onSelect }) => {
  const { locName, locale } = useLanguage();
  const champ = champById.get(championId);
  if (!champ) return null;
  const name = locName(champ);
  const title = tx('Best on {name}', 'Hợp với {name}', { name });
  return (
    <Band index={0} label={title} mark={<ChampionFace id={championId} className="size-10" />}>
      <div className="min-w-0 flex-1">
        <h2 className="pt-1.5 text-[14px] font-semibold text-[#F3F4F6]">{title}</h2>
        {picks.status === 'loading' ? (
          // One row of tiles tall, so the tiers under it stay put when the numbers land
          <div className="flex h-[166px] gap-7 pl-3 pt-8 sm:h-[176px] sm:gap-10 sm:pl-4" aria-busy="true">
            <LoadingStatus label={tx('Loading stats', 'Đang tải số liệu')} />
            {[0, 1, 2].map((i) => <Skeleton key={i} className="size-[54px] rounded-[10px] sm:size-[64px]" />)}
          </div>
        ) : picks.status === 'failed' || picks.picks.length === 0 ? (
          <p className="pb-2 pt-1 text-[13px] text-[#9CA3AF]">
            {picks.status === 'failed'
              ? tx('Could not load the data yet', 'Chưa tải được số liệu')
              : tx('Too few games to tell which ones suit {name}.', 'Chưa đủ trận để biết món nào hợp với {name}.', { name })}
          </p>
        ) : (
          <>
            <p className="text-[12px] text-[#9CA3AF]">{tx('Compared with {name} holding other items', 'So với khi {name} cầm đồ khác', { name })}</p>
            <div className="mt-1.5 grid grid-cols-[repeat(auto-fill,minmax(84px,1fr))] gap-x-0.5 gap-y-1.5 sm:grid-cols-[repeat(auto-fill,minmax(100px,1fr))] sm:gap-x-1">
              {picks.picks.map((pick) => {
                const item = itemById.get(pick.id);
                return item ? (
                  <SpecialItemTile
                    key={pick.id}
                    item={item}
                    name={shortName(item)}
                    value={
                      <span className="whitespace-nowrap font-sans text-[12px] font-medium">
                        {tx('{n} places better', 'hơn {n} hạng', { n: Math.abs(pick.delta).toFixed(2) })}
                      </span>
                    }
                    valueColor="#34D399"
                    note={tx('{n} games', '{n} trận', { n: pick.games.toLocaleString(locale === 'vi' ? 'vi-VN' : 'en-US') })}
                    selected={pick.id === openId}
                    ringId={`${ringId}-champion`}
                    onSelect={onSelect}
                  />
                ) : null;
              })}
            </div>
          </>
        )}
      </div>
    </Band>
  );
};

export default SpecialItemsTab;
