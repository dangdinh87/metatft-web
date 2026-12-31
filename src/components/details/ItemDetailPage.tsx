import React, { useEffect, useMemo, useState } from 'react';
import { EntityJumpSearch } from './detail-game/entity-jump-search';
import { champById, itemById, resolveCanonicalItemId, tftData, traitByName } from '../../data/gameData';
import { META_COMPS } from '../../data/metaComps';
import { getEmblemLabEntryId } from '../../lib/emblem-lab/entry';
import { useLanguage } from '../../lib/i18n/LanguageContext';
import { tx } from '../../lib/i18n/tx';
import { useActiveSetNumber } from '../../lib/sets/use-active-set';
import { tierFromAvgPlace } from '../../lib/stats/place-tier';
import { fetchItemHolders } from '../../lib/stats/insights-client';
import type { ItemHolderInsight } from '../../lib/stats/insights-types';
import type { EntityStatRow, MetaComp, TftItem } from '../../types/tft';
import { fetchEntityStats, fetchMetaComps } from '../../utils/apiClient';
import { EntityLink } from '../common/EntityLink';
import { Mascot } from '../common/mascot';
import { TftStatIcon } from '../common/TftIcons';
import { TraitTooltipTrigger } from '../common/TftTooltip';
import { EmblemLabLink } from '../emblem-lab/emblem-lab-link';
import { getEmblemRules } from '../../lib/emblem-lab/emblem-rules';
import { findEmblemComps } from '../../lib/emblem-lab/emblem-finder';
import type { EmblemFit } from '../../lib/emblem-lab/types';
import { compsForHandedItem } from '../comps/comp-item-signals';
import { emblemLabPool } from '../comps/emblem-pool';
import { DetailCompsPanel } from './detail-game/comps-panel';
import { EmptyNote } from './detail-game/empty-note';
import { GameItemSlot, GameSection } from './detail-game/game-primitives';
import { DetailPageHeader } from './detail-game/detail-page-header';
import { EntityStatsCard } from './detail-game/entity-stats-card';
import { useTrackLiveLoad } from './detail-live-loading';
import { cleanDescLines } from './detail-ui';
import type { DetailPageCommonProps } from './detailTypes';
import { ItemFamilyPanel } from './item-page/item-family-panel';
import { ItemHoldersPanel } from './item-page/item-holders-panel';
import { parseItemStatPills } from './item-page/item-stat-pills';

/**
 * Item detail, laid out like Blitz's item page (owner 21/12/2026: "làm giống blitz cho trang trang bị"):
 *   header = icon, breadcrumb, title, patch and server;
 *   left   = description (category, base stats, passive, recipe), stats card (tier, avg, pick, top 1, top 4),
 *            items sharing a component;
 *   right  = champions that place best holding it as a table, comps that run it.
 * The old "items that go with it (estimated)" block is gone: its numbers were not trustworthy.
 */

/**
 * A component has no row of its own: pool the rows of what it builds into, weighted by their games. Its
 * change and tier use the item rows' own baseline (avgPlace − placeDelta: the mean of all items, audit
 * P2-4) and the engine's cut-offs, so a component and the items it builds sit on one scale.
 */
/** Tactician's Cape, Crown and Shield: they raise the team size, no champion holds them to fight */
const TEAM_SIZE_ITEMS = new Set(['TFT_Item_TacticiansRing', 'TFT_Item_ForceOfNature', 'TFT_Item_TacticiansScepter']);

function pooledRow(rows: EntityStatRow[]): EntityStatRow | null {
  const live = rows.filter((r) => r.games > 0);
  const total = live.reduce((s, r) => s + r.games, 0);
  if (total === 0) return null;
  const w = (pick: (r: EntityStatRow) => number) => live.reduce((s, r) => s + pick(r) * r.games, 0) / total;
  const avgPlace = Number(w((r) => r.avgPlace).toFixed(2));
  const baseline = Number.isFinite(live[0].placeDelta) ? live[0].avgPlace - live[0].placeDelta : 4.5;
  const hist =
    live.every((r) => r.placeHist?.length === 8)
      ? Array.from({ length: 8 }, (_, i) => Number(w((r) => r.placeHist[i]).toFixed(1)))
      : [];
  return {
    ...live[0],
    id: 'pooled',
    games: total,
    avgPlace,
    placeDelta: Number((avgPlace - baseline).toFixed(2)),
    top4Rate: Number(w((r) => r.top4Rate).toFixed(1)),
    winRate: Number(w((r) => r.winRate).toFixed(1)),
    // One board holds several of these items, so their pick rates cannot be added up: no pick rate
    pickRate: Number.NaN,
    placeHist: hist,
    tier: tierFromAvgPlace(avgPlace, baseline),
  };
}

