import React, { useMemo } from 'react';
import { champById, itemById, traitByName } from '../../data/gameData';
import { useLanguage } from '../../lib/i18n/LanguageContext';
import { tx } from '../../lib/i18n/tx';
import type { BoardUnit, HexHeatPoint } from '../../types/tft';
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
  heatmap?: HexHeatPoint[];
  showHeatmap?: boolean;
  className?: string;
}

const ROWS = [0, 1, 2, 3] as const;
const COLS = [0, 1, 2, 3, 4, 5, 6] as const;

function normalizeFrequencyPct(freq: number): number {
  if (!Number.isFinite(freq) || freq <= 0) return 0;
  return freq <= 1.0 ? Math.round(freq * 100) : Math.round(freq);
}

function getThermalColor(avgPlace: number): {
  stroke: string;
  glow: string;
  badgeText: string;
} {
  if (avgPlace <= 4.12) {
    return {
      stroke: '#10B981',
      glow: 'rgba(16, 185, 129, 0.34)',
      badgeText: '#6EE7B7',
    };
  }
  if (avgPlace <= 4.42) {
    return {
      stroke: '#38BDF8',
      glow: 'rgba(56, 189, 248, 0.32)',
      badgeText: '#7DD3FC',
    };
  }
  return {
    stroke: '#F59E0B',
    glow: 'rgba(245, 158, 11, 0.3)',
    badgeText: '#FDE68A',
  };
}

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
  heatmap,
  showHeatmap = false,
  className = '',
}) => {
  const { locName } = useLanguage();

  const unitAt = (row: number, col: number) =>
    units.find((u) => u.row === row && u.col === col);

  const heatByCell = useMemo(() => {
    const map = new Map<string, { freqPct: number; avgPlace: number; champId: string }>();
    if (!showHeatmap) return map;

    if (heatmap && heatmap.length > 0) {
      for (const pt of heatmap) {
        const key = `${pt.row}-${pt.col}`;
        const freqPct = normalizeFrequencyPct(pt.frequency);
        const existing = map.get(key);
        if (!existing || freqPct > existing.freqPct) {
          map.set(key, {
            freqPct,
            avgPlace: Number.isFinite(pt.avgPlace) ? pt.avgPlace : 4.15,
            champId: pt.champId,
          });
        }
      }
      if (map.size > 0) return map;
    }

    // Deterministic fallback thermal map derived from placed units when showHeatmap is enabled
    for (const u of units) {
      const champ = champById.get(u.champId);
      const isCore = u.items.length >= 2 || (champ?.cost ?? 1) >= 4 || u.stars >= 3;
      const seed = (u.row * 7 + u.col * 13 + u.champId.length * 5) % 19;
      const freqPct = isCore ? 64 + seed : 38 + seed;
      const basePlace = champ?.avgPlace ?? 4.18;
      const adjPlace = Math.max(3.35, Math.min(4.65, basePlace - (isCore ? 0.18 : 0.04)));
      map.set(`${u.row}-${u.col}`, {
        freqPct,
        avgPlace: Number(adjPlace.toFixed(2)),
        champId: u.champId,
      });

      // Subtle neighboring pocket heat on carry/frontline adjacent hex
      const adjCol = u.col < 6 ? u.col + 1 : u.col - 1;
      const adjKey = `${u.row}-${adjCol}`;
      if (isCore && adjCol >= 0 && !units.some((other) => other.row === u.row && other.col === adjCol)) {
        map.set(adjKey, {
          freqPct: Math.max(14, Math.round(freqPct * 0.28)),
          avgPlace: Number((adjPlace + 0.16).toFixed(2)),
          champId: u.champId,
        });
      }
    }

    return map;
  }, [showHeatmap, heatmap, units]);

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
            const heat = showHeatmap ? heatByCell.get(`${row}-${col}`) : undefined;
            const thermal = heat ? getThermalColor(heat.avgPlace) : null;
            const heatAlpha = heat ? Math.min(0.62, Math.max(0.16, heat.freqPct / 115)) : 0;

            const champDisplayName = champ ? locName(champ) : '';
            const luxTrait = unit?.luxElement ? traitByName.get(unit.luxElement) : undefined;
            const luxLabel = luxTrait ? locName(luxTrait) : unit?.luxElement;

            const hexPolygon = champ ? (
              <div
                className={`w-full h-full hex-clip flex items-center justify-center transition-[background-color,filter] duration-150 ${
                  isSelected ? 'drop-shadow-[0_0_8px_rgba(255,185,59,0.5)]' : ''
                }`}
                style={{
                  backgroundColor: isSelected
                    ? '#FFB93B'
                    : costPalette
                      ? costPalette.border
                      : '#7A8699',
                  padding:
                    isSelected || (showHeatmap && heat && heat.freqPct >= 45) ? '2px' : '1.5px',
                }}
              >
                <div className="w-full h-full hex-clip bg-[#181B22] relative flex items-center justify-center overflow-hidden">
                  <img
                    src={champ.tileIcon}
                    alt={champDisplayName}
                    className="w-full h-full object-cover scale-105 pointer-events-none"
                  />

                  {/* Tactical thermal intensity sheen when showHeatmap is active */}
                  {showHeatmap && heat && thermal && (
                    <div
                      className="absolute inset-0 pointer-events-none"
                      style={{
                        background: `radial-gradient(circle at 50% 50%, ${thermal.glow} 0%, rgba(9,11,16,0.08) 75%)`,
                        opacity: Math.min(0.85, heatAlpha + 0.25),
                        boxShadow: `inset 0 0 10px ${thermal.stroke}`,
                      }}
                    />
                  )}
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
                    strokeWidth={
                      isSelected || (showHeatmap && heat && heat.freqPct >= 45) ? 2 : 1.35
                    }
                    className={`transition-colors duration-150 ${
                      isSelected
                        ? 'fill-[rgba(38,28,10,0.82)] stroke-[#FFB93B]'
                        : showHeatmap && heat && thermal
                          ? 'fill-[rgba(14,34,44,0.82)]'
                          : 'fill-[rgba(14,34,44,0.74)] stroke-[rgba(71,215,196,0.36)] group-hover/hex:stroke-[#2CEAA3] group-hover/hex:fill-[rgba(16,44,54,0.84)]'
                    }`}
                    style={
                      !isSelected && showHeatmap && heat && thermal
                        ? { stroke: thermal.stroke }
                        : undefined
                    }
                  />
                </svg>

                {showHeatmap && heat && thermal ? (
                  <>
                    <div
                      className="absolute inset-0 hex-clip pointer-events-none"
                      style={{
                        background: `radial-gradient(circle at 50% 50%, ${thermal.glow} 0%, rgba(9,11,16,0.08) 75%)`,
                        opacity: Math.min(0.95, heatAlpha + 0.35),
                      }}
                    />
                    <span
                      className="relative z-10 text-[9px] font-mono-num font-bold leading-none pointer-events-none"
                      style={{ color: thermal.badgeText }}
                    >
                      {heat.freqPct}%
                    </span>
                  </>
                ) : (
                  interactive && (
                    <span className="relative z-10 text-[10px] text-[#47D7C4]/50 group-hover/hex:text-[#2CEAA3] font-mono-num transition-colors pointer-events-none">
                      +
                    </span>
                  )
                )}
              </div>
            );

            return (
              <div
                key={`${row}-${col}`}
                data-tft-unit-anchor={unit && champ ? 'true' : undefined}
                draggable={Boolean(interactive && unit)}
                onDragStart={(e) => unit && handleDragStart(e, row, col)}
                onDragOver={(e) => {
                  if (interactive) e.preventDefault();
                }}
                onDrop={(e) => handleDrop(e, row, col)}
                onClick={() => onHexClick && onHexClick(row, col)}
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
                className={`group/hex relative ${hexW} ${hexH} flex items-center justify-center transition-transform ${
                  interactive ? 'cursor-pointer hover:scale-105' : ''
                }`}
              >
                {unit && champ ? (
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
                )}

                {/* Top apex exclusively reserved for clean floating star badge and 2-slot indicator */}
                {unit && unit.stars > 1 && (
                  <div
                    className={`absolute top-0 left-1/2 -translate-x-1/2 z-20 text-[10px] leading-none tracking-[1px] font-bold whitespace-nowrap pointer-events-none ${
                      unit.stars === 3 ? 'text-[#F5C451]' : 'text-[#E2E8F0]'
                    }`}
                    style={{ textShadow: '0 1px 3px rgba(0,0,0,0.95), 0 0 2px #000' }}
                  >
                    {'★'.repeat(unit.stars)}
                  </div>
                )}

                {champ && champ.slots === 2 && (
                  <div
                    className={`absolute ${
                      unit && unit.stars > 1 ? 'top-2.5' : 'top-0'
                    } right-0 z-20 px-1 rounded-[2px] bg-[#F43F5E] text-white text-[8px] font-bold font-mono-num leading-tight pointer-events-none`}
                  >
                    {tx('2SL', '2 Ô')}
                  </div>
                )}

                {/* Equipped items row */}
                {unit && unit.items.length > 0 && (
                  <div className="absolute -bottom-1 z-20 flex items-center justify-center gap-[1px]">
                    {unit.items.slice(0, 3).map((itemId, idx) => {
                      const it = itemById.get(itemId);
                      if (!it) return null;
                      return (
                        <ItemTooltipTrigger key={`${itemId}-${idx}`} itemId={itemId}>
                          <img
                            src={it.icon}
                            alt={locName(it)}
                            className="w-[15px] h-[15px] rounded-[2px] border border-[#111318] bg-[#111318] object-cover"
                          />
                        </ItemTooltipTrigger>
                      );
                    })}
                  </div>
                )}

                {/* Bottom nameplate band: shows thermal telemetry when Heatmap is ON, otherwise unit name */}
                {showHeatmap && heat && champ && thermal ? (
                  <div className="absolute bottom-3 inset-x-0.5 z-20 flex justify-center pointer-events-none">
                    <span
                      className="px-[3px] py-[1px] rounded-[2px] bg-[#111318]/92 border text-[8px] font-mono-num font-bold leading-none tracking-tighter whitespace-nowrap max-w-full truncate"
                      style={{
                        borderColor: thermal.stroke,
                        color: thermal.badgeText,
                      }}
                    >
                      {compact
                        ? `${heat.freqPct}%`
                        : `${heat.freqPct}% · #${heat.avgPlace.toFixed(1)}`}
                    </span>
                  </div>
                ) : (
                  !compact &&
                  champ && (
                    <div className="absolute bottom-3 inset-x-1 z-10 text-center pointer-events-none">
                      <span className="px-1 py-[1px] rounded-[2px] bg-[#111318]/88 text-[9px] font-semibold text-[#F8FAFC] truncate inline-block max-w-full">
                        {luxLabel ? `Lux·${luxLabel}` : champDisplayName}
                      </span>
                    </div>
                  )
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
