import {
  Fragment, memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState,
  type CSSProperties, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent,
} from 'react';
import { calculateSynergies } from '../../data/gameData';
import { useLanguage } from '../../lib/i18n/LanguageContext';
import { tx } from '../../lib/i18n/tx';
import { getAcademyAsset } from '../../lib/roll-academy/academy-assets';
import type { ArenaLootDrop } from '../../lib/roll-academy/arena-loot';
import { arenaById, DEFAULT_ARENA_ART, DEFAULT_ARENA_ID } from '../../lib/roll-academy/arenas';
import { getOwnedCopies, getRemainingMs } from '../../lib/roll-academy/engine';
import { planPurchase } from '../../lib/roll-academy/inventory';
import { canMoveUnit, countBoard, sellValue } from '../../lib/roll-academy/transactions';
import type { AcademyAction, AcademyUnit, ActionFailure, Session, ShopOffer, UnitLocation } from '../../lib/roll-academy/types';
import { AcademyArtwork, AcademyAssetImage, costStyle } from './AcademyArtwork';
import { AcademyEconomy } from './AcademyEconomy';
import { AcademyShopActions, AcademyShopBand } from './AcademyShopBand';
import { AcademyLobby, rivalName } from './AcademyLobby';
import { AcademyArmories, AcademyItemBench, AcademyItemIcon, equippedAcademyItems, itemActionMessage, useAcademyItems } from './AcademyItems';
import { AcademyArenaPlay } from './AcademyTactician';
import { ACADEMY_BOARD_VIEW, AcademyPerspectiveFloor } from './AcademyPerspective';
import { EnterFullscreenIcon, ExitFullscreenIcon, LegendTabIcon, MenuIcon, NoticeIcon, RollIcon } from './academy-icons';
import { AcademyStars, academyModeName, clockLabel, useAcademyNames } from './academy-display';
import { useFitText } from './academy-fit';
import { AcademyFlights, pressButton, prefersReducedMotion, rectOf, useDeparting, useTween, type Flight, type FlightRect } from './academy-motion';
import type { AcademyCue } from './academy-audio';
import type { AcademySettings } from './academy-storage';
import { useAcademyInput, type PressName } from './use-academy-input';
import './immersive-round.css';
import './academy-perspective.css';
import './academy-visual.css';
import './academy-layout.css';

const stageForLevel = (level: number) => level >= 9 ? '5-1' : level >= 8 ? '4-2' : level >= 7 ? '4-1' : level >= 6 ? '3-2' : '2-5';
const URGENT_MS = 10_000;
const WARNING_MS = 5_000;
const ENDING_MS = 400;
const TOAST_MS = 2_000;
const DEAL_LEAVE_MS = 320;

type Arrival = { id: number; championId: string; stars: number; slots: Record<string, 'buy' | 'combine'> };
type MotionPlan = { flights: Flight[]; arrival: Arrival | null; goldDelay: number };
type ItemFlight = { id: number; itemId: string; from: FlightRect; to: FlightRect };
const slotKey = (at: UnitLocation) => `${at.zone}-${at.index}`;
const graphicsMode = { low: 'performance', medium: 'balanced', high: 'quality' } as const;
const visualSlotSelector = (at: UnitLocation) => at.zone === 'board' ? `[data-slot-visual="${slotKey(at)}"]` : `[data-slot="${slotKey(at)}"]`;
const chip = (rect: FlightRect | null, side: number): FlightRect | null => rect && {
  x: rect.x + rect.width / 2 - side / 2, y: rect.y + rect.height / 2 - side / 2, width: side, height: side,
};

/** A unit on a tile: a cost-coloured frame around the art (hex or bench slot), official star icons on the top edge. */
const UnitPiece = memo(function UnitPiece({ rules, cost, unit, label, arrive, equipment, definitions }: {
  rules: Session['rules']; cost: number | undefined; unit: AcademyUnit; label: string; arrive?: 'buy' | 'combine';
  equipment: ReturnType<typeof equippedAcademyItems>;
  definitions?: NonNullable<Session['items']>['definitions'];
}) {
  return <span className="ra2-piece" data-stars={unit.stars} data-arrive={arrive} data-cost={cost} style={costStyle(cost)}>
    <AcademyArtwork rules={rules} id={unit.championId} cost={cost} type="board" />
    <span className="ra2-piece-stars" aria-hidden="true"><AcademyStars count={unit.stars} /></span>
    {equipment.length > 0 && <span className="ra2-piece-items" aria-hidden="true">
      {equipment.map((item) => <span key={item.id} data-equipped-item={item.itemId}>
        <AcademyItemIcon definition={definitions?.[item.itemId]} />
      </span>)}
    </span>}
    <span className="ra2-sr">{label}</span>
  </span>;
});