export const ItemDetailPage: React.FC<DetailPageCommonProps> = ({ id, region, rankFilter, onBack }) => {
  const { lang, t, locName, locDesc } = useLanguage();
  const setNumber = useActiveSetNumber();
  const item = useMemo<TftItem | undefined>(() => {
    const canonical = resolveCanonicalItemId(id);
    return (
      itemById.get(canonical) ??
      itemById.get(id) ??
      tftData.items.find(
        (it) =>
          it.apiName.toLowerCase() === id.toLowerCase() ||
          it.name.toLowerCase() === id.toLowerCase() ||
          (it.nameEn && it.nameEn.toLowerCase() === id.toLowerCase())
      )
    );
  }, [id]);

  const [itemRows, setItemRows] = useState<EntityStatRow[]>([]);
  const [comps, setComps] = useState<MetaComp[]>(META_COMPS);
  const [holders, setHolders] = useState<ItemHolderInsight | null>(null);
  const [holdersSettled, setHoldersSettled] = useState(false);

  const trackLive = useTrackLiveLoad();
  useEffect(() => {
    let cancelled = false;
    trackLive(
      Promise.all([fetchEntityStats({ type: 'items', region, tier: rankFilter, lang }), fetchMetaComps({ region, tier: rankFilter, lang })])
    ).then(([itemRes, compRes]) => {
      if (cancelled) return;
      setItemRows(itemRes.rows);
      if (compRes.comps.length > 0) setComps(compRes.comps);
    });
    return () => {
      cancelled = true;
    };
  }, [region, rankFilter, lang, trackLive]);

  const itemApi = item?.apiName ?? '';
  const isComponent = item?.category === 'component';
  useEffect(() => {
    if (!itemApi || isComponent) return;
    let cancelled = false;
    setHolders(null);
    setHoldersSettled(false);
    trackLive(fetchItemHolders(itemApi, region, rankFilter)).then((d) => {
      if (cancelled) return;
      setHolders(d);
      setHoldersSettled(true);
    });
    return () => {
      cancelled = true;
    };
  }, [itemApi, isComponent, region, rankFilter, trackLive]);

  const rowById = useMemo(() => {
    const map = new Map<string, EntityStatRow>();
    for (const r of itemRows) {
      map.set(r.id, r);
      map.set(resolveCanonicalItemId(r.id), r);
    }
    return map;
  }, [itemRows]);

  const categorySiblings = useMemo(
    () =>
      tftData.items
        .filter((it) => it.category === item?.category)
        .sort(
          (a, b) =>
            (rowById.get(a.apiName)?.avgPlace ?? 9) - (rowById.get(b.apiName)?.avgPlace ?? 9) ||
            locName(a).localeCompare(locName(b), lang)
        ),
    [item, rowById, locName, lang]
  );

  const perfRow = useMemo(() => {
    if (!item) return null;
    if (item.category !== 'component') return rowById.get(item.apiName) ?? null;
    const built = tftData.items.filter((it) => it.composition.includes(item.apiName));
    return pooledRow(built.flatMap((it) => rowById.get(it.apiName) ?? []));
  }, [item, rowById]);

  const { compsWithItem, emblemFits, handedHolders } = useMemo((): {
    compsWithItem: MetaComp[];
    emblemFits: Map<string, EmblemFit>;
    /** Artifact / radiant: comp id → the unit to put it on */
    handedHolders: Map<string, string>;
  } => {
    const emblemFits = new Map<string, EmblemFit>();
    const handedHolders = new Map<string, string>();
    if (!item || isComponent) return { compsWithItem: [], emblemFits, handedHolders };
    // Artifacts and radiants: the tier list's "Đồ đang có" answer (they are handed out, so no listed build holds one)
    const handed = comps !== META_COMPS ? compsForHandedItem(comps, item.apiName) : [];
    if (handed.length) {
      for (const { comp, holders } of handed) if (holders[0]) handedHolders.set(comp.id, holders[0]);
      return { compsWithItem: handed.map((x) => x.comp), emblemFits, handedHolders };
    }
    // Emblems: Emblem Lab's comps for it, in its order (a listed build rarely holds an emblem)
    const rules = item.category === 'emblem' ? getEmblemRules(tftData.setNumber) : null;
    const rows = rules && comps !== META_COMPS ? findEmblemComps(emblemLabPool(comps), rules, [item.apiName]).rows : [];
    if (rows.length) {
      for (const row of rows) emblemFits.set(row.comp.id, row.fits[0]);
      return { compsWithItem: rows.slice(0, 8).map((row) => row.comp), emblemFits, handedHolders };
    }
    const listed = comps
      .filter((c) => c.units.some((u) => u.items.some((i) => resolveCanonicalItemId(i) === item.apiName)))
      .sort((a, b) => a.avgPlace - b.avgPlace)
      .slice(0, 8);
    return { compsWithItem: listed, emblemFits, handedHolders };
  }, [comps, item, isComponent]);

  if (!item) {
    return (
      <div className="py-16 text-center">
        <Mascot size={64} mood="surprised" className="mx-auto mb-3" />
        <p className="text-[14px] text-[#E5E7EB]">{tx('Item not found', 'Không tìm thấy trang bị')}</p>
        <button type="button" onClick={onBack} className="mt-3 h-8 px-3 rounded-[8px] bg-[#1F222B] hover:bg-[#262A34] text-[12px] text-[#E5E7EB] cursor-pointer">
          {tx('Back', 'Quay lại')}
        </button>
      </div>
    );
  }

  const name = locName(item);
  const pills = parseItemStatPills(item.effects);
  const descLines = cleanDescLines(locDesc(item) || item.desc);
  const emblemTrait = item.emblemTraitName ? traitByName.get(item.emblemTraitName) : undefined;
  // An emblem's page leads to the comps players put it in (Emblem Lab, the emblem already picked)
  const emblemLabId = getEmblemLabEntryId(setNumber, item.apiName);
  const parts = item.composition.map((c) => itemById.get(c)).filter((x): x is TftItem => Boolean(x));

  // Components have no holders or comps of their own: their family (what they build) takes the right column
  const hasRight = !isComponent;
  const hasHolders = Boolean(holders && holders.units.length > 0);
  // Items that raise the team size are not held to fight with: no champion table can exist for them
  const teamSizeItem = TEAM_SIZE_ITEMS.has(item?.apiName ?? '');

  const descCard = (
    <section className="rounded-[12px] border border-white/[0.07] bg-[#15181F] px-4 pt-3.5 pb-4">
      <div className="flex flex-wrap items-center gap-2 text-[12px] font-semibold text-[#9CA3AF]">
        {t(`item.cat.${item.category}`)}
        {emblemTrait && (
          <TraitTooltipTrigger traitNameOrId={emblemTrait.apiName}>
            <EntityLink kind="trait" id={emblemTrait.apiName} className="inline-flex items-center gap-1 text-[#E9C86F] hover:text-white cursor-pointer">
              {emblemTrait.icon ? <img src={emblemTrait.icon} alt="" className="w-3.5 h-3.5 brightness-125" /> : null}
              {locName(emblemTrait)}
            </EntityLink>
          </TraitTooltipTrigger>
        )}
      </div>
      {pills.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-x-3.5 gap-y-1">
          {pills.map((p) => (
            <span key={p.key} className="inline-flex items-center gap-1.5 whitespace-nowrap text-[12px]">
              <TftStatIcon stat={p.stat} className="w-3.5 h-3.5" />
              <b className="font-display-num text-[14px] font-semibold text-[#F3F4F6]">{p.valueLabel}</b>
              <span className="text-[#9CA3AF]">{p.statLabel}</span>
            </span>
          ))}
        </div>
      )}
      {descLines.length > 0 && (
        <div className="mt-2 space-y-1 text-[13px] leading-relaxed text-[#C9CDD4]">
          {descLines.map((l, i) => (
            <p key={i}>{l}</p>
          ))}
        </div>
      )}
      {parts.length === 2 && (
        <div className="mt-3 flex items-center gap-1.5">
          {parts.map((p, i) => (
            <React.Fragment key={`${p.apiName}-${i}`}>
              {i > 0 && <span className="text-[13px] text-[#8B919C]">+</span>}
              <GameItemSlot itemId={p.apiName} size={32} />
            </React.Fragment>
          ))}
        </div>
      )}
    </section>
  );

  return (
    <div className="space-y-4 pb-12">
      <DetailPageHeader
        icon={<GameItemSlot itemId={item.apiName} size={64} link={false} />}
        hubLabel={t('stats.entity.items')}
        onHub={onBack}
        name={name}
        title={name}
        about={tx('best holders, comps, placement and pick rate', 'tướng hợp cầm, đội hình, hạng TB và tỉ lệ chọn')}
        region={region}
        right={
          <>
            <EntityJumpSearch kind="item" currentId={item.apiName} />
            {emblemLabId && <EmblemLabLink emblemIds={emblemLabId}>{tx('Comps for this emblem', 'Xem đội hợp ấn này')}</EmblemLabLink>}
          </>
        }
      />

      {/* Blitz layout: description, stats and the item's family on the left; who holds it and comps on the right.
          Phones read one column: description, stats, holders, comps, family. */}
      <div className="flex flex-col gap-2.5 lg:grid lg:grid-cols-[300px_minmax(0,1fr)] lg:items-start">
        <aside className="contents lg:flex lg:flex-col lg:gap-2.5">
          <div className="order-1 lg:order-none anim-rise">{descCard}</div>
          <div className="order-2 lg:order-none anim-rise [--i:1]">
            <EntityStatsCard row={perfRow} />
          </div>
          {hasRight && (
            <div className="order-5 lg:order-none">
              <ItemFamilyPanel item={item} rowById={rowById} categorySiblings={categorySiblings} />
            </div>
          )}
        </aside>
        <div className="contents lg:flex lg:min-w-0 lg:flex-col lg:gap-2.5">
          {/* A component has no holders or comps of its own: what it builds takes the right column at full width */}
          {!hasRight && (
            <div className="order-3 lg:order-none anim-rise [--i:2]">
              <ItemFamilyPanel item={item} rowById={rowById} categorySiblings={categorySiblings} wide />
            </div>
          )}
          {/* Holders and comps always show; with no numbers each says why (owner: "ko có thì làm style cho user hiểu") */}
          {hasRight && (
          <div className="order-3 lg:order-none anim-rise [--i:2]">
            {hasHolders ? (
              <ItemHoldersPanel holders={holders!} />
            ) : (
              <GameSection title={tx('Best holders', 'Tướng hợp cầm')}>
                {!holdersSettled ? (
                  <div className="h-16 rounded-[8px] bg-white/[0.03] animate-pulse" aria-busy="true" />
                ) : (
                  <EmptyNote>
                    {teamSizeItem
                      ? tx(
                          '{name} raises your team size: it is not held by a champion to fight with, so there is no champion table for it.',
                          '{name} tăng số tướng tối đa trên bàn, không phải món để tướng cầm đánh, nên không có bảng tướng hợp cầm.',
                          { name }
                        )
                      : tx(
                          'Not enough games of champions holding {name} yet to compare them. Check back after more ranked games.',
                          'Chưa đủ trận có tướng cầm {name} để so sánh. Số liệu sẽ có khi có thêm trận xếp hạng.',
                          { name }
                        )}
                  </EmptyNote>
                )}
              </GameSection>
            )}
          </div>
          )}
          {hasRight && (
          <div className="order-4 lg:order-none anim-rise [--i:3]">
            {compsWithItem.length > 0 ? (
              <DetailCompsPanel
                title={tx('Comps running {name}', 'Đội hình dùng {name}', { name })}
                comps={compsWithItem}
                meta={(comp) => {
                  const fit = emblemFits.get(comp.id);
                  const holderId = fit?.holderId ?? handedHolders.get(comp.id);
                  const holder = holderId ? champById.get(holderId) : undefined;
                  const text = [holder ? locName(holder) : '', fit?.share ? `${Math.round(fit.share * 100)}%` : ''].filter(Boolean).join(' · ');
                  return text ? <span className="whitespace-nowrap text-[12px] text-[#E9C86F]">{text}</span> : null;
                }}
                heldItemId={item.apiName}
              />
            ) : (
              <GameSection title={tx('Comps running {name}', 'Đội hình dùng {name}', { name })}>
                <EmptyNote>
                  {tx('No comp on the tier list runs {name} as a core item.', 'Chưa có đội hình nào trong bảng xếp hạng dùng {name} làm đồ chính.', { name })}
                </EmptyNote>
              </GameSection>
            )}
          </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default ItemDetailPage;
