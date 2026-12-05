import { useEffect, useLayoutEffect, useMemo, useRef, type RefObject } from 'react';
import { useLanguage } from '../../lib/i18n/LanguageContext';
import { tx } from '../../lib/i18n/tx';
import { findAcademyLootContacts, getAcademyLootPose, layoutAcademyLoot, type ArenaLootDrop } from '../../lib/roll-academy/arena-loot';
import {
  ACADEMY_ARENA_HEIGHT, createAcademyMovement,
  setAcademyMovementTarget, stepAcademyMovement, stopAcademyMovement, type ArenaPoint,
} from '../../lib/roll-academy/arena-movement';
import { academyArenaDepth, academyArenaPointFromProjectedClient, projectAcademyArenaPoint } from '../../lib/roll-academy/arena-projection';
import type { Session } from '../../lib/roll-academy/types';
import './academy-arena.css';

const COLLECTION_MS = 240;
const RIGHT_BUTTON_MASK = 2;
const lastTransforms = new WeakMap<HTMLElement, string>();
type ItemState = NonNullable<Session['items']>;
type ArenaPlayProps = {
  arena: RefObject<HTMLDivElement | null>;
  session: Session;
  items: ItemState;
  direct: boolean;
  blocked: boolean;
  hidden: boolean;
  motion: boolean;
  collect: (drop: ArenaLootDrop, keyboard: boolean) => Session;
};

function position(node: HTMLElement, point: ArenaPoint, width: number, height: number, groundMarker = false) {
  const frame = projectAcademyArenaPoint(point);
  const transform = `translate3d(${frame.x * width}px,${frame.y * height}px,0px) scale(${frame.scale})`;
  const depth = String(groundMarker ? 1 : academyArenaDepth(frame.y));
  if (lastTransforms.get(node) !== transform) {
    lastTransforms.set(node, transform);
    node.style.transform = transform;
  }
  if (node.style.zIndex !== depth) node.style.zIndex = depth;
}

function setPhase(node: HTMLElement, phase: string) {
  if (node.dataset.phase !== phase) node.dataset.phase = phase;
}

function available(items: Session['items'], drop: ArenaLootDrop) {
  return drop.kind === 'armory'
    ? items?.armories.some(entry => entry.id === drop.id && entry.status === 'ready')
    : items?.orbs.some(entry => entry.id === drop.id && !entry.collected);
}

export function AcademyLootControls({ direct, onToggle }: { direct: boolean; onToggle: () => void }) {
  return <div className="ra3-loot-controls">
    <span className="ra3-move-hint" title={tx('Right-click or hold on the board to move', 'Nhấp hoặc giữ chuột phải trên sân để di chuyển')}>
      {tx('Right-click to move', 'Chuột phải để di chuyển')}
    </span>
    <button type="button" data-direct-loot className="ra3-direct-loot" aria-pressed={direct} onClick={onToggle}
      title={tx('Pick up landed loot using a click or the keyboard', 'Nhặt chiến lợi phẩm đã chạm đất bằng chuột hoặc bàn phím')}>
      {tx('Direct pickup', 'Nhặt trực tiếp')}
    </button>
  </div>;
}

