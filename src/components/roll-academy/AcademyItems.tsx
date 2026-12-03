import { useEffect, useId, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { useLanguage } from '../../lib/i18n/LanguageContext';
import { tx } from '../../lib/i18n/tx';
import { canCombineAcademyItems, canEquipAcademyItem, canUseAcademyItem } from '../../lib/roll-academy/item-system';
import type { AcademyAction, ActionFailure, Session, UnitLocation } from '../../lib/roll-academy/types';
import { AcademyAssetImage } from './AcademyArtwork';
import './academy-items.css';

type ItemState = NonNullable<Session['items']>;
type ItemInstance = ItemState['inventory'][number];
type ItemDefinition = ItemState['definitions'][string];
type ItemDrag = { id: string; pointer: number; x: number; y: number; started: boolean };
type SelectionTarget = { id: string; x: number; y: number };
type DispatchItem = (action: AcademyAction) => Session;

const emptyEquipment: readonly ItemInstance[] = [];

export function equippedAcademyItems(items: Session['items'], unitId: string | undefined): readonly ItemInstance[] {
  return (unitId && items?.equipped[unitId]) || emptyEquipment;
}

export function itemActionMessage(reason: ActionFailure): string | undefined {
  switch (reason) {
    case 'itemMissing': return tx('This item is no longer in the item bench.', 'Trang bị này không còn trong kho.');
    case 'itemTarget': return tx('Choose an eligible champion for this item.', 'Hãy chọn tướng phù hợp với trang bị này.');
    case 'itemSlots': return tx('This champion has no room for that item.', 'Tướng này không đủ ô trang bị.');
    case 'itemUnique': return tx('This champion already has that unique item.', 'Tướng này đã có trang bị duy nhất này.');
    case 'itemUnsupported': return tx('This item interaction is unavailable in practice.', 'Tương tác này chưa được hỗ trợ trong luyện tập.');
    case 'itemRecipe': return tx('These items have no supported recipe.', 'Hai trang bị này không có công thức được hỗ trợ.');
    case 'itemCapacity': return tx('Make room on the item bench first.', 'Hãy dọn chỗ trong kho trang bị trước.');
    case 'lootUnavailable': return tx('This reward has already been collected.', 'Phần thưởng này đã được nhận.');
    default: return undefined;
  }
}

function itemTargetAt(x: number, y: number) {
  const target = document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-academy-item], [data-drop-slot]');
  if (!target) return null;
  if (target.dataset.academyItem) return { item: target.dataset.academyItem };
  const [zone, index] = (target.dataset.dropSlot ?? '').split(':');
  return zone === 'bench' || zone === 'board' ? { unit: { zone, index: Number(index) } as UnitLocation } : null;
}

function placeItem(item: ItemInstance, to: UnitLocation, session: Session, run: DispatchItem) {
  const expectedUnit = session.player[to.zone][to.index] ?? undefined;
  const use = session.items?.definitions[item.itemId]?.category === 'consumable';
  return run({ type: use ? 'useItem' : 'equipItem', itemId: item.id, to, expectedUnit });
}

