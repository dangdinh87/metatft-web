import { useEffect, useRef, type RefObject } from 'react';

/**
 * Pointer-driven depth for a challenge tile: the card tilts toward the cursor on a spring, the art and the text
 * slide against each other (depth, not zoom), and a soft highlight follows the pointer. Everything is transform
 * or opacity, written straight to the elements from one rAF loop (no React state per frame) that sleeps as soon
 * as the springs settle, after which the inline styles are dropped so the CSS rest / keyboard-focus states apply.
 *
 * Reduced motion and touch skip all of it: CSS gives a plain lift instead.
 */
const SPRING = { stiffness: 260, damping: 28 };
const PRESS_SPRING = { stiffness: 520, damping: 26 };
const MAX_TILT = 8;
const LIFT = 6;
const ART_SHIFT = 6;
const TEXT_SHIFT = 8;
const SHEEN_OPACITY = 0.22;
const REST_EPSILON = 0.002;

interface Axis { x: number; v: number; to: number }
const axis = (x = 0): Axis => ({ x, v: 0, to: x });

function step(a: Axis, { stiffness, damping }: typeof SPRING, dt: number) {
  a.v += (-stiffness * (a.x - a.to) - damping * a.v) * dt;
  a.x += a.v * dt;
}

const settled = (a: Axis, size = 1) => Math.abs(a.x - a.to) < REST_EPSILON * size && Math.abs(a.v) < 0.01 * size;

export interface TileLayers {
  root: RefObject<HTMLElement | null>;
  card: RefObject<HTMLElement | null>;
  art: RefObject<HTMLElement | null>;
  body: RefObject<HTMLElement | null>;
  sheen: RefObject<HTMLElement | null>;
}

export function useTileTilt(layers: TileLayers, onHover?: () => void, onPress?: () => void) {
  const cues = useRef({ onHover, onPress });
  useEffect(() => { cues.current = { onHover, onPress }; });

  useEffect(() => {
    const root = layers.root.current;
    const card = layers.card.current;
    const art = layers.art.current;
    const body = layers.body.current;
    const sheen = layers.sheen.current;
    if (!root || !card || !art || !body || !sheen) return;

    const calm = window.matchMedia('(prefers-reduced-motion: reduce)');
    const tx = axis();
    const ty = axis();
    const lift = axis();
    const shine = axis();
    const sx = axis();
    const sy = axis();
    const press = axis(1);
    let hovering = false;
    let frame = 0;
    let last = 0;
    let pressTimer = 0;

    const focusLift = () => root.matches(':focus-visible');

    const paint = () => {
      card.style.transform = `perspective(900px) translate3d(0, ${(-LIFT * lift.x).toFixed(2)}px, 0) rotateX(${(-ty.x * MAX_TILT).toFixed(3)}deg) rotateY(${(tx.x * MAX_TILT).toFixed(3)}deg) scale(${press.x.toFixed(4)})`;
      art.style.transform = `translate3d(${(-tx.x * ART_SHIFT).toFixed(2)}px, ${(-ty.x * ART_SHIFT).toFixed(2)}px, 0)`;
      body.style.transform = `translate3d(${(tx.x * TEXT_SHIFT).toFixed(2)}px, ${(ty.x * TEXT_SHIFT).toFixed(2)}px, 0)`;
      sheen.style.transform = `translate3d(${sx.x.toFixed(1)}px, ${sy.x.toFixed(1)}px, 0)`;
      sheen.style.opacity = (shine.x * SHEEN_OPACITY).toFixed(3);
    };

    const release = () => {
      for (const el of [card, art, body, sheen]) { el.style.transform = ''; el.style.willChange = ''; }
      card.style.transition = '';
      sheen.style.opacity = '';
    };

    const tick = (now: number) => {
      const dt = Math.min(0.034, (now - last) / 1000 || 0.016);
      last = now;
      // Two half-steps keep the stiff press spring stable on slow frames
      for (let i = 0; i < 2; i++) {
        for (const a of [tx, ty, lift, shine]) step(a, SPRING, dt / 2);
        step(sx, SPRING, dt / 2);
        step(sy, SPRING, dt / 2);
        step(press, PRESS_SPRING, dt / 2);
      }
      paint();
      const asleep = [tx, ty, lift, shine, press].every((a) => settled(a)) && settled(sx, 100) && settled(sy, 100);
      if (asleep) {
        frame = 0;
        // Resting for good: hand the card back to CSS. While the pointer still rests on it the pose stays inline.
        if (!hovering) release();
        return;
      }
      frame = requestAnimationFrame(tick);
    };

    const wake = () => {
      if (frame) return;
      for (const el of [card, art, body, sheen]) el.style.willChange = 'transform';
      card.style.transition = 'none';
      last = performance.now();
      frame = requestAnimationFrame(tick);
    };

    const aim = (event: PointerEvent) => {
      const rect = root.getBoundingClientRect();
      const px = event.clientX - rect.left;
      const py = event.clientY - rect.top;
      tx.to = Math.max(-1, Math.min(1, (px / rect.width) * 2 - 1));
      ty.to = Math.max(-1, Math.min(1, (py / rect.height) * 2 - 1));
      sx.to = px;
      sy.to = py;
    };

    const onEnter = (event: PointerEvent) => {
      if (event.pointerType === 'touch') return;
      cues.current.onHover?.();
      if (calm.matches) return;
      hovering = true;
      if (!frame) {
        // Start from where CSS left the card (lifted when the keyboard already holds it)
        lift.x = focusLift() ? 1 : 0;
        const rect = root.getBoundingClientRect();
        sx.x = event.clientX - rect.left;
        sy.x = event.clientY - rect.top;
      }
      aim(event);
      lift.to = 1;
      shine.to = 1;
      wake();
    };

    const onMove = (event: PointerEvent) => {
      if (!hovering) return;
      aim(event);
      wake();
    };

    const onLeave = () => {
      if (!hovering) return;
      hovering = false;
      tx.to = 0;
      ty.to = 0;
      lift.to = focusLift() ? 1 : 0;
      shine.to = 0;
      if (press.to !== 1) { window.clearTimeout(pressTimer); press.to = 1; }
      wake();
    };

    // Press: dip to .96, then spring past 1 and settle (the click opens the setup modal in the same breath)
    const onDown = (event: PointerEvent) => {
      if (event.pointerType === 'touch' || event.button !== 0) return;
      cues.current.onPress?.();
      if (calm.matches) return;
      window.clearTimeout(pressTimer);
      press.to = 0.96;
      wake();
    };
    const onUp = () => {
      if (calm.matches || press.to === 1) return;
      press.to = 1.02;
      wake();
      pressTimer = window.setTimeout(() => { press.to = 1; wake(); }, 110);
    };

    root.addEventListener('pointerenter', onEnter);
    root.addEventListener('pointermove', onMove);
    root.addEventListener('pointerleave', onLeave);
    root.addEventListener('pointerdown', onDown);
    root.addEventListener('pointerup', onUp);
    root.addEventListener('pointercancel', onUp);
    return () => {
      root.removeEventListener('pointerenter', onEnter);
      root.removeEventListener('pointermove', onMove);
      root.removeEventListener('pointerleave', onLeave);
      root.removeEventListener('pointerdown', onDown);
      root.removeEventListener('pointerup', onUp);
      root.removeEventListener('pointercancel', onUp);
      window.clearTimeout(pressTimer);
      cancelAnimationFrame(frame);
      release();
    };
    // The layer refs are stable for the life of the tile; the cue callbacks are read through `cues`
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}
