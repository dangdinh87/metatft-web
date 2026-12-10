import React, { useEffect, useMemo, useState } from 'react';
import { champById, itemById, playableChampions, tftData, traitById, traitByName } from '../../data/gameData';
import { META_COMPS } from '../../data/metaComps';
import { useLanguage } from '../../lib/i18n/LanguageContext';
import { tx } from '../../lib/i18n/tx';
import { getEmblemLabEntryId } from '../../lib/emblem-lab/entry';
import { EMBLEM_LAB_LABEL, emblemLabHref } from '../../lib/seo/emblem-lab-link';
import { useActiveSetNumber } from '../../lib/sets/use-active-set';
import type { Champion, EntityStatRow, MetaComp, TftItem, Trait } from '../../types/tft';
import { fetchEntityStats, fetchMetaComps } from '../../utils/apiClient';
import { EntityLink } from '../common/EntityLink';
import { Mascot } from '../common/mascot';
import { TraitTooltipTrigger } from '../common/TftTooltip';
import { ArrowLeftIcon } from '../common/ui-icons';
import { DetailCompsPanel } from './detail-game/comps-panel';
import { GameItemSlot, GameSection, GameTraitHex, TraitBreakpointHex } from './detail-game/game-primitives';
import { DetailPerformancePanel } from './detail-game/performance-panel';
import { useTrackLiveLoad } from './detail-live-loading';
import { HubCrumb, placeColor } from './detail-ui';
import type { DetailPageCommonProps } from './detailTypes';
import { TraitBreakpointsPanel } from './trait-page/trait-breakpoints-panel';
import { traitCompStats } from './trait-page/trait-comp-stats';
import { buildTraitBoardLayout, CORE_ORIGIN_NAMES, getTraitKind, parseTraitDesc } from './trait-page/trait-detail-helpers';
import { traitScoreTable } from '../../lib/trait-desc-lines';
import { TraitMembersPanel } from './trait-page/trait-members-panel';

/**
 * Trait detail, look "B" like the champion page (owner pick 2026-12-06): compact, numbers first.
 *   top   = trait card (tier hex, kind, member count, intro) | performance for the server/rank;
 *   left  = breakpoints (effect + how comps reaching it finish, in one place), emblem recipe, companion traits;
 *   right = members with their own avg place, comps that run the trait.
 */

