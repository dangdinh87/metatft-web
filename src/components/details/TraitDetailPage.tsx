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
import { DetailCompsPanel } from './detail-game/comps-panel';
import { EmptyNote } from './detail-game/empty-note';
import { GameItemSlot, GameSection, GameTraitHex, TraitBreakpointHex } from './detail-game/game-primitives';
import { DetailPageHeader } from './detail-game/detail-page-header';
import { EntityStatsCard } from './detail-game/entity-stats-card';
import { ChampionRosterCard } from '../database/champion-roster-card';
import { useTrackLiveLoad } from './detail-live-loading';
import type { DetailPageCommonProps } from './detailTypes';
import { TraitBreakpointsPanel } from './trait-page/trait-breakpoints-panel';
import { traitCompStats } from './trait-page/trait-comp-stats';
import { buildTraitBoardLayout, CORE_ORIGIN_NAMES, getTraitKind, parseTraitDesc } from './trait-page/trait-detail-helpers';
import { traitScoreTable } from '../../lib/trait-desc-lines';

/**
 * Trait detail, laid out like Blitz's trait page (owner 21/12/2026: "làm giống blitz cho trang tộc hệ"):
 *   header = crest, breadcrumb, title, patch and server, emblem lab / builder actions;
 *   left   = description, breakpoints (effect + how comps reaching it finish), stats card, emblem, companion
 *            traits, every trait as a list;
 *   right  = the trait's champions as the roster cards of /champions, comps that run the trait.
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
  const [comps, setComps] = useState<MetaComp[]>(META_COMPS);
  const trackLive = useTrackLiveLoad();
  useEffect(() => {
    let cancelled = false;
    trackLive(
      Promise.all([
        fetchEntityStats({ type: 'traits', region, tier: rankFilter, lang }),
        fetchMetaComps({ region, tier: rankFilter, lang }),
      ])
    ).then(([traitRes, compRes]) => {
      if (cancelled) return;
      setTraitRows(traitRes.rows);
      if (compRes.comps.length > 0) setComps(compRes.comps);
    });
    return () => {
      cancelled = true;
    };
  }, [region, rankFilter, lang, trackLive]);

  const kind = trait ? getTraitKind(trait) : 'origin';
  const allTraits = useMemo(() => [...tftData.traits].sort((a, b) => locName(a).localeCompare(locName(b), lang)), [locName, lang]);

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

  const actions = (
    <>
      {plannerEmblemId && (
        <a
          className="inline-flex h-8 items-center rounded-[6px] border border-white/10 px-2.5 text-[12px] text-[#F5D388] hover:border-white/25"
          href={emblemLabHref(locale, setNumber, typeof window === 'undefined' ? '' : window.location.search, plannerEmblemId)}
        >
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
    </>
  );

  // Description + breakpoints in one card, like Blitz's left card
  const descCard = (
    <section className="rounded-[12px] border border-white/[0.07] bg-[#15181F] px-4 pt-3.5 pb-4">
      <div className="text-[12px] font-semibold text-[#9CA3AF]">
        {kindLabel} · {tx('{n} units', '{n} tướng', { n: members.length })}
      </div>
      {intro.length > 0 && (
        <div className="mt-1.5 space-y-1 text-[13px] leading-relaxed text-[#C9CDD4]">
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
    </section>
  );

  return (
    <div className="space-y-4 pb-12">
      <DetailPageHeader
        icon={<GameTraitHex icon={trait.icon} style={topStyle} size={60} />}
        hubLabel={t('stats.entity.traits')}
        onHub={onBack}
        name={name}
        title={name}
        about={tx('breakpoints, champions, comps and placement', 'mốc kích hoạt, tướng, đội hình và hạng TB')}
        region={region}
        right={actions}
      />

      {/* Blitz layout: description, breakpoints, stats and every trait on the left; the trait's champions as roster
          cards and its comps on the right. Phones: description, breakpoints, stats, champions, comps, the rest. */}
      <div className="flex flex-col gap-2.5 lg:grid lg:grid-cols-[300px_minmax(0,1fr)] lg:items-start">
        <aside className="contents lg:flex lg:flex-col lg:gap-2.5">
          <div className="order-1 lg:order-none anim-rise">{descCard}</div>
          <div className="order-2 lg:order-none anim-rise [--i:1]">
            <TraitBreakpointsPanel trait={trait} effectTexts={effectTexts} byBreakpoint={stats.byBreakpoint} />
          </div>
          <div className="order-3 lg:order-none">
            <EntityStatsCard row={traitRow} />
          </div>
          {emblem && emblemParts.length === 2 && (
            <div className="order-6 lg:order-none">
              <GameSection title={tx('Emblem', 'Ấn tộc/hệ')}>
                <div className="flex items-center gap-1.5">
                  <GameItemSlot itemId={emblemParts[0].apiName} size={30} />
                  <span className="text-[13px] text-[#8B919C]">+</span>
                  <GameItemSlot itemId={emblemParts[1].apiName} size={30} />
                  <span className="text-[13px] text-[#8B919C]">=</span>
                  <GameItemSlot itemId={emblem.apiName} size={30} />
                  <EntityLink kind="item" id={emblem.apiName} className="ml-1 truncate text-[13px] text-[#C9CDD4] hover:text-white cursor-pointer">
                    {locName(emblem)}
                  </EntityLink>
                </div>
              </GameSection>
            </div>
          )}
          {stats.mates.length > 0 && (
            <div className="order-7 lg:order-none">
              <GameSection title={tx('Often with', 'Hay đi cùng')}>
                <div className="flex flex-wrap gap-1">
                  {stats.mates.map((m) => (
                    <TraitTooltipTrigger key={m.trait.apiName} traitNameOrId={m.trait.apiName}>
                      <EntityLink
                        kind="trait"
                        id={m.trait.apiName}
                        className="inline-flex items-center gap-1.5 rounded-[8px] bg-white/[0.04] py-1 pl-1 pr-2 text-[12px] text-[#E5E7EB] hover:bg-white/[0.07] cursor-pointer"
                      >
                        <TraitBreakpointHex count={m.count} style={m.style} />
                        {locName(m.trait)}
                        <b className="font-display-num text-[13px] font-semibold text-[#F3F4F6]">{m.avgPlace.toFixed(2)}</b>
                      </EntityLink>
                    </TraitTooltipTrigger>
                  ))}
                </div>
              </GameSection>
            </div>
          )}
          {/* Every trait, Blitz's left list: the page's own trait highlighted */}
          <nav aria-label={tx('All traits', 'Mọi tộc/hệ')} className="order-8 lg:order-none hidden lg:block">
            <ul className="space-y-0.5">
              {allTraits.map((tr) => {
                const current = tr.apiName === trait.apiName;
                return (
                  <li key={tr.apiName}>
                    <EntityLink
                      kind="trait"
                      id={tr.apiName}
                      aria-current={current ? 'page' : undefined}
                      className={`flex items-center gap-2.5 rounded-[8px] px-2.5 py-1.5 text-[13px] cursor-pointer transition-colors ${
                        current ? 'bg-white/[0.07] font-semibold text-white' : 'text-[#C3C8D0] hover:bg-white/[0.04] hover:text-white'
                      }`}
                    >
                      {tr.icon ? <img src={tr.icon} alt="" loading="lazy" className="w-4 h-4 object-contain brightness-125" /> : <span className="w-4" />}
                      {locName(tr)}
                    </EntityLink>
                  </li>
                );
              })}
            </ul>
          </nav>
        </aside>

        <div className="contents lg:flex lg:min-w-0 lg:flex-col lg:gap-2.5">
          {members.length > 0 && (
            <section className="order-4 lg:order-none anim-rise [--i:2]">
              <h2 className="text-[16px] font-semibold text-[#F3F4F6]">{tx('{name} champions', 'Tướng {name}', { name })}</h2>
              <p className="mt-0.5 mb-2.5 text-[12px] text-[#8B919C]">
                {tx('Every champion with the trait, by cost, with their other traits and ability', 'Mọi tướng thuộc tộc/hệ, xếp theo giá, kèm tộc/hệ khác và kỹ năng')}
              </p>
              <div className="grid grid-cols-2 min-[480px]:grid-cols-3 sm:grid-cols-2 gap-2 sm:gap-3">
                {members.map((c) => (
                  <ChampionRosterCard key={c.apiName} champ={c} />
                ))}
              </div>
            </section>
          )}
          <div className="order-5 lg:order-none anim-rise [--i:3]">
            {stats.comps.length > 0 ? (
              <DetailCompsPanel
                title={tx('Comps running {name}', 'Đội hình dùng {name}', { name })}
                comps={stats.comps.slice(0, 8).map((c) => c.comp)}
                meta={(comp) => {
                  const hit = stats.comps.find((c) => c.comp.id === comp.id);
                  return hit ? <TraitBreakpointHex count={hit.count} style={hit.style} title={`${hit.count} ${name}`} /> : null;
                }}
                onOpenInBuilder={onOpenInBuilder}
              />
            ) : (
              <GameSection title={tx('Comps running {name}', 'Đội hình dùng {name}', { name })}>
                <EmptyNote>
                  {tx('No comp on the tier list activates {name} yet.', 'Chưa có đội hình nào trong bảng xếp hạng kích hoạt {name}.', { name })}
                </EmptyNote>
              </GameSection>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default TraitDetailPage;
