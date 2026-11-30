import { useMemo, useState, type CSSProperties } from 'react';
import { calculateSynergies, champById, getCostColor, traitByName } from '../../data/gameData';
import { useLanguage } from '../../lib/i18n/LanguageContext';
import { tx } from '../../lib/i18n/tx';
import { getAcademyAsset } from '../../lib/roll-academy/academy-assets';
import { getOwnedCopies, getRemainingMs } from '../../lib/roll-academy/engine';
import { canMoveUnit, countBoard } from '../../lib/roll-academy/transactions';
import type { AcademyAction, AcademyUnit, Session, UnitLocation } from '../../lib/roll-academy/types';
import { BrandMark } from '../primitives/BrandMark';
import { AcademyArtwork, AcademyAssetImage, artworkStyle } from './AcademyArtwork';
import { AcademyCost, academyModeName, clockLabel, useAcademyNames } from './academy-display';
import type { AcademyCue } from './academy-audio';
import { keyLabel, type AcademySettings } from './academy-storage';
import { useAcademyInput } from './use-academy-input';
import './immersive-round.css';

const stageForLevel = (level: number) => level >= 9 ? '5-1' : level >= 8 ? '4-2' : level >= 7 ? '4-1' : level >= 6 ? '3-2' : '2-5';
const rivalNames = ['Sable', 'Cinder', 'Mistral', 'Sol', 'Vega', 'Indigo', 'Flint'];
const rivalColors = ['#ac98ca', '#d58c70', '#76a8ce', '#d9b474', '#9cafdf', '#8fb49c', '#d085aa'];
const archetypeNames = { reroll1: 'Reroll 1', reroll2: 'Reroll 2', reroll3: 'Reroll 3', fast8: 'Fast 8', fast9: 'Fast 9', flex: 'Flex' };

function UnitPiece({ session, unit, label }: { session: Session; unit: AcademyUnit; label: string }) {
  return <span className="ra2-piece" data-stars={unit.stars}>
    <span className="ra2-piece-stars" aria-hidden="true">{'★'.repeat(unit.stars)}</span>
    <AcademyArtwork rules={session.rules} id={unit.championId} cost={session.champions[unit.championId]?.cost} type="board" />
    <span className="ra2-piece-health" aria-hidden="true" />
    <span className="ra2-piece-name">{label}</span>
  </span>;
}

