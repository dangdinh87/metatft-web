import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { calculateSynergies, getCostColor } from '../../data/gameData';
import { useLanguage } from '../../lib/i18n/LanguageContext';
import { tx } from '../../lib/i18n/tx';
import { getAcademyAsset } from '../../lib/roll-academy/academy-assets';
import { getOwnedCopies, getRemainingMs } from '../../lib/roll-academy/engine';
import { planPurchase, starUpPreview } from '../../lib/roll-academy/inventory';
import { interestFor } from '../../lib/roll-academy/rules';
import { canMoveUnit, countBoard, sellValue } from '../../lib/roll-academy/transactions';
import type { AcademyAction, AcademyUnit, ActionFailure, Session, ShopOffer, UnitLocation } from '../../lib/roll-academy/types';
import { TftGoldCoinIcon } from '../common/TftIcons';
import { BrandMark } from '../primitives/BrandMark';
import { AcademyArtwork, AcademyAssetImage } from './AcademyArtwork';
import { AcademyLobby, rivalName } from './AcademyLobby';
import { OfferFace, offerAriaLabel, offerStyle } from './AcademyShopCard';
import { academyModeName, clockLabel, useAcademyNames } from './academy-display';
import { AcademyFlights, prefersReducedMotion, rectOf, useDeparting, useTween, type Flight, type FlightRect } from './academy-motion';
import type { AcademyCue } from './academy-audio';
import { keyLabel, type AcademySettings } from './academy-storage';
import { useAcademyInput } from './use-academy-input';
import './immersive-round.css';

const stageForLevel = (level: number) => level >= 9 ? '5-1' : level >= 8 ? '4-2' : level >= 7 ? '4-1' : level >= 6 ? '3-2' : '2-5';
const URGENT_MS = 10_000;
const WARNING_MS = 5_000;
const ENDING_MS = 400;
const TOAST_MS = 2_000;
const DEAL_LEAVE_MS = 320;

type Arrival = { id: number; championId: string; stars: number; slots: Record<string, 'buy' | 'combine'> };
type MotionPlan = { flights: Flight[]; arrival: Arrival | null; goldDelay: number };
const slotKey = (at: UnitLocation) => `${at.zone}-${at.index}`;
const chip = (rect: FlightRect | null, side: number): FlightRect | null => rect && {
  x: rect.x + rect.width / 2 - side / 2, y: rect.y + rect.height / 2 - side / 2, width: side, height: side,
};

function UnitPiece({ session, unit, label, arrive }: { session: Session; unit: AcademyUnit; label: string; arrive?: 'buy' | 'combine' }) {
  return <span className="ra2-piece" data-stars={unit.stars} data-arrive={arrive}>
    <span className="ra2-piece-stars" aria-hidden="true">
      {Array.from({ length: unit.stars }, (_, n) => <i key={n} style={{ '--n': n } as CSSProperties}>★</i>)}
    </span>
    <AcademyArtwork rules={session.rules} id={unit.championId} cost={session.champions[unit.championId]?.cost} type="board" />
    <span className="ra2-piece-health" aria-hidden="true" />
    <span className="ra2-piece-name">{label}</span>
  </span>;
}

function explain(reason: string, level?: number) {
  switch (reason) {
    case 'gold': return tx('Not enough gold', 'Thiếu vàng');
    case 'bench': return tx('Bench full · sell or merge a unit', 'Hàng chờ đầy · hãy bán hoặc ghép bớt');
    case 'board': return level ? tx('Board full for level {n}', 'Sân đã đủ {n} tướng theo cấp', { n: level }) : tx('Board at capacity', 'Sân đã đủ tướng');
    case 'maxLevel': return tx('Already max level', 'Đã đạt cấp tối đa');
    case 'staleOffer': return tx('That shop offer changed', 'Ô shop vừa thay đổi');
    case 'staleUnit': return tx('The selected unit changed', 'Tướng đã đổi vị trí hoặc nâng sao');
    default: return tx('Action unavailable', 'Không thực hiện được thao tác');
  }
}

