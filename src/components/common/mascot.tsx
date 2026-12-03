/**
 * Choncc, MetaTFT's mascot (the AI assistant's face, also used in the site chrome): a sprite
 * that follows the cursor, blinks, and swaps to an expression when the caller hands it a mood.
 *
 * Ported from page-mascot (https://github.com/nilbuild/page-mascot), MIT License,
 * Copyright (c) Kamran Ahmed, via the owl mascot in the author's cv-app. Changes
 * from upstream: `mood` prop (caller-driven expression), rAF-batched pointer
 * tracking, idle blinking, glance-at-tap on touch screens, fade-in once the
 * sheets have decoded, and the element is kept out of the tab order and the
 * accessibility tree (the surrounding control carries the meaning).
 *
 * Sheets: public/mascots/choncc-{directions,reactions}{,-sm}.webp, 3x3 cells each.
 * Built by scripts/mascot/build-mascot-sheets.py from Nano Banana Pro drawings
 * (prompts next to the script) referencing Riot's official Choncc art. To swap the
 * character, build new sheets and change MASCOT below.
 */
import { useEffect, useRef, useState, type CSSProperties, type MouseEvent as ReactMouseEvent, type RefObject } from 'react';

export const DIRECTIONS = ['up-left', 'up', 'up-right', 'left', 'center', 'right', 'down-left', 'down', 'down-right'] as const;

/** Cell order of the reactions sheet. */
export const REACTIONS = ['blink', 'heart', 'sparkle', 'surprised', 'starstruck', 'bashful', 'sleepy', 'dizzy', 'delighted'] as const;

type Direction = (typeof DIRECTIONS)[number];
export type MascotLook = Direction;
export type MascotMood = (typeof REACTIONS)[number];

// Two resolutions: 120px cells (sharp up to 60px on 2x screens, ~35 KB a sheet)
// for the always-on button and the header; 250px cells for anything bigger.
const MASCOT = 'choncc';
const LARGE = { directions: `/mascots/${MASCOT}-directions.webp`, reactions: `/mascots/${MASCOT}-reactions.webp` };
const SMALL = { directions: `/mascots/${MASCOT}-directions-sm.webp`, reactions: `/mascots/${MASCOT}-reactions-sm.webp` };
const SMALL_MAX = 64;

const sheetsFor = (size: number) => (size <= SMALL_MAX ? SMALL : LARGE);

// Clockwise from the right, matching atan2 with y pointing down.
const CLOCKWISE: Direction[] = ['right', 'down-right', 'down', 'down-left', 'left', 'up-left', 'up', 'up-right'];
const SECTOR = (Math.PI * 2) / CLOCKWISE.length;
const HYSTERESIS = 0.12;
const DEAD_ZONE = 70;

const PAYOFFS: MascotMood[] = ['heart', 'sparkle', 'delighted'];
const BOOP_PAYOFF = 120;
const BOOP_END = 560;
const SQUASH_MS = 420;
const DIZZY_AFTER = 4;
const DIZZY_WINDOW = 1600;
const DIZZY_END = 1100;
const BLINK_MS = 140;
const TAP_LOOK_MS = 1600;
// Cells cross-fade instead of snapping, so a head turn reads as motion.
const TURN_FADE_MS = 140;
const FACE_FADE = 'opacity 80ms ease';

const BREATHE: Keyframe[] = [{ transform: 'translateY(0) scale(1, 1)' }, { transform: 'translateY(-1.5%) scale(1.01, 0.995)' }];
const HOP: Keyframe[] = [
  { transform: 'translateY(0) scale(1, 1)', easing: 'ease-out' },
  { transform: 'translateY(-10%) scale(0.97, 1.04)', offset: 0.4, easing: 'ease-in' },
  { transform: 'translateY(0) scale(1.04, 0.96)', offset: 0.75, easing: 'ease-out' },
  { transform: 'translateY(0) scale(1, 1)' },
];
const SQUASH: Keyframe[] = [
  { transform: 'scale(1, 1)', easing: 'ease-in' },
  { transform: 'scale(1.10, 0.86)', offset: 0.18, easing: 'ease-out' },
  { transform: 'scale(0.95, 1.08)', offset: 0.45, easing: 'ease-in-out' },
  { transform: 'scale(1.03, 0.97)', offset: 0.72, easing: 'ease-in-out' },
  { transform: 'scale(1, 1)' },
];

/** background-size 300% makes each cell a clean 0/50/100% step on both axes. */
const cell = (index: number): CSSProperties => ({
  backgroundPosition: `${(index % 3) * 50}% ${Math.floor(index / 3) * 50}%`,
});

const reducedMotion = () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const wrap = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle));

const layer: CSSProperties = { position: 'absolute', inset: 0, backgroundSize: '300% 300%', backgroundRepeat: 'no-repeat' };

