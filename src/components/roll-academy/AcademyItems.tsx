import { useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import { useLanguage } from '../../lib/i18n/LanguageContext';
import { tx } from '../../lib/i18n/tx';
import { canChooseAcademyArmoryItem, canCombineAcademyItems, canEquipAcademyItem, canUseAcademyItem } from '../../lib/roll-academy/item-system';
import type { AcademyAction, AcademyArmoryKind, ActionFailure, Session, UnitLocation } from '../../lib/roll-academy/types';
import { AcademyAssetImage } from './AcademyArtwork';
import { AcademyLootArt } from './AcademyLootArt';
import { armoryLootAppearance } from './academy-loot-appearance';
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
    case 'armoryUnavailable': return tx('This choice box is no longer available.', 'Rương chọn trang bị này đã đóng.');
    case 'armoryChoice': return tx('Choose one item shown in this box.', 'Hãy chọn một trang bị đang có trong rương.');
    case 'reforgeUnavailable': return tx('This scenario has no eligible reforge for these items.', 'Trang bị trên tướng này không có kết quả rèn hợp lệ trong kịch bản.');
    default: return undefined;
  }
}

function itemTargetAt(x: number, y: number) {
  const target = document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-academy-item], [data-drop-slot], [data-item-unit]');
  if (!target) return null;
  if (target.dataset.academyItem) return { item: target.dataset.academyItem };
  const [zone, index] = (target.dataset.itemUnit ?? target.dataset.dropSlot ?? '').split(':');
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

  useLayoutEffect(() => { current.current = { session, blocked, run, feedback, selected }; }, [session, blocked, run, feedback, selected]);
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
    if (!picked || picked.category === 'consumable' || item.category === 'consumable') {
      setSelected(item.id);
      return;
    }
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
      if (result.lastResult.ok && !result.items?.inventory.some((item) => item.id === picked.id)) setSelected(null);
      return true;
    },
    unitPreview: (at: UnitLocation) => picked && (session.items?.definitions[picked.itemId]?.category === 'consumable'
      ? canUseAcademyItem(session, picked.id, at)
      : canEquipAcademyItem(session, picked.id, at)),
    combinePreview: (item: ItemInstance) => picked && picked.id !== item.id
      && (dragging || (picked.category !== 'consumable' && item.category !== 'consumable'))
      && canCombineAcademyItems(session, picked.id, item.id),
  };
}

type ItemInput = ReturnType<typeof useAcademyItems>;

const componentMarks: Readonly<Record<string, string>> = {
  TFT_Item_BFSword: 'AD',
  TFT_Item_RecurveBow: 'AS',
  TFT_Item_NeedlesslyLargeRod: 'AP',
  TFT_Item_TearOfTheGoddess: 'MP',
  TFT_Item_ChainVest: 'AR',
  TFT_Item_NegatronCloak: 'MR',
  TFT_Item_GiantsBelt: 'HP',
  TFT_Item_SparringGloves: 'CR',
};

