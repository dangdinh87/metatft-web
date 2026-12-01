import { useEffect, useLayoutEffect, useRef, useState, type MutableRefObject } from 'react';
import type { AcademyRules } from '../../lib/roll-academy/types';
import { AcademyArtwork } from './AcademyArtwork';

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

export interface FlightRect { x: number; y: number; width: number; height: number }
export interface Flight {
  id: number;
  championId: string;
  cost?: number;
  art: 'shop' | 'board';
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
    const animation = el.animate([
      { transform: 'translate3d(0,0,0) scale(1)', opacity: 1, offset: 0 },
      { opacity: 1, offset: 0.7 },
      { transform: `translate3d(${dx}px,${dy}px,0) scale(${scale})`, opacity: 0, offset: 1 },
    ], { duration: flight.duration, delay: flight.delay ?? 0, easing: 'cubic-bezier(0.5,0,0.2,1)', fill: 'both' });
    animation.onfinish = () => onDone(flight.id);
    return () => animation.cancel();
  }, [flight, from, to, onDone]);
  return <div ref={node} className="ra2-flight" aria-hidden="true"
    style={{ left: from.x, top: from.y, width: from.width, height: from.height }}>
    <AcademyArtwork rules={rules} id={flight.championId} cost={flight.cost} type={flight.art} />
  </div>;
}

export function AcademyFlights({ rules, flights, onDone }: { rules: AcademyRules; flights: readonly Flight[]; onDone: (id: number) => void }) {
  return <>{flights.map(flight => <FlightItem key={flight.id} rules={rules} flight={flight} onDone={onDone} />)}</>;
}