/** Shrinks overflowing names before ellipsis. Trait rows can wrap between whole words. */
function FitName({ className, text, keepWords = false }: { className: string; text: string; keepWords?: boolean }) {
  const ref = useFitText<HTMLSpanElement>(text, 0.82);
  return <span ref={ref} className={className}>{keepWords
    ? text.split(/(\s+)/u).map((part, index) => index % 2 ? part : <span key={index}>{part}</span>)
    : text}</span>;
}

function explain(reason: ActionFailure, level?: number) {
  switch (reason) {
    case 'gold': return tx('Not enough gold', 'Thiếu vàng');
    case 'bench': return tx('Bench full · sell a unit or merge stars', 'Hàng chờ đầy · bán bớt hoặc ghép sao');
    case 'board': return level ? tx('Board full at level {n}', 'Sân đủ {n} tướng, cần lên cấp để đặt thêm', { n: level }) : tx('Board full', 'Sân đã đủ tướng');
    case 'maxLevel': return tx('Already max level', 'Đã max cấp');
    case 'staleOffer': return tx('The shop just changed', 'Shop vừa đổi');
    case 'staleUnit': return tx('That unit just moved or upgraded', 'Tướng này vừa đổi chỗ hoặc lên sao');
    default: return itemActionMessage(reason) ?? tx('Cannot do that', 'Không làm được thao tác này');
  }
}

