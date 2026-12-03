import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { tx } from '../../lib/i18n/tx';

const MOVE_MS = 220;
const origin = { x: 51, y: 84 };
type Point = typeof origin;

export function useTrainingTactician(
  arena: RefObject<HTMLDivElement | null>, blocked: boolean, motion: boolean,
  collect: (id: string) => void,
) {
  const [enabled, setEnabled] = useState(false);
  const [position, setPosition] = useState<Point>(origin);
  const [pending, setPending] = useState<string | null>(null);
  const timer = useRef(0);
  const latest = useRef({ blocked, collect });
  useLayoutEffect(() => { latest.current = { blocked, collect }; }, [blocked, collect]);

  useEffect(() => {
    if (blocked && timer.current) {
      window.clearTimeout(timer.current);
      timer.current = 0;
      setPending(null);
    }
  }, [blocked]);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  function move(element: HTMLElement) {
    const surface = arena.current?.getBoundingClientRect();
    if (!enabled || blocked || !surface?.width || !surface.height) return;
    const target = element.getBoundingClientRect();
    setPosition({
      x: Math.max(3, Math.min(97, (target.left + target.width / 2 - surface.left) / surface.width * 100)),
      y: Math.max(4, Math.min(94, (target.top + target.height / 2 - surface.top) / surface.height * 100)),
    });
  }
  return {
    enabled, position, pending, move,
    toggle: () => {
      window.clearTimeout(timer.current);
      timer.current = 0;
      setPending(null);
      setEnabled((previous) => !previous);
    },
    pickup: (id: string, element: HTMLElement) => {
      if (blocked) return;
      if (!enabled || !motion) {
        move(element);
        collect(id);
        return;
      }
      if (timer.current) return;
      move(element);
      setPending(id);
      timer.current = window.setTimeout(() => {
        timer.current = 0;
        setPending(null);
        if (!latest.current.blocked) latest.current.collect(id);
      }, MOVE_MS);
    },
  };
}

export function AcademyTacticianToggle({ enabled, disabled, onToggle }: { enabled: boolean; disabled: boolean; onToggle: () => void }) {
  const label = tx('Tactician pickup prototype', 'Thử nghiệm nhặt cầu bằng linh thú');
  return <button type="button" className="ra2-tactician-toggle" data-tactician-toggle aria-pressed={enabled}
    aria-label={label} title={label} disabled={disabled} onClick={onToggle}>
    <span className="ra2-tactician-mark" aria-hidden="true" />
  </button>;
}

export function AcademyTacticianToken({ position, pending, motion }: { position: Point; pending: string | null; motion: boolean }) {
  return <span className="ra2-tactician-token" data-tactician-token data-moving={motion}
    data-pickup-pending={pending ?? undefined} style={{ left: `${position.x}%`, top: `${position.y}%` }} aria-hidden="true">
    <span className="ra2-tactician-mark" />
  </span>;
}
