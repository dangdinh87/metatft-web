/**
 * Drag and drop of the team builder (@dnd-kit/core, loaded with this page only). The browser's own drag showed a
 * washed-out copy and, on phones, started only after the system's long press; here the piece itself follows the
 * pointer, the hex it would land on lights up, and it settles into that hex.
 *
 * Mouse: moves after 5px. Touch: a short hold (150ms), so a swipe over the lists still scrolls. A tap or click never
 * becomes a drag, so "tap a champion, tap a hex" works as before. The keyboard path is the hexes' own buttons.
 */
import React, { useCallback, useRef, useState } from 'react';
import {
  DndContext,
  DragOverlay,
  MouseSensor,
  TouchSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type CollisionDetection,
  type DragEndEvent,
  type DragStartEvent,
  type Modifier,
} from '@dnd-kit/core';
import { useReducedMotion } from 'framer-motion';
import { champById, getCostFill, itemById } from '../../data/gameData';
import { ChampionImage } from '../common/ChampionImage';
import type { HexCellDnd, HexLanding } from '../common/HexBoard';

export type DragPiece =
  | { kind: 'unit'; champId: string; row: number; col: number }
  | { kind: 'champ'; champId: string }
  | { kind: 'item'; itemId: string };

interface HexSpot {
  row: number;
  col: number;
}

/** On touch the piece rides above the finger, so the finger does not hide it or the hex under it. */
const TOUCH_LIFT = 34;
/** A piece lands on the nearest hex within this many hex widths of its centre; further away it goes back. */
const REACH = 0.8;

function pointOf(e: Event | null): { x: number; y: number; touch: boolean } | null {
  if (!e) return null;
  const t = (e as TouchEvent).touches?.[0];
  if (t) return { x: t.clientX, y: t.clientY, touch: true };
  const m = e as MouseEvent;
  return typeof m.clientX === 'number' ? { x: m.clientX, y: m.clientY, touch: false } : null;
}

/** Centre the piece on the pointer, whatever corner of the tile was grabbed. */
const centreOnPointer: Modifier = ({ activatorEvent, draggingNodeRect, transform }) => {
  const p = pointOf(activatorEvent);
  if (!p || !draggingNodeRect) return transform;
  return {
    ...transform,
    x: transform.x + p.x - (draggingNodeRect.left + draggingNodeRect.width / 2),
    y: transform.y + p.y - (draggingNodeRect.top + draggingNodeRect.height / 2) - (p.touch ? TOUCH_LIFT : 0),
  };
};

/** The page scrolls only when the piece is right at the edge: with the default 20% the board slid away under a finger aiming at its top row. */
const AUTO_SCROLL = { threshold: { x: 0, y: 0.1 } };
const MODIFIERS = [centreOnPointer];

/** Nearest hex to the piece's centre. Hex boxes overlap between rows, so "inside the box" is ambiguous there. */
const nearestHex: CollisionDetection = ({ collisionRect, droppableRects, droppableContainers }) => {
  const x = collisionRect.left + collisionRect.width / 2;
  const y = collisionRect.top + collisionRect.height / 2;
  let best: { id: string | number; d: number } | null = null;
  for (const c of droppableContainers) {
    const r = droppableRects.get(c.id);
    if (!r || c.disabled) continue;
    const d = Math.hypot(r.left + r.width / 2 - x, r.top + r.height / 2 - y);
    if (d <= r.width * REACH && (!best || d < best.d)) best = { id: c.id, d };
  }
  return best ? [{ id: best.id }] : [];
};

/** Screen readers use the hexes' own buttons; dnd-kit's default English announcements would talk over them. */
const SILENT = {
  announcements: {
    onDragStart: () => undefined,
    onDragOver: () => undefined,
    onDragEnd: () => undefined,
    onDragCancel: () => undefined,
  },
  screenReaderInstructions: { draggable: '' },
};

const CanDropContext = React.createContext<(piece: DragPiece, at: HexSpot) => boolean>(() => true);

