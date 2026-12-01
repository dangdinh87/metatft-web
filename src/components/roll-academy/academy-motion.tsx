import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type MutableRefObject, type PointerEvent } from 'react';
import type { AcademyRules } from '../../lib/roll-academy/types';
import { AcademyArtwork, costStyle } from './AcademyArtwork';

/** Transform/opacity-only motion helpers for the round screen. Nothing here ever blocks input. */

export function prefersReducedMotion(): boolean {
  return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Eases a displayed integer toward `target`. The real value stays authoritative elsewhere
 * (screen readers and tests read it); this only drives what is painted.
 */
export function useTween(target: number, enabled: boolean, delayRef?: MutableRefObject<number>, durationMs = 300): number {
  const [shown, setShown] = useState(target);
  const current = useRef(target);
  useEffect(() => {
    if (!enabled || current.current === target) {
      current.current = target;
      setShown(target);
      return;
    }
    const start = current.current;
    let frame = 0;
    let begin = 0;
    const step = (now: number) => {
      const progress = Math.min(1, (now - begin) / durationMs);
      current.current = start + (target - start) * (1 - (1 - progress) ** 3);
      setShown(Math.round(current.current));
      if (progress < 1) frame = requestAnimationFrame(step);
    };
    const timer = window.setTimeout(() => {
      begin = performance.now();
      frame = requestAnimationFrame(step);
    }, delayRef?.current ?? 0);
    return () => { window.clearTimeout(timer); cancelAnimationFrame(frame); };
  }, [target, enabled, delayRef, durationMs]);
  return shown;
}

/** The value from before the latest change, for `ms` afterwards; null otherwise. Drives leave/cross-fade layers. */
export function useDeparting<T>(value: T, ms: number): T | null {
  const [departing, setDeparting] = useState<T | null>(null);
  const last = useRef(value);
  useLayoutEffect(() => {
    if (Object.is(last.current, value)) return;
    setDeparting(last.current);
    last.current = value;
    const timer = window.setTimeout(() => setDeparting(null), ms);
    return () => window.clearTimeout(timer);
  }, [value, ms]);
  return departing;
}

const TILT_DEG = 8;
const TILT_SHIFT_PX = 8;
const TILT_EASE = 0.18;
const TILT_VARS = ['--rx', '--ry', '--ax', '--ay', '--px', '--py', '--lift'] as const;

/**
 * Pointer tilt with depth for a shop card: the card leans toward the pointer, its art slides against the lean
 * (never zoomed) and a soft sheen follows. It writes CSS variables straight to the node, so no React state per frame.
 */
export function useCardTilt(enabled: boolean) {
  const node = useRef<HTMLDivElement>(null);
  const tilt = useRef({ tx: 0, ty: 0, cx: 0, cy: 0, frame: 0 });
  const settle = useCallback(function step() {
    const t = tilt.current;
    const el = node.current;
    t.frame = 0;
    if (!el) return;
    t.cx += (t.tx - t.cx) * TILT_EASE;
    t.cy += (t.ty - t.cy) * TILT_EASE;
    el.style.setProperty('--ry', `${t.cx * TILT_DEG}deg`);
    el.style.setProperty('--rx', `${-t.cy * TILT_DEG}deg`);
    el.style.setProperty('--ax', `${-t.cx * TILT_SHIFT_PX}px`);
    el.style.setProperty('--ay', `${-t.cy * TILT_SHIFT_PX}px`);
    if (Math.abs(t.tx - t.cx) + Math.abs(t.ty - t.cy) > 0.002) t.frame = requestAnimationFrame(step);
  }, []);
  useEffect(() => {
    const t = tilt.current;
    const el = node.current;
    if (!enabled && el) {
      cancelAnimationFrame(t.frame);
      t.frame = 0; t.tx = t.ty = t.cx = t.cy = 0;
      for (const name of TILT_VARS) el.style.removeProperty(name);
    }
    return () => cancelAnimationFrame(t.frame);
  }, [enabled]);
  const move = useCallback((event: PointerEvent<HTMLElement>) => {
    const el = node.current;
    if (!el) return;
    const box = el.getBoundingClientRect();
    const t = tilt.current;
    t.tx = (event.clientX - box.left) / box.width - 0.5;
    t.ty = (event.clientY - box.top) / box.height - 0.5;
    el.style.setProperty('--px', `${(t.tx + 0.5) * 100}%`);
    el.style.setProperty('--py', `${(t.ty + 0.5) * 100}%`);
    el.style.setProperty('--lift', '-6px');
    if (!t.frame) t.frame = requestAnimationFrame(settle);
  }, [settle]);
  const leave = useCallback(() => {
    const t = tilt.current;
    t.tx = t.ty = 0;
    node.current?.style.setProperty('--lift', '0px');
    if (!t.frame) t.frame = requestAnimationFrame(settle);
  }, [settle]);
  return enabled ? { ref: node, onPointerMove: move, onPointerLeave: leave } : { ref: node };
}

const PRESS_MS = 480;
const pressTimers = new WeakMap<HTMLElement, number>();

/**
 * Restarts a button's pressed animation: a flat ripple from the pointer, the icon spin or hop, and (for a shortcut,
 * which has no pointer) a quick dip. Shortcuts call it without a point and ripple from the centre.
 */
export function pressButton(el: HTMLElement | null | undefined, at?: { x: number; y: number }) {
  if (!el || (el instanceof HTMLButtonElement && el.disabled)) return;
  const box = el.getBoundingClientRect();
  el.style.setProperty('--rx', `${at ? at.x - box.left : box.width / 2}px`);
  el.style.setProperty('--ry', `${at ? at.y - box.top : box.height / 2}px`);
  el.removeAttribute('data-pressed');
  el.removeAttribute('data-keyed');
  void el.offsetWidth;
  el.setAttribute('data-pressed', '');
  if (!at) el.setAttribute('data-keyed', '');
  window.clearTimeout(pressTimers.get(el));
  pressTimers.set(el, window.setTimeout(() => { el.removeAttribute('data-pressed'); el.removeAttribute('data-keyed'); }, PRESS_MS));
}

export interface FlightRect { x: number; y: number; width: number; height: number }
export interface Flight {
  id: number;
  championId: string;
  cost?: number;
  art: 'shop' | 'board';
  /** The flight leaves a board hex, so it keeps the hexagon shape in the air. */
  hex?: boolean;
  from: FlightRect;
  /** Where the flight lands. `side` caps its final size so a wide card shrinks to a unit-sized chip. */
  to: FlightRect;
  scale?: number;
  duration: number;
  delay?: number;
}

export function rectOf(el: Element | null | undefined): FlightRect | null {
  if (!el) return null;
  const { x, y, width, height } = el.getBoundingClientRect();
  return width > 0 && height > 0 ? { x, y, width, height } : null;
}

function FlightItem({ rules, flight, onDone }: { rules: AcademyRules; flight: Flight; onDone: (id: number) => void }) {
  const node = useRef<HTMLDivElement>(null);
  const { from, to } = flight;
  useLayoutEffect(() => {
    const el = node.current;
    if (!el || typeof el.animate !== 'function') { onDone(flight.id); return; }
    const dx = to.x + to.width / 2 - (from.x + from.width / 2);
    const dy = to.y + to.height / 2 - (from.y + from.height / 2);
    const scale = flight.scale ?? Math.min(1, Math.min(to.width, to.height) / Math.max(from.width, from.height));
    // A bought card turns edge-on as it flies, so it reads as a card being picked up rather than a fade
    const flip = flight.art === 'shop';
    const pose = (x: number, y: number, size: number, turn: number) =>
      `${flip ? 'perspective(700px) ' : ''}translate3d(${x}px,${y}px,0) scale(${size})${flip ? ` rotateY(${turn}deg)` : ''}`;
    const animation = el.animate([
      { transform: pose(0, 0, 1, 0), opacity: 1, offset: 0 },
      { opacity: 1, offset: 0.7 },
      { transform: pose(dx, dy, scale, 78), opacity: 0, offset: 1 },
    ], { duration: flight.duration, delay: flight.delay ?? 0, easing: 'cubic-bezier(0.5,0,0.2,1)', fill: 'both' });
    animation.onfinish = () => onDone(flight.id);
    return () => animation.cancel();
  }, [flight, from, to, onDone]);
  return <div ref={node} className="ra2-flight" aria-hidden="true" data-hex={flight.hex || undefined} data-art={flight.art} data-cost={flight.cost}
    style={{ left: from.x, top: from.y, width: from.width, height: from.height, ...costStyle(flight.cost) } as CSSProperties}>
    <AcademyArtwork rules={rules} id={flight.championId} cost={flight.cost} type={flight.art} />
  </div>;
}

export function AcademyFlights({ rules, flights, onDone }: { rules: AcademyRules; flights: readonly Flight[]; onDone: (id: number) => void }) {
  return <>{flights.map(flight => <FlightItem key={flight.id} rules={rules} flight={flight} onDone={onDone} />)}</>;
}
