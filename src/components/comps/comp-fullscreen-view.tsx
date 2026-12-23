import React, { useEffect, useMemo, useRef, useState } from 'react';
import { animate, motion, useReducedMotion, type Variants } from 'framer-motion';
import { calculateSynergies, getCostColor } from '../../data/gameData';
import { useLanguage, type Language } from '../../lib/i18n/LanguageContext';
import { tx } from '../../lib/i18n/tx';
import { hasObservedSample } from '../../lib/observed-stats';
import type { BoardUnit, MetaComp } from '../../types/tft';
import { calculateBoardGoldCost } from '../../utils/tftGold';
import { ChampPortrait } from '../common/ChampPortrait';
import { ChampionImage } from '../common/ChampionImage';
import { TftGoldStackIcon } from '../common/TftIcons';
import { TraitBadge } from '../common/TraitBadge';
import { CheckIcon, CloseIcon, CopyIcon } from '../common/ui-icons';
import { MetallicTierBadge } from '../primitives/MetallicTierBadge';
import { DifficultyBadge, PlaystyleBadge } from './comp-badges';
import { sortUnitsCarryFirst, splitCoreFlexUnits } from './comp-detail-data';
import { CompDetailTabs } from './comp-detail-tabs';
import { PatchTrendChip } from './comp-signals-ui';
import { compCoreRoles, type CompBagFit } from './ItemBagOptimizer';
import { defaultBoardUnits } from './comp-default-board';

export interface CompFullscreenViewProps {
  comp: MetaComp;
  lang: Language;
  localized: { name: string; whenToPlay: string[]; guide: string[] };
  /** Screen rect of the card that opened the view: the view grows out of it and shrinks back into it. */
  originRect: DOMRect | null;
  bagFit?: CompBagFit;
  isCodeCopied: boolean;
  isShareCopied: boolean;
  onCopyCode: (comp: MetaComp) => void;
  onShareLink: (comp: MetaComp) => void;
  onOpenInBuilder: (units: BoardUnit[], title?: string) => void;
  onClose: () => void;
}

/** Strong ease-out used across the view (fast start, long settle), like game menu transitions. */
const EASE_OUT: [number, number, number, number] = [0.16, 1, 0.3, 1];
const EASE_IN_OUT: [number, number, number, number] = [0.65, 0, 0.35, 1];
/** Opening: leaves the card at full speed and brakes hard, so the view is there almost at once. */
const EASE_SNAP: [number, number, number, number] = [0.2, 0.9, 0.25, 1];

/** clip-path that cuts the full-screen shell down to the origin card's rect. */
function insetFromRect(r: DOMRect, radius: number): string {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  return `inset(${Math.max(0, r.top)}px ${Math.max(0, vw - r.right)}px ${Math.max(0, vh - r.bottom)}px ${Math.max(0, r.left)}px round ${radius}px)`;
}
const FULL_INSET = 'inset(0px 0px 0px 0px round 0px)';

/** Big stat that counts up from 0 once the hero has landed (writes the DOM directly: no re-render per frame). */
const CountUpStat: React.FC<{
  value: number | null;
  /** Start value: 0 for rates; 8 for avg place, so it only ever improves on the way to the real number. */
  from?: number;
  decimals: number;
  suffix?: string;
  delay: number;
  reduce: boolean;
}> = ({
  value,
  from = 0,
  decimals,
  suffix = '',
  delay,
  reduce,
}) => {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || value === null) return;
    if (reduce) {
      el.textContent = `${value.toFixed(decimals)}${suffix}`;
      return;
    }
    const controls = animate(from, value, {
      duration: 0.6,
      delay,
      ease: EASE_OUT,
      onUpdate: (v) => {
        el.textContent = `${v.toFixed(decimals)}${suffix}`;
      },
    });
    return () => controls.stop();
  }, [value, from, decimals, suffix, delay, reduce]);
  return <span ref={ref}>{value === null ? '—' : `${(reduce ? value : from).toFixed(decimals)}${suffix}`}</span>;
};

/**
 * Full-screen comp view, opened from the highlight cards above the comp list. It grows out of the
 * clicked card (clip-path), the carry's splash settles in behind the title, the numbers count up and
 * the lineup pops in one unit at a time; the detail tabs mount once the entrance has landed.
 * Esc, the close button and the browser Back button all close it (the page owns the history entry).
 */
