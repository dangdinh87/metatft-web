import React, { useEffect, useMemo, useState } from 'react';
import { itemById, resolveCanonicalItemId, tftData, traitByName } from '../../data/gameData';
import { META_COMPS } from '../../data/metaComps';
import { useLanguage } from '../../lib/i18n/LanguageContext';
import { tx } from '../../lib/i18n/tx';
import { tierFromAvgPlace } from '../../lib/stats/place-tier';
import { fetchItemHolders } from '../../lib/stats/insights-client';
import type { ItemHolderInsight } from '../../lib/stats/insights-types';
import type { EntityStatRow, ItemCategory, MetaComp, TftItem } from '../../types/tft';
import { fetchEntityStats, fetchMetaComps } from '../../utils/apiClient';
import { EntityLink } from '../common/EntityLink';
import { Mascot } from '../common/mascot';
import { TftStatIcon } from '../common/TftIcons';
import { ItemTooltipTrigger, TraitTooltipTrigger } from '../common/TftTooltip';
import { ArrowLeftIcon } from '../common/ui-icons';
import { TftSegmented } from '../primitives/TftSegmented';
import { DetailCompsPanel } from './detail-game/comps-panel';
import { GameItemSlot } from './detail-game/game-primitives';
import { DetailPerformancePanel } from './detail-game/performance-panel';
import { useTrackLiveLoad } from './detail-live-loading';
import { cleanDescLines, HubCrumb } from './detail-ui';
import type { DetailPageCommonProps } from './detailTypes';
import { ItemFamilyPanel } from './item-page/item-family-panel';
import { ItemHoldersPanel } from './item-page/item-holders-panel';
import { parseItemStatPills } from './item-page/item-stat-pills';

/**
 * Item detail, look "B" like the champion page (owner pick 2026-12-06): compact, numbers first.
 *   top   = item card (icon, base stats, passive, recipe; emblem → its trait) | performance for the server/rank;
 *   left  = items sharing a component (or what a component builds into, or the same-category pool);
 *   right = champions that place best holding it (their own stats with vs without), comps that run it.
 * The old "items that go with it (estimated)" block is gone: its numbers were not trustworthy.
 */

const CATEGORY_ORDER: readonly ItemCategory[] = ['craftable', 'emblem', 'artifact', 'radiant', 'component'];

