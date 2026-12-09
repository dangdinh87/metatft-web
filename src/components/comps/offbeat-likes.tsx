/**
 * Likes on the /bai-di page: the page-level hook (counts from GET /api/tft/offbeat-likes, which comps this
 * browser liked from localStorage, optimistic toggle) and the like button each bài dị row carries.
 *
 * The button is the loudest thing in the row's action cluster (Định 09/12/2026: "like nổi bật chuẩn game"):
 * a filled heart pill that turns crimson when liked, pops and throws a ring of small hearts. No glow, no
 * shadow (DESIGN.md); the burst is skipped under prefers-reduced-motion.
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
      className={`relative h-9 min-w-[64px] px-3 rounded-[8px] inline-flex items-center justify-center gap-1.5 text-[14px] font-bold font-mono-num cursor-pointer transition-colors outline-none focus-visible:ring-1 focus-visible:ring-white/55 ${
        liked ? 'bg-[#E11D48] text-white hover:bg-[#F43F5E]' : 'bg-[#E11D48]/[0.14] text-[#FDA4AF] hover:bg-[#E11D48]/[0.24]'
      }`}
    >
      <motion.span
        key={burst}
        className="relative inline-flex"
        initial={reduce || burst === 0 ? false : { scale: 0.6 }}
        animate={{ scale: [0.6, 1.35, 1] }}
        transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
      >
        <Heart filled={liked} className="w-[18px] h-[18px]" />
      </motion.span>
      {count}
      <AnimatePresence>
        {!reduce && burst > 0 && liked && (
          <motion.span key={burst} aria-hidden="true" className="pointer-events-none absolute left-1/2 top-1/2" exit={{ opacity: 0 }}>
            {BURST.map((deg) => (
              <motion.span
                key={deg}
                className="absolute -ml-[5px] -mt-[5px] text-[#FB7185]"
                initial={{ x: 0, y: 0, opacity: 1, scale: 0.6 }}
                animate={{
                  x: Math.cos((deg * Math.PI) / 180) * 30,
                  y: Math.sin((deg * Math.PI) / 180) * 22,
                  opacity: 0,
                  scale: 1,
                }}
                transition={{ duration: 0.6, ease: 'easeOut' }}
              >
                <Heart filled className="w-[10px] h-[10px]" />
              </motion.span>
            ))}
          </motion.span>
        )}
      </AnimatePresence>
    </button>
  );
};
