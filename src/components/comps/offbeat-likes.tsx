/**
 * Likes on the /bai-di page: the page-level hook (counts from GET /api/tft/offbeat-likes, which comps this
 * browser liked from localStorage, optimistic toggle) and the like button each bài dị row carries.
 *
 * The button is the loudest thing in the row's action cluster (Định 09/12/2026: "like nổi bật chuẩn game", then
 * "style chuẩn vào, đơn giản qá"): a chamfered client-style button in the site's hextech gold frame, crimson
 * once liked. No glow, no shadow (DESIGN.md); the burst is skipped under prefers-reduced-motion.
 */
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import React, { useCallback, useEffect, useState } from 'react';
import { tx } from '../../lib/i18n/tx';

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

  const toggle = useCallback(
    (id: string) => {
      const next = !liked.has(id);
      const nextLiked = new Set(liked);
      if (next) nextLiked.add(id);
      else nextLiked.delete(id);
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
    [liked]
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

const Heart: React.FC<{ filled: boolean; className?: string }> = ({ filled, className = '' }) => (
  <svg viewBox="0 0 24 24" aria-hidden="true" className={className} fill={filled ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth={2} strokeLinejoin="round">
    <path d={HEART_PATH} />
  </svg>
);

/** Six small hearts flying out of the button when it is liked. */
const BURST = [0, 60, 120, 180, 240, 300];

/** Chamfered corners like the LoL/TFT client buttons (outer frame and inner plate share the shape). */
const CHAMFER = 'polygon(7px 0, calc(100% - 7px) 0, 100% 7px, 100% calc(100% - 7px), calc(100% - 7px) 100%, 7px 100%, 0 calc(100% - 7px), 0 7px)';
/** The site's hextech gold frame (champion portraits, item slots) and its crimson twin for a liked comp. */
const FRAME_GOLD = 'linear-gradient(145deg,#F0E6D2 0%,#C8AA6E 30%,#785A28 70%,#C8AA6E 100%)';
const FRAME_CRIMSON = 'linear-gradient(145deg,#FFE4E6 0%,#FB7185 30%,#9F1239 70%,#FB7185 100%)';

/**
 * Game-client like button: a chamfered plate in a 1.5px metal frame (gold idle, crimson liked), the heart
 * and the count in the display face, a 2px lit bar along the bottom once liked. Liking pops the heart,
 * throws six small hearts and floats a "+1".
 */
export const OffbeatLikeButton: React.FC<{ count: number; liked: boolean; onToggle: () => void }> = ({ count, liked, onToggle }) => {
  const reduce = useReducedMotion();
  const [burst, setBurst] = useState(0);
  return (
    <button
      type="button"
      aria-pressed={liked}
      aria-label={liked ? tx('Unlike ({n})', 'Bỏ thích ({n})', { n: count }) : tx('Like ({n})', 'Thích ({n})', { n: count })}
      onClick={() => {
        if (!liked) setBurst((b) => b + 1);
        onToggle();
      }}
      className="group/like relative h-10 min-w-[76px] cursor-pointer outline-none focus-visible:[&>span:first-child]:brightness-125 active:translate-y-px"
    >
      {/* Metal frame */}
      <span
        aria-hidden="true"
        className="absolute inset-0 transition-[filter] duration-150 group-hover/like:brightness-110"
        style={{ clipPath: CHAMFER, background: liked ? FRAME_CRIMSON : FRAME_GOLD }}
      />
      {/* Plate */}
      <span
        className={`absolute inset-[1.5px] flex items-center justify-center gap-2 px-3 transition-colors duration-150 ${
          liked ? 'text-white' : 'text-[#F0E6D2] group-hover/like:text-white'
        }`}
        style={{
          clipPath: CHAMFER,
          background: liked
            ? 'linear-gradient(180deg,#BE123C 0%,#881337 100%)'
            : 'linear-gradient(180deg,#1E2328 0%,#111318 100%)',
        }}
      >
        <motion.span
          key={burst}
          className={`relative inline-flex ${liked ? 'text-white' : 'text-[#FB7185]'}`}
          initial={reduce || burst === 0 ? false : { scale: 0.5 }}
          animate={{ scale: [0.5, 1.4, 1] }}
          transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
        >
          <Heart filled={liked} className="w-[18px] h-[18px]" />
        </motion.span>
        <span className="font-tft-display text-[17px] leading-none tracking-[0.02em] tabular-nums">{count}</span>
        {/* Lit bar along the bottom once liked (as on the cost filter) */}
        {liked && <span aria-hidden="true" className="absolute inset-x-2 bottom-0 h-[2px] bg-[#FECDD3]" />}
      </span>
      <AnimatePresence>
        {!reduce && burst > 0 && liked && (
          <motion.span key={burst} aria-hidden="true" className="pointer-events-none absolute left-1/2 top-1/2" exit={{ opacity: 0 }}>
            {BURST.map((deg) => (
              <motion.span
                key={deg}
                className="absolute -ml-[5px] -mt-[5px] text-[#FB7185]"
                initial={{ x: 0, y: 0, opacity: 1, scale: 0.6 }}
                animate={{
                  x: Math.cos((deg * Math.PI) / 180) * 38,
                  y: Math.sin((deg * Math.PI) / 180) * 26,
                  opacity: 0,
                  scale: 1.1,
                }}
                transition={{ duration: 0.65, ease: 'easeOut' }}
              >
                <Heart filled className="w-[10px] h-[10px]" />
              </motion.span>
            ))}
            <motion.span
              className="absolute -translate-x-1/2 font-tft-display text-[14px] text-[#FDA4AF]"
              initial={{ y: -10, opacity: 1 }}
              animate={{ y: -34, opacity: 0 }}
              transition={{ duration: 0.8, ease: 'easeOut' }}
            >
              +1
            </motion.span>
          </motion.span>
        )}
      </AnimatePresence>
    </button>
  );
};