export function useAcademyItems(
  session: Session, blocked: boolean, run: DispatchItem, feedback: (text: string) => void,
) {
  const [selected, setSelected] = useState<string | null>(null);
  const [dragging, setDragging] = useState<SelectionTarget | null>(null);
  const drag = useRef<ItemDrag | null>(null);
  const ghost = useRef<HTMLSpanElement>(null);
  const suppressClick = useRef(0);
  const current = useRef({ session, blocked, run, feedback, selected });
  const id = dragging?.id ?? selected;
  const picked = !blocked && id ? session.items?.inventory.find((item) => item.id === id) : undefined;

  useEffect(() => { current.current = { session, blocked, run, feedback, selected }; }, [session, blocked, run, feedback, selected]);
  useEffect(() => {
    if (blocked) {
      drag.current = null;
      setDragging(null);
      setSelected(null);
    }
  }, [blocked]);

  useEffect(() => {
    const cancel = () => { drag.current = null; setDragging(null); };
    const move = (event: PointerEvent) => {
      const active = drag.current;
      if (!active || event.pointerId !== active.pointer) return;
      if (!active.started && Math.hypot(event.clientX - active.x, event.clientY - active.y) < 5) return;
      active.x = event.clientX;
      active.y = event.clientY;
      if (!active.started) {
        active.started = true;
        setSelected(null);
        setDragging({ id: active.id, x: active.x, y: active.y });
      }
      if (ghost.current) ghost.current.style.transform = `translate3d(${active.x}px,${active.y}px,0)`;
    };
    const release = (event: PointerEvent) => {
      const active = drag.current;
      if (!active || event.pointerId !== active.pointer) return;
      cancel();
      if (!active.started) return;
      suppressClick.current = performance.now() + 100;
      const state = current.current;
      if (state.blocked) return;
      const item = state.session.items?.inventory.find((entry) => entry.id === active.id);
      if (!item) { state.feedback(tx('This item is no longer in the item bench.', 'Trang bị này không còn trong kho.')); return; }
      const to = itemTargetAt(event.clientX, event.clientY);
      if (to?.item === item.id) return;
      if (to?.item) state.run({ type: 'combineItems', itemId: item.id, withItemId: to.item });
      else if (to?.unit) placeItem(item, to.unit, state.session, state.run);
      else state.feedback(tx('Drop the item on a champion or on another item.', 'Thả trang bị lên tướng hoặc lên trang bị khác.'));
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || current.current.blocked || (!drag.current && !current.current.selected)) return;
      cancel();
      setSelected(null);
      event.preventDefault();
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', release);
    window.addEventListener('pointercancel', cancel);
    window.addEventListener('blur', cancel);
    window.addEventListener('keydown', escape, true);
    return () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', release);
      window.removeEventListener('pointercancel', cancel);
      window.removeEventListener('blur', cancel);
      window.removeEventListener('keydown', escape, true);
    };
  }, []);

  function clickItem(item: ItemInstance, pointer: boolean) {
    if (blocked || (pointer && performance.now() < suppressClick.current)) return;
    if (picked?.id === item.id) { setSelected(null); return; }
    if (!picked) { setSelected(item.id); return; }
    const result = run({ type: 'combineItems', itemId: picked.id, withItemId: item.id });
    if (result.lastResult.ok) setSelected(null);
  }

  return {
    picked, dragging, ghost,
    begin: (item: ItemInstance, event: ReactPointerEvent<HTMLButtonElement>) => {
      if (blocked || event.button !== 0) return;
      drag.current = { id: item.id, pointer: event.pointerId, x: event.clientX, y: event.clientY, started: false };
    },
    clickItem,
    clickUnit: (at: UnitLocation, pointer: boolean) => {
      if (pointer && performance.now() < suppressClick.current) return true;
      if (!picked) return false;
      const result = placeItem(picked, at, session, run);
      if (result.lastResult.ok) setSelected(null);
      return true;
    },
    unitPreview: (at: UnitLocation) => picked && (session.items?.definitions[picked.itemId]?.category === 'consumable'
      ? canUseAcademyItem(session, picked.id, at)
      : canEquipAcademyItem(session, picked.id, at)),
    combinePreview: (item: ItemInstance) => picked && picked.id !== item.id && canCombineAcademyItems(session, picked.id, item.id),
  };
}

type ItemInput = ReturnType<typeof useAcademyItems>;

export function AcademyItemIcon({ definition }: { definition: ItemDefinition | undefined }) {
  return <span className="ra2-item-icon" aria-hidden="true">
    <span>?</span><AcademyAssetImage key={definition?.icon} url={definition?.icon} />
  </span>;
}

function categoryName(category: ItemDefinition['category']) {
  switch (category) {
    case 'component': return tx('Component', 'Linh kiện');
    case 'completed': return tx('Completed item', 'Trang bị hoàn chỉnh');
    case 'radiant': return tx('Radiant item', 'Trang bị Ánh Sáng');
    case 'artifact': return tx('Artifact', 'Tạo Tác');
    case 'support': return tx('Support item', 'Trang bị Hỗ Trợ');
    case 'emblem': return tx('Emblem', 'Ấn tộc/hệ');
    case 'consumable': return tx('Consumable', 'Vật phẩm tiêu hao');
    default: return tx('Special item', 'Trang bị đặc biệt');
  }
}

function statName(stat: string) {
  switch (stat) {
    case 'Health': return tx('Health', 'Máu');
    case 'AD': return tx('Attack damage', 'Sức mạnh công kích');
    case 'AP': return tx('Ability power', 'Sức mạnh phép thuật');
    case 'AS': return tx('Attack speed', 'Tốc độ đánh');
    case 'Armor': return tx('Armor', 'Giáp');
    case 'MagicResist': return tx('Magic resistance', 'Kháng phép');
    case 'Mana': return tx('Mana', 'Năng lượng');
    default: return stat;
  }
}

const plain = (text: string) => text.replace(/<br\s*\/?\s*>/gi, '\n').replace(/<[^>]*>|%i:[^%]+%/g, '').trim();

