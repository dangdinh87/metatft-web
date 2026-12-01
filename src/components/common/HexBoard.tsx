import { ChampionImage } from './ChampionImage';
import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  AnimatePresence,
  animate,
  motion,
  useMotionValue,
  useReducedMotion,
  type Variants,
} from 'framer-motion';
import { champById, itemById, traitByName } from '../../data/gameData';
import { useLanguage } from '../../lib/i18n/LanguageContext';
import { tx } from '../../lib/i18n/tx';
import type { BoardUnit } from '../../types/tft';
import { getExactCostPalette } from './ChampPortrait';
import { ChampionTooltipTrigger, ItemTooltipTrigger } from './TftTooltip';

export interface HexBoardProps {
  units: BoardUnit[];
  interactive?: boolean;
  selectedHex?: { row: number; col: number } | null;
  onHexClick?: (row: number, col: number) => void;
  onRightClickHex?: (row: number, col: number) => void;
  onDropChampion?: (champId: string, row: number, col: number) => void;
  onMoveUnit?: (fromRow: number, fromCol: number, toRow: number, toCol: number) => void;
  onDropItem?: (itemId: string, row: number, col: number) => void;
  compact?: boolean;
  arenaSkin?: boolean;
  /** A unit that lands on a hex (new unit, or a different one) pops in; units that stay put don't move. */
  animateUnits?: boolean;
  /**
   * Live editing (team builder): a unit you place pops in, one you remove shrinks away, one you
   * move or swap glides to its new hex, a new item pops onto its owner. No stagger, no delay.
   */
  animateEdits?: boolean;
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
  getCenter: (row: number, col: number) => { x: number; y: number } | null;
  children: React.ReactNode;
}> = ({ enter, delay, glideFrom, getCenter, children }) => {
  const ref = useRef<HTMLDivElement>(null);
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const reduce = useReducedMotion();

  // Moved unit: start where it was (offset between the two hex centers), spring to rest.
  // Layout effect = before paint, so the first frame already shows the old position.
  useLayoutEffect(() => {
    if (!glideFrom || reduce || !ref.current) return;
    const from = getCenter(glideFrom.row, glideFrom.col);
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
      initial={enter ? { opacity: 0, scale: 0.6 } : false}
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

const UnitStars: React.FC<{ stars: number; pop: boolean }> = ({ stars, pop }) => {
  const settled = useSettled();
  return (
    <motion.div
      key={stars}
      initial={pop && settled.current ? { scale: 1.6, opacity: 0.4 } : false}
      animate={{ scale: 1, opacity: 1 }}
      transition={POP_SPRING}
      className={`absolute top-0 left-1/2 -translate-x-1/2 z-20 text-[10px] leading-none tracking-[1px] font-bold whitespace-nowrap pointer-events-none ${
        stars === 3 ? 'text-[#F5C451]' : 'text-[#E2E8F0]'
      }`}
      style={{ textShadow: '0 1px 3px rgba(0,0,0,0.95), 0 0 2px #000' }}
    >
      {'★'.repeat(stars)}
    </motion.div>
  );
};

const UnitItems: React.FC<{ items: string[]; pop: boolean; locName: (entity?: { name: string; nameEn?: string } | null) => string }> = ({
  items,
  pop,
  locName,
}) => {
  const settled = useSettled();
  return (
    <div className="absolute -bottom-1 z-20 flex items-center justify-center gap-[1px]">
      {items.slice(0, 3).map((itemId, idx) => {
        const it = itemById.get(itemId);
        if (!it) return null;
        return (
          <ItemTooltipTrigger key={`${itemId}-${idx}`} itemId={itemId}>
            <motion.img
              src={it.icon}
              alt={locName(it)}
              className="w-[15px] h-[15px] rounded-[2px] border border-[#111318] bg-[#111318] object-cover"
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
  onDropChampion,
  onMoveUnit,
  onDropItem,
  compact = false,
  arenaSkin = true,
  animateUnits = false,
  animateEdits = false,
  className = '',
}) => {
  const { locName } = useLanguage();

  // Edit animations: who is who across renders (see keyUnits), the last committed layout, and each
  // hex's DOM node so a moved unit can start from where it was.
  const keyed = useMemo(() => keyUnits(units), [units]);
  const prevKeyed = useRef<KeyedUnits | null>(null);
  useLayoutEffect(() => {
    prevKeyed.current = keyed;
  });
  const cellEls = useRef(new Map<string, HTMLDivElement>());
  const getCenter = useCallback((row: number, col: number) => {
    const el = cellEls.current.get(cellId(row, col));
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  }, []);
  const [dropCell, setDropCell] = useState<string | null>(null);

  const prev = animateEdits ? prevKeyed.current : null;
  let enteringCount = 0;
  if (prev) for (const key of keyed.byKey.keys()) if (!prev.byKey.has(key)) enteringCount++;

  const unitAt = (row: number, col: number) =>
    units.find((u) => u.row === row && u.col === col);

  // Exact 0.5 * (hexWidth + gap) odd-row honeycomb stagger
  // Below 640px the hex width is fluid (--hx, set on the root) so seven hexes plus the odd-row
  // stagger fit a phone: a row spans 7.5 hexes + 6.5 gaps. From sm up the sizes are fixed.
  const hexW = compact ? 'w-[var(--hx)] sm:w-[48px]' : 'w-[var(--hx)] sm:w-[56px] xl:w-[60px]';
  const hexH = compact
    ? 'h-[calc(var(--hx)*1.136)] sm:h-[54px]'
    : 'h-[calc(var(--hx)*1.125)] sm:h-[64px] xl:h-[68px]';
  const oddOffset = compact
    ? 'ml-[calc(var(--hx)/2+2px)] sm:ml-[27px]'
    : 'ml-[calc(var(--hx)/2+2px)] sm:ml-[31px] xl:ml-[33px]';
  const rowOverlap = compact
    ? '-mt-[calc(var(--hx)*0.227)] sm:-mt-3'
    : '-mt-[calc(var(--hx)*0.25)] sm:-mt-3.5';
  const fluidHex = {
    '--hx': compact ? 'min(44px, calc((100vw - 112px) / 7.5))' : 'min(48px, calc((100vw - 92px) / 7.5))',
  } as React.CSSProperties;

  const handleDragStart = (e: React.DragEvent, row: number, col: number) => {
    if (!interactive) return;
    e.dataTransfer.setData('application/x-tft-move', JSON.stringify({ row, col }));
    e.dataTransfer.effectAllowed = 'move';
  };

  const handleDrop = (e: React.DragEvent, row: number, col: number) => {
    if (!interactive) return;
    e.preventDefault();
    setDropCell(null);
    const moveRaw = e.dataTransfer.getData('application/x-tft-move');
    if (moveRaw && onMoveUnit) {
      try {
        const from = JSON.parse(moveRaw);
        onMoveUnit(from.row, from.col, row, col);
        return;
      } catch {
        // ignore malformed payload
      }
    }
    const champId = e.dataTransfer.getData('application/x-tft-champ');
    if (champId && onDropChampion) {
      onDropChampion(champId, row, col);
      return;
    }
    const itemId = e.dataTransfer.getData('application/x-tft-item');
    if (itemId && onDropItem) {
      onDropItem(itemId, row, col);
    }
  };

  const hexGrid = (
    <div className="relative z-10 inline-flex flex-col items-start select-none" style={fluidHex}>
      {ROWS.map((row) => (
        <div
          key={row}
          className={`flex items-center gap-1 sm:gap-1.5 ${row > 0 ? rowOverlap : ''} ${
            row % 2 === 1 ? oddOffset : ''
          }`}
        >
          {COLS.map((col) => {
            const unit = unitAt(row, col);
            const champ = unit ? champById.get(unit.champId) : undefined;
            const isSelected = selectedHex?.row === row && selectedHex?.col === col;
            const costPalette = champ ? getExactCostPalette(champ.cost) : null;

            const champDisplayName = champ ? locName(champ) : '';
            const luxTrait = unit?.luxElement ? traitByName.get(unit.luxElement) : undefined;
            const luxLabel = luxTrait ? locName(luxTrait) : unit?.luxElement;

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
                className={`w-full h-full hex-clip flex items-center justify-center transition-[background-color,filter] duration-150 group-data-[drop]/hex:drop-shadow-[0_0_8px_rgba(44,234,163,0.55)] ${
                  isSelected ? 'drop-shadow-[0_0_8px_rgba(255,185,59,0.5)]' : ''
                }`}
                style={{
                  backgroundColor: isSelected
                    ? '#FFB93B'
                    : costPalette
                      ? costPalette.border
                      : '#7A8699',
                  padding: isSelected ? '2px' : '1.5px',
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
            ) : (
              <div
                className={`w-full h-full relative flex items-center justify-center transition-[filter] duration-150 ${
                  isSelected
                    ? 'drop-shadow-[0_0_8px_rgba(255,185,59,0.48)]'
                    : 'group-hover/hex:drop-shadow-[0_0_6px_rgba(44,234,163,0.34)]'
                }`}
              >
                <svg
                  viewBox="0 0 100 100"
                  preserveAspectRatio="none"
                  className="absolute inset-0 w-full h-full pointer-events-none"
                  aria-hidden="true"
                >
                  <polygon
                    points="50,1.5 95,25.5 95,74.5 50,98.5 5,74.5 5,25.5"
                    vectorEffect="non-scaling-stroke"
                    strokeWidth={isSelected ? 2 : 1.35}
                    className={`transition-colors duration-150 ${
                      isSelected
                        ? 'fill-[rgba(38,28,10,0.82)] stroke-[#FFB93B]'
                        : 'fill-[rgba(14,34,44,0.74)] stroke-[rgba(71,215,196,0.36)] group-hover/hex:stroke-[#2CEAA3] group-hover/hex:fill-[rgba(16,44,54,0.84)] group-data-[drop]/hex:stroke-[#2CEAA3] group-data-[drop]/hex:fill-[rgba(16,44,54,0.84)]'
                    }`}
                  />
                </svg>

                {interactive && (
                  <span className="relative z-10 text-[10px] text-[#47D7C4]/50 group-hover/hex:text-[#2CEAA3] font-mono-num transition-colors pointer-events-none">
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
                {unit && unit.stars > 1 && <UnitStars stars={unit.stars} pop={animateEdits} />}

                {champ && champ.slots === 2 && (
                  <div
                    className={`absolute ${
                      unit && unit.stars > 1 ? 'top-2.5' : 'top-0'
                    } right-0 z-20 px-1 rounded-[2px] bg-[#F43F5E] text-white text-[8px] font-bold font-mono-num leading-tight pointer-events-none`}
                  >
                    {tx('2SL', '2 Ô')}
                  </div>
                )}

                {/* Unlock-only champion (Set 19 unlocks): it never shows in the shop until its quest is done */}
                {champ && champ.unlockCondition && (
                  <div
                    className="absolute top-0 left-0 z-20 w-[15px] h-[15px] rounded-[3px] bg-[#D9B66A] text-[#111318] inline-flex items-center justify-center pointer-events-none"
                    aria-label={tx('Unlock required', 'Cần mở khóa')}
                    role="img"
                  >
                    <svg viewBox="0 0 16 16" className="w-[10px] h-[10px]" fill="currentColor" aria-hidden="true">
                      <path d="M8 1.5a3.5 3.5 0 0 0-3.5 3.5v2H4a1 1 0 0 0-1 1V14a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1V8a1 1 0 0 0-1-1h-.5V5A3.5 3.5 0 0 0 8 1.5Zm2 5.5H6V5a2 2 0 1 1 4 0v2Z" />
                    </svg>
                  </div>
                )}

                {/* Equipped items row */}
                {unit && unit.items.length > 0 && (
                  <UnitItems items={unit.items} pop={animateEdits} locName={locName} />
                )}

                {/* Bottom nameplate band: unit name */}
                {!compact && champ && (
                  <div className="absolute bottom-3 inset-x-1 z-10 text-center pointer-events-none">
                    <span className="px-1 py-[1px] rounded-[2px] bg-[#111318]/88 text-[9px] font-semibold text-[#F8FAFC] truncate inline-block max-w-full">
                      {luxLabel ? `Lux·${luxLabel}` : champDisplayName}
                    </span>
                  </div>
                )}
              </>
            );

            return (
              <div
                key={id}
                ref={(el) => {
                  if (el) cellEls.current.set(id, el);
                  else cellEls.current.delete(id);
                }}
                data-tft-unit-anchor={unit && champ ? 'true' : undefined}
                data-drop={interactive && dropCell === id ? '' : undefined}
                draggable={Boolean(interactive && unit)}
                onDragStart={(e) => unit && handleDragStart(e, row, col)}
                onDragEnter={() => interactive && setDropCell(id)}
                onDragLeave={(e) => {
                  if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
                    setDropCell((cur) => (cur === id ? null : cur));
                  }
                }}
                onDragEnd={() => setDropCell(null)}
                onDragOver={(e) => {
                  if (interactive) e.preventDefault();
                }}
                onDrop={(e) => handleDrop(e, row, col)}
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
                    onRightClickHex(row, col);
                  }
                }}
                title={
                  !champ && interactive
                    ? tx('Hex ({row}, {col})', 'Ô ({row}, {col})', { row: row + 1, col: col + 1 })
                    : undefined
                }
                className={`group/hex relative ${hexW} ${hexH} flex items-center justify-center transition-transform duration-150 ease-out ${
                  interactive
                    ? 'cursor-pointer hover:scale-105 active:scale-[0.96] data-[drop]:scale-110 outline-none focus-visible:ring-1 focus-visible:ring-white/60 rounded-[6px]'
                    : ''
                }`}
              >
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

  return (
    <div
      className={`rounded-[10px] border border-[#C8AA6E]/35 bg-[#0A141C] shadow-[inset_0_1px_0_rgba(200,170,110,0.2),0_8px_24px_rgba(0,0,0,0.45)] overflow-hidden relative inline-flex flex-col items-center justify-center select-none ${
        compact ? 'px-2.5 pt-3.5 pb-3' : 'px-3.5 sm:px-4 pt-4 pb-3.5'
      } ${className}`}
    >
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-cover bg-center opacity-55 pointer-events-none"
        style={{ backgroundImage: "url('/art/tft-arena-stage.jpg')" }}
      />
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgba(10,22,30,0.48)_0%,rgba(9,11,16,0.82)_85%)] pointer-events-none"
      />
      {hexGrid}
    </div>
  );
};