export const CompFullscreenView: React.FC<CompFullscreenViewProps> = ({
  comp,
  lang,
  localized,
  originRect,
  bagFit,
  isCodeCopied,
  isShareCopied,
  onCopyCode,
  onShareLink,
  onOpenInBuilder,
  onClose,
}) => {
  const { locName } = useLanguage();
  const reduce = Boolean(useReducedMotion());
  const dialogRef = useRef<HTMLDivElement>(null);
  const scrollerRef = useRef<HTMLDivElement>(null);
  const heroRef = useRef<HTMLElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  // Heavy tab body mounts after the entrance so the reveal stays at 60fps
  const [ready, setReady] = useState(false);
  // Compact title bar once the hero has scrolled away
  const [heroGone, setHeroGone] = useState(false);

  const coreRoles = useMemo(() => compCoreRoles(comp), [comp]);
  // Same board as the tier-list row (comp-default-board.ts)
  const mainUnits = useMemo(() => defaultBoardUnits(comp), [comp]);
  const activeSynergies = useMemo(() => calculateSynergies(mainUnits).filter((s) => s.style > 0), [mainUnits]);
  const sortedUnits = useMemo(
    () => sortUnitsCarryFirst(mainUnits, coreRoles.primaryCarry?.champId),
    [mainUnits, coreRoles.primaryCarry]
  );
  const { coreUnits, flexUnits } = useMemo(
    () => splitCoreFlexUnits(comp, sortedUnits, coreRoles.primaryCarry?.champId, coreRoles.primaryTank?.champId),
    [comp, sortedUnits, coreRoles.primaryCarry, coreRoles.primaryTank]
  );
  const goldCost = useMemo(() => calculateBoardGoldCost(mainUnits), [mainUnits]);
  const observed = hasObservedSample(comp);
  const carryCost = getCostColor(coreRoles.carryChamp?.cost ?? 4);

  // The page's scroll is NOT locked: the dialog covers the whole viewport with an opaque shell whose own
  // scroller has overscroll-behavior: contain, so wheel and touch never reach the page behind. Toggling
  // overflow on <html>/<body> made Chrome drop the scrollbar lane (scrollbar-gutter or not), and the
  // fixed backdrop, the corner button and centred content all jumped a few pixels as the dialog opened.
  useEffect(() => {
    const prevFocus = document.activeElement as HTMLElement | null;
    closeRef.current?.focus({ preventScroll: true });
    // The heavy tab content mounts when the opening animation ends (onAnimationComplete on the shell);
    // this is only a fallback. Mounting it at 260 ms, inside the 300 ms grow, stalled its last frames.
    const t = window.setTimeout(() => setReady(true), reduce ? 0 : 600);
    return () => {
      window.clearTimeout(t);
      prevFocus?.focus?.({ preventScroll: true });
    };
  }, [reduce]);

  // Esc closes; Tab stays inside the dialog
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        // A select / tooltip that handles Esc itself has already stopped it
        if (!e.defaultPrevented) onClose();
        return;
      }
      if (e.key !== 'Tab' || !dialogRef.current) return;
      const focusables = [
        ...dialogRef.current.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"]), input, select'
        ),
      ].filter((el) => el.offsetParent !== null);
      if (focusables.length === 0) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  useEffect(() => {
    const hero = heroRef.current;
    const root = scrollerRef.current;
    if (!hero || !root || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(([entry]) => setHeroGone(!entry.isIntersecting), {
      root,
      rootMargin: '-64px 0px 0px 0px',
      threshold: 0,
    });
    io.observe(hero);
    return () => io.disconnect();
  }, []);

  // ---- motion
  const fromInset = originRect && !reduce ? insetFromRect(originRect, 8) : null;
  const shell = fromInset
    ? {
        initial: { clipPath: fromInset },
        animate: { clipPath: FULL_INSET, transition: { duration: 0.3, ease: EASE_SNAP } },
        exit: { clipPath: fromInset, transition: { duration: 0.22, ease: EASE_IN_OUT } },
      }
    : {
        initial: { opacity: 0, scale: reduce ? 1 : 0.98 },
        animate: { opacity: 1, scale: 1, transition: { duration: 0.18, ease: EASE_OUT } },
        exit: { opacity: 0, scale: reduce ? 1 : 0.98, transition: { duration: 0.14, ease: EASE_IN_OUT } },
      };
  const baseDelay = fromInset ? 0.08 : 0.03;
  const rise: Variants = {
    hidden: { opacity: 0, y: reduce ? 0 : 18 },
    show: (i: number = 0) => ({
      opacity: 1,
      y: 0,
      transition: { duration: 0.34, delay: baseDelay + i * 0.035, ease: EASE_OUT },
    }),
  };
  const pop: Variants = {
    hidden: { opacity: 0, scale: reduce ? 1 : 0.55, y: reduce ? 0 : 14 },
    show: (i: number = 0) => ({
      opacity: 1,
      scale: 1,
      y: 0,
      transition: { type: 'spring', stiffness: 520, damping: 26, mass: 0.7, delay: baseDelay + 0.1 + i * 0.022 },
    }),
  };

  const stats = [
    { k: tx('Avg place', 'Hạng TB'), v: observed ? comp.avgPlace : null, from: 8, d: 2, s: '', hot: observed && comp.avgPlace <= 4.15 },
    { k: 'Top 4', v: observed ? comp.top4Rate : null, d: 1, s: '%' },
    { k: tx('Win', 'Top 1'), v: observed ? comp.winRate : null, d: 1, s: '%' },
    { k: tx('Pick', 'Tỉ lệ chọn'), v: observed ? comp.pickRate : null, d: 1, s: '%' },
  ];

  const titleId = `fs-comp-title-${comp.id}`;
  let unitIdx = 0;
  const renderUnit = (u: BoardUnit, dim: boolean) => (
    <motion.div key={`${u.champId}-${u.row}-${u.col}`} variants={pop} custom={unitIdx++} className="shrink-0">
      <ChampPortrait
        champId={u.champId}
        stars={u.stars}
        items={u.items}
        luxElement={u.luxElement}
        size="md"
        shape="circle"
        showName
        className={dim ? 'opacity-80' : ''}
      />
    </motion.div>
  );

  return (
    <motion.div
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      className="fixed inset-0 z-[120]"
      initial={{ opacity: 1 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 1, transition: { duration: 0.22 } }}
    >
      {/* Scrim behind the growing shell: the page dims while the card opens */}
      <motion.div
        aria-hidden="true"
        className="absolute inset-0 bg-[#07080B]/80"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1, transition: { duration: 0.2 } }}
        exit={{ opacity: 0, transition: { duration: 0.2 } }}
        onClick={onClose}
      />

      <motion.div
        ref={scrollerRef}
        {...shell}
        onAnimationComplete={() => setReady(true)}
        // Gutter reserved from the first frame: the content grows once `ready` flips, and a scrollbar
        // appearing then would nudge everything inside sideways
        className="absolute inset-0 overflow-y-auto overscroll-contain [scrollbar-gutter:stable] bg-[#111318] will-change-[clip-path]"
      >
        {/* ---------- Header: title, numbers and lineup on one screen; the carry's splash is a faded band on
            the right (same treatment as the comp rows), never a half-screen picture ---------- */}
        <header ref={heroRef} className="relative isolate overflow-hidden">
          {coreRoles.carryChamp && (
            <motion.div
              aria-hidden="true"
              className="absolute inset-y-0 right-0 w-full lg:w-[62%] lg:max-w-[960px] -z-10"
              style={{
                maskImage: 'linear-gradient(to right, transparent 0%, #000 55%)',
                WebkitMaskImage: 'linear-gradient(to right, transparent 0%, #000 55%)',
              }}
              initial={{ opacity: 0, scale: reduce ? 1 : 1.12 }}
              animate={{ opacity: 1, scale: 1, transition: { opacity: { duration: 0.3 }, scale: { duration: 1.2, ease: EASE_OUT } } }}
            >
              <ChampionImage
                championId={coreRoles.carryChamp.apiName}
                kind="hero"
                hideMissing
                alt=""
                decoding="async"
                className="w-full h-full object-cover object-[50%_28%] opacity-[0.22]"
              />
            </motion.div>
          )}
          {/* Fades the band into the canvas at the bottom, with a faint wash in the carry's cost colour */}
          <div
            aria-hidden="true"
            className="absolute inset-0 -z-10"
            style={{
              background: `linear-gradient(to top, #111318 0%, rgba(17,19,24,0) 45%), linear-gradient(to top, ${carryCost.border}1f 0%, transparent 55%)`,
            }}
          />

          <div className="w-full max-w-[1440px] mx-auto pl-4 sm:pl-6 lg:pl-8 pr-16 sm:pr-20 pt-5 sm:pt-6 pb-4">
            <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-x-8 gap-y-4">
              <motion.div className="min-w-0 flex-1" initial="hidden" animate="show">
                <div className="flex items-center gap-3 min-w-0">
                  <motion.span
                    initial={{ scale: reduce ? 1 : 0, rotate: reduce ? 0 : -12 }}
                    animate={{ scale: 1, rotate: 0 }}
                    transition={{ type: 'spring', stiffness: 460, damping: 18, delay: baseDelay }}
                    className="inline-flex shrink-0"
                  >
                    <MetallicTierBadge tier={comp.tier} size="xl" />
                  </motion.span>
                  {/* Title wipes in left to right, like a game banner */}
                  <motion.h2
                    id={titleId}
                    className="min-w-0 font-tft-display text-[24px] sm:text-[30px] lg:text-[34px] leading-[1.1] text-white break-words"
                    initial={{ clipPath: reduce ? FULL_INSET : 'inset(0px 100% 0px 0px)', x: reduce ? 0 : -12 }}
                    animate={{ clipPath: 'inset(0px 0% 0px 0px)', x: 0 }}
                    transition={{ duration: 0.38, delay: baseDelay + 0.03, ease: EASE_OUT }}
                  >
                    {localized.name}
                  </motion.h2>
                </div>

                <motion.div variants={rise} custom={1} className="mt-2.5 flex flex-wrap items-center gap-x-2 gap-y-1.5">
                  <PlaystyleBadge playstyle={comp.playstyle} levelBoards={comp.levelBoards} />
                  <DifficultyBadge difficulty={comp.difficulty} />
                  <span
                    className="inline-flex items-center gap-1 text-[12px] font-mono-num text-[#F5C451]"
                    title={tx('Total board cost: {cost} gold', 'Tổng giá đội hình: {cost} vàng', { cost: goldCost })}
                  >
                    <TftGoldStackIcon className="w-4 h-4" />
                    {goldCost}
                  </span>
                  {comp.patchTrend && <PatchTrendChip trend={comp.patchTrend} />}
                  <span aria-hidden="true" className="w-1" />
                  {activeSynergies.map((syn, i) => (
                    <motion.span key={syn.trait.apiName} variants={pop} custom={i * 0.5} className="inline-flex">
                      <TraitBadge activeTrait={syn} mini />
                    </motion.span>
                  ))}
                </motion.div>
              </motion.div>

              {/* Numbers count in; "—" until the comp has ranked games */}
              <motion.dl
                initial="hidden"
                animate="show"
                className="grid grid-cols-4 gap-x-5 sm:gap-x-7 shrink-0"
                title={observed ? undefined : tx('Waiting for ranked games this set', 'Đang chờ trận rank mùa này')}
              >
                {stats.map((m, i) => (
                  <motion.div key={m.k} variants={rise} custom={i + 1} className="lg:text-right">
                    <dt className="text-[11px] sm:text-[12px] text-[#9CA3AF] whitespace-nowrap">{m.k}</dt>
                    <dd
                      className={`mt-1 font-mono-num font-bold leading-none text-[22px] sm:text-[26px] ${
                        m.hot ? 'text-[#D4A853]' : 'text-white'
                      }`}
                    >
                      <CountUpStat value={m.v} from={m.from} decimals={m.d} suffix={m.s} delay={baseDelay + 0.05 + i * 0.035} reduce={reduce} />
                    </dd>
                  </motion.div>
                ))}
              </motion.dl>
            </div>

            {/* Lineup (Core | Flex) + paste-in-game code */}
            <motion.section initial="hidden" animate="show" className="mt-4 flex flex-wrap items-end justify-between gap-x-4 gap-y-3">
              <div className="flex items-end gap-6 overflow-x-auto max-w-full pb-1">
                <div className="shrink-0">
                  <motion.div variants={rise} custom={2} className="mb-1 text-[11px] text-[#9CA3AF]">
                    {tx('Core', 'Tướng chính')}
                  </motion.div>
                  <div className="flex items-end gap-1.5">{coreUnits.map((u) => renderUnit(u, false))}</div>
                </div>
                {flexUnits.length > 0 && (
                  <div className="shrink-0">
                    <motion.div variants={rise} custom={3} className="mb-1 text-[11px] text-[#9CA3AF]">
                      {tx('Swappable', 'Có thể thay')}
                    </motion.div>
                    <div className="flex items-end gap-1.5">{flexUnits.map((u) => renderUnit(u, true))}</div>
                  </div>
                )}
              </div>

              <motion.button
                variants={rise}
                custom={4}
                type="button"
                onClick={() => onCopyCode(comp)}
                className="h-8 px-3 rounded-[8px] bg-[#1F222B] hover:bg-[#262A34] text-[12px] font-semibold text-[#E5E7EB] inline-flex items-center gap-2 cursor-pointer transition-colors shrink-0"
                aria-label={tx('Copy Team Planner code', 'Chép mã đội hình để dán vào game')}
              >
                {isCodeCopied ? <CheckIcon className="w-4 h-4 text-[#10B981]" /> : <CopyIcon className="w-4 h-4 text-[#9CA3AF]" />}
                <span>{isCodeCopied ? tx('Code copied', 'Đã chép mã') : tx('Copy game code', 'Chép mã game')}</span>
              </motion.button>
            </motion.section>
          </div>
        </header>

        {/* ---------- Detail tabs ---------- */}
        <div className="w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 pb-16">

          <motion.div
            className="mt-1 rounded-[12px] overflow-hidden bg-[#1A1D24]"
            initial={{ opacity: 0, y: reduce ? 0 : 24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3, delay: baseDelay + 0.12, ease: EASE_OUT }}
          >
            <CompDetailTabs
              comp={comp}
              lang={lang}
              localized={localized}
              bagFit={bagFit}
              ready={ready}
              isShareCopied={isShareCopied}
              onShareLink={onShareLink}
              onOpenInBuilder={onOpenInBuilder}
              variant="fullscreen"
            />
          </motion.div>
        </div>
      </motion.div>

      {/* Compact title bar once the hero is scrolled away (inside the dialog, above the scroller) */}
      <motion.div
        aria-hidden={!heroGone}
        className="absolute top-0 inset-x-0 z-10 h-14 bg-[#111318]/92 backdrop-blur-md pointer-events-none"
        initial={false}
        animate={{ y: heroGone ? 0 : -64, opacity: heroGone ? 1 : 0 }}
        exit={{ opacity: 0, transition: { duration: 0.12 } }}
        transition={{ duration: 0.24, ease: EASE_OUT }}
      >
        <div className="h-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 pr-16 flex items-center gap-2.5 min-w-0">
          <MetallicTierBadge tier={comp.tier} size="md" />
          {coreRoles.carryChamp && (
            <span className="text-[12px] text-[#9CA3AF] shrink-0 hidden sm:inline">{locName(coreRoles.carryChamp)}</span>
          )}
          <span className="font-tft-display text-[18px] text-white truncate">{localized.name}</span>
        </div>
      </motion.div>

      {/* Close: always on top, spins in after the shell lands */}
      <motion.button
        ref={closeRef}
        type="button"
        onClick={onClose}
        aria-label={tx('Close', 'Đóng')}
        title={tx('Close (Esc)', 'Đóng (Esc)')}
        className="absolute top-2.5 right-3 sm:right-4 z-20 w-10 h-10 rounded-full bg-black/45 hover:bg-black/70 text-white inline-flex items-center justify-center cursor-pointer backdrop-blur-sm transition-colors outline-none focus-visible:ring-1 focus-visible:ring-white/70"
        initial={{ opacity: 0, rotate: reduce ? 0 : -90, scale: reduce ? 1 : 0.6 }}
        animate={{ opacity: 1, rotate: 0, scale: 1 }}
        exit={{ opacity: 0, scale: reduce ? 1 : 0.6, transition: { duration: 0.14 } }}
        transition={{ type: 'spring', stiffness: 480, damping: 26, delay: baseDelay + 0.04 }}
        whileTap={{ scale: 0.92 }}
      >
        <CloseIcon className="w-5 h-5" />
      </motion.button>
    </motion.div>
  );
};