export const BoardDragArea: React.FC<{
  canDrop: (piece: DragPiece, at: HexSpot) => boolean;
  onLift?: (piece: DragPiece) => void;
  onDrop: (piece: DragPiece, at: HexSpot) => void;
  /** Where the piece was let go: the board starts its settle from there */
  landing: React.RefObject<HexLanding | null>;
  children: React.ReactNode;
}> = ({ canDrop, onLift, onDrop, landing, children }) => {
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 150, tolerance: 8 } })
  );
  const reduce = useReducedMotion();
  const [piece, setPiece] = useState<DragPiece | null>(null);
  const [landed, setLanded] = useState(false);
  const hexWidth = useRef(56);

  const start = (e: DragStartEvent) => {
    const next = e.active.data.current as DragPiece;
    const hex = document.querySelector<HTMLElement>('[data-hex-cell]');
    if (hex) hexWidth.current = hex.offsetWidth;
    setLanded(false);
    setPiece(next);
    onLift?.(next);
  };
  const end = (e: DragEndEvent) => {
    const at = e.over?.data.current as HexSpot | undefined;
    const moved = e.active.data.current as DragPiece;
    const back = moved.kind === 'unit' && at?.row === moved.row && at?.col === moved.col;
    const ok = Boolean(at) && !back && canDrop(moved, at!);
    setLanded(ok);
    setPiece(null);
    if (!ok || !at) return;
    const r = e.active.rect.current.translated;
    if (r && moved.kind !== 'item') {
      landing.current = { row: at.row, col: at.col, x: r.left + r.width / 2, y: r.top + r.height / 2 };
    }
    onDrop(moved, at);
  };

  return (
    <DndContext
      sensors={sensors}
      // Here, not on the overlay: the hex is then picked from where the piece is drawn, not from under the finger
      modifiers={MODIFIERS}
      collisionDetection={nearestHex}
      accessibility={SILENT}
      autoScroll={AUTO_SCROLL}
      onDragStart={start}
      onDragEnd={end}
      onDragCancel={() => {
        setLanded(false);
        setPiece(null);
      }}
    >
      <CanDropContext.Provider value={canDrop}>{children}</CanDropContext.Provider>
      {/* Landed: the hex takes over from here. Let go elsewhere: the piece flies back to where it was picked up. */}
      <DragOverlay
        zIndex={60}
        dropAnimation={landed || reduce ? null : { duration: 180, easing: 'cubic-bezier(0.23, 1, 0.32, 1)' }}
      >
        {piece && (
          <div className="flex h-full w-full items-center justify-center pointer-events-none">
            <Piece piece={piece} hex={hexWidth.current} />
          </div>
        )}
      </DragOverlay>
    </DndContext>
  );
};

/** The piece in the hand: a board hex a touch larger than the ones on the board, or the item's icon. */
const Piece: React.FC<{ piece: DragPiece; hex: number }> = ({ piece, hex }) => {
  if (piece.kind === 'item') {
    return (
      <img
        data-drag-piece
        src={itemById.get(piece.itemId)?.icon}
        alt=""
        className="h-10 w-10 shrink-0 rounded-[6px] object-cover shadow-[0_8px_16px_rgba(0,0,0,0.5)]"
      />
    );
  }
  const champ = champById.get(piece.champId);
  if (!champ) return null;
  const w = hex * 1.12;
  return (
    <div data-drag-piece className="shrink-0 [filter:drop-shadow(0_8px_8px_rgba(0,0,0,0.5))]" style={{ width: w, height: w * 1.1547 }}>
      <div className="hex-clip h-full w-full p-[2px]" style={{ background: getCostFill(champ.cost) }}>
        <div className="hex-clip h-full w-full overflow-hidden bg-[#181B22]">
          <ChampionImage championId={champ.apiName} kind="board" loading="eager" alt="" className="h-full w-full scale-105 object-cover" />
        </div>
      </div>
    </div>
  );
};

/** What makes an element of the pickers draggable: spread on the button itself, which keeps its own click. */
export const DragSource: React.FC<{
  id: string;
  piece: DragPiece;
  children: (drag: { ref: (el: HTMLElement | null) => void; dragging: boolean; handlers: Record<string, unknown> }) => React.ReactNode;
}> = ({ id, piece, children }) => {
  const { setNodeRef, listeners, isDragging } = useDraggable({ id, data: piece });
  return <>{children({ ref: setNodeRef, dragging: isDragging, handlers: listeners ?? {} })}</>;
};

/** One hex of the board: takes pieces, and hands out the unit standing on it. */
export const BoardHexDnd: HexCellDnd = ({ row, col, champId, children }) => {
  const id = `${row}-${col}`;
  const canDrop = React.useContext(CanDropContext);
  const drop = useDroppable({ id: `hex-${id}`, data: { row, col } });
  const drag = useDraggable({
    id: `unit-${id}`,
    data: { kind: 'unit', champId: champId ?? '', row, col } satisfies DragPiece,
    disabled: !champId,
  });
  const { setNodeRef: dropRef } = drop;
  const { setNodeRef: dragRef } = drag;
  const ref = useCallback(
    (el: HTMLElement | null) => {
      dropRef(el);
      dragRef(el);
    },
    [dropRef, dragRef]
  );
  const held = drop.active?.data.current as DragPiece | undefined;
  return children({
    ref,
    handlers: champId ? (drag.listeners ?? {}) : {},
    dragging: drag.isDragging,
    target: drop.isOver && Boolean(held) && canDrop(held!, { row, col }),
  });
};
