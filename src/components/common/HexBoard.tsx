import { ChampionImage } from './ChampionImage';
import { UnlockBadge } from './UnlockBadge';
import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  AnimatePresence,
  animate,
  motion,
  useMotionValue,
  useReducedMotion,
  type Variants,
} from 'framer-motion';
import {
  champById,
  itemById,
  getCostFill,
} from '../../data/gameData';
import { useLanguage } from '../../lib/i18n/LanguageContext';
import { tx } from '../../lib/i18n/tx';
import type { BoardUnit } from '../../types/tft';
import { getExactCostPalette } from './ChampPortrait';
import { ChampionTooltipTrigger, ItemTooltipTrigger } from './TftTooltip';

/** Where a dragged piece was let go (viewport px): the unit that lands on that hex settles from there. */
export interface HexLanding {
  row: number;
  col: number;
  x: number;
  y: number;
}

/**
 * Drag and drop, handed in by the page that edits (builder/board-drag.tsx): the boards that only show a comp then
 * never load the drag library.
 */
export type HexCellDnd = React.FC<{
  row: number;
  col: number;
  champId?: string;
  children: (dnd: HexCellBinding) => React.ReactNode;
}>;
export interface HexCellBinding {
  ref?: (el: HTMLElement | null) => void;
  handlers?: Record<string, unknown>;
  /** This hex's unit is in the player's hand */
  dragging?: boolean;
  /** The piece in the hand would land here */
  target?: boolean;
}
const NO_DND: HexCellBinding = {};

export interface HexBoardProps {
  units: BoardUnit[];
  interactive?: boolean;
  selectedHex?: { row: number; col: number } | null;
  onHexClick?: (row: number, col: number) => void;
  onRightClickHex?: (row: number, col: number) => void;
  cellDnd?: HexCellDnd;
  landing?: React.RefObject<HexLanding | null>;
  compact?: boolean;
  arenaSkin?: boolean;
  /** A unit that lands on a hex (new unit, or a different one) pops in; units that stay put don't move. */
  animateUnits?: boolean;
  /**
   * Live editing (team builder): a unit you place pops in, one you remove shrinks away, one you
   * move or swap glides to its new hex, a new item pops onto its owner. No stagger, no delay.
   */
  animateEdits?: boolean;
  /**
   * The builder's board: larger hexes from xl up, tiles with a lit rim instead of a flat fill and a "+" each, drawn
   * stars. Boards that only show a comp keep the quiet look.
   */
  tiles?: boolean;
  className?: string;
}

const ROWS = [0, 1, 2, 3] as const;
const COLS = [0, 1, 2, 3, 4, 5, 6] as const;

const cellId = (row: number, col: number) => `${row}-${col}`;

interface KeyedUnits {
  byCell: Map<string, string>;
  byKey: Map<string, { row: number; col: number }>;
}

/** Identity that follows a unit across edits: its champion id, plus a suffix for a second copy. */
function keyUnits(units: BoardUnit[]): KeyedUnits {
  const seen = new Map<string, number>();
  const byCell = new Map<string, string>();
  const byKey = new Map<string, { row: number; col: number }>();
  for (const u of units) {
    const n = seen.get(u.champId) ?? 0;
    seen.set(u.champId, n + 1);
    const key = n === 0 ? u.champId : `${u.champId}~${n}`;
    byCell.set(cellId(u.row, u.col), key);
    byKey.set(key, { row: u.row, col: u.col });
  }
  return { byCell, byKey };
}

/**
 * Phone hex width (px) that fits the space the board's host gives it: a row spans 7.5 hexes plus
 * 6.5 phone gaps of 3px, inside the board's own horizontal padding. From sm up the hexes have fixed
 * sizes and ignore --hx, so this only matters below 640px. Null until measured.
 */
