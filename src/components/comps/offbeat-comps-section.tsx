/**
 * "Bài dị": hand-picked off-meta comps (src/data/offbeat-comps-set19.json), shown at the bottom of the
 * tier list as their own cards. Never ranked: no tier, and numbers only when the live item stats of the
 * comp's tell (its carry holding its key item) exist. "Xem cách chơi" opens the usual comp drawer in the card.
 */
import React, { useDeferredValue, useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { calculateSynergies, champById, itemById } from '../../data/gameData';
import { useLanguage, type Language } from '../../lib/i18n/LanguageContext';
import { tx } from '../../lib/i18n/tx';
import { fetchUnitItems } from '../../lib/stats/insights-client';
import type { BoardUnit, MetaComp, StatsRegion } from '../../types/tft';
import { calculateBoardGoldCost } from '../../utils/tftGold';
import { ChampionImage } from '../common/ChampionImage';
import { ChampPortrait } from '../common/ChampPortrait';
import { TftGoldStackIcon } from '../common/TftIcons';
import { TraitBadge } from '../common/TraitBadge';
import { CheckIcon, ChevronIcon, CopyIcon, LinkIcon } from '../common/ui-icons';
import { HintTooltip } from '../primitives/HintTooltip';
import { DifficultyBadge, PlaystyleBadge } from './comp-badges';
import { sortUnitsCarryFirst } from './comp-detail-data';
import { CompDetailTabs } from './comp-detail-tabs';
import { getCompCoreRoles } from './ItemBagOptimizer';

/** "19.1" → [19, 1]; anything else → null. */
function parsePatch(label: string | null | undefined): [number, number] | null {
  const m = /(\d+)\.(\d+)/.exec(label ?? '');
  return m ? [Number(m[1]), Number(m[2])] : null;
}

/**
 * A bài dị lives for one patch: listed while the live patch is the one it was added on (or an older
 * label, e.g. a stale bundle), hidden once a newer patch is live. Unknown patch → listed.
 */
export function isOffbeatCurrent(comp: MetaComp, livePatch: string | null): boolean {
  const added = parsePatch(comp.offbeat?.addedPatch);
  const live = parsePatch(livePatch);
  if (!added || !live) return true;
  return live[0] < added[0] || (live[0] === added[0] && live[1] <= added[1]);
}

interface SignatureStats {
  avgPlace: number;
  top4Rate: number;
}

/** Live stats of the comp's tell (carry + key item), or null while loading / when the API has none. */
function useSignatureStats(comp: MetaComp, region: StatsRegion, rankFilter: string): SignatureStats | null {
  const sig = comp.offbeat?.signature;
  const [stats, setStats] = useState<SignatureStats | null>(null);
  useEffect(() => {
    if (!sig) return;
    let cancelled = false;
    fetchUnitItems(sig.unit, region, rankFilter).then((data) => {
      if (cancelled) return;
      const hit = data?.items.find((i) => i.id === sig.item);
      setStats(hit ? { avgPlace: hit.avgPlace, top4Rate: hit.top4Rate } : null);
    });
    return () => {
      cancelled = true;
    };
  }, [sig, region, rankFilter]);
  return stats;
}

interface OffbeatCardProps {
  comp: MetaComp;
  lang: Language;
  localized: { name: string; whenToPlay: string[]; guide: string[] };
  region: StatsRegion;
  rankFilter: string;
  expanded: boolean;
  isCodeCopied: boolean;
  isShareCopied: boolean;
  onToggle: (id: string) => void;
  onCopyCode: (comp: MetaComp) => void;
  onShareLink: (comp: MetaComp) => void;
  onOpenInBuilder: (units: BoardUnit[], title?: string) => void;
}

const OffbeatCard: React.FC<OffbeatCardProps> = ({
  comp,
  lang,
  localized,
  region,
  rankFilter,
  expanded: isOpen,
  isCodeCopied,
  isShareCopied,
  onToggle,
  onCopyCode,
  onShareLink,
  onOpenInBuilder,
}) => {
  const { locName } = useLanguage();
  const expanded = useDeferredValue(isOpen);
  const offbeat = comp.offbeat;
  const { carryChamp, primaryCarry } = useMemo(() => getCompCoreRoles(comp.units), [comp.units]);
  const units = useMemo(() => sortUnitsCarryFirst(comp.units, primaryCarry?.champId), [comp.units, primaryCarry]);
  const traits = useMemo(() => calculateSynergies(comp.units).filter((s) => s.style > 0), [comp.units]);
  const gold = useMemo(() => calculateBoardGoldCost(comp.units), [comp.units]);
  const stats = useSignatureStats(comp, region, rankFilter);
  const hook = offbeat ? (lang === 'en' ? offbeat.hookEn : offbeat.hook) : '';
  const sigUnit = offbeat?.signature ? champById.get(offbeat.signature.unit) : undefined;
  const sigItem = offbeat?.signature ? itemById.get(offbeat.signature.item) : undefined;

  const iconBtn =
    'touch-hit w-8 h-8 rounded-[8px] inline-flex items-center justify-center shrink-0 cursor-pointer transition-colors duration-150 outline-none focus-visible:bg-white/[0.08]';

  return (
    <article
      id={`comp-row-${comp.id}`}
      className={`relative overflow-hidden rounded-[12px] scroll-mt-16 lg:scroll-mt-32 transition-colors duration-200 ${
        isOpen ? 'bg-[#221D33]' : 'bg-[#1B1828] hover:bg-[#201B2F]'
      }`}
    >
      {/* The carry's art fills the right half: the one strong image these cards carry instead of a tier */}
      {carryChamp && (
        <div aria-hidden="true" className="pointer-events-none absolute inset-y-0 right-0 w-[62%] max-h-[260px] overflow-hidden">
          <ChampionImage
            championId={carryChamp.apiName}
            kind="hero"
            hideMissing
            alt=""
            loading="lazy"
            decoding="async"
            className="w-full h-full object-cover object-[50%_25%] opacity-[0.42]"
            style={{
              maskImage: 'linear-gradient(to right, transparent 0%, #000 55%)',
              WebkitMaskImage: 'linear-gradient(to right, transparent 0%, #000 55%)',
            }}
          />
        </div>
      )}

      <div className="relative p-4 sm:p-5 grid gap-4 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-end">
        <div className="min-w-0">
          <h3 className="text-[15px] font-semibold text-[#E5E7EB] leading-snug">{localized.name}</h3>
          {/* The hook is the headline; its big number in the section's violet */}
          <p className="mt-1 font-tft-display text-[24px] sm:text-[28px] leading-[1.1] text-[#F3F4F6] max-w-[560px]">
            {hook.split(/(\d[\d.,]{2,}\d)/).map((part, i) =>
              i % 2 === 1 ? (
                <span key={i} className="text-[#C4B5FD]">{part}</span>
              ) : (
                part
              )
            )}
          </p>

          <div className="mt-3 flex flex-wrap items-center gap-1.5 text-[12px] text-[#9CA3AF]">
            <PlaystyleBadge playstyle={comp.playstyle} />
            <DifficultyBadge difficulty={comp.difficulty} />
            <span
              className="inline-flex items-center gap-1 font-mono-num text-[#F5C451]"
              title={tx('Total board cost: {cost} gold', 'Tổng giá đội hình: {cost} vàng', { cost: gold })}
            >
              <TftGoldStackIcon className="w-3.5 h-3.5" />
              {gold}
            </span>
            {traits.map((syn) => (
              <TraitBadge key={syn.trait.apiName} activeTrait={syn} mini className="shrink-0" />
            ))}
          </div>

          {/* Live numbers of the comp's tell, only when the stats API has enough games for them */}
          {stats && sigUnit && sigItem && (
            <p className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-[#C9CDD4]">
              <span className="inline-flex items-center gap-1.5">
                {sigItem.icon && <img src={sigItem.icon} alt="" className="w-5 h-5 rounded-[4px]" />}
                {tx('{unit} with {item}', '{unit} cầm {item}', { unit: locName(sigUnit), item: locName(sigItem) })}
              </span>
              <span className="font-mono-num">
                {tx('Avg', 'TB')} <b className="text-[#F3F4F6]">{stats.avgPlace.toFixed(2)}</b>
              </span>
              <span className="font-mono-num">
                Top 4 <b className="text-[#F3F4F6]">{stats.top4Rate.toFixed(1)}%</b>
              </span>
            </p>
          )}

          <div className="mt-4 flex items-end gap-1 overflow-x-auto">
            {units.map((u) => (
              <ChampPortrait
                key={`${u.champId}-${u.row}-${u.col}`}
                champId={u.champId}
                stars={u.stars}
                items={u.items}
                size="sm9"
                shape="circle"
                showName
                className="shrink-0"
              />
            ))}
          </div>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => onToggle(comp.id)}
            aria-expanded={isOpen}
            aria-controls={`comp-body-${comp.id}`}
            className="h-9 px-3.5 rounded-[8px] bg-white/[0.08] hover:bg-white/[0.12] text-[13px] font-semibold text-[#F3F4F6] inline-flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            {isOpen ? tx('Hide guide', 'Ẩn cách chơi') : tx('How to play', 'Xem cách chơi')}
            <ChevronIcon direction="down" className={`w-3.5 h-3.5 transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`} />
          </button>
          <HintTooltip
            label={isCodeCopied ? tx('Code copied', 'Đã chép mã') : tx('Copy game code', 'Chép mã game')}
            description={tx('In TFT, open Team Planner and paste the code.', 'Trong game, mở Team Planner và dán mã.')}
          >
            <button
              type="button"
              onClick={() => onCopyCode(comp)}
              aria-label={tx('Copy Team Planner code', 'Chép mã đội hình để dán vào game')}
              className={`${iconBtn} ${isCodeCopied ? 'text-[#10B981]' : 'text-[#9CA3AF] hover:bg-white/[0.06] hover:text-white'}`}
            >
              {isCodeCopied ? <CheckIcon className="w-4 h-4" /> : <CopyIcon className="w-4 h-4" />}
            </button>
          </HintTooltip>
          <HintTooltip label={isShareCopied ? tx('Link copied', 'Đã chép link') : tx('Copy link', 'Chép link')}>
            <button
              type="button"
              onClick={() => onShareLink(comp)}
              aria-label={tx('Copy link', 'Chép link')}
              className={`${iconBtn} ${isShareCopied ? 'text-[#10B981]' : 'text-[#9CA3AF] hover:bg-white/[0.06] hover:text-white'}`}
            >
              {isShareCopied ? <CheckIcon className="w-4 h-4" /> : <LinkIcon className="w-4 h-4" />}
            </button>
          </HintTooltip>
        </div>
      </div>

      <AnimatePresence initial={false}>
        {isOpen && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0, transition: { duration: 0.18, ease: [0.4, 0, 0.2, 1] } }}
            transition={{ height: { duration: 0.26, ease: [0.22, 1, 0.36, 1] }, opacity: { duration: 0.2, delay: 0.04 } }}
            id={`comp-body-${comp.id}`}
            className="relative overflow-hidden"
          >
            <CompDetailTabs
              comp={comp}
              lang={lang}
              localized={localized}
              ready={expanded}
              isShareCopied={isShareCopied}
              onShareLink={onShareLink}
              onOpenInBuilder={onOpenInBuilder}
            />
          </motion.div>
        )}
      </AnimatePresence>
    </article>
  );
};

