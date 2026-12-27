/**
 * Likes on the /bai-di page: the page-level hook (counts from GET /api/tft/offbeat-likes, which comps this
 * browser liked from localStorage, optimistic toggle) and the like button each bài dị row carries.
 *
 * The button leads the row's action cluster (Định 09/12/2026: "like nổi bật chuẩn game"; after three mockups he
 * picked a solid game heart in the site's own control style). No glow, no drop shadow (DESIGN.md); the burst
 * is skipped under prefers-reduced-motion.
 */
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { tx } from '../../lib/i18n/tx';
import { track } from '../../lib/track';

const LIKES_PATH = '/api/tft/offbeat-likes';
const LIKED_KEY = 'metatft:offbeat-liked';

function readLiked(): Set<string> {
  try {
    const raw = JSON.parse(window.localStorage.getItem(LIKED_KEY) || '[]');
    return new Set(Array.isArray(raw) ? raw.filter((x): x is string => typeof x === 'string') : []);
  } catch {
    return new Set();
  }
}

function saveLiked(ids: Set<string>): void {
  try {
    window.localStorage.setItem(LIKED_KEY, JSON.stringify([...ids]));
  } catch {
    /* storage blocked: the like still counts on the server */
  }
}

export interface OffbeatLikes {
  countOf: (id: string) => number;
  likedOf: (id: string) => boolean;
  toggle: (id: string) => void;
}

/** Counts load once per mount; `enabled` false (the tier list view) never fetches. */
export function useOffbeatLikes(enabled: boolean): OffbeatLikes {
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [liked, setLiked] = useState<Set<string>>(() => (typeof window === 'undefined' ? new Set() : readLiked()));

  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    fetch(LIKES_PATH)
      .then((r) => (r.ok ? (r.json() as Promise<{ counts?: Record<string, number> }>) : { counts: {} }))
      .then((d) => alive && setCounts(d.counts ?? {}))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [enabled]);

  // Stable, so the rows (memoized) are not all redrawn when one is liked
  const likedRef = useRef(liked);
  likedRef.current = liked;
  const toggle = useCallback(
    (id: string) => {
      const next = !likedRef.current.has(id);
      if (next) track('offbeat_like', { item: id });
      const nextLiked = new Set(likedRef.current);
      if (next) nextLiked.add(id);
      else nextLiked.delete(id);
      likedRef.current = nextLiked;
      setLiked(nextLiked);
      saveLiked(nextLiked);
      setCounts((c) => ({ ...c, [id]: Math.max(0, (c[id] ?? 0) + (next ? 1 : -1)) }));
      fetch(LIKES_PATH, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, like: next }),
      })
        .then((r) => (r.ok ? (r.json() as Promise<{ count?: number }>) : Promise.reject(new Error(String(r.status)))))
        .then((d) => typeof d.count === 'number' && setCounts((c) => ({ ...c, [id]: d.count as number })))
        .catch(() => {
          // Not saved (offline, rate limit): put the button back as it was
          setLiked((cur) => {
            const back = new Set(cur);
            if (next) back.delete(id);
            else back.add(id);
            saveLiked(back);
            return back;
          });
          setCounts((c) => ({ ...c, [id]: Math.max(0, (c[id] ?? 0) + (next ? -1 : 1)) }));
        });
    },
    []
  );

  return {
    // The edge caches counts for 30 s: a heart this browser set always counts at least itself
    countOf: (id) => Math.max(counts[id] ?? 0, liked.has(id) ? 1 : 0),
    likedOf: (id) => liked.has(id),
    toggle,
  };
}

const HEART_PATH =
  'M12 21s-7.5-4.6-9.9-9.2C.5 8.6 2.3 4.5 6.2 4.1c2.1-.2 3.9.9 5.8 3 1.9-2.1 3.7-3.2 5.8-3 3.9.4 5.7 4.5 4.1 7.7C19.5 16.4 12 21 12 21z';

/**
 * The game-style heart Định picked (Flaticon "heart_13481175" look, drawn here so no asset or licence is
 * involved): a solid crimson heart in a thick dark outline, the way game HUDs draw a life heart.
 */
const GameHeart: React.FC<{ className?: string }> = ({ className = '' }) => (
  <svg viewBox="-2 -2 28 28" aria-hidden="true" className={className}>
    <path d={HEART_PATH} fill="#F43F5E" stroke="#2A1418" strokeWidth={3.2} strokeLinejoin="round" paintOrder="stroke" />
  </svg>
);

/** Burst on like: 10 particles round the heart, hearts and sparks alternating, at slightly different reaches. */
const BURST = Array.from({ length: 10 }, (_, i) => ({ deg: i * 36 - 90, reach: i % 2 ? 30 : 42, heart: i % 2 === 0 }));

/**
 * Like button in the site's own control style (the cost filter Định approved: "chuẩn gaming"): a flat
 * 36px pill, the count in the display face; once liked it lights up in crimson (tinted fill, 1px ring, 2px
 * bar along the bottom). Pressing it is the show (Định 09/12/2026: "animation khi nhấn vào bắt mắt"): the
 * heart squashes, springs and wiggles, a crimson ring ripples out, ten hearts and sparks burst, the fill
 * flashes, the count rolls up and a "+1" floats away. Unliking only shrinks the heart back.
 */