export function AcademyArenaPlay({ arena, session, items, direct, blocked, hidden, motion, collect }: ArenaPlayProps) {
  const { locName } = useLanguage();
  const scenario = session.scenario;
  const drops = useMemo(() => {
    const setup = scenario.itemSetup;
    if (!setup) return [];
    const inputs = [
      ...(setup.loot ?? []).map(({ id, kind }) => ({ id, kind, spawnAtMs: setup.arenaLoot?.[id] })),
      ...(setup.armories ?? []).map(({ id }) => ({ id, kind: 'armory' as const, spawnAtMs: setup.arenaLoot?.[id] })),
    ];
    return layoutAcademyLoot(scenario.seed, inputs).map(drop => ({ ...drop, screen: projectAcademyArenaPoint(drop.position) }));
  }, [scenario]);
  const token = useRef<HTMLDivElement>(null);
  const marker = useRef<HTMLDivElement>(null);
  const overlay = useRef<HTMLDivElement>(null);
  const latest = useRef({ session, blocked, motion, collect, receivedAt: 0 });
  const wake = useRef<(() => void) | null>(null);

  useLayoutEffect(() => {
    latest.current = { session, blocked, motion, collect, receivedAt: performance.now() };
    wake.current?.();
  }, [session, blocked, motion, collect]);

  useEffect(() => {
    const surface = arena.current;
    const layer = overlay.current;
    const avatar = token.current;
    const waypoint = marker.current;
    if (!surface || !layer || !avatar || !waypoint) return;
    const surfaceElement = surface;
    const avatarElement = avatar;
    const waypointElement = waypoint;
    let movement = createAcademyMovement();
    let width = 0;
    let height = 0;
    let holding = false;
    let frame = 0;
    let previousTime = 0;
    let previousElapsed = 0;
    let collectUntil = 0;
    const nodes = new Map(Array.from(layer.querySelectorAll<HTMLElement>('[data-arena-drop]'), node => [node.dataset.arenaDrop, node]));
    const capacityWait = new Map<string, number>();
    const pending = new Map<string, number>();
    const seen = new Set<string>();

    function tick(timestamp: number) {
      frame = 0;
      const current = latest.current;
      const active = !current.blocked && current.session.status === 'active';
      const elapsed = active
        ? Math.max(previousElapsed, current.session.elapsedMs + Math.max(0, timestamp - current.receivedAt))
        : current.session.elapsedMs;
      if (!active) {
        release();
        movement = stopAcademyMovement(movement);
      }

      const before = movement;
      const deltaMs = previousTime ? timestamp - previousTime : 0;
      movement = stepAcademyMovement(before, deltaMs);
      const at = movement.position;
      const eligible = drops.filter(drop => available(latest.current.session.items, drop));

      if (active) {
        const touching = new Set(findAcademyLootContacts(eligible, at, at, elapsed).map(({ drop }) => drop.id));
        for (const id of capacityWait.keys()) {
          if (!touching.has(id)) capacityWait.delete(id);
        }
        for (const { drop } of findAcademyLootContacts(eligible, before.position, at, elapsed, previousElapsed || elapsed,
          { movement: before, deltaMs })) {
          const state = latest.current.session;
          if (state.status !== 'active' || !state.items) break;
          const free = state.items.inventoryCapacity - state.items.inventory.length;
          if (free <= (capacityWait.get(drop.id) ?? -1)) continue;
          const next = latest.current.collect(drop, false);
          latest.current.session = next;
          latest.current.receivedAt = performance.now();
          if (next.lastResult.ok && !available(next.items, drop)) {
            capacityWait.delete(drop.id);
            pending.set(drop.id, timestamp);
            collectUntil = timestamp + COLLECTION_MS;
          } else if (!next.lastResult.ok && next.lastResult.reason === 'itemCapacity') {
            capacityWait.set(drop.id, free);
          }
        }
      }

      position(avatarElement, at, width, height);
      avatarElement.dataset.x = at.x.toFixed(2);
      avatarElement.dataset.y = at.y.toFixed(2);
      const direction = Math.cos(movement.facing);
      if (Math.abs(direction) > 0.06) avatarElement.dataset.facing = direction < 0 ? 'left' : 'right';
      setPhase(avatarElement, current.motion && timestamp < collectUntil ? 'collecting' : movement.phase);
      const moving = movement.phase !== 'idle';
      waypointElement.hidden = !moving || !current.motion || !active;
      if (!waypointElement.hidden) position(waypointElement, movement.target, width, height, true);

      let animating = current.motion && timestamp < collectUntil;
      for (const drop of drops) {
        const node = nodes.get(drop.id);
        if (!node) continue;

        if (!available(latest.current.session.items, drop)) {
          if (seen.delete(drop.id) && !pending.has(drop.id)) pending.set(drop.id, timestamp);
          const start = pending.get(drop.id);
          if (current.motion && start !== undefined && timestamp - start < COLLECTION_MS) {
            setPhase(node, 'collecting');
            animating = true;
          } else {
            setPhase(node, 'collected');
            pending.delete(drop.id);
          }
          continue;
        }

        seen.add(drop.id);
        const pose = getAcademyLootPose(drop, elapsed);
        const showFlight = current.motion && (pose.phase === 'dropping' || pose.phase === 'bouncing');
        animating ||= showFlight;
        const ground = showFlight ? pose.position : drop.position;
        position(node, ground, width, height);
        const heightStyle = `${showFlight ? pose.height / ACADEMY_ARENA_HEIGHT * height : 0}px`;
        if (node.style.getPropertyValue('--loot-height') !== heightStyle) node.style.setProperty('--loot-height', heightStyle);
        setPhase(node, pose.phase);
        if (capacityWait.has(drop.id)) node.dataset.full = 'true';
        else if (node.dataset.full) delete node.dataset.full;
      }

      previousElapsed = elapsed;
      previousTime = timestamp;
      if (active && (moving || animating)) {
        schedule();
      } else {
        previousTime = 0;
      }
    }

    function schedule() {
      if (!frame) frame = requestAnimationFrame(tick);
    }

    function measure() {
      const rect = surfaceElement.getBoundingClientRect();
      width = rect.width;
      height = rect.height;
      schedule();
    }

    function aim(event: MouseEvent) {
      const point = academyArenaPointFromProjectedClient(event.clientX, event.clientY, surfaceElement.getBoundingClientRect());
      if (!point) return false;
      movement = setAcademyMovementTarget(movement, point);
      schedule();
      return true;
    }

    function pointerDown(event: MouseEvent) {
      if (event.button !== 2 || latest.current.blocked || latest.current.session.status !== 'active') return;
      if (aim(event)) {
        holding = true;
        event.preventDefault();
      }
    }

    function pointerMove(event: PointerEvent) {
      if (!holding) return;
      if (!(event.buttons & RIGHT_BUTTON_MASK) || latest.current.blocked) release();
      else aim(event);
    }

    function release() {
      holding = false;
    }

    function pointerUp(event: MouseEvent) {
      if (event.button === 2 || !(event.buttons & RIGHT_BUTTON_MASK)) release();
    }

    function focusLost() {
      release();
      movement = stopAcademyMovement(movement);
      schedule();
    }

    function visibilityChanged() {
      if (document.hidden) focusLost();
    }

    function contextMenu(event: MouseEvent) {
      if (!latest.current.blocked && latest.current.session.status === 'active'
        && academyArenaPointFromProjectedClient(event.clientX, event.clientY, surfaceElement.getBoundingClientRect())) event.preventDefault();
    }

    wake.current = schedule;
    const resize = new ResizeObserver(measure);
    resize.observe(surface);
    measure();
    surface.addEventListener('mousedown', pointerDown);
    surface.addEventListener('contextmenu', contextMenu);
    window.addEventListener('pointermove', pointerMove);
    window.addEventListener('mouseup', pointerUp);
    window.addEventListener('pointercancel', focusLost);
    window.addEventListener('blur', focusLost);
    document.addEventListener('visibilitychange', visibilityChanged);
    return () => {
      wake.current = null;
      cancelAnimationFrame(frame);
      resize.disconnect();
      surface.removeEventListener('mousedown', pointerDown);
      surface.removeEventListener('contextmenu', contextMenu);
      window.removeEventListener('pointermove', pointerMove);
      window.removeEventListener('mouseup', pointerUp);
      window.removeEventListener('pointercancel', focusLost);
      window.removeEventListener('blur', focusLost);
      document.removeEventListener('visibilitychange', visibilityChanged);
    };
  }, [arena, drops]);

  return <div ref={overlay} className="ra3-arena-play" data-motion={motion} hidden={hidden}>
    <div ref={marker} className="ra3-waypoint" aria-hidden="true" hidden />
    {drops.map(drop => {
      const orb = items.orbs.find(entry => entry.id === drop.id);
      const armory = items.armories.find(entry => entry.id === drop.id);
      if (!orb && !armory) return null;
      const prize = armory ? 'armory' : orb?.reward.gold && orb.reward.itemIds.length ? 'mixed'
        : orb?.reward.gold ? 'gold' : orb?.reward.itemIds.some(id => items.definitions[id]?.category !== 'component') ? 'gear' : 'item';
      const name = locName({ name: armory?.label ?? orb!.label, nameEn: armory?.labelEn ?? orb?.labelEn });
      const label = armory ? tx('Open {name}', 'Mở {name}', { name }) : tx('Collect {name}', 'Nhận {name}', { name });
      const enabled = direct && !blocked && session.status === 'active' && session.elapsedMs >= drop.restAtMs && available(items, drop);
      return <div key={drop.id} className="ra3-drop" data-arena-drop={drop.id} data-phase="waiting" data-prize={prize}
        data-x={drop.position.x} data-y={drop.position.y} data-screen-x={drop.screen.x} data-screen-y={drop.screen.y}>
        <span className="ra3-drop-shadow" aria-hidden="true" />
        <button type="button" className="ra3-drop-button" aria-label={label} title={enabled ? label : undefined}
          data-loot-orb={orb?.id} data-armory-open={armory?.id} disabled={!enabled} aria-hidden={!enabled}
          onClick={event => {
            const next = collect(drop, event.detail === 0);
            latest.current.session = next;
            latest.current.receivedAt = performance.now();
            wake.current?.();
          }}>
          <span className="ra3-drop-spark" aria-hidden="true" />
          <svg className="ra3-drop-art" viewBox="0 0 28 28" aria-hidden="true">
            {drop.kind === 'orb'
              ? <><circle cx="14" cy="14" r="10" /><path d="M14 7l2 4.9L21 14l-5 2.1L14 21l-2-4.9L7 14l5-2.1Z" /></>
              : <><path d="M4 11h20v12H4zM4 11l2-5h16l2 5M14 6v9M9 23v-3m10 3v-3" /><path d="M12 12h4v5h-4z" /></>}
          </svg>
        </button>
      </div>;
    })}
    <div ref={token} className="ra3-tactician" data-tactician-token data-phase="idle" aria-hidden="true">
      <span className="ra3-tactician-shadow" />
      <span className="ra3-tactician-pose">
        <span className="ra3-tactician-tail" />
        <span className="ra3-tactician-body"><i /><i /></span>
        <span className="ra3-tactician-crest" />
      </span>
    </div>
  </div>;
}