export interface OffbeatCompsSectionProps {
  comps: MetaComp[];
  lang: Language;
  getText: (comp: MetaComp) => { name: string; whenToPlay: string[]; guide: string[] };
  region: StatsRegion;
  rankFilter: string;
  expandedId: string | null;
  copiedCodeId: string | null;
  copiedShareId: string | null;
  onToggle: (id: string) => void;
  onCopyCode: (comp: MetaComp) => void;
  onShareLink: (comp: MetaComp) => void;
  onOpenInBuilder: (units: BoardUnit[], title?: string) => void;
}

export const OffbeatCompsSection: React.FC<OffbeatCompsSectionProps> = ({ comps, getText, ...rest }) => {
  if (comps.length === 0) return null;
  return (
    <section aria-labelledby="offbeat-comps-title" className="pt-10">
      <h2 id="offbeat-comps-title" className="font-tft-display text-[26px] leading-tight text-[#F3F4F6]">
        {tx('Offbeat comps', 'Bài dị')}
      </h2>
      <p className="mt-1 text-[13px] text-[#9CA3AF]">
        {tx(
          'Odd builds from the Chinese server, kept outside the tier list.',
          'Giáo án lạ từ server Trung, nằm ngoài bảng xếp bậc.'
        )}
      </p>
      <div className="mt-4 flex flex-col gap-3">
        {comps.map((comp) => (
          <OffbeatCard
            key={comp.id}
            comp={comp}
            lang={rest.lang}
            localized={getText(comp)}
            region={rest.region}
            rankFilter={rest.rankFilter}
            expanded={rest.expandedId === comp.id}
            isCodeCopied={rest.copiedCodeId === comp.id}
            isShareCopied={rest.copiedShareId === comp.id}
            onToggle={rest.onToggle}
            onCopyCode={rest.onCopyCode}
            onShareLink={rest.onShareLink}
            onOpenInBuilder={rest.onOpenInBuilder}
          />
        ))}
      </div>
    </section>
  );
};
