import { useCallback, useEffect, useLayoutEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { canMoveUnit } from '../../lib/roll-academy/transactions';
import type { AcademyAction, AcademyUnit, ActionFailure, Session, UnitLocation } from '../../lib/roll-academy/types';
import { keyboardTargetIsEditable, type AcademySettings } from './academy-storage';

/** The shortcut-driven buttons: the round flashes the matching one so a key press reads like a click. */
export type PressName = 'refresh' | 'buyXp' | 'sell' | 'assign';
type Picked = { from: UnitLocation; unit: AcademyUnit };
type Target = UnitLocation | 'sell' | null;
type Drag = Picked & { pointer: number; x: number; y: number; started: boolean; target: Target };

export function getDeployTarget(player: Session['player'], from: UnitLocation): UnitLocation | null {
  const zone = from.zone === 'board' ? 'bench' : 'board';
  const index = player[zone].indexOf(null);
  const to = { zone, index } as const;
  return canMoveUnit(player, from, to).ok ? to : null;
}

const equal = (a: UnitLocation, b: UnitLocation) => a.zone === b.zone && a.index === b.index;

function dropTarget(x: number, y: number): Target {
  const selector = '[data-drop-slot],[data-drop-sell]';
  const top = document.elementFromPoint(x, y);
  // The first drag event can arrive before React disables the portrait's pointer target.
  const el = top?.hasAttribute('data-item-unit')
    ? document.elementsFromPoint(x, y).map(element => element.closest<HTMLElement>(selector)).find(Boolean)
    : top?.closest<HTMLElement>(selector);
  if (!el) return null;
  if (el.hasAttribute('data-drop-sell')) return 'sell';
  const [zone, index] = (el.dataset.dropSlot ?? '').split(':');
  return zone === 'board' || zone === 'bench' ? { zone, index: Number(index) } : null;
}

/** Why W cannot send `from` across: no free hex under the level cap, or no free bench slot. */
export function deployRefusal(from: UnitLocation): ActionFailure {
  return from.zone === 'bench' ? 'board' : 'bench';
}

export function useAcademyInput(
  session: Session, settings: AcademySettings, blocked: boolean,
  run: (action: AcademyAction) => Session, lift: () => void, refuse?: (reason: ActionFailure) => void,
  onPress?: (name: PressName) => void, itemSelection = false,
) {
  const [selected, setSelected] = useState<Picked | null>(null);
  const [dragging, setDragging] = useState<Drag | null>(null);
  const drag = useRef<Drag | null>(null);
  const ghost = useRef<HTMLDivElement>(null);
  const hovered = useRef<UnitLocation | null>(null);
  const [hoverAt, setHoverAt] = useState<UnitLocation | null>(null);
  const suppressClick = useRef(0);
  const current = useRef({ session, settings, blocked, run, lift, selected, refuse, onPress, itemSelection });
  useLayoutEffect(() => {
    current.current = { session, settings, blocked, run, lift, selected, refuse, onPress, itemSelection };
  }, [session, settings, blocked, run, lift, selected, refuse, onPress, itemSelection]);
  const cancel = useCallback(() => { drag.current = null; setDragging(null); }, []);

  useEffect(() => {
    if (blocked) { cancel(); hovered.current = null; setHoverAt(null); }
  }, [blocked, cancel]);
  useEffect(() => {
    if (itemSelection) { cancel(); setSelected(null); }
  }, [itemSelection, cancel]);

  useEffect(() => {
    const move = (event: PointerEvent) => {
      const data = drag.current;
      if (!data || event.pointerId !== data.pointer) return;
      if (!data.started && Math.hypot(event.clientX - data.x, event.clientY - data.y) < 5) return;
      if (!data.started) {
        data.started = true;
        setSelected(null);
        current.current.lift();
      }
      const previous = data.target;
      data.target = dropTarget(event.clientX, event.clientY);
      const sameTarget = previous && data.target && previous !== 'sell' && data.target !== 'sell' ? equal(previous, data.target) : previous === data.target;
      if (!ghost.current || !sameTarget) setDragging({ ...data, x: event.clientX, y: event.clientY });
      if (ghost.current) ghost.current.style.transform = `translate3d(${event.clientX}px,${event.clientY}px,0)`;
    };
    const release = (event: PointerEvent) => {
      const data = drag.current;
      if (!data || data.pointer !== event.pointerId) return;
      cancel();
      if (!data.started) return;
      suppressClick.current = performance.now() + 100;
      const to = dropTarget(event.clientX, event.clientY);
      if (!to || current.current.blocked) return;
      if (to === 'sell') current.current.run({ type: 'sell', at: data.from, expectedUnit: data.unit });
      else if (!equal(to, data.from)) current.current.run({ type: 'move', from: data.from, to, expectedUnit: data.unit });
    };
    const press = (event: KeyboardEvent) => {
      const state = current.current;
      if (event.key === 'Escape') { cancel(); setSelected(null); return; }
      if (state.blocked || event.defaultPrevented || event.repeat || event.isComposing || event.ctrlKey || event.altKey || event.metaKey || keyboardTargetIsEditable(event.target)) return;
      const key = state.settings.shortcuts;
      const dispatch = (action: AcademyAction) => { event.preventDefault(); state.run(action); };
      if (event.code === key.refresh) { state.onPress?.('refresh'); dispatch({ type: 'refresh' }); }
      else if (event.code === key.buyXp && state.session.player.level < state.session.rules.maxLevel) { state.onPress?.('buyXp'); dispatch({ type: 'buyXp' }); }
      else if (event.code === key.sell || event.code === key.assign) {
        // With an item in hand the pointer is aiming the item, so E / W must not sell or move the unit under it
        if (state.itemSelection) return;
        // The unit under the pointer is the target; a click-selected unit only counts when nothing is hovered
        const under = hovered.current && state.session.player[hovered.current.zone][hovered.current.index] ? hovered.current : null;
        const from = under ?? state.selected?.from;
        const unit = from && state.session.player[from.zone][from.index];
        if (!from || !unit) return;
        state.onPress?.(event.code === key.sell ? 'sell' : 'assign');
        if (event.code === key.sell) dispatch({ type: 'sell', at: from, expectedUnit: unit });
        else {
          const to = getDeployTarget(state.session.player, from);
          if (!to) { event.preventDefault(); state.refuse?.(deployRefusal(from)); return; }
          dispatch({ type: 'move', from, to, expectedUnit: unit });
        }
        cancel();
        setSelected(null);
      }
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', release);
    window.addEventListener('pointercancel', cancel);
    window.addEventListener('blur', cancel);
    window.addEventListener('keydown', press);
    return () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', release);
      window.removeEventListener('pointercancel', cancel);
      window.removeEventListener('blur', cancel);
      window.removeEventListener('keydown', press);
    };
  }, [cancel]);

  function pick(from: UnitLocation, event: ReactPointerEvent) {
    const unit = session.player[from.zone][from.index];
    if (blocked || itemSelection || event.button !== 0 || !unit) return;
    drag.current = { from, unit, pointer: event.pointerId, x: event.clientX, y: event.clientY, started: false, target: null };
  }

  function click(at: UnitLocation) {
    if (blocked || itemSelection || performance.now() < suppressClick.current) return;
    if (selected) {
      if (!equal(selected.from, at)) run({ type: 'move', from: selected.from, to: at, expectedUnit: selected.unit });
      setSelected(null);
    } else {
      const unit = session.player[at.zone][at.index];
      if (unit) { setSelected({ from: at, unit }); lift(); }
    }
  }

  return {
    selected, dragging, ghost, pick, click,
    /** Slot under the pointer (empty slots included, so a unit that lands there becomes the target). */
    hovered: hoverAt,
    hover: (at: UnitLocation | null) => { hovered.current = at; setHoverAt(at); },
    sellSelected: () => {
      if (selected && !blocked) run({ type: 'sell', at: selected.from, expectedUnit: selected.unit });
      setSelected(null);
    },
    deploySelected: () => {
      if (!selected || blocked) return;
      const to = getDeployTarget(session.player, selected.from);
      if (to) run({ type: 'move', from: selected.from, to, expectedUnit: selected.unit });
      else refuse?.(deployRefusal(selected.from));
      setSelected(null);
    },
  };
}