export function ImmersiveRound({ session, settings, highlightTargets, onAction, menuOpen, fullscreen, onToggleFullscreen, onOpenMenu, cue, goldChange, onLift }: {
  session: Session;
  settings: AcademySettings;
  highlightTargets: boolean;
  onAction: (action: AcademyAction) => Session;
  menuOpen: boolean;
  fullscreen: boolean;
  onToggleFullscreen: () => void;
  onOpenMenu: () => void;
  cue: { name: AcademyCue; id: number } | null;
  goldChange: { delta: number; id: number } | null;
  onLift: () => void;
}) {
  const name = useAcademyNames();
  const { locName } = useLanguage();
  const root = useRef<HTMLElement>(null);
  const [scout, setScout] = useState<number | null>(null);
  const [toast, setToast] = useState<{ text: string; id: number } | null>(null);
  const [purchased, setPurchased] = useState<{ version: number; slots: readonly number[] }>({ version: -1, slots: [] });
  const [flights, setFlights] = useState<Flight[]>([]);
  const [arrival, setArrival] = useState<Arrival | null>(null);
  const [leaving, setLeaving] = useState<readonly (ShopOffer | null)[] | null>(null);
  const toastId = useRef(0);
  const motionId = useRef(0);
  const goldDelay = useRef(0);
  const leaveTimer = useRef(0);
  const lastShop = useRef({ version: session.player.shopVersion, shop: session.player.shop });
  // Motion is cosmetic: reduced-motion, the effects setting and low quality each switch it off without touching state
  const motion = settings.effects && settings.quality !== 'low' && !prefersReducedMotion();
  const viewing = scout !== null ? session.opponents[scout] : session.player;
  const canScout = session.scenario.lobby !== 'free' && session.scenario.mode !== 'daily';

  const refuse = useCallback((reason: ActionFailure) => {
    setToast({ text: explain(reason, session.player.level), id: ++toastId.current });
  }, [session.player.level]);
  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), TOAST_MS);
    return () => window.clearTimeout(timer);
  }, [toast]);

  /** Measures what a buy, merge or sale will move, before the DOM changes. Cosmetic only. */
  function planMotion(action: AcademyAction): MotionPlan | null {
    const el = root.current;
    if (!el) return null;
    const slot = (at: UnitLocation) => el.querySelector(`[data-slot="${slotKey(at)}"]`);
    const art = (at: UnitLocation) => rectOf(slot(at)?.querySelector('.ra2-unit-art'));
    if (action.type === 'buy') {
      const offer = session.player.shop[action.slot];
      const plan = offer && planPurchase(session.player, offer.championId);
      const from = rectOf(el.querySelector(`[data-shop-buy="${action.slot}"]`));
      const to = plan ? chip(rectOf(slot(plan.to)), 44) : null;
      if (!offer || !plan || !from || !to) return null;
      const cost = session.champions[offer.championId].cost;
      const flights: Flight[] = [{ id: ++motionId.current, championId: offer.championId, cost, art: 'shop', from, to, duration: 240 }];
      for (const at of plan.removed) {
        const start = art(at);
        if (start) flights.push({ id: ++motionId.current, championId: offer.championId, cost, art: 'board', from: start, to, duration: 200 });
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
        flights: [{ id: ++motionId.current, championId: unit.championId, cost: session.champions[unit.championId].cost, art: 'board', from, to, scale: 0.3, duration: 280 }],
        arrival: null, goldDelay: 200,
      };
    }
    return null;
  }

  const run = (action: AcademyAction) => {
    const plan = motion ? planMotion(action) : null;
    goldDelay.current = 0;
    const next = onAction(action);
    if (next.lastResult.ok) setToast(null);
    else setToast({ text: explain(next.lastResult.reason, next.player.level), id: ++toastId.current });
    if (next.status === 'active' && next.lastResult.ok && action.type === 'buy') {
      const version = next.player.shopVersion;
      setPurchased(previous => ({ version, slots: [...(previous.version === version ? previous.slots : []), action.slot] }));
    }
    const moved = Boolean(plan && next.status === 'active' && next.lastResult.ok);
    goldDelay.current = moved && plan ? plan.goldDelay : 0;
    setArrival(moved && plan ? plan.arrival : null);
    if (moved && plan) setFlights(previous => [...previous, ...plan.flights]);
    return next;
  };
  const dropFlight = useCallback((id: number) => setFlights(previous => previous.filter(flight => flight.id !== id)), []);
  const input = useAcademyInput(session, settings, menuOpen || scout !== null, run, onLift, refuse);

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

  const traits = useMemo(() => calculateSynergies(viewing.board.flatMap((unit, index) => unit
    ? [{ champId: unit.championId, stars: unit.stars, items: [], row: Math.floor(index / 7), col: index % 7 }]
    : [])), [viewing.board]);
  const timer = getRemainingMs(session);
  const seconds = timer === null ? null : Math.ceil(timer / 1000);
  const urgent = timer !== null && timer <= URGENT_MS;
  const level = session.player.level;
  const xp = session.rules.xpToNextLevel[level];
  const previousLevel = useDeparting(level, 260);
  const goldShown = useTween(session.player.gold, motion, goldDelay);
  const interest = interestFor(session.player.gold, session.rules);
  const hint = (shortcut: keyof AcademySettings['shortcuts']) => <kbd>{keyLabel(settings.shortcuts[shortcut])}</kbd>;
  const style = settings.quality !== 'low'
    ? { '--arena-image': 'url("/art/ambient/set19-wide-1920.webp")' } as CSSProperties : undefined;
  const chosen = input.dragging ?? input.selected;

  // E sells the unit under the pointer; a click-selected unit is the fallback, a dragged unit wins while it is held
  const hoverUnit = input.hovered ? session.player[input.hovered.zone][input.hovered.index] : null;
  const selectedUnit = input.selected && session.player[input.selected.from.zone][input.selected.from.index] === input.selected.unit ? input.selected.unit : null;
  const sellTarget = scout === null && !menuOpen ? input.dragging?.unit ?? hoverUnit ?? selectedUnit : null;
  const sellGain = sellTarget ? sellValue(session, sellTarget) : null;

  function slot(zone: UnitLocation['zone'], index: number) {
    const point = { zone, index };
    const unit = viewing[zone][index];
    const active = scout === null && !menuOpen;
    const isSource = chosen?.from.zone === zone && chosen.from.index === index;
    const isTarget = input.dragging?.target !== 'sell' && input.dragging?.target?.zone === zone && input.dragging.target.index === index;
    const legal = chosen && session.player[chosen.from.zone][chosen.from.index] === chosen.unit
      && canMoveUnit(session.player, chosen.from, point).ok;
    const label = tx('{zone} {index}', '{zone} {index}', {
      zone: zone === 'bench' ? tx('Bench slot', 'Ô chờ') : tx('Board hex', 'Ô sân'), index: index + 1,
    });
    return <button
      type="button" key={index} className={`ra2-slot ra2-${zone}-slot`}
      data-slot={`${zone}-${index}`} data-drop-slot={active ? `${zone}:${index}` : undefined}
      data-occupied={Boolean(unit)} data-picked={isSource} data-lifted={isSource && Boolean(input.dragging)}
      data-valid={chosen ? Boolean(legal) : undefined} data-hover-drop={isTarget}
      aria-label={unit ? `${label}, ${name(unit.championId)} ${unit.stars}★` : label}
      aria-pressed={Boolean(isSource)} disabled={!active}
      onPointerDown={(event) => input.pick(point, event)}
      onPointerEnter={() => input.hover(point)}
      onPointerLeave={() => input.hover(null)}
      onClick={() => input.click(point)}
    >{unit && <UnitPiece key={`${unit.championId}-${unit.stars}`} session={session} unit={unit} label={name(unit.championId)}
      arrive={scout === null ? arrival?.slots[slotKey(point)] : undefined} />}</button>;
  }

  const cueText = !cue ? '' : cue.name === 'level' ? tx('Level {n}', 'Cấp {n}', { n: level })
    : (cue.name === 'star2' || cue.name === 'star3') && arrival ? `${name(arrival.championId)} ${'★'.repeat(arrival.stars)}` : '';
  const oddsRow = (forLevel: number, ghost = false) => <div className="ra2-odds" key={forLevel} aria-hidden={ghost || undefined} data-ghost={ghost || undefined}>
    {session.rules.oddsByLevel[forLevel]?.map((rate, index) => <span key={index} style={{ color: getCostColor(index + 1).border }}>{rate}%</span>)}
  </div>;

  return (
    <section ref={root} className="ra2-round" inert={menuOpen} aria-label={tx('Immersive practice', 'Phòng luyện toàn màn hình')}
      data-arena={settings.arena} data-quality={settings.quality} data-effects={settings.effects}
      data-warning={timer !== null && timer <= WARNING_MS} data-urgent={urgent} data-ending={timer !== null && timer <= ENDING_MS} style={style}>
      <div className="ra2-backdrop" aria-hidden="true" />
      <header className="ra2-top">
        <div className="ra2-brand"><BrandMark className="size-8" /><span>{tx('Roll Academy', 'Luyện roll')}</span></div>
        <div className="ra2-stage">
          <span>{tx('Stage', 'Vòng')} <b>{stageForLevel(session.scenario.level)}</b></span>
          <strong key={urgent ? seconds : 'steady'} data-academy-timer data-urgent={urgent} role="timer">{timer === null ? '∞' : clockLabel(timer)}</strong>
          <span>{tx('Preparation', 'Chuẩn bị')} <small>{academyModeName(session.scenario.mode)}</small></span>
        </div>
        <div className="ra2-top-actions">
          <button type="button" onClick={onToggleFullscreen}>{fullscreen ? tx('Exit full screen', 'Thoát toàn màn hình') : tx('Full screen', 'Toàn màn hình')}</button>
          <button type="button" onClick={onOpenMenu}>{tx('Menu', 'Menu')} <kbd>Esc</kbd></button>
        </div>
        <span className="ra2-clock-line" aria-hidden="true" style={{ transform: `scaleX(${timer === null ? 1 : timer / (session.scenario.durationMs || 1)})` }} />
      </header>
      <div className="ra2-field">
        <div className="ra2-left">
          <aside className="ra2-rail ra2-targets" aria-label={tx('Targets', 'Mục tiêu')}>
            <h2>{tx('Targets', 'Mục tiêu')} <small>{session.scenario.targetStars}★</small></h2>
            {session.scenario.targetIds.map(id => {
              const have = getOwnedCopies(session.player, id);
              const need = 3 ** (session.scenario.targetStars - 1);
              return <div className="ra2-target" key={id} data-done={have >= need}>
                <AcademyArtwork rules={session.rules} id={id} cost={session.champions[id]?.cost} type="square" className="ra2-target-art" />
                <span className="ra2-target-name">{name(id)}</span>
                <b>{have}/{need}</b>
                <span className="ra2-meter" aria-hidden="true"><i style={{ transform: `scaleX(${Math.min(1, have / need)})` }} /></span>
              </div>;
            })}
          </aside>
          <aside className="ra2-rail ra2-traits" aria-label={tx('Traits', 'Tộc hệ')}>
            <h2>{tx('Traits', 'Tộc hệ')}</h2>
            {!traits.length && <p>{tx('None yet', 'Chưa có')}</p>}
            {traits.map(({ trait, count, style, nextBreakpoint }) => {
              const icon = getAcademyAsset(session.rules.setNumber, session.rules.patch, trait.apiName, 'trait')?.url ?? trait.icon;
              return <div className="ra2-trait" key={trait.apiName} title={trait.desc.replace(/<[^>]*>/g, ' ')} data-active={style > 0}>
                <span className="ra2-trait-mark"><AcademyAssetImage key={icon} url={icon} /></span>
                <span className="ra2-trait-name">{locName(trait)}</span>
                <b>{count}{nextBreakpoint ? `/${nextBreakpoint}` : ''}</b>
              </div>;
            })}
          </aside>
        </div>
        <div className="ra2-arena">
          <div className="ra2-arena-banner">
            {scout === null ? tx('Your board', 'Sân của bạn') : `${rivalName(scout)} · ${tx('Read only', 'Chỉ xem')}`}
            <b>{countBoard(viewing)}/{viewing.level}</b>
          </div>
          <div className="ra2-table">
            <div className="ra2-far" aria-hidden="true">{[0,1].map(row => <div className="ra2-hex-row" key={row}>
              {Array.from({ length: 7 }, (_, index) => <span className="ra2-distant" key={index} />)}
            </div>)}</div>
            <div className="ra2-board" aria-label={tx('28 board hexes', '28 ô sân')}>
              {[0,1,2,3].map(row => <div className="ra2-hex-row" key={row}>
                {Array.from({ length: 7 }, (_, column) => slot('board', row * 7 + column))}
              </div>)}
            </div>
          </div>
          <div className="ra2-bench" aria-label={tx('Bench', 'Hàng chờ')}>
            <span className="ra2-bench-count">{viewing.bench.filter(Boolean).length}/9</span>
            {viewing.bench.map((_, index) => slot('bench', index))}
          </div>
        </div>
        <AcademyLobby session={session} scout={scout} canScout={canScout} onScout={setScout} />
      </div>
      <footer className="ra2-dock" aria-label={tx('Shop and controls', 'Cửa hàng và điều khiển')}>
        <div className="ra2-economy">
          <div className="ra2-eco-left">
            <div className="ra2-level"><span>{tx('Level', 'Cấp')}</span><b key={level} data-academy-level data-pop={previousLevel !== null}>{level}</b></div>
            <div className="ra2-xp" title={tx('Buy XP gives +{n} XP', 'Mua XP được +{n} XP', { n: session.rules.xpPerPurchase })}>
              <span>XP {session.player.xp}/{xp ?? '—'}</span>
              <span className="ra2-meter" aria-hidden="true"><i style={{ transform: `scaleX(${xp ? Math.min(1, session.player.xp / xp) : 1})` }} /></span>
            </div>
            <div className="ra2-odds-stack" data-academy-odds title={tx('Shop odds', 'Tỉ lệ shop')}>
              {previousLevel !== null && motion && oddsRow(previousLevel, true)}
              {oddsRow(level)}
            </div>
          </div>
          <div className="ra2-eco-center">
            <div className="ra2-gold">
              <TftGoldCoinIcon className="ra2-gold-coin" />
              <strong aria-hidden="true">{goldShown}</strong>
              <strong className="ra2-sr" data-academy-gold>{session.player.gold}</strong>
              {goldChange && settings.effects && <span key={goldChange.id} className="ra2-gold-change" data-positive={goldChange.delta > 0} aria-hidden="true"
                style={goldChange.delta > 0 && motion ? { animationDelay: '200ms' } : undefined}>
                {goldChange.delta > 0 ? '+' : ''}{goldChange.delta}
              </span>}
            </div>
            {interest > 0 && <span className="ra2-interest" title={tx('Interest next round: 1 gold per 10 saved, max 5', 'Lãi vòng sau: 1 vàng mỗi 10 vàng, tối đa 5')}>
              +{interest}<span> {tx('interest', 'vàng lãi')}</span>
            </span>}
          </div>
          <div className="ra2-eco-right">
            {scout !== null && <button type="button" onClick={() => setScout(null)}>{tx('Return to your board', 'Về sân của bạn')}</button>}
          </div>
        </div>
        <span className="ra2-alert" role="status">{toast && <span key={toast.id} className="ra2-toast">{toast.text}</span>}</span>
        <div className="ra2-tray">
          <div className="ra2-actions">
            <button type="button" className="ra2-buy-xp" disabled={menuOpen || scout !== null || !xp} onClick={() => run({ type: 'buyXp' })}>
              <span>{tx('Buy XP', 'Mua XP')} <b>{session.rules.xpCost}</b> {hint('buyXp')}</span>
              <small>+{session.rules.xpPerPurchase} XP</small>
            </button>
            <button type="button" data-academy-refresh disabled={menuOpen || scout !== null} onClick={() => run({ type: 'refresh' })}>{tx('Roll', 'Roll')} <b>{session.rules.refreshCost}</b> {hint('refresh')}</button>
          </div>
          <div className="ra2-shop" data-academy-shop>
            {leaving && motion && <div className="ra2-departing" aria-hidden="true">
              {leaving.map((offer, index) => offer && session.champions[offer.championId]
                ? <div className="ra2-departing-card" key={index} style={offerStyle(offer.championId, session.champions[offer.championId].cost)}>
                  <div className="ra2-departing-body" style={{ '--i': index } as CSSProperties}>
                    <OfferFace rules={session.rules} id={offer.championId} cost={session.champions[offer.championId].cost} label={name(offer.championId)} />
                  </div>
                </div>
                : <div key={index} />)}
            </div>}
            {session.player.shop.map((offer, index) => {
              const champion = offer && session.champions[offer.championId];
              const label = offer ? name(offer.championId) : '';
              const highlighted = Boolean(offer && highlightTargets && session.scenario.difficulty !== 'hard' && session.scenario.targetIds.includes(offer.championId));
              const wasPurchased = !offer && purchased.version === session.player.shopVersion && purchased.slots.includes(index);
              const preview = offer && champion ? starUpPreview(session.player, champion.id) : null;
              const benchBlocked = Boolean(offer && !planPurchase(session.player, offer.championId));
              return <div className="ra2-offer" key={`${shopVersion}-${index}`} data-highlight={highlighted} data-empty={!offer} data-purchased={wasPurchased}
                style={{ ...(champion ? offerStyle(champion.id, champion.cost) : undefined), '--i': index } as CSSProperties}>
                {offer && champion ? <>
                  <button type="button" className="ra2-offer-buy" data-shop-buy={index} data-unaffordable={session.player.gold < champion.cost} data-blocked={benchBlocked}
                    disabled={menuOpen || scout !== null} aria-label={offerAriaLabel(label, champion.cost, preview)}
                    onClick={() => run({ type: 'buy', slot: index, expectedToken: offer.token })}>
                    <OfferFace rules={session.rules} id={champion.id} cost={champion.cost} label={label} preview={preview} />
                  </button>
                  <button type="button" className="ra2-skip" disabled={menuOpen || scout !== null} aria-pressed={offer.skipped}
                    onClick={() => run({ type: 'skip', slot: index, expectedToken: offer.token })} aria-label={tx('Skip {name}', 'Bỏ qua {name}', { name: label })}>
                    {offer.skipped ? '✓' : '↷'}
                  </button>
                </> : <span>{wasPurchased ? tx('Purchased', 'Đã mua') : tx('Empty', 'Trống')}</span>}
              </div>;
            })}
          </div>
          <div className="ra2-actions">
            <button type="button" disabled={menuOpen || scout !== null} aria-pressed={session.player.locked} onClick={() => run({ type: 'toggleLock' })}>
              {session.player.locked ? tx('Unlock', 'Mở khóa') : tx('Lock', 'Khóa')}
            </button>
            <button type="button" data-drop-sell={scout === null ? '' : undefined} data-hover-drop={input.dragging?.target === 'sell'}
              data-target={sellGain !== null} disabled={menuOpen || scout !== null} onClick={input.sellSelected}
              aria-label={sellTarget && sellGain !== null ? tx('Sell {name} for {n} gold', 'Bán {name} được {n} vàng', { name: name(sellTarget.championId), n: sellGain }) : undefined}>
              <span>{tx('Sell', 'Bán')}{sellGain !== null && <b className="ra2-sell-gain"> +{sellGain}<span> {tx('gold', 'vàng')}</span></b>}</span> {hint('sell')}
            </button>
            <button type="button" disabled={menuOpen || scout !== null} onClick={input.deploySelected}>{tx('Deploy / recall', 'Lên / về')} {hint('assign')}</button>
          </div>
        </div>
      </footer>
      {input.dragging && <div ref={input.ghost} className="ra2-ghost" aria-hidden="true"
        style={{ transform: `translate3d(${input.dragging.x}px,${input.dragging.y}px,0)` }}>
        <UnitPiece session={session} unit={input.dragging.unit} label={name(input.dragging.unit.championId)} />
      </div>}
      <AcademyFlights rules={session.rules} flights={flights} onDone={dropFlight} />
      {cue && settings.effects && <div key={cue.id} className="ra2-cue" data-cue={cue.name} aria-hidden="true">{cueText && <span>{cueText}</span>}</div>}
    </section>
  );
}