function useFittedHexWidth(gridRef: React.RefObject<HTMLDivElement | null>, cap: number): number | null {
  const [hx, setHx] = useState<number | null>(null);
  useLayoutEffect(() => {
    const board = gridRef.current?.parentElement;
    const host = board?.parentElement;
    if (!board || !host || typeof ResizeObserver === 'undefined') return;
    const px = (v: string) => parseFloat(v) || 0;
    const measure = () => {
      const hs = getComputedStyle(host);
      const bs = getComputedStyle(board);
      const room =
        host.clientWidth - px(hs.paddingLeft) - px(hs.paddingRight) - px(bs.paddingLeft) - px(bs.paddingRight);
      if (room <= 0) return;
      // A row spans 7.5 hexes + 6.5 gaps of 3px (the phone --hg)
      const next = Math.floor(Math.min(cap, (room - 6.5 * 3) / 7.5) * 10) / 10;
      setHx((prev) => (prev === next ? prev : next));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(host);
    return () => ro.disconnect();
  }, [gridRef, cap]);
  return hx;
}

const POP_SPRING = { type: 'spring', stiffness: 500, damping: 30 } as const;
const GLIDE_SPRING = { type: 'spring', stiffness: 620, damping: 42 } as const;

type LeaveKind = 'moved' | 'removed';

/** A unit that moved is already drawn at its new hex: its old copy must vanish at once, not fade. */
const leaveVariants: Variants = {
  leave: (kind: LeaveKind) =>
    kind === 'moved'
      ? { opacity: 0, transition: { duration: 0 } }
      : { opacity: 0, scale: 0.7, transition: { duration: 0.14, ease: 'easeOut' } },
};

/** The unit's whole visual (hex, badges, items) as one animated layer inside its cell. */
const UnitLayer: React.FC<{
  enter: boolean;
  delay: number;
  glideFrom?: { row: number; col: number };
  /** Dropped by hand: settle from the point of release instead of popping in or crossing the board again */
  dropFrom?: { x: number; y: number };
  getCenter: (row: number, col: number) => { x: number; y: number } | null;
  children: React.ReactNode;
}> = ({ enter, delay, glideFrom, dropFrom, getCenter, children }) => {
  const ref = useRef<HTMLDivElement>(null);
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const reduce = useReducedMotion();

  // Moved unit: start where it was (offset between the two hex centers), spring to rest.
  // Layout effect = before paint, so the first frame already shows the old position.
  useLayoutEffect(() => {
    if (reduce || !ref.current) return;
    const from = dropFrom ?? (glideFrom ? getCenter(glideFrom.row, glideFrom.col) : null);
    if (!from) return;
    const here = ref.current.getBoundingClientRect();
    x.set(from.x - (here.left + here.width / 2));
    y.set(from.y - (here.top + here.height / 2));
    const ax = animate(x, 0, GLIDE_SPRING);
    const ay = animate(y, 0, GLIDE_SPRING);
    return () => {
      ax.stop();
      ay.stop();
    };
    // Mount only: later renders of the same unit must not replay the glide
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <motion.div
      ref={ref}
      style={{ x, y }}
      className="absolute inset-0 flex items-center justify-center"
      initial={dropFrom ? { opacity: 1, scale: 1.12 } : enter ? { opacity: 0, scale: 0.6 } : false}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ ...POP_SPRING, delay }}
      variants={leaveVariants}
      exit="leave"
    >
      {children}
    </motion.div>
  );
};

/**
 * True once the owner has been on screen for a frame. Things that appear later (a new item, a
 * star-up) animate; things that arrive together with their unit (initial load, a move) do not.
 */
function useSettled(): React.MutableRefObject<boolean> {
  const settled = useRef(false);
  useEffect(() => {
    settled.current = true;
  }, []);
  return settled;
}

// Sized from the hex on small boards (phones: ~29px hexes), where two 3★ units side by side read as one row of six stars
const UnitStars: React.FC<{ stars: number; pop: boolean; drawn?: boolean }> = ({ stars, pop, drawn = false }) => {
  const settled = useSettled();
  return (
    <motion.div
      key={stars}
      initial={pop && settled.current ? { scale: 1.6, opacity: 0.4 } : false}
      animate={{ scale: 1, opacity: 1 }}
      transition={POP_SPRING}
      className={`absolute ${drawn ? 'top-[calc(var(--hw)*0.09)]' : '-top-[7px]'} left-1/2 -translate-x-1/2 z-20 text-[length:clamp(8px,calc(var(--hw)*0.24),10px)] leading-none tracking-[clamp(0px,calc((var(--hw)-32px)*0.1),1px)] font-bold whitespace-nowrap pointer-events-none ${
        stars === 3 ? 'text-[#F5C451]' : 'text-[#E2E8F0]'
      }`}
      style={{ textShadow: '0 1px 3px rgba(0,0,0,0.95), 0 0 2px #000' }}
    >
      {drawn ? (
        <span className="flex [filter:drop-shadow(0_1px_1px_rgba(0,0,0,0.9))]">
          {Array.from({ length: stars }, (_, i) => (
            <svg
              key={i}
              viewBox="0 0 20 20"
              aria-hidden="true"
              className="-mx-[0.5px] h-[clamp(9px,calc(var(--hw)*0.21),15px)] w-[clamp(9px,calc(var(--hw)*0.21),15px)]"
            >
              <path
                d="M10 1.2l2.6 5.6 6.1.8-4.5 4.2 1.2 6.1L10 14.9l-5.4 3 1.2-6.1L1.3 7.6l6.1-.8z"
                fill={stars === 3 ? '#FFC93C' : '#DCE3EC'}
                stroke="#0E1015"
                strokeWidth="1.6"
                strokeLinejoin="round"
                paintOrder="stroke"
              />
            </svg>
          ))}
        </span>
      ) : (
        '★'.repeat(stars)
      )}
    </motion.div>
  );
};