export function AcademyItemIcon({ definition }: { definition: ItemDefinition | undefined }) {
  return <span className="ra2-item-icon" aria-hidden="true">
    <span className="ra6-item-mark">{definition ? componentMarks[definition.id] ?? '◇' : '?'}</span>
    <AcademyAssetImage key={definition?.icon} url={definition?.icon} />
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

function tooltipAt(id: string, button: HTMLButtonElement): SelectionTarget {
  const box = button.getBoundingClientRect();
  const maxHeight = Math.min(window.innerHeight * 0.64, 360);
  return { id, x: Math.max(6, Math.min(box.right + 8, window.innerWidth - 300)), y: Math.min(box.top, window.innerHeight - maxHeight - 6) };
}

function ItemDetails({ tip, detail, id, result, note }: {
  tip: SelectionTarget; detail: ItemDefinition; id: string; result?: ItemDefinition; note?: string;
}) {
  const { locName, locDesc } = useLanguage();
  const description = plain(locDesc({ desc: detail.description ?? '', descEn: detail.descriptionEn }));
  return <div role="tooltip" id={id} className="ra2-gear-tooltip" style={{ left: tip.x, top: Math.max(4, tip.y) }}>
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
    {note && <span className="ra2-armory-hint">{note}</span>}
    {detail.supported === false && <span>{tx('Unavailable in practice', 'Chưa hỗ trợ trong luyện tập')}</span>}
  </div>;
}

export function AcademyItemBench({ items, input, disabled, motion }: {
  items: ItemState; input: ItemInput; disabled: boolean; motion: boolean;
}) {
  const { locName } = useLanguage();
  const id = useId();
  const [hover, setHover] = useState<SelectionTarget | null>(null);
  const [focus, setFocus] = useState<SelectionTarget | null>(null);
  const tip = disabled ? null : input.dragging ? (hover?.id !== input.dragging.id ? hover : null) : focus ?? hover;
  const tipItem = tip && items.inventory.find((item) => item.id === tip.id);
  const detail = tipItem && items.definitions[tipItem.itemId];
  const preview = tipItem && input.combinePreview(tipItem);
  const result = preview && preview.ok && preview.resultItemId ? items.definitions[preview.resultItemId] : undefined;
  const pickedDefinition = input.picked && items.definitions[input.picked.itemId];
  return <aside className="ra2-gear ra2-rail" aria-label={tx('Item bench', 'Kho trang bị')} data-motion={motion} data-layout-inventory>
    <h2 className="ra2-sr">{tx('Item bench', 'Kho trang bị')}</h2>
    <div className="ra5-gear-count" data-inventory-count title={tx('Item bench', 'Kho trang bị')}>{items.inventory.length}/{items.inventoryCapacity}</div>
    <div className="ra2-gear-grid" style={{
      '--rack-rows': Math.max(1, Math.ceil(items.inventoryCapacity / 2)),
      '--rack-short-rows': Math.max(1, Math.ceil(items.inventoryCapacity / 4)),
    } as CSSProperties}>
        {items.inventory.map((item) => {
          const definition = items.definitions[item.itemId];
          const combination = input.combinePreview(item);
          return <button type="button" className="ra2-gear-item" key={item.id} disabled={disabled}
            aria-label={definition ? locName(definition) : item.itemId} data-academy-item={item.id} data-item-id={item.itemId}
            data-item-category={definition?.category} data-consumable-effect={definition?.effect} aria-pressed={input.picked?.id === item.id}
            aria-describedby={tipItem?.id === item.id ? id : undefined} data-combine-target={combination ? combination.ok : undefined}
            onPointerDown={(event) => input.begin(item, event)} onClick={(event) => input.clickItem(item, event.detail > 0)}
            onPointerEnter={(event) => { if (event.pointerType !== 'touch') setHover(tooltipAt(item.id, event.currentTarget)); }}
            onPointerLeave={() => setHover(null)}
            onFocus={(event) => { if (event.currentTarget.matches(':focus-visible')) setFocus(tooltipAt(item.id, event.currentTarget)); }}
            onBlur={() => setFocus(null)}>
            <AcademyItemIcon definition={definition} />
          </button>;
        })}
      {Array.from({ length: Math.max(0, items.inventoryCapacity - items.inventory.length) }, (_, index) =>
        <span key={index} className="ra5-gear-empty" data-gear-empty aria-hidden="true" />)}
    </div>
    {pickedDefinition && <p className="ra2-gear-selection" aria-live="polite">{pickedDefinition.category === 'consumable'
      ? tx('Use {item} on a champion', 'Dùng {item} lên tướng', { item: locName(pickedDefinition) })
      : tx('{item} selected', 'Đã chọn {item}', { item: locName(pickedDefinition) })}</p>}
    {tip && detail && <ItemDetails tip={tip} detail={detail} id={id} result={result} />}
    {input.dragging && pickedDefinition && <span ref={input.ghost} className="ra2-gear-ghost" aria-hidden="true"
      style={{ transform: `translate3d(${input.dragging.x}px,${input.dragging.y}px,0)` }}>
      <AcademyItemIcon definition={pickedDefinition} />
    </span>}
  </aside>;
}

export function AcademyLootChoiceTray({ armoryId, kind, title, instruction, blocked, children }: {
  armoryId?: string; kind: AcademyArmoryKind; title: string; instruction: string; blocked?: boolean; children: ReactNode;
}) {
  const headingId = useId();
  return <section className="ra2-armory" data-armory-panel={armoryId} data-loot-choice={kind}
    data-choice-blocked={blocked || undefined} aria-labelledby={headingId}>
    <header className="ra2-armory-heading">
      <span className="ra2-armory-emblem" aria-hidden="true">
        <AcademyLootArt appearance={armoryLootAppearance(kind)} form="inventory" />
      </span>
      <h2 id={headingId}>{title}</h2>
    </header>
    <p className="ra2-armory-instruction" role={blocked ? 'status' : undefined}>{instruction}</p>
    <div className="ra2-armory-options">{children}</div>
  </section>;
}

export function AcademyArmories({ session, items, disabled, choose }: {
  session: Session; items: ItemState; disabled: boolean; choose: (armoryId: string, itemId: string) => void;
}) {
  const { locName } = useLanguage();
  const tooltipId = useId();
  const list = useRef<HTMLElement>(null);
  const opened = useRef(new Set<string>());
  const keyboardChoice = useRef<{ armoryId: string; round: Element | null } | null>(null);
  const [hover, setHover] = useState<SelectionTarget | null>(null);
  const [focus, setFocus] = useState<SelectionTarget | null>(null);
  useLayoutEffect(() => {
    const group = list.current;
    const next = new Set(items.armories.filter((armory) => armory.status === 'open').map(({ id }) => id));
    const added = [...next].find((id) => !opened.current.has(id));
    opened.current = next;
    const panel = added && group?.querySelector(`[data-armory-panel="${CSS.escape(added)}"]`);
    if (group && panel) {
      const groupBox = group.getBoundingClientRect();
      const panelBox = panel.getBoundingClientRect();
      group.scrollTop += Math.max(0, panelBox.bottom - groupBox.bottom);
      group.scrollLeft += Math.max(0, panelBox.right - groupBox.right);
    }
    const chosen = keyboardChoice.current;
    if (chosen && !next.has(chosen.armoryId)) {
      keyboardChoice.current = null;
      const nextChoice = group?.querySelector<HTMLButtonElement>('[data-armory-option]:not(:disabled)');
      const itemBench = chosen.round?.querySelector<HTMLButtonElement>('[data-academy-item]:not(:disabled)');
      (nextChoice ?? itemBench)?.focus();
    }
  }, [items.armories]);
  const active = items.armories.filter((armory) => armory.status === 'open');
  const tip = disabled ? null : focus ?? hover;
  const full = items.inventory.length >= items.inventoryCapacity;
  if (active.length === 0) return null;
  return <section ref={list} className="ra2-armories" aria-label={tx('Scenario choice boxes', 'Rương chọn trang bị theo kịch bản')}>
    {active.map((armory) => <AcademyLootChoiceTray key={armory.id} armoryId={armory.id} kind={armory.kind}
      title={locName({ name: armory.label, nameEn: armory.labelEn })} blocked={full}
      instruction={full ? itemActionMessage('itemCapacity') ?? '' : tx('Choose one item', 'Chọn một trang bị')}>
        {armory.options.map((itemId) => {
          const optionId = `${armory.id}:${itemId}`;
          const definition = items.definitions[itemId];
          const label = definition ? locName(definition) : itemId;
          const preview = canChooseAcademyArmoryItem(session, armory.id, itemId);
          const examining = tip?.id === optionId && definition;
          return <div className="ra2-armory-option" key={itemId}>
            <button type="button" className="ra2-armory-option-card" data-armory-option={optionId} data-item-category={definition?.category}
              data-can-choose={preview.ok} disabled={disabled}
              aria-label={tx('Choose {item}', 'Chọn {item}', { item: label })}
              aria-describedby={examining ? tooltipId : undefined}
              onClick={(event) => {
                if (event.detail === 0 && preview.ok) {
                  keyboardChoice.current = { armoryId: armory.id, round: event.currentTarget.closest('.ra2-round') };
                }
                choose(armory.id, itemId);
              }}
              onPointerEnter={(event) => { if (event.pointerType !== 'touch') setHover(tooltipAt(optionId, event.currentTarget)); }}
              onPointerLeave={() => setHover(null)}
              onFocus={(event) => { if (event.currentTarget.matches(':focus-visible')) setFocus(tooltipAt(optionId, event.currentTarget)); }}
              onBlur={() => setFocus(null)}>
              <AcademyItemIcon definition={definition} />
              <span className="ra2-armory-option-name">{label}</span>
            </button>
            {examining && tip && <ItemDetails id={tooltipId} tip={tip} detail={definition}
              note={preview.ok ? undefined : itemActionMessage(preview.reason)} />}
          </div>;
        })}
    </AcademyLootChoiceTray>)}
  </section>;
}