/** Static face: no listeners, no state. For small or repeated spots (command palette row). */
export function MascotAvatar({
  size = 24,
  mood = null,
  look = 'center',
  className,
}: {
  size?: number;
  mood?: MascotMood | null;
  look?: MascotLook;
  className?: string;
}) {
  const sheets = sheetsFor(size);
  return (
    <span
      aria-hidden
      className={className}
      style={{
        display: 'inline-block',
        flexShrink: 0,
        width: size,
        height: size,
        backgroundImage: `url(${mood ? sheets.reactions : sheets.directions})`,
        backgroundSize: '300% 300%',
        backgroundRepeat: 'no-repeat',
        ...cell(mood ? REACTIONS.indexOf(mood) : DIRECTIONS.indexOf(look)),
      }}
    />
  );
}

export function Mascot({
  size = 120,
  className,
  mood = null,
  look,
  interactive = true,
}: {
  size?: number;
  className?: string;
  /** Expression held instead of the cursor-tracking head; null = track the cursor. */
  mood?: MascotMood | null;
  /** Pin the head to one direction instead of following the cursor. */
  look?: MascotLook;
  /** false = no boop and render a <span>, for use inside another button. */
  interactive?: boolean;
}) {
  const sheets = sheetsFor(size);
  const rootRef = useRef<HTMLElement>(null);
  const squashRef = useRef<HTMLSpanElement>(null);
  const hopRef = useRef<HTMLSpanElement>(null);
  const breatheRef = useRef<HTMLSpanElement>(null);
  const turnFromRef = useRef<HTMLSpanElement>(null);
  const turnToRef = useRef<HTMLSpanElement>(null);
  const timersRef = useRef<number[]>([]);
  const boopsRef = useRef({ count: 0, at: 0 });
  const [direction, setDirection] = useState<Direction>('center');
  const [boop, setBoop] = useState<MascotMood | null>(null);
  const [blink, setBlink] = useState(false);
  const [ready, setReady] = useState(false);

  // Hold the mascot back until both sheets are decoded, so it never paints half-drawn.
  // The reactions sheet is needed even with no mood: the idle blink lives there.
  useEffect(() => {
    let live = true;
    Promise.all(
      [sheets.directions, sheets.reactions].map((src) => {
        const img = new Image();
        img.src = src;
        return img.decode();
      })
    )
      .catch(() => undefined)
      .then(() => {
        if (live) setReady(true);
      });
    return () => {
      live = false;
    };
  }, [sheets]);

  // Reduced motion keeps the head still, the same as the blink and squash.
  const tracking = !look && !reducedMotion();
  useEffect(() => {
    if (!tracking) return;
    // Touch screens have no hover: glance at each tap, then settle back.
    const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
    let settle = 0;
    let sector = -1;
    let pointer: { x: number; y: number } | null = null;
    let frame = 0;

    // getBoundingClientRect forces layout: measure at most once per frame.
    const aim = () => {
      frame = 0;
      const root = rootRef.current;
      if (!root || !pointer) return;
      const box = root.getBoundingClientRect();
      const dx = pointer.x - (box.left + box.width / 2);
      const dy = pointer.y - (box.top + box.height / 2);
      if (Math.hypot(dx, dy) < DEAD_ZONE) {
        sector = -1;
        setDirection('center');
        return;
      }
      // Hold the current sector until the pointer is well past its edge.
      const angle = Math.atan2(dy, dx);
      if (sector !== -1 && Math.abs(wrap(angle - sector * SECTOR)) < SECTOR / 2 + HYSTERESIS) return;
      sector = (Math.round(angle / SECTOR) + CLOCKWISE.length) % CLOCKWISE.length;
      setDirection(CLOCKWISE[sector]);
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(aim);
    };
    const onPointerMove = (e: PointerEvent) => {
      pointer = { x: e.clientX, y: e.clientY };
      schedule();
    };
    const onTap = (e: PointerEvent) => {
      pointer = { x: e.clientX, y: e.clientY };
      schedule();
      window.clearTimeout(settle);
      settle = window.setTimeout(() => {
        sector = -1;
        setDirection('center');
      }, TAP_LOOK_MS);
    };

    if (finePointer) {
      window.addEventListener('pointermove', onPointerMove, { passive: true });
      window.addEventListener('scroll', schedule, { passive: true });
    } else {
      window.addEventListener('pointerdown', onTap, { passive: true });
    }
    return () => {
      cancelAnimationFrame(frame);
      window.clearTimeout(settle);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('pointerdown', onTap);
    };
  }, [tracking]);

  // Idle blink so a still mascot does not read as a picture. Only facing forward:
  // the reactions sheet is drawn front-on, so a blink mid head-turn would snap.
  const facing = look ?? direction;
  const idle = !mood && !boop && facing === 'center';
  useEffect(() => {
    if (!idle || reducedMotion()) return;
    let open = 0;
    let next = 0;
    const loop = () => {
      next = window.setTimeout(() => {
        setBlink(true);
        open = window.setTimeout(() => {
          setBlink(false);
          loop();
        }, BLINK_MS);
      }, 3200 + Math.random() * 3600);
    };
    loop();
    return () => {
      window.clearTimeout(next);
      window.clearTimeout(open);
      setBlink(false);
    };
  }, [idle]);

  // Head turn: the cell being left fades out while the new one fades in.
  const lastFacing = useRef(facing);
  useEffect(() => {
    const prev = lastFacing.current;
    lastFacing.current = facing;
    const from = turnFromRef.current;
    const to = turnToRef.current;
    if (prev === facing || !from || !to || reducedMotion()) return;
    Object.assign(from.style, cell(DIRECTIONS.indexOf(prev)));
    from.animate([{ opacity: 1 }, { opacity: 0 }], { duration: TURN_FADE_MS, fill: 'forwards' });
    to.animate([{ opacity: 0 }, { opacity: 1 }], { duration: TURN_FADE_MS });
  }, [facing]);

  // Idle breathing, and a small hop whenever the caller hands over a new mood.
  useEffect(() => {
    const el = breatheRef.current;
    if (!el || reducedMotion()) return;
    const breath = el.animate(BREATHE, { duration: 1900, iterations: Infinity, direction: 'alternate', easing: 'ease-in-out' });
    return () => breath.cancel();
  }, []);
  const lastMood = useRef(mood);
  useEffect(() => {
    if (lastMood.current === mood) return;
    lastMood.current = mood;
    if (mood && !reducedMotion()) hopRef.current?.animate(HOP, { duration: 520 });
  }, [mood]);

  // Read the ref at cleanup time: onBoop refills the same array.
  useEffect(() => () => timersRef.current.forEach(window.clearTimeout), []);

  const onBoop = () => {
    timersRef.current.splice(0).forEach(window.clearTimeout);
    const later = (ms: number, next: MascotMood | null) => {
      timersRef.current.push(window.setTimeout(() => setBoop(next), ms));
    };
    const now = Date.now();
    const boops = boopsRef.current;
    boops.count = now - boops.at < DIZZY_WINDOW ? boops.count + 1 : 1;
    boops.at = now;
    if (boops.count >= DIZZY_AFTER) {
      boops.count = 0;
      setBoop('dizzy');
      later(DIZZY_END, null);
    } else {
      setBoop('blink');
      later(BOOP_PAYOFF, PAYOFFS[(boops.count - 1) % PAYOFFS.length]);
      later(BOOP_END, null);
    }
    if (reducedMotion()) return;
    // Per-keyframe easing with a linear effect, so the offsets keep their timing.
    squashRef.current?.animate(SQUASH, { duration: SQUASH_MS, easing: 'linear' });
  };

  const reaction = boop ?? mood ?? (blink ? 'blink' : null);
  const Root = interactive ? 'button' : 'span';

  return (
    <Root
      ref={rootRef as RefObject<HTMLButtonElement & HTMLSpanElement>}
      {...(interactive
        ? {
            type: 'button' as const,
            onClick: onBoop,
            tabIndex: -1,
            // aria-hidden + focusable is an ARIA violation; the boop is an easter egg.
            onMouseDown: (e: ReactMouseEvent) => e.preventDefault(),
          }
        : {})}
      aria-hidden
      className={className}
      style={{
        position: 'relative',
        display: 'block',
        flexShrink: 0,
        width: size,
        height: size,
        padding: 0,
        border: 0,
        background: 'transparent',
        appearance: 'none',
        cursor: interactive ? 'pointer' : 'inherit',
        userSelect: 'none',
        WebkitTapHighlightColor: 'transparent',
      }}
    >
      <span ref={hopRef} style={{ display: 'block', width: '100%', height: '100%', transformOrigin: '50% 90%' }}>
        <span ref={breatheRef} style={{ display: 'block', width: '100%', height: '100%', transformOrigin: '50% 90%' }}>
          <span
            ref={squashRef}
            style={{
              position: 'relative',
              display: 'block',
              width: '100%',
              height: '100%',
              transformOrigin: '50% 78%',
              opacity: ready ? 1 : 0,
              transition: 'opacity 0.18s ease',
            }}
          >
            <span style={{ ...layer, opacity: reaction ? 0 : 1, transition: FACE_FADE }}>
              <span ref={turnFromRef} style={{ ...layer, backgroundImage: `url(${sheets.directions})`, opacity: 0 }} />
              <span ref={turnToRef} style={{ ...layer, backgroundImage: `url(${sheets.directions})`, ...cell(DIRECTIONS.indexOf(facing)) }} />
            </span>
            <span
              style={{
                ...layer,
                backgroundImage: `url(${sheets.reactions})`,
                ...cell(REACTIONS.indexOf(reaction ?? 'blink')),
                opacity: reaction ? 1 : 0,
                transition: FACE_FADE,
              }}
            />
          </span>
        </span>
      </span>
    </Root>
  );
}