const UnitItems: React.FC<{ items: string[]; pop: boolean; inset?: boolean; locName: (entity?: { name: string; nameEn?: string } | null) => string }> = ({
  items,
  pop,
  inset = false,
  locName,
}) => {
  const settled = useSettled();
  return (
    // Inside the hex's lower body: icons are 27% of the hex width and start at 54% of its height, so
    // their bottom edge (77%) is where the hex is still 90% wide — the row (81% + 4px) always fits
    <div className="absolute top-[54%] left-1/2 -translate-x-1/2 z-20 flex items-center justify-center gap-[2px]">
      {items.slice(0, 3).map((itemId, idx) => {
        const it = itemById.get(itemId);
        if (!it) return null;
        return (
          <ItemTooltipTrigger key={`${itemId}-${idx}`} itemId={itemId}>
            <motion.img
              src={it.icon}
              alt={locName(it)}
              className={`${
                inset ? 'w-[calc(var(--hw)*0.25)] h-[calc(var(--hw)*0.25)]' : 'w-[calc(var(--hw)*0.27)] h-[calc(var(--hw)*0.27)]'
              } ${inset ? 'rounded-[max(2px,calc(var(--hw)*0.05))]' : 'rounded-[3px]'} bg-[#111318] object-cover ring-1 ring-black/70`}
              initial={pop && settled.current ? { scale: 0.3, opacity: 0 } : false}
              animate={{ scale: 1, opacity: 1 }}
              transition={POP_SPRING}
            />
          </ItemTooltipTrigger>
        );
      })}
    </div>
  );
};

