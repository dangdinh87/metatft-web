/**
 * "Đã chép mã · Ngoại Đạo Qiyana / Mở game, vào Chuẩn Bị Đội Hình rồi bấm Dán Đội": the notice under every
 * "Chép mã game". The button's own tick lasts 2 s; this stays long enough to read what to do next in game (menu
 * names as the Vietnamese client writes them). Bottom centre, above the phone tab bar; a tap closes it, a mouse
 * over it or a hidden tab holds it.
 */
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { createRoot } from 'react-dom/client';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { champById, costRingStyle } from '../../data/gameData';
import { tx } from '../../lib/i18n/tx';
import { copiedTeamStore, registerCopiedTeamMount } from '../../lib/ui/copied-team-store';
import { ChampionImage } from './ChampionImage';

const SHOW_MS = 4500;
/** As many as a level 10 board holds; fits a 330px phone */
const MAX_FACES = 10;
const EASE_OUT: [number, number, number, number] = [0.23, 1, 0.32, 1];

function CopiedTeamToast() {
  const team = useSyncExternalStore(copiedTeamStore.subscribe, copiedTeamStore.get, () => null);
  const reduce = useReducedMotion();
  const [held, setHeld] = useState(false);
  const left = useRef(SHOW_MS);
  const seq = team?.seq;

  // A new copy starts the full time again
  useEffect(() => {
    left.current = SHOW_MS;
    setHeld(false);
  }, [seq]);
  // Counts down only while the reader can see it
  useEffect(() => {
    if (seq === undefined || held) return;
    let from = performance.now();
    let timer = 0;
    const stop = () => {
      window.clearTimeout(timer);
      left.current -= performance.now() - from;
    };
    const run = () => {
      from = performance.now();
      timer = window.setTimeout(() => copiedTeamStore.hide(seq), Math.max(400, left.current));
    };
    const onVisibility = () => (document.hidden ? stop() : run());
    run();
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      stop();
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [seq, held]);

  const faces = team ? team.units.filter((id) => champById.has(id)) : [];
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-[calc(1rem+var(--bottom-nav-h,0px))] z-[290] flex justify-center px-3 sm:bottom-6">
      <AnimatePresence>
        {team && (
          <motion.div
            key="copied-team"
            data-copied-toast
            initial={reduce ? { opacity: 0 } : { opacity: 0, transform: 'translateY(24px) scale(0.97)' }}
            animate={reduce ? { opacity: 1 } : { opacity: 1, transform: 'translateY(0px) scale(1)' }}
            exit={reduce ? { opacity: 0 } : { opacity: 0, transform: 'translateY(12px) scale(0.98)', transition: { duration: 0.16, ease: EASE_OUT } }}
            transition={{ duration: 0.28, ease: EASE_OUT }}
            onPointerEnter={(e) => e.pointerType === 'mouse' && setHeld(true)}
            onPointerLeave={() => setHeld(false)}
            onClick={() => copiedTeamStore.hide()}
            className="pointer-events-auto flex w-full max-w-[440px] cursor-pointer select-none flex-col gap-2 rounded-[12px] bg-[#262A34] px-3.5 py-3 shadow-[0_12px_32px_rgba(0,0,0,0.55)] sm:w-auto sm:min-w-[340px]"
          >
            <div className="flex min-w-0 items-center gap-2">
              <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#10B981] text-[#06281D]">
                <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth={3.4} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M5.5 12.5l4.3 4.3L18.5 8" />
                </svg>
              </span>
              <span className="min-w-0 truncate text-[14px] font-semibold text-[#F3F4F6]">
                {tx('Code copied', 'Đã chép mã')}
                {team.name && <span className="font-medium text-[#C9CDD4]"> · {team.name}</span>}
              </span>
            </div>
            {faces.length > 0 && (
              // One face after the other, picking up where the flight into the button ended
              <div key={team.seq} className="flex items-center gap-[3px] sm:gap-1" aria-hidden="true">
                {faces.slice(0, MAX_FACES).map((id, i) => (
                  <motion.span
                    key={`${id}-${i}`}
                    className="h-6 w-6 shrink-0 overflow-hidden rounded-full bg-[#0F1218] sm:h-7 sm:w-7"
                    style={costRingStyle(champById.get(id)!.cost, 1.5, '#262A34')}
                    initial={reduce ? false : { opacity: 0, transform: 'translateY(8px) scale(0.7)' }}
                    animate={{ opacity: 1, transform: 'translateY(0px) scale(1)' }}
                    transition={{ duration: 0.24, ease: EASE_OUT, delay: 0.1 + i * 0.03 }}
                  >
                    <ChampionImage championId={id} kind="portrait" alt="" loading="eager" className="h-full w-full object-cover" />
                  </motion.span>
                ))}
                {faces.length > MAX_FACES && (
                  <span className="pl-1 font-mono-num text-[12px] text-[#9CA3AF]">+{faces.length - MAX_FACES}</span>
                )}
              </div>
            )}
            <p className="text-[13px] leading-snug text-[#C9CDD4]">
              {tx('In TFT, open Team Planner and paste the code to load this comp.', 'Mở game, vào Chuẩn Bị Đội Hình rồi bấm Dán Đội.')}
            </p>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

registerCopiedTeamMount(() => {
  const el = document.createElement('div');
  el.setAttribute('data-copied-team-layer', '');
  document.body.appendChild(el);
  createRoot(el).render(<CopiedTeamToast />);
});
