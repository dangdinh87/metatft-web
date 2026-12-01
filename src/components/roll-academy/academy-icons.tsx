import type { ComponentPropsWithoutRef, FC } from 'react';
import { CatIcon as CatLine } from '@solar-icons/react/line-duotone/cat';
import { DangerCircleIcon as DangerCircleLine } from '@solar-icons/react/line-duotone/danger-circle';
import { DoubleAltArrowUpIcon as DoubleAltArrowUpLine } from '@solar-icons/react/line-duotone/double-alt-arrow-up';
import { FullScreenIcon as FullScreenLine } from '@solar-icons/react/line-duotone/full-screen';
import { HamburgerMenuIcon as HamburgerMenuLine } from '@solar-icons/react/line-duotone/hamburger-menu';
import { KeyboardIcon as KeyboardLine } from '@solar-icons/react/line-duotone/keyboard';
import { LockIcon as LockLine } from '@solar-icons/react/line-duotone/lock';
import { LockUnlockedIcon as LockUnlockedLine } from '@solar-icons/react/line-duotone/lock-unlocked';
import { MapIcon as MapLine } from '@solar-icons/react/line-duotone/map';
import { MonitorIcon as MonitorLine } from '@solar-icons/react/line-duotone/monitor';
import { QuitFullScreenIcon as QuitFullScreenLine } from '@solar-icons/react/line-duotone/quit-full-screen';
import { RefreshIcon as RefreshLine } from '@solar-icons/react/line-duotone/refresh';
import { TagPriceIcon as TagPriceLine } from '@solar-icons/react/line-duotone/tag-price';
import { TransferHorizontalIcon as TransferHorizontalLine } from '@solar-icons/react/line-duotone/transfer-horizontal';
import { VolumeLoudIcon as VolumeLoudLine } from '@solar-icons/react/line-duotone/volume-loud';

/**
 * Roll Academy's action icons: the site's Solar Line Duotone family (see common/ui-icons.tsx), one stroke and
 * one size so shop buttons, settings tabs and the HUD read as a set. They take `currentColor`, so a muted
 * button gives a muted icon and the gold Roll button gives a dark one.
 */
interface LineLook { strokeWidth?: number | string; secondaryOpacity?: number }
type SolarIcon = FC<ComponentPropsWithoutRef<'svg'> & LineLook>;

function line(Solar: SolarIcon, name: string): FC<ComponentPropsWithoutRef<'svg'>> {
  const Icon: FC<ComponentPropsWithoutRef<'svg'>> = ({ className = 'ra-icon', ...rest }) =>
    <Solar className={className} strokeWidth={2} secondaryOpacity={0.6} aria-hidden="true" focusable="false" {...rest} />;
  Icon.displayName = name;
  return Icon;
}

export const ArenaTabIcon = line(MapLine, 'ArenaTabIcon');
export const LegendTabIcon = line(CatLine, 'LegendTabIcon');
export const SoundTabIcon = line(VolumeLoudLine, 'SoundTabIcon');
export const KeysTabIcon = line(KeyboardLine, 'KeysTabIcon');
export const DisplayTabIcon = line(MonitorLine, 'DisplayTabIcon');
export const RollIcon = line(RefreshLine, 'RollIcon');
export const BuyXpIcon = line(DoubleAltArrowUpLine, 'BuyXpIcon');
export const LockShopIcon = line(LockLine, 'LockShopIcon');
export const UnlockShopIcon = line(LockUnlockedLine, 'UnlockShopIcon');
export const SellIcon = line(TagPriceLine, 'SellIcon');
export const DeployIcon = line(TransferHorizontalLine, 'DeployIcon');
export const NoticeIcon = line(DangerCircleLine, 'NoticeIcon');
export const EnterFullscreenIcon = line(FullScreenLine, 'EnterFullscreenIcon');
export const ExitFullscreenIcon = line(QuitFullScreenLine, 'ExitFullscreenIcon');
export const MenuIcon = line(HamburgerMenuLine, 'MenuIcon');