export function ImmersiveRound({ session, settings, highlightTargets, onAction, menuOpen, fullscreen, onToggleFullscreen, directLoot, onToggleDirectLoot, onOpenMenu, cue, goldChange, onLift }: {
  session: Session;
  settings: AcademySettings;
  highlightTargets: boolean;
  onAction: (action: AcademyAction) => Session;
  menuOpen: boolean;
  fullscreen: boolean;
  onToggleFullscreen: () => void;
  directLoot: boolean;
  onToggleDirectLoot: () => void;
  onOpenMenu: () => void;
  cue: { name: AcademyCue; id: number } | null;
  goldChange: { delta: number; id: number } | null;
  onLift: () => void;
}) {
  const name = useAcademyNames();
  const { locName, locDesc } = useLanguage();
  const root = useRef<HTMLElement>(null);
  const [scout, setScout] = useState<number | null>(null);
  const [toast, setToast] = useState<{ text: string; id: number; success: boolean } | null>(null);
  const [purchased, setPurchased] = useState<{ version: number; slots: readonly number[] }>({ version: -1, slots: [] });
  const [flights, setFlights] = useState<Flight[]>([]);
  const [itemFlights, setItemFlights] = useState<ItemFlight[]>([]);
  const [arrival, setArrival] = useState<Arrival | null>(null);
  const [leaving, setLeaving] = useState<readonly (ShopOffer | null)[] | null>(null);
  const [focused, setFocused] = useState<UnitLocation | null>(null);
  const [tagPos, setTagPos] = useState<{ x: number; y: number } | null>(null);
  const arenaBox = useRef<HTMLDivElement>(null);
  const arenaTable = useRef<HTMLDivElement>(null);
  const toastId = useRef(0);
  const motionId = useRef(0);
  const goldDelay = useRef(0);
  const leaveTimer = useRef(0);
  const lastShop = useRef({ version: session.player.shopVersion, shop: session.player.shop });
  const latestItemInventory = useRef(session.items?.inventory);
  useLayoutEffect(() => { latestItemInventory.current = session.items?.inventory; }, [session.items?.inventory]);
  // Motion is cosmetic: reduced-motion, the effects setting and low quality each switch it off without touching state
  const motion = settings.effects && settings.quality !== 'low' && !prefersReducedMotion();
  const viewing = scout !== null ? session.opponents[scout] : session.player;
  const canScout = session.scenario.lobby !== 'free' && session.scenario.mode !== 'daily';

  const showFeedback = useCallback((text: string, success = false) => {
    setToast({ text, success, id: ++toastId.current });
  }, []);
  const refuse = useCallback((reason: ActionFailure) => {
    showFeedback(explain(reason, session.player.level));
  }, [session.player.level, showFeedback]);
  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), TOAST_MS);
    return () => window.clearTimeout(timer);
  }, [toast]);
  useEffect(() => {
    if (!motion) setItemFlights((previous) => previous.length ? [] : previous);
  }, [motion]);

  /** Measures what a buy, merge or sale will move, before the DOM changes. Cosmetic only. */
  function planMotion(action: AcademyAction): MotionPlan | null {
    const el = root.current;
    if (!el) return null;
    const slot = (at: UnitLocation) => el.querySelector(`[data-slot="${slotKey(at)}"]`);
    const art = (at: UnitLocation) => rectOf(el.querySelector(`${visualSlotSelector(at)} .ra2-unit-art`));
    if (action.type === 'buy') {
      const offer = session.player.shop[action.slot];
      const plan = offer && planPurchase(session.player, offer.championId);
      const from = rectOf(el.querySelector(`[data-shop-buy="${action.slot}"]`));
      const to = plan ? chip(rectOf(slot(plan.to)), 44) : null;
      if (!offer || !plan || !from || !to) return null;
      const cost = session.champions[offer.championId].cost;
      const flights: Flight[] = [{ id: ++motionId.current, championId: offer.championId, cost, art: 'shop', from, to, duration: 280 }];
      for (const at of plan.removed) {
        const start = art(at);
        if (start) flights.push({ id: ++motionId.current, championId: offer.championId, cost, art: 'board', hex: at.zone === 'board', from: start, to, duration: 200 });
      }
      return {
        flights, goldDelay: 0,
        arrival: { id: ++motionId.current, championId: offer.championId, stars: plan.stars, slots: { [slotKey(plan.to)]: plan.stars > 1 ? 'combine' : 'buy' } },
      };
    }
    if (action.type === 'sell') {
      const unit = session.player[action.at.zone][action.at.index];
      const from = art(action.at);
      const to = chip(rectOf(el.querySelector('.ra2-gold')), 20);
      if (!unit || !from || !to) return null;
      return {
        flights: [{ id: ++motionId.current, championId: unit.championId, cost: session.champions[unit.championId].cost, art: 'board', hex: action.at.zone === 'board', from, to, scale: 0.3, duration: 280 }],
        arrival: null, goldDelay: 200,
      };
    }
    return null;
  }

  function itemMotionOrigin(action: AcademyAction): FlightRect | null {
    const el = root.current;
    if (!el) return null;
    if (action.type === 'collectLoot') return rectOf(el.querySelector(`[data-loot-orb="${CSS.escape(action.orbId)}"]`));
    if (action.type === 'chooseArmoryItem') {
      return rectOf(el.querySelector(`[data-armory-option="${CSS.escape(`${action.armoryId}:${action.itemId}`)}"]`));
    }
    if (action.type === 'useItem') return rectOf(el.querySelector(`${visualSlotSelector(action.to)} .ra2-piece-items`));
    return null;
  }

  const run = (action: AcademyAction) => {
    const plan = motion ? planMotion(action) : null;
    const itemOrigin = motion ? itemMotionOrigin(action) : null;
    const previousItems = latestItemInventory.current;
    const effect = action.type === 'useItem' ? session.items?.inventory.find((item) => item.id === action.itemId)?.itemId : undefined;
    const effectType = effect && session.items?.definitions[effect]?.effect;
    goldDelay.current = 0;
    const next = onAction(action);
    latestItemInventory.current = next.items?.inventory;
    if (!next.lastResult.ok) showFeedback(explain(next.lastResult.reason, next.player.level));
    else if (action.type === 'combineItems' || (action.type === 'equipItem'
      && (next.items?.metrics.itemsCombined ?? 0) > (session.items?.metrics.itemsCombined ?? 0))) {
      showFeedback(tx('Item combined', 'Đã ghép trang bị'), true);
    }
    else if (action.type === 'equipItem') showFeedback(tx('Item equipped', 'Đã gắn trang bị'), true);
    else if (action.type === 'useItem') {
      showFeedback(effectType === 'reforger'
        ? tx('Items reforged', 'Đã rèn lại trang bị')
        : effectType === 'golden-item-remover'
          ? tx('Items returned · Golden Remover kept', 'Đã trả đồ · giữ Nam Châm Hoàng Kim')
          : tx('Items returned to the bench', 'Đã trả đồ về kho'), true);
    }
    else if (action.type === 'collectLoot') showFeedback(tx('Reward collected', 'Đã nhận phần thưởng'), true);
    else if (action.type === 'chooseArmoryItem') showFeedback(tx('Choice added to the item bench', 'Đã nhận trang bị đã chọn'), true);
    else if (action.type === 'openArmory') showFeedback(tx('Choose one item from the box', 'Chọn một trang bị từ rương'), true);
    else setToast(null);
    if (next.status === 'active' && next.lastResult.ok && action.type === 'buy') {
      const version = next.player.shopVersion;
      setPurchased(previous => ({ version, slots: [...(previous.version === version ? previous.slots : []), action.slot] }));
    }
    const moved = Boolean(plan && next.status === 'active' && next.lastResult.ok);
    goldDelay.current = moved && plan ? plan.goldDelay : 0;
    setArrival(moved && plan ? plan.arrival : null);
    if (moved && plan) setFlights(previous => [...previous, ...plan.flights]);
    const itemDestination = itemOrigin && chip(rectOf(root.current?.querySelector('.ra2-gear')), 25);
    if (itemOrigin && itemDestination && next.lastResult.ok && next.status === 'active') {
      const prevIds = new Set(previousItems?.map(({ id }) => id));
      const added = (next.items?.inventory ?? []).filter(({ id }) => !prevIds.has(id)).slice(0, 4);
      if (added.length) {
        const burst = added.map(({ itemId }) => ({ id: ++motionId.current, itemId, from: itemOrigin, to: itemDestination }));
        setItemFlights((previous) => [...previous, ...burst].slice(-12));
      }
    }
    return next;
  };

  function collectArenaDrop(drop: ArenaLootDrop, keyboard: boolean) {
    const next = run(drop.kind === 'armory' ? { type: 'openArmory', armoryId: drop.id } : { type: 'collectLoot', orbId: drop.id });
    if (next.lastResult.ok && keyboard && drop.kind === 'armory') {
      requestAnimationFrame(() => {
        root.current?.querySelector<HTMLButtonElement>(`[data-armory-panel="${CSS.escape(drop.id)}"] button`)?.focus();
      });
    }
    return next;
  }
  const dropFlight = useCallback((id: number) => setFlights(previous => previous.filter(flight => flight.id !== id)), []);
  // A shortcut flashes its button like a click would, so the keyboard and the mouse feel the same
  const flash = useCallback((press: PressName) => {
    if (motion) pressButton(root.current?.querySelector<HTMLElement>(`[data-press="${press}"]`));
  }, [motion]);
  const itemInput = useAcademyItems(session, menuOpen || scout !== null, run, showFeedback);
  const input = useAcademyInput(session, settings, menuOpen || scout !== null, run, onLift, refuse, flash, Boolean(itemInput.picked));

  // A roll swaps the whole row: remember what was on it so it can slide out while the new row deals in
  const shopVersion = session.player.shopVersion;
  useLayoutEffect(() => {
    const previous = lastShop.current;
    if (previous.version !== shopVersion && motion) {
      setLeaving(previous.shop);
      window.clearTimeout(leaveTimer.current);
      leaveTimer.current = window.setTimeout(() => setLeaving(null), DEAL_LEAVE_MS);
    }
    lastShop.current = { version: shopVersion, shop: session.player.shop };
  }, [shopVersion, session.player.shop, motion]);
  useEffect(() => () => window.clearTimeout(leaveTimer.current), []);

  const definitions = session.items?.definitions;
  const playerEquipment = scout === null ? session.items : undefined;
  const equipped = playerEquipment?.equipped;
  const traits = useMemo(() => calculateSynergies(viewing.board.flatMap((unit, index) => {
    if (!unit) return [];
    const items = unit.instanceId ? equipped?.[unit.instanceId]?.map((item) => item.itemId) ?? [] : [];
    return [{ champId: unit.championId, stars: unit.stars, items, row: Math.floor(index / 7), col: index % 7 }];
  })), [equipped, viewing.board]);
  const timer = getRemainingMs(session);
  const seconds = timer === null ? null : Math.ceil(timer / 1000);
  const urgent = timer !== null && timer <= URGENT_MS;
  const level = session.player.level;
  const previousLevel = useDeparting(level, 260);
  const goldShown = useTween(session.player.gold, motion, goldDelay);
  // Performance uses the CSS ground and avoids loading a backdrop for the active room.
  const arena = settings.arena === DEFAULT_ARENA_ID ? undefined : arenaById(settings.arena);
  const style = settings.quality !== 'low' ? { '--arena-image': `url("${arena?.src ?? DEFAULT_ARENA_ART}")` } as CSSProperties : undefined;
  const chosen = itemInput.picked ? null : input.dragging ?? input.selected;

  // E sells the unit under the pointer; a click-selected unit is the fallback, a dragged unit wins while it is held
  const hoverUnit = input.hovered ? session.player[input.hovered.zone][input.hovered.index] : null;
  const selectedUnit = input.selected && session.player[input.selected.from.zone][input.selected.from.index] === input.selected.unit ? input.selected.unit : null;
  const sellTarget = scout === null && !menuOpen && !itemInput.picked ? input.dragging?.unit ?? hoverUnit ?? selectedUnit : null;
  const sellGain = sellTarget && settings.showSellValue ? sellValue(session, sellTarget) : null;

  // The name tag floats above the hovered or keyboard-focused unit; a dragged unit carries its own tag
  const tagAt = input.dragging ? null : input.hovered ?? focused;
  const tagUnit = tagAt ? viewing[tagAt.zone][tagAt.index] : null;
  const tagItemPreview = tagAt && tagUnit && itemInput.unitPreview(tagAt);
  const tagItem = tagItemPreview && tagItemPreview.ok && tagItemPreview.resultItemId
    ? definitions?.[tagItemPreview.resultItemId] : undefined;
  const tagZone = tagAt?.zone;
  const tagIndex = tagAt?.index;
  const tagId = tagUnit?.championId;
  useLayoutEffect(() => {
    const slotEl = tagId && tagZone && tagIndex !== undefined
      ? root.current?.querySelector(visualSlotSelector({ zone: tagZone, index: tagIndex })) : null;
    const boxEl = arenaBox.current;
    if (!slotEl || !boxEl) { setTagPos(null); return; }
    const measure = () => {
      const box = boxEl.getBoundingClientRect();
      const rect = slotEl.getBoundingClientRect();
      const x = rect.x + rect.width / 2 - box.x;
      const y = rect.y - box.y;
      setTagPos(previous => previous?.x === x && previous.y === y ? previous : { x, y });
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(boxEl);
    observer.observe(slotEl);
    if (arenaTable.current) observer.observe(arenaTable.current);
    return () => observer.disconnect();
  }, [tagId, tagZone, tagIndex, menuOpen, scout]);

  function slot(zone: UnitLocation['zone'], index: number) {
    const point = { zone, index };
    const unit = viewing[zone][index];
    const active = scout === null && !menuOpen;
    const itemPreview = unit && itemInput.unitPreview(point);
    const equipment = equippedAcademyItems(playerEquipment, unit?.instanceId);
    const isSource = chosen?.from.zone === zone && chosen.from.index === index;
    const isTarget = input.dragging?.target !== 'sell' && input.dragging?.target?.zone === zone && input.dragging.target.index === index;
    const legal = chosen && session.player[chosen.from.zone][chosen.from.index] === chosen.unit
      && canMoveUnit(session.player, chosen.from, point).ok;
    const label = tx('{zone} {index}', '{zone} {index}', {
      zone: zone === 'bench' ? tx('Bench slot', 'Ô chờ') : tx('Board hex', 'Ô sân'), index: index + 1,
    });
    const equipmentNames = equipment.map((item) => {
      const definition = definitions?.[item.itemId];
      return definition ? locName(definition) : item.itemId;
    });
    const space = zone === 'board' ? ACADEMY_BOARD_VIEW[index] : undefined;
    const piece = unit && <UnitPiece key={`${unit.championId}-${unit.stars}`} rules={session.rules} unit={unit} cost={session.champions[unit.championId]?.cost}
      label={name(unit.championId)} equipment={equipment} definitions={definitions}
      arrive={scout === null ? arrival?.slots[slotKey(point)] : undefined} />;
    const pointer = {
      onPointerDown: (event: ReactPointerEvent) => input.pick(point, event),
      onPointerEnter: () => input.hover(point),
      onPointerLeave: () => input.hover(null),
      onClick: (event: ReactMouseEvent) => {
        if (!itemInput.clickUnit(point, event.detail > 0)) input.click(point);
      },
    };
    return <Fragment key={index}><button
      type="button" className={`ra2-slot ra2-${zone}-slot`} style={space?.hitbox}
      data-slot={`${zone}-${index}`} data-drop-slot={active ? `${zone}:${index}` : undefined}
      data-screen-x={space?.center.x} data-screen-y={space?.center.y}
      data-occupied={Boolean(unit)} data-picked={isSource} data-lifted={isSource && Boolean(input.dragging)}
      data-valid={chosen ? Boolean(legal) : undefined} data-hover-drop={isTarget}
      data-item-target={itemPreview ? itemPreview.ok : undefined}
      aria-label={unit ? [label, `${name(unit.championId)} ${unit.stars}★`, ...equipmentNames,
        ...(itemPreview && itemPreview.ok && itemPreview.resultItemId && definitions?.[itemPreview.resultItemId]
          ? [tx('Combines into {item}', 'Ghép thành {item}', { item: locName(definitions[itemPreview.resultItemId]) })]
          : []),
      ].join(', ') : label}
      aria-pressed={Boolean(isSource)} disabled={!active}
      {...pointer}
      onFocus={event => { if (event.currentTarget.matches(':focus-visible')) setFocused(point); }}
      onBlur={() => setFocused(null)}
    >{space && unit ? <span className="ra2-sr">{name(unit.championId)}</span> : piece}</button>
      {space && piece && <div className="ra4-actor" data-slot-visual={slotKey(point)} style={space.actor} aria-hidden="true"
        data-picked={isSource} data-lifted={isSource && Boolean(input.dragging)}>
        {piece}
        {active && <span className="ra4-actor-hit" data-item-unit={`${zone}:${index}`} {...pointer} />}
      </div>}
    </Fragment>;
  }

  const cueText = !cue ? '' : cue.name === 'level' ? tx('Level {n}', 'Cấp {n}', { n: level })
    : (cue.name === 'star2' || cue.name === 'star3') && arrival ? `${name(arrival.championId)} ${'★'.repeat(arrival.stars)}` : '';
  const training = settings.layout === 'training';
  const boardCount = countBoard(viewing);

  return (
    <section ref={root} className="ra2-round" inert={menuOpen} aria-label={tx('Practice room', 'Phòng luyện')}
      data-arena={settings.arena} data-arena-look={arena ? 'alternate' : 'foundry'} data-arena-art={settings.quality !== 'low' || undefined}
      data-quality={settings.quality} data-graphics={graphicsMode[settings.quality]}
      data-effects={settings.effects} data-motion={motion} data-layout={settings.layout}
      data-warning={timer !== null && timer <= WARNING_MS} data-urgent={urgent} data-ending={timer !== null && timer <= ENDING_MS} style={style}>
      <div className="ra2-backdrop" aria-hidden="true" />
      <header className="ra2-top">
        {session.items && scout === null && <button type="button" className="ra2-icon-btn ra6-direct-loot" data-direct-loot-toggle
          aria-pressed={directLoot} onClick={onToggleDirectLoot}
          data-tip={tx('Click landed loot to collect it. Right-click movement still works.', 'Bấm vào đồ đã rơi để nhặt. Vẫn di chuyển bằng chuột phải.')}>
          <LegendTabIcon />
          {tx('Direct pickup', 'Nhặt trực tiếp')}
          <span aria-hidden="true">{directLoot ? tx('On', 'Bật') : tx('Off', 'Tắt')}</span>
        </button>}
        <div className="ra2-stage">
          <span className="ra2-stage-line">
            <span className="ra6-stage-mode" aria-hidden="true">{session.items ? <LegendTabIcon /> : <RollIcon />}</span>
            <span className="ra2-stage-no"><span className="ra2-sr">{tx('Stage', 'Vòng')} </span>{stageForLevel(session.scenario.level)}</span>
            <strong key={urgent ? seconds : 'steady'} data-academy-timer data-urgent={urgent} data-untimed={timer === null || undefined} role="timer">{timer === null ? '∞' : clockLabel(timer)}</strong>
          </span>
          {timer !== null && <span className="ra6-stage-progress" aria-hidden="true"><i className="ra2-clock-line" style={{ transform: `scaleX(${timer / (session.scenario.durationMs || 1)})` }} /></span>}
          {training && <small>{session.items ? tx('Realistic Roll Down', 'Roll thực chiến') : academyModeName(session.scenario.mode)}</small>}
        </div>
        <div className="ra2-top-actions">
          <button type="button" className="ra2-icon-btn" onClick={onToggleFullscreen}
            aria-label={fullscreen ? tx('Exit full screen', 'Thoát toàn màn hình') : tx('Full screen', 'Toàn màn hình')}
            data-tip={fullscreen ? tx('Exit full screen', 'Thoát toàn màn hình') : tx('Full screen', 'Toàn màn hình')}>
            {fullscreen ? <ExitFullscreenIcon /> : <EnterFullscreenIcon />}
          </button>
          <button type="button" className="ra2-icon-btn" onClick={onOpenMenu} aria-label={tx('Menu (Esc)', 'Menu (Esc)')} data-tip={tx('Menu · Esc', 'Menu · Esc')}>
            <MenuIcon />
          </button>
        </div>
      </header>
      <div className="ra2-field">
        <div className="ra2-left">
          {session.items && <AcademyItemBench items={session.items} input={itemInput} disabled={menuOpen || scout !== null} motion={motion} />}
          <div className="ra5-readouts">
          {training && <aside className="ra2-rail ra2-targets" aria-label={tx('Targets', 'Mục tiêu')}>
            <h2>{tx('Targets', 'Mục tiêu')} <small>{session.scenario.targetStars}★</small></h2>
            {session.scenario.targetIds.map(id => {
              const have = getOwnedCopies(session.player, id);
              const need = 3 ** (session.scenario.targetStars - 1);
              return <div className="ra2-target" key={id} data-done={have >= need}>
                <AcademyArtwork rules={session.rules} id={id} cost={session.champions[id]?.cost} type="square" className="ra2-target-art" />
                <FitName className="ra2-target-name" text={name(id)} />
                <b>{have}/{need}</b>
                <span className="ra2-meter" aria-hidden="true"><i style={{ transform: `scaleX(${Math.min(1, have / need)})` }} /></span>
              </div>;
            })}
          </aside>}
          <aside className="ra2-rail ra2-traits" aria-label={tx('Traits', 'Tộc/Hệ')}>
            {!traits.length && <p>{tx('None yet', 'Chưa có tộc/hệ')}</p>}
            {traits.map(({ trait, count, style, nextBreakpoint }) => {
              const icon = getAcademyAsset(session.rules.setNumber, session.rules.patch, trait.apiName, 'trait')?.url ?? trait.icon;
              const traitName = locName(trait);
              const description = locDesc(trait).replace(/<[^>]*>/g, ' ').trim();
              return <div className="ra2-trait" key={trait.apiName} title={description ? `${traitName}\n${description}` : traitName} data-active={style > 0}>
                <span className="ra2-trait-mark"><AcademyAssetImage key={icon} url={icon} /></span>
                <FitName className="ra2-trait-name" text={traitName} keepWords />
                <b>{count}{nextBreakpoint ? `/${nextBreakpoint}` : ''}</b>
              </div>;
            })}
          </aside>
          {session.items &&
            <AcademyArmories session={session} items={session.items} disabled={menuOpen || scout !== null}
              choose={(armoryId, itemId) => run({ type: 'chooseArmoryItem', armoryId, itemId })} />}
          </div>
        </div>
        <div className="ra2-arena" ref={arenaBox}>
          {(training || scout !== null) && <div className="ra2-arena-toolbar">
            <div className="ra2-arena-banner">
              {scout === null ? tx('Your board', 'Sân của bạn') : `${rivalName(scout)} · ${tx('Read only', 'Chỉ xem')}`}
              <b>{boardCount}/{viewing.level}</b>
            </div>
            {training && session.items && scout === null && <span className="ra3-move-hint">{tx('Right-click to move', 'Chuột phải để di chuyển')}</span>}
          </div>}
          <div className="ra2-table ra4-table" ref={arenaTable} data-arena-movement={Boolean(session.items) && scout === null ? true : undefined}
            data-arena-dragging={Boolean(input.dragging || itemInput.dragging)} data-unit-dragging={Boolean(input.dragging)}
            data-grid-visible={scout === null && Boolean(chosen || itemInput.picked || focused?.zone === 'board')}>
            <AcademyPerspectiveFloor />
            {scout === null && <span className="ra4-board-capacity" data-full={boardCount >= viewing.level} data-academy-board-count>
              <span className="ra2-sr">{tx('Board capacity', 'Số tướng trên sân')} </span>{boardCount}/{viewing.level}
            </span>}
            <div className="ra2-board ra4-board" role="group" aria-label={tx('28 board hexes', '28 ô sân')}>
              {ACADEMY_BOARD_VIEW.map((_, index) => slot('board', index))}
            </div>
            {session.items && <AcademyArenaPlay arena={arenaTable} session={session} items={session.items} direct={directLoot}
              blocked={menuOpen || scout !== null} hidden={scout !== null} motion={motion} collect={collectArenaDrop} />}
          </div>
          <div className="ra2-bench ra4-bench" aria-label={tx('Bench', 'Hàng chờ')}>
            <span className="ra2-bench-count">{viewing.bench.filter(Boolean).length}/9</span>
            {viewing.bench.map((_, index) => slot('bench', index))}
          </div>
          {tagUnit && tagPos && <span className="ra2-tag" style={{ left: tagPos.x, top: tagPos.y }} aria-hidden="true">
            {tagItem ? tx('Combines into {item}', 'Ghép thành {item}', { item: locName(tagItem) }) : name(tagUnit.championId)}
          </span>}
        </div>
        <AcademyLobby session={session} legendId={settings.tacticianId} scout={scout} canScout={canScout} onScout={setScout} />
      </div>
      <footer className="ra2-dock" aria-label={tx('Shop and controls', 'Shop và điều khiển')}>
        <AcademyEconomy session={session} settings={settings} motion={motion} goldShown={goldShown} goldChange={goldChange} previousLevel={previousLevel}>
          {scout === null
            ? <AcademyShopActions locked={session.player.locked} settings={settings} disabled={menuOpen} sellGain={sellGain}
              sellName={sellTarget ? name(sellTarget.championId) : null} sellDrop={input.dragging?.target === 'sell'}
              onLock={() => run({ type: 'toggleLock' })} onSell={input.sellSelected} onDeploy={input.deploySelected} />
            : <button type="button" onClick={() => setScout(null)}>{tx('Back to your board', 'Về sân mình')}</button>}
        </AcademyEconomy>
        <span className="ra2-alert" role="status">{toast && <span key={toast.id} className="ra2-toast" data-success={toast.success}>
          {toast.success ? <span aria-hidden="true">✓</span> : <NoticeIcon />}{toast.text}
        </span>}</span>
        <AcademyShopBand session={session} settings={settings} name={name} motion={motion} disabled={menuOpen || scout !== null}
          highlightTargets={highlightTargets} purchased={purchased} leaving={leaving} sellGain={sellGain}
          sellDrop={input.dragging?.target === 'sell'} sellZone={Boolean(input.dragging)} onAction={run} />
      </footer>
      {input.dragging && <div ref={input.ghost} className="ra2-ghost" aria-hidden="true"
        style={{ transform: `translate3d(${input.dragging.x}px,${input.dragging.y}px,0)` }}>
        <UnitPiece rules={session.rules} unit={input.dragging.unit} cost={session.champions[input.dragging.unit.championId]?.cost}
          equipment={equippedAcademyItems(session.items, input.dragging.unit.instanceId)} definitions={definitions}
          label={name(input.dragging.unit.championId)} />
        <span className="ra2-tag ra2-tag-ghost">{name(input.dragging.unit.championId)}</span>
      </div>}
      <AcademyFlights rules={session.rules} flights={flights} onDone={dropFlight} />
      {motion && <div className="ra2-item-flights" aria-hidden="true">
        {itemFlights.map(({ id, itemId, from, to }, index) => <span className="ra2-item-flight" key={id}
          style={{
            left: from.x + from.width / 2, top: from.y + from.height / 2,
            '--dx': `${to.x + to.width / 2 - from.x - from.width / 2}px`,
            '--dy': `${to.y + to.height / 2 - from.y - from.height / 2}px`,
            '--flight-delay': `${(index % 4) * 32}ms`,
          } as CSSProperties}
          onAnimationEnd={() => setItemFlights((previous) => previous.filter((flight) => flight.id !== id))}>
          <AcademyItemIcon definition={definitions?.[itemId]} />
        </span>)}
      </div>}
      {cue && settings.effects && <div key={cue.id} className="ra2-cue" data-cue={cue.name} aria-hidden="true">{cueText && <span>{cueText}</span>}</div>}
    </section>
  );
}