function explain(reason: string) {
  switch (reason) {
    case 'gold': return tx('Not enough gold', 'Thiếu vàng');
    case 'bench': return tx('Bench full', 'Hàng chờ đã đầy');
    case 'board': return tx('Board at capacity', 'Sân đã đủ tướng');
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
  const [scout, setScout] = useState<number | null>(null);
  const [message, setMessage] = useState('');
  const [purchased, setPurchased] = useState<{ version: number; slots: readonly number[] }>({ version: -1, slots: [] });
  const viewing = scout !== null ? session.opponents[scout] : session.player;
  const canScout = session.scenario.lobby !== 'free' && session.scenario.mode !== 'daily';
  const run = (action: AcademyAction) => {
    const next = onAction(action);
    setMessage(next.lastResult.ok ? '' : explain(next.lastResult.reason));
    if (next.status === 'active' && next.lastResult.ok && action.type === 'buy') {
      const version = next.player.shopVersion;
      setPurchased(previous => ({ version, slots: [...(previous.version === version ? previous.slots : []), action.slot] }));
    }
    return next;
  };
  const input = useAcademyInput(session, settings, menuOpen || scout !== null, run, onLift);
  const traits = useMemo(() => calculateSynergies(viewing.board.flatMap((unit, index) => unit
    ? [{ champId: unit.championId, stars: unit.stars, items: [], row: Math.floor(index / 7), col: index % 7 }]
    : [])), [viewing.board]);
  const timer = getRemainingMs(session);
  const xp = session.rules.xpToNextLevel[session.player.level];
  const odds = session.rules.oddsByLevel[session.player.level];
  const hint = (shortcut: keyof AcademySettings['shortcuts']) => <kbd>{keyLabel(settings.shortcuts[shortcut])}</kbd>;
  const style = settings.quality !== 'low'
    ? { '--arena-image': 'url("/art/roll-academy/arena.webp")' } as CSSProperties : undefined;
  const chosen = input.dragging ?? input.selected;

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
      data-occupied={Boolean(unit)} data-picked={isSource}
      data-valid={chosen ? Boolean(legal) : undefined} data-hover-drop={isTarget}
      aria-label={unit ? `${label}, ${name(unit.championId)} ${unit.stars}★` : label}
      aria-pressed={Boolean(isSource)} disabled={!active}
      onPointerDown={(event) => input.pick(point, event)}
      onPointerEnter={() => input.hover(unit ? point : null)}
      onPointerLeave={() => input.hover(null)}
      onClick={() => input.click(point)}
    >{unit && <UnitPiece key={`${unit.championId}-${unit.stars}`} session={session} unit={unit} label={name(unit.championId)} />}</button>;
  }

  return (
    <section className="ra2-round" inert={menuOpen} aria-label={tx('Immersive practice', 'Phòng luyện toàn màn hình')}
      data-arena={settings.arena} data-quality={settings.quality} data-effects={settings.effects}
      data-warning={timer !== null && timer <= 5000} style={style}>
      <div className="ra2-backdrop" aria-hidden="true" />
      <header className="ra2-top">
        <div className="ra2-brand"><BrandMark className="size-8" /><span>ROLL ACADEMY<small>MetaTFT · V2 Preview</small></span></div>
        <div className="ra2-stage">
          <span>{tx('Practice stage', 'Vòng mô phỏng')} <b>{stageForLevel(session.scenario.level)}</b></span>
          <strong data-academy-timer role="timer">{timer === null ? '∞' : clockLabel(timer)}</strong>
          <span>{tx('Preparation', 'Chuẩn bị')} <small>{academyModeName(session.scenario.mode)}</small></span>
        </div>
        <div className="ra2-top-actions">
          <button type="button" onClick={onToggleFullscreen}>{fullscreen ? tx('Exit full screen', 'Thoát toàn màn hình') : tx('Full screen', 'Toàn màn hình')}</button>
          <button type="button" onClick={onOpenMenu}>{tx('Menu', 'Menu')} <kbd>Esc</kbd></button>
        </div>
        <span className="ra2-clock-line" aria-hidden="true" style={{ transform: `scaleX(${timer === null ? 1 : timer / (session.scenario.durationMs || 1)})` }} />
      </header>
      <div className="ra2-field">
        <aside className="ra2-rail ra2-traits" aria-label={tx('Traits', 'Tộc hệ')}>
          <h2>{tx('Traits', 'Tộc hệ')}</h2>
          {!traits.length && <p>{tx('Deploy champions to build traits.', 'Đưa tướng lên sân để kích tộc hệ.')}</p>}
          {traits.map(({ trait, count, style, nextBreakpoint }) => {
            const icon = getAcademyAsset(session.rules.setNumber, session.rules.patch, trait.apiName, 'trait');
            return <div className="ra2-trait" key={trait.apiName} title={trait.desc.replace(/<[^>]*>/g, ' ')} data-active={style > 0}>
              <span className="ra2-trait-mark"><AcademyAssetImage key={icon?.url} url={icon?.url} /><b>{count}{nextBreakpoint ? `/${nextBreakpoint}` : ''}</b></span>
              <span>{locName(trait)}</span>
            </div>;
          })}
          <div className="ra2-targets"><h2>{tx('Targets', 'Mục tiêu')}</h2>
            {session.scenario.targetIds.map(id => <div key={id}><span>{name(id)}</span><b>{getOwnedCopies(session.player, id)}/{3 ** (session.scenario.targetStars - 1)}</b></div>)}
          </div>
        </aside>
        <div className="ra2-arena">
          <div className="ra2-arena-banner">
            {scout === null ? tx('Your board', 'Sân của bạn') : `${rivalNames[scout]} · ${tx('Read only', 'Chỉ xem')}`}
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
        <aside className="ra2-rail ra2-lobby" aria-label={tx('Simulated players', 'Người chơi mô phỏng')}>
          <h2>{tx('Lobby', 'Lobby')} <small>{tx('Scenario HP', 'Máu giả lập')}</small></h2>
          <button type="button" className="ra2-rival" data-academy-own aria-pressed={scout === null} onClick={() => setScout(null)}>
            <span className="ra2-avatar self">◆</span><span>{tx('You', 'Bạn')}<small>{tx('Level', 'Cấp')} {session.player.level}</small></span><b>100</b>
          </button>
          {session.opponents.map((rival, index) => <button key={rival.id} type="button" className="ra2-rival" data-academy-scout={index}
            aria-pressed={scout === index} disabled={!canScout} onClick={() => setScout(index)}>
            <span className="ra2-avatar" style={{ color: rivalColors[index] }}>{['✦','◈','✧','◬','⬢','✦','◈'][index]}</span>
            <span>{rivalNames[index]}<small>{rival.archetype === 'contester' ? tx('Contested', 'Tranh bài') : archetypeNames[rival.archetype ?? 'flex']}</small></span>
            <b>{Math.max(20, 104 - session.scenario.level * 4 - index * 5)}</b>
          </button>)}
        </aside>
      </div>
      <footer className="ra2-dock" aria-label={tx('Shop and controls', 'Cửa hàng và điều khiển')}>
        <div className="ra2-economy">
          <div><span>{tx('Level', 'Cấp')}</span><b data-academy-level>{session.player.level}</b></div>
          <div className="ra2-xp"><span>XP {session.player.xp}/{xp ?? '—'}</span><i style={{ width: `${xp ? session.player.xp / xp * 100 : 100}%` }} /></div>
          <div className="ra2-odds" data-academy-odds title={tx('Experimental tier odds', 'Tỉ lệ bậc thử nghiệm')}>
            {odds.map((rate, index) => <span key={index} style={{ color: getCostColor(index + 1).border }}>{rate}%</span>)}
          </div>
          <div className="ra2-gold"><span aria-hidden="true">◈ </span><strong data-academy-gold>{session.player.gold}</strong>
            {goldChange && settings.effects && <span key={goldChange.id} className="ra2-gold-change" data-positive={goldChange.delta > 0} aria-hidden="true">
              {goldChange.delta > 0 ? '+' : ''}{goldChange.delta}
            </span>}
          </div>
          <span className="ra2-alert" role="status">{message}</span>
          {scout !== null && <button type="button" onClick={() => setScout(null)}>{tx('Return to your board', 'Về sân của bạn')}</button>}
        </div>
        <div className="ra2-tray">
          <div className="ra2-actions">
            <button type="button" disabled={menuOpen || scout !== null || !xp} onClick={() => run({ type: 'buyXp' })}>{tx('Buy XP', 'Mua XP')} <b>{session.rules.xpCost}</b> {hint('buyXp')}</button>
            <button type="button" data-academy-refresh disabled={menuOpen || scout !== null} onClick={() => run({ type: 'refresh' })}>{tx('Roll', 'Roll')} <b>{session.rules.refreshCost}</b> {hint('refresh')}</button>
          </div>
          <div className="ra2-shop" data-academy-shop>
            {session.player.shop.map((offer, index) => {
              const champion = offer && session.champions[offer.championId];
              const character = offer && champById.get(offer.championId);
              const label = offer ? name(offer.championId) : '';
              const highlighted = Boolean(offer && highlightTargets && session.scenario.difficulty !== 'hard' && session.scenario.targetIds.includes(offer.championId));
              const wasPurchased = !offer && purchased.version === session.player.shopVersion && purchased.slots.includes(index);
              return <div className="ra2-offer" key={index} data-highlight={highlighted} data-empty={!offer} data-purchased={wasPurchased}
                style={champion ? artworkStyle(champion.id, champion.cost) : undefined}>
                {offer && champion ? <>
                  <button type="button" data-shop-buy={index} data-unaffordable={session.player.gold < champion.cost}
                    disabled={menuOpen || scout !== null} title={`${label} · ${character?.traits.join(' / ') ?? ''}`}
                    onClick={() => run({ type: 'buy', slot: index, expectedToken: offer.token })}>
                    <AcademyArtwork rules={session.rules} id={champion.id} cost={champion.cost} type="shop" />
                    <span className="ra2-offer-label"><b>{label}</b><AcademyCost cost={champion.cost} /></span>
                    <span className="ra2-offer-traits">{character?.traits.map(trait => {
                      const def = traitByName.get(trait);
                      return def ? locName(def) : trait;
                    }).join(' · ')}</span>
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
              disabled={menuOpen || scout !== null} onClick={input.sellSelected}>{tx('Sell', 'Bán')} {hint('sell')}</button>
            <button type="button" disabled={menuOpen || scout !== null} onClick={input.deploySelected}>{tx('Deploy / recall', 'Lên / về')} {hint('assign')}</button>
          </div>
        </div>
      </footer>
      {input.dragging && <div ref={input.ghost} className="ra2-ghost" aria-hidden="true"
        style={{ transform: `translate3d(${input.dragging.x}px,${input.dragging.y}px,0)` }}>
        <UnitPiece session={session} unit={input.dragging.unit} label={name(input.dragging.unit.championId)} />
      </div>}
      {cue && settings.effects && <div key={cue.id} className="ra2-cue" data-cue={cue.name} aria-hidden="true">
        {cue.name === 'star3' ? '✦ ✦ ✦' : cue.name === 'star2' ? '✦ ✦' : cue.name === 'level' ? '↑' : ''}
      </div>}
    </section>
  );
}