/**
 * A component has no row of its own: pool the rows of what it builds into, weighted by their games. Its
 * change and tier use the item rows' own baseline (avgPlace − placeDelta: the mean of all items, audit
 * P2-4) and the engine's cut-offs, so a component and the items it builds sit on one scale.
 */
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
  const [switcherCategory, setSwitcherCategory] = useState<ItemCategory>(item?.category ?? 'craftable');
  useEffect(() => {
    if (item) setSwitcherCategory(item.category);
  }, [item]);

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
    trackLive(fetchItemHolders(itemApi, region, rankFilter)).then((d) => !cancelled && setHolders(d));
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
        .filter((it) => it.category === switcherCategory)
        .sort(
          (a, b) =>
            (rowById.get(a.apiName)?.avgPlace ?? 9) - (rowById.get(b.apiName)?.avgPlace ?? 9) ||
            locName(a).localeCompare(locName(b), lang)
        ),
    [switcherCategory, rowById, locName, lang]
  );

  const perfRow = useMemo(() => {
    if (!item) return null;
    if (item.category !== 'component') return rowById.get(item.apiName) ?? null;
    const built = tftData.items.filter((it) => it.composition.includes(item.apiName));
    return pooledRow(built.flatMap((it) => rowById.get(it.apiName) ?? []));
  }, [item, rowById]);

  const compsWithItem = useMemo(() => {
    if (!item || isComponent) return [];
    return comps
      .filter((c) => c.units.some((u) => u.items.some((i) => resolveCanonicalItemId(i) === item.apiName)))
      .sort((a, b) => a.avgPlace - b.avgPlace)
      .slice(0, 8);
  }, [comps, item, isComponent]);

  const hasRight = Boolean(holders && holders.units.length > 0) || compsWithItem.length > 0;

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
  const parts = item.composition.map((c) => itemById.get(c)).filter((x): x is TftItem => Boolean(x));
  const shadow = '[text-shadow:0_1px_3px_rgba(0,0,0,0.95)]';

  return (
    <div className="space-y-2.5 pb-12">
      {/* Breadcrumb, category switch and the strip of items in that category */}
      <div>
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
          <div className="flex min-w-0 items-center gap-2 text-[12px]">
            <button type="button" onClick={onBack} className="inline-flex items-center gap-1 text-[13px] text-[#9CA3AF] hover:text-white cursor-pointer">
              <ArrowLeftIcon className="w-3.5 h-3.5" />
              {tx('Back', 'Quay lại')}
            </button>
            <span className="text-[#848B98] select-none">/</span>
            <HubCrumb hub="items" label={t('stats.entity.items')} />
            <span className="text-[#848B98] select-none">/</span>
            <span className="truncate font-semibold text-[#F3F4F6]">{name}</span>
          </div>
          <div className="max-w-full overflow-x-auto">
            <TftSegmented
              size="xs"
              ariaLabel={tx('Item category', 'Nhóm trang bị')}
              value={switcherCategory}
              onChange={setSwitcherCategory}
              options={CATEGORY_ORDER.map((cat) => ({ value: cat, label: t(`item.cat.${cat}`) }))}
            />
          </div>
        </div>
        <div className="mt-2 flex items-center gap-1 scroll-row pr-8">
          {categorySiblings.map((sib) => {
            const current = sib.apiName === item.apiName;
            return (
              <ItemTooltipTrigger key={sib.apiName} itemId={sib.apiName}>
                <EntityLink
                  kind="item"
                  id={sib.apiName}
                  className={`inline-flex shrink-0 items-center gap-1.5 h-8 pl-1.5 pr-2.5 rounded-[6px] whitespace-nowrap text-[12px] font-medium cursor-pointer transition-colors ${
                    current ? 'bg-[#2B303C] text-white' : 'text-[#9CA3AF] hover:bg-white/[0.06] hover:text-white'
                  }`}
                >
                  <img data-tooltip-hotspot src={sib.icon} alt="" loading="lazy" className="w-5 h-5 rounded-[4px] shrink-0" />
                  <span className="max-w-[116px] truncate">{locName(sib)}</span>
                </EntityLink>
              </ItemTooltipTrigger>
            );
          })}
        </div>
      </div>

      {/* Item card | performance */}
      <section className="anim-rise grid grid-cols-1 md:grid-cols-[400px_minmax(0,1fr)] overflow-hidden rounded-[12px] bg-[#15181F]">
        <div className="relative flex min-h-[210px] flex-col gap-2.5 overflow-hidden p-3.5">
          <img aria-hidden="true" src={item.icon} alt="" className="pointer-events-none absolute -right-10 -top-8 w-[260px] h-[260px] object-cover opacity-20 blur-[28px] saturate-[1.2]" />
          <div className="relative flex items-center gap-3">
            <GameItemSlot itemId={item.apiName} size={64} link={false} />
            <div className="min-w-0">
              <h1 className="font-tft-display text-[28px] leading-none uppercase tracking-[0.03em] text-[#F3F4F6] [-webkit-text-stroke:4px_#0B0C10] [paint-order:stroke_fill]">
                {name}
              </h1>
              <div className={`mt-1 flex flex-wrap items-center gap-2 text-[12px] font-semibold text-[#5EEAD4] ${shadow}`}>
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
            </div>
          </div>
          {pills.length > 0 && (
            <div className="relative flex flex-wrap gap-x-3.5 gap-y-1">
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
            <div className="relative space-y-1 text-[12px] leading-relaxed text-[#C9CDD4]">
              {descLines.map((l, i) => (
                <p key={i}>{l}</p>
              ))}
            </div>
          )}
          {parts.length === 2 && (
            <div className="relative mt-auto flex items-center gap-2 rounded-[8px] bg-[#1B1F27] px-2 py-1.5">
              {parts.map((p, i) => (
                <React.Fragment key={`${p.apiName}-${i}`}>
                  {i > 0 && <span className="font-display-num text-[15px] text-[#8B919C]">+</span>}
                  <span className="inline-flex min-w-0 items-center gap-1.5">
                    <GameItemSlot itemId={p.apiName} size={28} />
                    <span className="truncate text-[12px] text-[#C9CDD4]">{locName(p)}</span>
                  </span>
                </React.Fragment>
              ))}
              <span className="font-display-num text-[15px] text-[#8B919C]">=</span>
              <GameItemSlot itemId={item.apiName} size={28} link={false} />
            </div>
          )}
        </div>
        <DetailPerformancePanel row={perfRow} region={region} />
      </section>

      {!hasRight ? (
        // Nothing for a right column (components, thin items): the family panel takes the full width
        <div className="anim-rise [--i:1]">
          <ItemFamilyPanel item={item} rowById={rowById} categorySiblings={categorySiblings} wide />
        </div>
      ) : (
      <div className="grid grid-cols-1 lg:grid-cols-[300px_minmax(0,1fr)] gap-2.5 items-start">
        <aside className="anim-rise [--i:1] space-y-2.5 lg:sticky lg:top-[112px]">
          <ItemFamilyPanel item={item} rowById={rowById} categorySiblings={categorySiblings} />
        </aside>
        <div className="min-w-0 space-y-2.5">
          {holders && holders.units.length > 0 && (
            <div className="anim-rise [--i:2]">
              <ItemHoldersPanel holders={holders} />
            </div>
          )}
          <div className="anim-rise [--i:3]">
            <DetailCompsPanel
              title={tx('Comps running {name}', 'Đội hình dùng {name}', { name })}
              comps={compsWithItem}
              heldItemId={item.apiName}
            />
          </div>
        </div>
      </div>
      )}
    </div>
  );
};

export default ItemDetailPage;