export const HexBoard: React.FC<HexBoardProps> = ({
  units,
  interactive = false,
  selectedHex = null,
  onHexClick,
  onRightClickHex,
  cellDnd: CellDnd,
  landing,
  compact = false,
  arenaSkin = true,
  animateUnits = false,
  animateEdits = false,
  tiles = false,
  className = '',
}) => {
  const { locName } = useLanguage();

  // Edit animations: who is who across renders (see keyUnits), the last committed layout, and each
  // hex's DOM node so a moved unit can start from where it was.
  const keyed = useMemo(() => keyUnits(units), [units]);
  const prevKeyed = useRef<KeyedUnits | null>(null);
  // Read during render: the unit that lands needs it on its first frame. Cleared once that frame is committed.
  const drop = landing?.current ?? null;
  useLayoutEffect(() => {
    prevKeyed.current = keyed;
    if (landing) landing.current = null;
  });
  const cellEls = useRef(new Map<string, HTMLDivElement>());
  const getCenter = useCallback((row: number, col: number) => {
    const el = cellEls.current.get(cellId(row, col));
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  }, []);

  const prev = animateEdits ? prevKeyed.current : null;
  let enteringCount = 0;
  if (prev) for (const key of keyed.byKey.keys()) if (!prev.byKey.has(key)) enteringCount++;

  const unitAt = (row: number, col: number) =>
    units.find((u) => u.row === row && u.col === col);

  // True honeycomb, the way MetaTFT / Blitz draw it. Every hex is a regular pointy-top hexagon:
  // height = width × 1.1547 (2/√3). Neighbours in a row sit one gap apart; odd rows shift half a pitch;
  // rows overlap by the hexes' top/bottom quarter so the diagonal gap equals the side gap:
  //   row pitch = 0.75 × height + 0.866 × gap  →  margin-top = 0.866 × gap − 0.2887 × width.
  // --hw (hex width) and --hg (gap) drive it all; below 640px --hw follows --hx (fitted to the space).
  // Stars sit just above the top tip (in the notch between the two hexes above) and items inside the
  // hex's lower body, so nothing pokes into a neighbour and rows can lock together.
  const sizeVars = compact
    ? '[--hw:var(--hx)] sm:[--hw:48px] [--hg:3px] sm:[--hg:5px]'
    : tiles
      ? '[--hw:var(--hx)] sm:[--hw:56px] xl:[--hw:70px] [--hg:3px] sm:[--hg:4px]'
      : '[--hw:var(--hx)] sm:[--hw:56px] xl:[--hw:60px] [--hg:3px] sm:[--hg:5px]';
  const hexW = 'w-[var(--hw)]';
  const hexH = 'h-[calc(var(--hw)*1.1547)]';
  const oddOffset = 'ml-[calc((var(--hw)+var(--hg))/2)]';
  const rowOverlap = 'mt-[calc(var(--hg)*0.866_-_var(--hw)*0.2887)]';
  // The vw guess can't know how much padding the page wraps around the board (the comp page nests
  // two padded wells), so the hex width is re-fitted to the real space the board's host leaves.
  const gridRef = useRef<HTMLDivElement>(null);
  const fitHx = useFittedHexWidth(gridRef, compact ? 44 : 48);
  const fluidHex = {
    '--hx':
      fitHx != null
        ? `${fitHx}px`
        : compact
          ? 'min(44px, calc((100vw - 112px) / 7.5))'
          : 'min(48px, calc((100vw - 112px) / 7.5))',
  } as React.CSSProperties;

  const hexGrid = (
    <div ref={gridRef} className={`relative z-10 inline-flex flex-col items-start select-none ${sizeVars}`} style={fluidHex}>
      {ROWS.map((row) => (
        <div
          key={row}
          className={`flex items-center gap-[var(--hg)] ${row > 0 ? rowOverlap : ''} ${
            row % 2 === 1 ? oddOffset : ''
          }`}
        >
          {COLS.map((col) => {
            const unit = unitAt(row, col);
            const champ = unit ? champById.get(unit.champId) : undefined;
            const isSelected = selectedHex?.row === row && selectedHex?.col === col;
            const costPalette = champ ? getExactCostPalette(champ.cost) : null;

            const champDisplayName = champ ? locName(champ) : '';

            const id = cellId(row, col);
            const unitKey = keyed.byCell.get(id);
            const prevPos = prev && unitKey ? prev.byKey.get(unitKey) : undefined;
            const entering = Boolean(prev && unitKey && !prevPos);
            const glideFrom =
              prevPos && (prevPos.row !== row || prevPos.col !== col) ? prevPos : undefined;
            // Whatever was in this hex last time: moved elsewhere (vanish at once) or really gone (shrink away)
            const prevKeyHere = prev?.byCell.get(id);
            const nowAt = prevKeyHere ? keyed.byKey.get(prevKeyHere) : undefined;
            const leaving: LeaveKind =
              nowAt && (nowAt.row !== row || nowAt.col !== col) ? 'moved' : 'removed';
            // Loading a whole comp: stagger the pops a little; a single placement pops straight away
            const popDelay = enteringCount > 2 ? Math.min(row * 7 + col, 27) * 0.012 : 0;

            const hexPolygon = champ ? (
              <div
                // What "Chép mã game" flies into its button (lib/ui/fly-faces.ts)
                data-face={champ.apiName}
                className="w-full h-full hex-clip flex items-center justify-center transition-[background-color] duration-150 group-data-[drop]/hex:!bg-[#F3F4F6]"
                style={{
                  // The frame always says the cost. "Selected" is the white ring outside it: gold read as a 5-cost
                  background: costPalette ? getCostFill(champ.cost) : '#7A8699',
                  padding: tiles ? 'max(2px, calc(var(--hw) * 0.045))' : '2px',
                }}
              >
                <div className="w-full h-full hex-clip bg-[#181B22] relative flex items-center justify-center overflow-hidden">
                  <ChampionImage
                    championId={champ.apiName}
                    kind="board"
                    alt={champDisplayName}
                    className="w-full h-full object-cover scale-105 pointer-events-none"
                  />

                </div>
              </div>
            ) : tiles ? (
              /* Builder tile: a rim lit from above around a sunken face, like the game's bench and board slots */
              <div
                className={`hex-clip h-full w-full p-[1.5px] transition-[filter] duration-150 group-hover/hex:brightness-125 ${
                  isSelected
                    ? 'bg-[#5B6475]'
                    : 'bg-[linear-gradient(180deg,#414857_0%,#2A2F3A_45%,#1F232C_100%)] group-data-[drop]/hex:bg-none group-data-[drop]/hex:bg-[#F3F4F6]'
                }`}
              >
                <div className="hex-clip h-full w-full bg-[linear-gradient(180deg,#161920_0%,#1C2028_55%,#232832_100%)] group-data-[drop]/hex:bg-none group-data-[drop]/hex:bg-[#3A4150]" />
              </div>
            ) : (
              /* Empty tile: a flat filled hex, no outline. Hover / drop target / selected only lift the fill. */
              <div
                className={`w-full h-full hex-clip relative flex items-center justify-center transition-colors duration-150 ${
                  isSelected
                    ? 'bg-[#3A4150]'
                    : interactive
                      ? 'bg-[#22262E] group-hover/hex:bg-[#2C313B] group-data-[drop]/hex:bg-[#2CEAA3]/30'
                      : 'bg-[#1E2128]'
                }`}
              >
                {interactive && (
                  <span
                    className={`relative z-10 text-[12px] leading-none font-mono-num transition-colors pointer-events-none ${
                      isSelected ? 'text-white' : 'text-[#6B7280] group-hover/hex:text-[#D1D5DB]'
                    }`}
                  >
                    +
                  </span>
                )}
              </div>
            );

            const unitCore =
              unit && champ ? (
                <ChampionTooltipTrigger
                  champId={unit.champId}
                  stars={unit.stars}
                  items={unit.items}
                  luxElement={unit.luxElement}
                >
                  {hexPolygon}
                </ChampionTooltipTrigger>
              ) : (
                hexPolygon
              );

            const unitOverlays = (
              <>
                {/* Top apex exclusively reserved for clean floating star badge and 2-slot indicator */}
                {unit && unit.stars > 1 && <UnitStars stars={unit.stars} pop={animateEdits} drawn={tiles} />}

                {/* Side badges sit on the hex's left / right edge, clear of the stars (top tip) and items (bottom) */}
                {champ && champ.slots === 2 && (
                  <div className="absolute top-1/2 -translate-y-1/2 -right-1.5 z-20 px-1 rounded-[3px] bg-[#F43F5E] text-white text-[8px] font-bold font-mono-num leading-[12px] pointer-events-none">
                    {tx('2SL', '2 Ô')}
                  </div>
                )}

                {/* Unlock-only champion (Set 19 unlocks): it never shows in the shop until its quest is done */}
                {champ && champ.unlockCondition && (
                  <UnlockBadge className="absolute top-1/2 -translate-y-1/2 -left-1.5 z-20 w-[18px] h-[18px]" />
                )}

                {/* Equipped items row */}
                {unit && unit.items.length > 0 && (
                  <UnitItems items={unit.items} pop={animateEdits} inset={tiles} locName={locName} />
                )}
                {/* No nameplate: it covered the face; the tooltip (hover / tap) names the unit and its Lux element */}
              </>
            );

            const cell = (dnd: HexCellBinding) => (
              <div
                key={id}
                {...dnd.handlers}
                ref={(el) => {
                  if (el) cellEls.current.set(id, el);
                  else cellEls.current.delete(id);
                  dnd.ref?.(el);
                }}
                data-hex-cell={interactive ? '' : undefined}
                data-tft-unit-anchor={unit && champ ? 'true' : undefined}
                data-drop={dnd.target ? '' : undefined}
                data-held={dnd.dragging ? '' : undefined}
                onClick={() => onHexClick && onHexClick(row, col)}
                // Keyboard: each hex is a button while editing (Enter/Space = click, Delete = remove)
                role={interactive ? 'button' : undefined}
                tabIndex={interactive ? 0 : undefined}
                aria-pressed={interactive ? isSelected : undefined}
                aria-label={
                  interactive
                    ? champ
                      ? tx('{name} {stars}★, hex {row}-{col}', '{name} {stars}★, ô {row}-{col}', {
                          name: champDisplayName,
                          stars: unit?.stars ?? 1,
                          row: row + 1,
                          col: col + 1,
                        })
                      : tx('Empty hex {row}-{col}', 'Ô trống {row}-{col}', { row: row + 1, col: col + 1 })
                    : undefined
                }
                onKeyDown={(e) => {
                  if (!interactive) return;
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onHexClick?.(row, col);
                  } else if ((e.key === 'Delete' || e.key === 'Backspace') && unit && onRightClickHex) {
                    e.preventDefault();
                    onRightClickHex(row, col);
                  }
                }}
                onContextMenu={(e) => {
                  if (onRightClickHex) {
                    e.preventDefault();
                    // Android sends this for a long press too: holding a unit to drag it must not remove it
                    if ((e.nativeEvent as PointerEvent).pointerType !== 'touch') onRightClickHex(row, col);
                  }
                }}
                className={`group/hex relative ${hexW} ${hexH} flex items-center justify-center transition-transform duration-150 ease-out ${
                  interactive
                    ? 'cursor-pointer [-webkit-touch-callout:none] data-[held]:opacity-35 hover:z-30 hover:scale-105 active:scale-[0.96] focus-visible:z-30 data-[drop]:z-30 data-[drop]:scale-110 outline-none'
                    : ''
                } ${isSelected ? 'z-20' : ''}`}
              >
                {/* Selected (or keyboard focus): a white hex ring in the gap around the tile, split from the cost frame by a dark line */}
                {interactive && (
                  <span
                    aria-hidden="true"
                    className={`pointer-events-none absolute inset-0 transition-opacity duration-150 group-focus-visible/hex:opacity-100 ${
                      isSelected ? 'opacity-100' : 'opacity-0'
                    }`}
                  >
                    <span className="hex-clip absolute -inset-x-[max(3px,calc(var(--hw)*0.055))] -inset-y-[max(3.5px,calc(var(--hw)*0.0635))] bg-white" />
                    <span className="hex-clip absolute -inset-x-[1.5px] -inset-y-[1.7px] bg-[#111419]" />
                  </span>
                )}
                {animateEdits ? (
                  <>
                    {/* The empty hex stays put under the unit; the unit is its own layer that pops in,
                        glides to a new hex, or shrinks away (AnimatePresence must stay mounted for the exit) */}
                    {!(unit && champ) && (
                      <div className="absolute inset-0 flex items-center justify-center">
                        {unitCore}
                        {unitOverlays}
                      </div>
                    )}
                    <AnimatePresence initial={false} custom={leaving}>
                      {unit && champ && unitKey && (
                        <UnitLayer
                          key={unitKey}
                          enter={entering}
                          delay={popDelay}
                          glideFrom={glideFrom}
                          dropFrom={drop?.row === row && drop.col === col ? drop : undefined}
                          getCenter={getCenter}
                        >
                          {unitCore}
                          {unitOverlays}
                        </UnitLayer>
                      )}
                    </AnimatePresence>
                  </>
                ) : (
                  /* Keyed by the unit: a hex whose unit changes remounts this layer, so only new units animate.
                     Opacity + transform only; MotionConfig turns it off under reduced motion. */
                  <motion.div
                    key={unit?.champId ?? 'empty'}
                    className="absolute inset-0 flex items-center justify-center"
                    initial={animateUnits && unit ? { opacity: 0, scale: 0.7 } : false}
                    animate={{ opacity: 1, scale: 1 }}
                    transition={{ type: 'spring', stiffness: 520, damping: 26, delay: (row * 7 + col) * 0.018 }}
                  >
                    {unitCore}
                    {unitOverlays}
                  </motion.div>
                )}
              </div>
            );
            return CellDnd ? (
              <CellDnd key={id} row={row} col={col} champId={unit?.champId}>
                {cell}
              </CellDnd>
            ) : (
              cell(NO_DND)
            );
          })}
        </div>
      ))}
    </div>
  );

  if (!arenaSkin) {
    return (
      <div className={`inline-flex flex-col items-start select-none pt-3 pb-2 px-1 ${className}`}>
        {hexGrid}
      </div>
    );
  }

  // Flat board, like MetaTFT / Blitz: one dark panel, neutral empty hexes, the units' cost frames carry
  // the colour. (The faded arena photo + teal hexes behind the units read as noise and hid the grid.)
  return (
    <div
      className={`rounded-[10px] bg-[#111419] relative inline-flex flex-col items-center justify-center select-none ${
        compact ? 'px-3 pt-4 pb-3' : 'px-3.5 sm:px-4 pt-5 pb-4'
      } ${className}`}
    >
      {hexGrid}
    </div>
  );
};