export const OffbeatLikeButton: React.FC<{
  count: number;
  liked: boolean;
  onToggle: () => void;
  /** Phone rows: the heart alone, as wide as the copy button beside it (the count stays in the aria-label) */
  compact?: boolean;
}> = ({ count, liked, onToggle, compact = false }) => {
  const reduce = useReducedMotion();
  const [burst, setBurst] = useState(0);
  const [unlike, setUnlike] = useState(0);
  const celebrate = !reduce && burst > 0 && liked;
  return (
    <button
      type="button"
      aria-pressed={liked}
      aria-label={liked ? tx('Unlike ({n})', 'Bỏ thích ({n})', { n: count }) : tx('Like ({n})', 'Thích ({n})', { n: count })}
      onClick={() => {
        if (liked) setUnlike((u) => u + 1);
        else setBurst((b) => b + 1);
        onToggle();
      }}
      className={`relative ${compact ? 'touch-hit h-8 w-9 rounded-[8px]' : 'h-9 min-w-[68px] px-3 rounded-[6px]'} inline-flex items-center justify-center gap-2 cursor-pointer outline-none transition-[background-color,box-shadow,color] duration-150 focus-visible:shadow-[inset_0_0_0_1px_rgba(255,255,255,0.55)] active:scale-95 ${
        liked
          ? 'bg-[#3A1820] text-white shadow-[inset_0_0_0_1px_#FB7185,inset_0_-2px_0_#FB7185]'
          : 'bg-[#1F222B] text-[#E5E7EB] hover:bg-[#262A34]'
      }`}
    >
      {/* Fill flash: bright crimson that settles into the liked tint */}
      {celebrate && (
        <motion.span
          key={`flash-${burst}`}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 rounded-[inherit] bg-[#E11D48]"
          initial={{ opacity: 0.85 }}
          animate={{ opacity: 0 }}
          transition={{ duration: 0.5, ease: 'easeOut' }}
        />
      )}
      <span className="relative inline-flex">
        {/* Ripple ring out of the heart */}
        {celebrate && (
          <motion.span
            key={`ring-${burst}`}
            aria-hidden="true"
            className="pointer-events-none absolute left-1/2 top-1/2 -ml-[10px] -mt-[10px] h-5 w-5 rounded-full border-2 border-[#FB7185]"
            initial={{ scale: 0.4, opacity: 1 }}
            animate={{ scale: 2.6, opacity: 0 }}
            transition={{ duration: 0.55, ease: 'easeOut' }}
          />
        )}
        <motion.span
          key={liked ? `like-${burst}` : `unlike-${unlike}`}
          className="relative inline-flex"
          initial={reduce || (burst === 0 && unlike === 0) ? false : liked ? { scale: 0.3, rotate: 0 } : { scale: 1 }}
          animate={
            liked
              ? { scale: [0.3, 1.55, 0.85, 1.12, 1], rotate: [0, -14, 10, -4, 0] }
              : { scale: [1, 0.7, 1] }
          }
          transition={{ duration: liked ? 0.6 : 0.25, ease: 'easeOut' }}
        >
          <GameHeart className="w-5 h-5" />
        </motion.span>
      </span>
      {/* "Uy tín" (Định 10/12/2026): the like reads as vouching that the comp works */}
      {!compact && (
      <>
      <span className="relative text-[13px] font-semibold leading-4">{tx('Legit', 'Uy tín')}</span>
      {/* Count rolls: the new number slides up into place */}
      <span className="relative inline-flex h-4 overflow-hidden font-display-num text-[16px] font-semibold leading-4 tabular-nums">
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.span
            key={count}
            initial={reduce ? false : { y: liked ? 14 : -14, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={reduce ? undefined : { y: liked ? -14 : 14, opacity: 0 }}
            transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
          >
            {count}
          </motion.span>
        </AnimatePresence>
      </span>
      </>
      )}
      {celebrate && (
        <span key={`burst-${burst}`} aria-hidden="true" className={`pointer-events-none absolute top-1/2 ${compact ? 'left-1/2' : 'left-[22px]'}`}>
          {BURST.map(({ deg, reach, heart }) => (
            <motion.span
              key={deg}
              className="absolute -ml-[6px] -mt-[6px]"
              initial={{ x: 0, y: 0, opacity: 1, scale: 0.4 }}
              animate={{
                x: Math.cos((deg * Math.PI) / 180) * reach,
                y: Math.sin((deg * Math.PI) / 180) * reach * 0.8 + 6,
                opacity: [1, 1, 0],
                scale: [0.4, 1.1, 0.8],
              }}
              transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1] }}
            >
              {heart ? (
                <GameHeart className="w-3 h-3" />
              ) : (
                <span className="block h-1.5 w-1.5 rotate-45 bg-[#FECDD3]" />
              )}
            </motion.span>
          ))}
          <motion.span
            className={`absolute -translate-x-1/2 ${compact ? 'left-0' : 'left-[34px]'} font-display-num text-[15px] font-bold text-[#FDA4AF] [-webkit-text-stroke:3px_#2A1418] [paint-order:stroke_fill]`}
            initial={{ y: -8, opacity: 0, scale: 0.6 }}
            animate={{ y: -36, opacity: [0, 1, 1, 0], scale: [0.6, 1.2, 1, 1] }}
            transition={{ duration: 0.9, ease: 'easeOut' }}
          >
            +1
          </motion.span>
        </span>
      )}
    </button>
  );
};
