import type { CSSProperties, PointerEvent } from 'react';
import { tx } from '../../lib/i18n/tx';
import { planPurchase, starUpPreview } from '../../lib/roll-academy/inventory';
import type { AcademyAction, Session, ShopOffer } from '../../lib/roll-academy/types';
import { costStyle } from './AcademyArtwork';
import { OfferFace } from './AcademyShopCard';
import { ShopSlot } from './AcademyShopSlot';
import { DeployIcon, LockShopIcon, SellIcon, UnlockShopIcon } from './academy-icons';
import { pressButton } from './academy-motion';
import { keyLabel, type AcademySettings } from './academy-storage';
import './academy-shop.css';

const ICON = '/art/roll-academy/ui';

export function AcademyShopActions({ locked, settings, disabled, sellGain, sellName, sellDrop, onLock, onSell, onDeploy }: {
  locked: boolean;
  settings: AcademySettings;
  disabled: boolean;
  sellGain: number | null;
  sellName: string | null;
  sellDrop: boolean;
  onLock: () => void;
  onSell: () => void;
  onDeploy: () => void;
}) {
  const lockLabel = locked ? tx('Unlock shop', 'Mở khóa shop') : tx('Lock shop', 'Khóa shop');
  const sellLabel = sellName && sellGain !== null
    ? tx('Sell {name} for {n} gold', 'Bán {name} được {n} vàng', { name: sellName, n: sellGain })
    : tx('Sell champion', 'Bán tướng');
  const assignLabel = tx('Deploy / return to bench', 'Lên sân / Xuống hàng chờ');
  const sellTip = `${sellLabel} · ${keyLabel(settings.shortcuts.sell)}`;
  const assignTip = `${assignLabel} · ${keyLabel(settings.shortcuts.assign)}`;
  return <div className="ra5-shop-actions" role="group" aria-label={tx('Shop actions', 'Thao tác shop')}>
    <button type="button" className="ra2-btn ra2-btn-quiet" data-press="lock" disabled={disabled} aria-pressed={locked}
      onClick={onLock} data-tip={lockLabel} aria-label={lockLabel}>{locked ? <LockShopIcon /> : <UnlockShopIcon />}</button>
    <button type="button" className="ra2-btn ra2-btn-quiet" data-press="sell" data-drop-sell={disabled ? undefined : ''}
      data-hover-drop={sellDrop} disabled={disabled} onClick={onSell} aria-label={sellTip} data-tip={sellTip}>
      <SellIcon />{sellGain !== null && <b>+{sellGain}</b>}
    </button>
    <button type="button" className="ra2-btn ra2-btn-quiet" data-press="assign" disabled={disabled} onClick={onDeploy}
      aria-label={assignTip} data-tip={assignTip}><DeployIcon /></button>
  </div>;
}

/** Buy XP and Roll beside the five shop cards. */
export function AcademyShopBand({ session, settings, name, motion, disabled, highlightTargets, purchased, leaving, sellGain, sellDrop, sellZone, onAction }: {
  session: Session;
  settings: AcademySettings;
  name: (id: string) => string;
  motion: boolean;
  /** The menu is open or a rival is being scouted: nothing in the band acts. */
  disabled: boolean;
  highlightTargets: boolean;
  purchased: { version: number; slots: readonly number[] };
  /** The row that was just rolled away, kept for the short leave animation. */
  leaving: readonly (ShopOffer | null)[] | null;
  sellGain: number | null;
  sellDrop: boolean;
  /** A unit is being dragged: the shop row turns into a sell zone, like the game's. */
  sellZone: boolean;
  onAction: (action: AcademyAction) => Session;
}) {
  const { player, rules, scenario, champions } = session;
  const xpMaxed = !rules.xpToNextLevel[player.level];
  const hint = (shortcut: keyof AcademySettings['shortcuts']) => <kbd>{keyLabel(settings.shortcuts[shortcut])}</kbd>;
  // One handler for every button: the pressed ripple starts where the pointer landed
  const press = (event: PointerEvent<HTMLElement>) => {
    if (!motion || event.button !== 0) return;
    const button = (event.target as Element).closest<HTMLElement>('.ra2-btn');
    if (button) pressButton(button, { x: event.clientX, y: event.clientY });
  };
  return (
    <div className="ra2-tray" onPointerDown={press}>
      <div className="ra2-actions">
        <button type="button" className="ra2-btn ra2-btn-xp ra2-buy-xp" data-press="buyXp" disabled={disabled || xpMaxed}
          aria-label={tx('Buy XP · {cost} gold · +{n} XP', 'Mua XP · {cost} vàng · +{n} XP', { cost: rules.xpCost, n: rules.xpPerPurchase })}
          onClick={() => onAction({ type: 'buyXp' })}>
          <img className="ra2-btn-ico" src={`${ICON}/buy-xp.png`} alt="" draggable={false} />
          <span className="ra2-btn-label">{tx('Buy XP', 'Mua XP')}<small>+{rules.xpPerPurchase} XP</small></span>
          {hint('buyXp')}
        </button>
        <button type="button" className="ra2-btn ra2-btn-roll" data-academy-refresh data-press="refresh" disabled={disabled}
          aria-label={tx('Roll · {cost} gold', 'Roll · {cost} vàng', { cost: rules.refreshCost })}
          onClick={() => onAction({ type: 'refresh' })}>
          <img className="ra2-btn-ico" src={`${ICON}/reroll.png`} alt="" draggable={false} />
          <span className="ra2-btn-label">Roll<small>{rules.refreshCost} {tx('gold', 'vàng')}</small></span>
          {hint('refresh')}
        </button>
      </div>
      <div className="ra2-shop" data-academy-shop>
        {sellZone && <div className="ra2-sell-zone" data-drop-sell data-hover-drop={sellDrop} aria-hidden="true">
          <span>{tx('Drop to sell', 'Thả để bán')}{sellGain !== null && <b> +{sellGain} {tx('gold', 'vàng')}</b>}</span>
        </div>}
        {leaving && motion && <div className="ra2-departing" aria-hidden="true">
          {leaving.map((offer, index) => offer && champions[offer.championId]
            ? <div className="ra2-card ra2-departing-card" key={index} data-cost={champions[offer.championId].cost}
              style={{ ...costStyle(champions[offer.championId].cost), '--i': index } as CSSProperties}>
              <span className="ra2-card-face">
                <OfferFace rules={rules} id={offer.championId} cost={champions[offer.championId].cost} label={name(offer.championId)} />
              </span>
            </div>
            : <div key={index} />)}
        </div>}
        {player.shop.map((offer, index) => {
          const champion = offer ? champions[offer.championId] : undefined;
          const highlighted = Boolean(offer && highlightTargets && settings.highlightTargets && scenario.difficulty !== 'hard' && scenario.targetIds.includes(offer.championId));
          return <ShopSlot key={`${player.shopVersion}-${index}`} rules={rules} index={index} offer={offer} champion={champion}
            label={offer ? name(offer.championId) : ''} gold={player.gold} highlighted={highlighted} motion={motion} disabled={disabled}
            purchased={!offer && purchased.version === player.shopVersion && purchased.slots.includes(index)}
            preview={offer && champion ? starUpPreview(player, champion.id) : null}
            blocked={Boolean(offer && !planPurchase(player, offer.championId))}
            onBuy={() => offer && onAction({ type: 'buy', slot: index, expectedToken: offer.token })}
            onSkip={() => offer && onAction({ type: 'skip', slot: index, expectedToken: offer.token })} />;
        })}
      </div>
    </div>
  );
}