export function AcademyItemBench({ items, input, disabled, motion }: {
  items: ItemState; input: ItemInput; disabled: boolean; motion: boolean;
}) {
  const { locName, locDesc } = useLanguage();
  const id = useId();
  const [hover, setHover] = useState<SelectionTarget | null>(null);
  const [focus, setFocus] = useState<SelectionTarget | null>(null);
  const tip = disabled ? null : input.dragging ? (hover?.id !== input.dragging.id ? hover : null) : focus ?? hover;
  const tipItem = tip && items.inventory.find((item) => item.id === tip.id);
  const detail = tipItem && items.definitions[tipItem.itemId];
  const preview = tipItem && input.combinePreview(tipItem);
  const result = preview && preview.ok && preview.resultItemId ? items.definitions[preview.resultItemId] : undefined;
  const pickedDefinition = input.picked && items.definitions[input.picked.itemId];
  const description = detail ? plain(locDesc({ desc: detail.description ?? '', descEn: detail.descriptionEn })) : '';
  const tooltipAt = (item: ItemInstance, button: HTMLButtonElement) => {
    const box = button.getBoundingClientRect();
    const maxHeight = Math.min(window.innerHeight * 0.64, 360);
    return { id: item.id, x: Math.max(6, Math.min(box.right + 8, window.innerWidth - 300)), y: Math.min(box.top, window.innerHeight - maxHeight - 6) };
  };
  return <aside className="ra2-gear ra2-rail" aria-label={tx('Item bench', 'Kho trang bị')} data-motion={motion}>
    <h2>{tx('Item bench', 'Kho trang bị')} <small>{items.inventory.length}</small></h2>
    {items.inventory.length === 0
      ? <p>{tx('No items in the bench', 'Kho chưa có trang bị')}</p>
      : <div className="ra2-gear-grid">
        {items.inventory.map((item) => {
          const definition = items.definitions[item.itemId];
          const combination = input.combinePreview(item);
          return <button type="button" className="ra2-gear-item" key={item.id} disabled={disabled}
            aria-label={definition ? locName(definition) : item.itemId} data-academy-item={item.id} data-item-id={item.itemId}
            data-item-category={definition?.category} aria-pressed={input.picked?.id === item.id}
            aria-describedby={tipItem?.id === item.id ? id : undefined} data-combine-target={combination ? combination.ok : undefined}
            onPointerDown={(event) => input.begin(item, event)} onClick={(event) => input.clickItem(item, event.detail > 0)}
            onPointerEnter={(event) => { if (event.pointerType !== 'touch') setHover(tooltipAt(item, event.currentTarget)); }}
            onPointerLeave={() => setHover(null)}
            onFocus={(event) => { if (event.currentTarget.matches(':focus-visible')) setFocus(tooltipAt(item, event.currentTarget)); }}
            onBlur={() => setFocus(null)}>
            <AcademyItemIcon definition={definition} />
          </button>;
        })}
      </div>}
    {pickedDefinition && <p className="ra2-gear-selection" aria-live="polite">{tx('{item} selected', 'Đã chọn {item}', { item: locName(pickedDefinition) })}</p>}
    {tip && detail && <div role="tooltip" id={id} className="ra2-gear-tooltip"
      style={{ left: tip.x, top: Math.max(4, tip.y) }}>
      <strong>{locName(detail)}</strong>
      <small>{categoryName(detail.category)}
        {detail.slots && detail.slots > 1 ? ` · ${tx('{n} slots', '{n} ô trang bị', { n: detail.slots })}` : ''}
        {detail.unique ? ` · ${tx('Unique', 'Duy nhất')}` : ''}
      </small>
      {detail.stats && Object.keys(detail.stats).length > 0 && <ul>
        {Object.entries(detail.stats).map(([key, value]) => <li key={key}>{statName(key)} <b>{value}</b></li>)}
      </ul>}
      {description && <span className="ra2-gear-description">{description}</span>}
      {result && <span className="ra2-gear-recipe">{tx('Combines into {item}', 'Ghép thành {item}', { item: locName(result) })}</span>}
      {detail.supported === false && <span>{tx('Unavailable in practice', 'Chưa hỗ trợ trong luyện tập')}</span>}
    </div>}
    {input.dragging && pickedDefinition && <span ref={input.ghost} className="ra2-gear-ghost" aria-hidden="true"
      style={{ transform: `translate3d(${input.dragging.x}px,${input.dragging.y}px,0)` }}>
      <AcademyItemIcon definition={pickedDefinition} />
    </span>}
  </aside>;
}

export function AcademyLoot({ orbs, disabled, motion, collect }: {
  orbs: ItemState['orbs']; disabled: boolean; motion: boolean; collect: (orbId: string) => void;
}) {
  const { locName } = useLanguage();
  if (orbs.length === 0) return null;
  return <div className="ra2-loot" aria-label={tx('Scripted loot', 'Phần thưởng theo kịch bản')} data-motion={motion}>
    {orbs.map((orb) => {
      const name = locName({ name: orb.label, nameEn: orb.labelEn });
      const label = tx('Collect {name}', 'Nhận {name}', { name });
      return <button type="button" className="ra2-loot-button" key={orb.id} data-loot-orb={orb.id}
        data-kind={orb.kind} data-collected={orb.collected} title={label}
        aria-label={label} disabled={disabled || orb.collected} aria-hidden={orb.collected}
        onClick={() => collect(orb.id)}>
        {orb.kind === 'orb'
          ? <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8" /><path d="m12 6 1.6 4.4L18 12l-4.4 1.6L12 18l-1.6-4.4L6 12l4.4-1.6Z" /></svg>
          : <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 10h18v10H3zM3 10l2-5h14l2 5m-11 0v5h4v-5" /></svg>}
      </button>;
    })}
  </div>;
}
