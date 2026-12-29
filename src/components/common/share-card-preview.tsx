import React, { useEffect, useMemo, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { champById, getCostFill } from '../../data/gameData';
import {
  BOARD,
  BOARD_COLS,
  BOARD_ROWS,
  CARD_COLORS,
  CARD_HEIGHT,
  CARD_WIDTH,
  cardCarry,
  cellCentre,
  HERO,
  HEX_FRAME,
  HEX_H,
  HEX_RATIO,
  HEX_W,
  LEFT,
} from '../../lib/og/share-card-layout';
import type { BoardUnit } from '../../types/tft';
import { tx } from '../../lib/i18n/tx';
import { ChampionImage } from './ChampionImage';

const HEX_CLIP = 'polygon(50% 0, 100% 25%, 100% 75%, 50% 100%, 0 75%, 0 25%)';
const EASE_OUT = [0.23, 1, 0.32, 1] as const;
/** Units start landing once the empty board has rippled in, one after the other */
const FIRST_UNIT_S = 0.28;
const UNIT_STAGGER_S = 0.075;
const UNIT_DROP_S = 0.5;
/** The first drawing of a comp takes ~5 s, a repeat ~0.5 s (measured 29/12/2026). Past this, say it is nearly there */
const SLOW_MS = 6000;

const pctX = (px: number) => `${(px / CARD_WIDTH) * 100}%`;
const pctY = (px: number) => `${(px / CARD_HEIGHT) * 100}%`;
const cell = (row: number, col: number, w = HEX_W, h = HEX_H): React.CSSProperties => {
  const { cx, cy } = cellCentre(row, col);
  return { left: pctX(cx - w / 2), top: pctY(cy - h / 2), width: pctX(w), height: pctY(h) };
};

/**
 * The share picture, and what plays while the server draws it (1–4 s): the comp's own board puts itself together,
 * hex by hex then unit by unit, at the exact coordinates of the picture (share-card-layout.ts). The picture then
 * fades in over it, so items, name and numbers appear around units that do not move.
 *
 * The sketch stays dimmed and says what it is, large and inside the frame: with the words in a corner it passed for a
 * finished picture with holes in it (owner, 29/12/2026: "UI loading chưa hiện ra, user chưa hiểu"). The picture then
 * turns the lights on.
 *
 * The board always finishes landing before the picture shows, even when the picture was cached: cut halfway, it
 * reads as a glitch. Reduced motion: the board is simply there, the picture fades in.
 */
export const ShareCardPreview: React.FC<{
  imageUrl: string;
  alt: string;
  units: readonly BoardUnit[];
  carryId?: string;
  failed: boolean;
  onLoad: () => void;
  onError: () => void;
}> = ({ imageUrl, alt, units, carryId, failed, onLoad, onError }) => {
  const reduce = useReducedMotion();
  const [loaded, setLoaded] = useState(false);
  const [landed, setLanded] = useState(false);
  const carry = cardCarry(units, carryId);
  // Front line first, left to right: the way the eye reads the board
  const ordered = useMemo(() => [...units].sort((a, b) => a.row - b.row || a.col - b.col), [units]);
  const taken = useMemo(() => new Set(units.map((u) => `${u.row}-${u.col}`)), [units]);

  const landMs = reduce ? 0 : (FIRST_UNIT_S + Math.max(0, ordered.length - 1) * UNIT_STAGGER_S + UNIT_DROP_S) * 1000;
  useEffect(() => {
    const timer = window.setTimeout(() => setLanded(true), landMs);
    return () => window.clearTimeout(timer);
  }, [landMs]);
  const shown = loaded && landed;
  const waiting = !shown && !failed;
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    if (!waiting) return;
    const timer = window.setTimeout(() => setSlow(true), SLOW_MS);
    return () => window.clearTimeout(timer);
  }, [waiting]);

  return (
    <div className="relative aspect-[1200/630] w-full overflow-hidden rounded-[8px]" style={{ background: CARD_COLORS.ink }}>
      <div aria-hidden="true">
        {/* Left side: the carry's art settles in, under bars where the name and the numbers will be */}
        <div className="absolute inset-y-0 left-0 overflow-hidden" style={{ width: pctX(LEFT) }}>
          {carry && (
            <motion.div
              className="absolute"
              style={{ left: `${(HERO.x / LEFT) * 100}%`, top: 0, width: `${(HERO.size / LEFT) * 100}%`, height: pctY(HERO.size) }}
              initial={reduce ? false : { opacity: 0, scale: 1.06 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.7, ease: EASE_OUT }}
            >
              <ChampionImage championId={carry.champId} kind="hero" loading="eager" hideMissing alt="" className="h-full w-full object-cover" />
            </motion.div>
          )}
          <div
            className="absolute -inset-px"
            style={{
              background: `linear-gradient(90deg, transparent 70%, ${CARD_COLORS.ink} 99%), linear-gradient(180deg, transparent 42%, ${CARD_COLORS.ink}E6 72%, ${CARD_COLORS.ink})`,
            }}
          />
        </div>

        {/* The board */}
        <div
          className="absolute"
          style={{
            left: pctX(BOARD.x),
            top: pctY(BOARD.y),
            width: pctX(BOARD.width),
            height: pctY(BOARD.height),
            background: CARD_COLORS.panel,
            borderRadius: `${(BOARD.radius / BOARD.width) * 100}% / ${(BOARD.radius / BOARD.height) * 100}%`,
          }}
        />
        {Array.from({ length: BOARD_ROWS * BOARD_COLS }, (_, i) => {
          const row = Math.floor(i / BOARD_COLS);
          const col = i % BOARD_COLS;
          const ripple = row + col;
          return (
            <motion.div
              key={i}
              className="absolute"
              style={cell(row, col)}
              initial={reduce ? false : { opacity: 0, scale: 0.92 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.28, ease: EASE_OUT, delay: ripple * 0.03 }}
            >
              {/* A wave keeps crossing the empty hexes for as long as the picture takes (CSS: off the main thread) */}
              <div
                className={`h-full w-full ${taken.has(`${row}-${col}`) || shown ? '' : 'share-card-wave'}`}
                style={{ clipPath: HEX_CLIP, background: CARD_COLORS.emptyHex, animationDelay: `${700 + ripple * 90}ms` }}
              />
            </motion.div>
          );
        })}
        {ordered.map((u, i) => {
          const champ = champById.get(u.champId);
          if (!champ) return null;
          const delay = FIRST_UNIT_S + i * UNIT_STAGGER_S;
          return (
            <motion.div
              key={`${u.row}-${u.col}`}
              className="absolute"
              style={{ ...cell(u.row, u.col), clipPath: HEX_CLIP, background: getCostFill(champ.cost) }}
              initial={reduce ? false : { opacity: 0, y: '-26%', scale: 1.14 }}
              animate={{ opacity: 1, y: '0%', scale: 1 }}
              transition={{
                type: 'spring',
                duration: UNIT_DROP_S,
                bounce: 0.24,
                delay,
                opacity: { duration: 0.16, ease: 'easeOut', delay },
              }}
            >
              <div
                className="absolute overflow-hidden"
                style={{ inset: `${(HEX_FRAME / HEX_H) * HEX_RATIO * 100}% ${(HEX_FRAME / HEX_W) * 100}%`, clipPath: HEX_CLIP }}
              >
                <ChampionImage championId={u.champId} loading="eager" alt="" className="h-full w-full object-cover" />
              </div>
              {/* The hex lights up as the unit lands */}
              {!reduce && (
                <motion.div
                  className="absolute inset-0 bg-white"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: [0, 0.55, 0] }}
                  transition={{ duration: 0.42, times: [0, 0.3, 1], ease: 'easeOut', delay: delay + 0.12 }}
                />
              )}
            </motion.div>
          );
        })}
        {/* Dimmed until the picture is there */}
        <div className="absolute inset-0" style={{ background: `${CARD_COLORS.ink}73` }} />
      </div>

      {/* In the traits' place, so it covers no unit */}
      {waiting && (
        <div
          className="absolute flex flex-col justify-center"
          style={{ left: pctX(BOARD.x), width: pctX(BOARD.width), top: pctY(BOARD.y + BOARD.height), bottom: 0 }}
        >
          <p className="flex items-baseline justify-between gap-3">
            <span className="whitespace-nowrap text-[13px] font-semibold text-[#F3F4F6] sm:text-[16px]">{tx('Creating image', 'Đang tạo ảnh')}</span>
            {/* No room for it on a phone; "Sắp xong rồi" fits and matters more */}
            <span className={`whitespace-nowrap text-[12px] text-[#9CA3AF] sm:text-[13px] ${slow ? '' : 'max-sm:hidden'}`}>
              {slow ? tx('Almost done', 'Sắp xong rồi') : tx('Usually takes a few seconds', 'Thường mất vài giây')}
            </span>
          </p>
          <div aria-hidden="true" className="mt-1.5 h-1 overflow-hidden rounded-full bg-white/[0.12] sm:mt-2.5 sm:h-1.5">
            <div className="share-card-progress h-full w-full origin-left rounded-full bg-[#F5C451]" />
          </div>
        </div>
      )}

      {!failed && (
        <img
          src={imageUrl}
          alt={alt}
          decoding="async"
          onLoad={() => {
            setLoaded(true);
            onLoad();
          }}
          onError={onError}
          className="absolute inset-0 h-full w-full object-cover transition-opacity duration-300 [transition-timing-function:cubic-bezier(0.23,1,0.32,1)]"
          style={{ opacity: shown ? 1 : 0 }}
        />
      )}
      {shown && !reduce && <div aria-hidden="true" className="share-card-sheen pointer-events-none absolute inset-y-0 left-0 w-1/3" />}
    </div>
  );
};