export const TraitDetailPage: React.FC<DetailPageCommonProps> = ({ id, region, rankFilter, onBack, onOpenInBuilder }) => {
  const { lang, locale, t, locName, locDesc } = useLanguage();
  const setNumber = useActiveSetNumber();
  const trait = useMemo<Trait | undefined>(
    () =>
      traitById.get(id) ??
      traitByName.get(id) ??
      tftData.traits.find(
        (tr) =>
          tr.apiName.toLowerCase() === id.toLowerCase() ||
          tr.name.toLowerCase() === id.toLowerCase() ||
          (tr.nameEn && tr.nameEn.toLowerCase() === id.toLowerCase())
      ),
    [id]
  );

  const [traitRows, setTraitRows] = useState<EntityStatRow[]>([]);
  const [unitRows, setUnitRows] = useState<EntityStatRow[]>([]);
  const [comps, setComps] = useState<MetaComp[]>(META_COMPS);
  const trackLive = useTrackLiveLoad();
  useEffect(() => {
    let cancelled = false;
    trackLive(
      Promise.all([
        fetchEntityStats({ type: 'traits', region, tier: rankFilter, lang }),
        fetchEntityStats({ type: 'units', region, tier: rankFilter, lang }),
        fetchMetaComps({ region, tier: rankFilter, lang }),
      ])
    ).then(([traitRes, unitRes, compRes]) => {
      if (cancelled) return;
      setTraitRows(traitRes.rows);
      setUnitRows(unitRes.rows);
      if (compRes.comps.length > 0) setComps(compRes.comps);
    });
    return () => {
      cancelled = true;
    };
  }, [region, rankFilter, lang, trackLive]);

  const kind = trait ? getTraitKind(trait) : 'origin';
  const siblings = useMemo(
    () => tftData.traits.filter((tr) => getTraitKind(tr) === kind).sort((a, b) => locName(a).localeCompare(locName(b), lang)),
    [kind, locName, lang]
  );

  // Members (Set 18's Eclipse and Avatar Lux kept from the previous page)
  const members = useMemo<Champion[]>(() => {
    if (!trait) return [];
    if (trait.apiName === 'DA_18_Eclipse') {
      return playableChampions.filter((c) => c.traits.includes('Mặt Trời') || c.traits.includes('Mặt Trăng')).sort((a, b) => a.cost - b.cost);
    }
    const native = playableChampions.filter((c) => c.traits.includes(trait.name));
    if (CORE_ORIGIN_NAMES.has(trait.name) && (tftData.luxForms || []).includes(trait.name) && !native.some((c) => c.apiName === 'DA_Lux18_Base')) {
      const lux = champById.get('DA_Lux18_Base');
      if (lux && !lux.isSummon) native.push(lux);
    }
    return native.sort((a, b) => a.cost - b.cost || locName(a).localeCompare(locName(b), lang));
  }, [trait, locName, lang]);

  const emblem = useMemo<TftItem | undefined>(() => {
    if (!trait) return undefined;
    const matches = tftData.items.filter((it) => it.emblemTraitName === trait.name);
    return matches.find((it) => it.composition.length === 2) ?? matches[0];
  }, [trait]);
  const emblemId = emblem?.apiName;
  const plannerEmblemId = useMemo(
    () => emblemId ? getEmblemLabEntryId(setNumber, emblemId) : undefined,
    [setNumber, emblemId]
  );

  const stats = useMemo(() => (trait ? traitCompStats(trait, comps) : null), [trait, comps]);
  const traitRow = useMemo(
    () => (trait ? (traitRows.find((r) => r.id === trait.apiName || r.id === trait.name) ?? null) : null),
    [trait, traitRows]
  );
  const unitRowById = useMemo(() => new Map(unitRows.map((r) => [r.id, r])), [unitRows]);

  if (!trait || !stats) {
    return (
      <div className="py-16 text-center">
        <Mascot size={64} mood="surprised" className="mx-auto mb-3" />
        <p className="text-[14px] text-[#E5E7EB]">{tx('Trait not found', 'Không tìm thấy tộc/hệ')}</p>
        <button type="button" onClick={onBack} className="mt-3 h-8 px-3 rounded-[8px] bg-[#1F222B] hover:bg-[#262A34] text-[12px] text-[#E5E7EB] cursor-pointer">
          {tx('Back', 'Quay lại')}
        </button>
      </div>
    );
  }

  const name = locName(trait);
  const { intro, effectTexts } = parseTraitDesc(locDesc(trait), trait.effects.length);
  const scoreTable = traitScoreTable(locDesc(trait));
  const kindLabel = kind === 'origin' ? t('db.traitOrigin') : kind === 'class' ? t('db.traitClass') : t('db.traitUnique');
  const topStyle = trait.effects.reduce((best, e) => Math.max(best, e.style), 1);
  const emblemParts = emblem?.composition.map((c) => itemById.get(c)).filter((x): x is TftItem => Boolean(x)) ?? [];
  const shadow = '[text-shadow:0_1px_3px_rgba(0,0,0,0.95)]';

  return (
    <div className="space-y-2.5 pb-12">
      {/* Breadcrumb, builder action and the strip of same-kind traits */}
      <div>
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
          <div className="flex min-w-0 items-center gap-2 text-[12px]">
            <button type="button" onClick={onBack} className="inline-flex items-center gap-1 text-[13px] text-[#9CA3AF] hover:text-white cursor-pointer">
              <ArrowLeftIcon className="w-3.5 h-3.5" />
              {tx('Back', 'Quay lại')}
            </button>
            <span className="text-[#848B98] select-none">/</span>
            <HubCrumb hub="traits" label={t('stats.entity.traits')} />
            <span className="text-[#848B98] select-none">/</span>
            <span className="truncate font-semibold text-[#F3F4F6]">{name}</span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {plannerEmblemId && (
              <a className="inline-flex h-8 items-center rounded-[6px] border border-white/10 px-2.5 text-[12px] text-[#F5D388] hover:border-white/25"
                href={emblemLabHref(locale, setNumber, typeof window === 'undefined' ? '' : window.location.search, plannerEmblemId)}>
                {locale === 'en' ? 'Build with emblems' : EMBLEM_LAB_LABEL[locale]}
              </a>
            )}
            {members.length > 0 && (
              <button
                type="button"
                onClick={() => onOpenInBuilder(buildTraitBoardLayout(members, trait), tx('{trait} core', 'Khung {trait}', { trait: name }))}
                className="btn-primary h-8 px-3 text-[12px] shrink-0"
              >
                {tx('Open in builder', 'Mở Xếp bài')}
              </button>
            )}
          </div>
        </div>
        <div className="mt-2 flex items-center gap-1 scroll-row pr-8">
          {siblings.map((sib) => (
            <TraitTooltipTrigger key={sib.apiName} traitNameOrId={sib.apiName}>
              <EntityLink
                kind="trait"
                id={sib.apiName}
                className={`inline-flex shrink-0 items-center gap-1.5 h-8 px-2.5 rounded-[6px] whitespace-nowrap text-[12px] font-medium cursor-pointer transition-colors ${
                  sib.apiName === trait.apiName ? 'bg-[#2B303C] text-white' : 'text-[#9CA3AF] hover:bg-white/[0.06] hover:text-white'
                }`}
              >
                {sib.icon && <img data-tooltip-hotspot src={sib.icon} alt="" className="w-3.5 h-3.5 object-contain brightness-125" />}
                {locName(sib)}
              </EntityLink>
            </TraitTooltipTrigger>
          ))}
        </div>
      </div>

      {/* Trait card | performance */}
      <section className="anim-rise grid grid-cols-1 md:grid-cols-[400px_minmax(0,1fr)] overflow-hidden rounded-[12px] bg-[#15181F]">
        <div className="flex min-h-[210px] flex-col gap-2.5 p-3.5">
          <div className="flex items-center gap-3">
            <GameTraitHex icon={trait.icon} style={topStyle} size={56} />
            <div className="min-w-0">
              <h1 className="font-tft-display text-[28px] leading-none uppercase tracking-[0.03em] text-[#F3F4F6] [-webkit-text-stroke:4px_#0B0C10] [paint-order:stroke_fill]">
                {name}
              </h1>
              <div className={`mt-1 text-[12px] font-semibold text-[#5EEAD4] ${shadow}`}>
                {kindLabel} · {tx('{n} units', '{n} tướng', { n: members.length })}
              </div>
            </div>
          </div>
          {intro.length > 0 && (
            <div className="space-y-1 text-[12px] leading-relaxed text-[#C9CDD4]">
              {intro.map((l, i) => (
                // A one-line unique trait reads "(1) …": the count adds nothing here
                <p key={i}>{l.replace(/^\(\d+\)\s*/, '')}</p>
              ))}
              {scoreTable && (
                <p>
                  <span className="font-semibold text-[#E5E7EB]">
                    {scoreTable.label === 'High Scores' ? tx('High scores', 'Mốc kỷ lục') : scoreTable.label}:
                  </span>{' '}
                  <span className="font-mono-num">{scoreTable.values.join(' · ')}</span>
                </p>
              )}
            </div>
          )}
        </div>
        <DetailPerformancePanel row={traitRow} region={region} />
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-[300px_minmax(0,1fr)] gap-2.5 items-start">
        <aside className="space-y-2.5 lg:sticky lg:top-[112px]">
          <div className="anim-rise [--i:1]">
            <TraitBreakpointsPanel trait={trait} effectTexts={effectTexts} byBreakpoint={stats.byBreakpoint} />
          </div>
          {emblem && emblemParts.length === 2 && (
            <GameSection title={tx('Emblem', 'Ấn tộc/hệ')} className="anim-rise [--i:2]">
              <div className="flex items-center gap-2 rounded-[8px] bg-[#1B1F27] px-2 py-1.5">
                <GameItemSlot itemId={emblemParts[0].apiName} size={26} />
                <span className="font-display-num text-[15px] text-[#8B919C]">+</span>
                <GameItemSlot itemId={emblemParts[1].apiName} size={26} />
                <span className="font-display-num text-[15px] text-[#8B919C]">=</span>
                <GameItemSlot itemId={emblem.apiName} size={26} />
                <EntityLink kind="item" id={emblem.apiName} className="ml-1 truncate text-[12px] text-[#C9CDD4] hover:text-white cursor-pointer">
                  {locName(emblem)}
                </EntityLink>
              </div>
            </GameSection>
          )}
          {stats.mates.length > 0 && (
            <GameSection title={tx('Often with', 'Hay đi cùng')} className="anim-rise [--i:3]">
              <div className="flex flex-wrap gap-1">
                {stats.mates.map((m) => (
                  <TraitTooltipTrigger key={m.trait.apiName} traitNameOrId={m.trait.apiName}>
                    <EntityLink
                      kind="trait"
                      id={m.trait.apiName}
                      className="inline-flex items-center gap-1.5 rounded-[8px] bg-[#1B1F27] py-1 pl-1 pr-2 text-[12px] text-[#E5E7EB] hover:bg-[#20242E] cursor-pointer"
                    >
                      <TraitBreakpointHex count={m.count} style={m.style} />
                      {locName(m.trait)}
                      <b className="font-display-num text-[13px] font-semibold" style={{ color: placeColor(m.avgPlace) }}>
                        {m.avgPlace.toFixed(2)}
                      </b>
                    </EntityLink>
                  </TraitTooltipTrigger>
                ))}
              </div>
            </GameSection>
          )}
        </aside>

        <div className="min-w-0 space-y-2.5">
          <div className="anim-rise [--i:2]">
            <TraitMembersPanel trait={trait} members={members} unitRowById={unitRowById} />
          </div>
          <div className="anim-rise [--i:3]">
            <DetailCompsPanel
              title={tx('Comps running {name}', 'Đội hình dùng {name}', { name })}
              comps={stats.comps.slice(0, 8).map((c) => c.comp)}
              meta={(comp) => {
                const hit = stats.comps.find((c) => c.comp.id === comp.id);
                return hit ? <TraitBreakpointHex count={hit.count} style={hit.style} title={`${hit.count} ${name}`} /> : null;
              }}
              onOpenInBuilder={onOpenInBuilder}
            />
          </div>
        </div>
      </div>
    </div>
  );
};

export default TraitDetailPage;
