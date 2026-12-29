/**
 * The site's UI-chrome icon vocabulary: one semantic name per action, one icon family.
 *
 * Family: Solar (480 Design, CC BY 4.0) via @solar-icons/react, Duotone. Three looks, picked so
 * every icon stays crisp at 12-16px on dark fills:
 *  - bold(): Bold Duotone, solid body + 50% back layer. Object icons (trash, eye, filter...).
 *  - line(): Line Duotone, 2px stroke + 60% back stroke. Action icons (link, import, refresh...).
 *  - glyph(): Line Duotone, 2.2px stroke, no fade. Pure symbols (close, plus, check, chevrons,
 *    arrows) where a half-dim stroke would just look broken.
 *
 * Usage: size with className (`w-4 h-4` default), colour with text-* (currentColor). Icons are
 * decorative (aria-hidden); the button around them carries the aria-label.
 *
 * Not here on purpose: game art (Riot stat icons, gold coin, trait hexes, item and champion
 * images, brand mark) lives in TftIcons.tsx.
 */
import type { ComponentPropsWithoutRef, FC } from 'react';
import { VolumeCrossIcon as VolumeCrossLine } from '@solar-icons/react/line-duotone/volume-cross';
import { VolumeLoudIcon as VolumeLoudLine } from '@solar-icons/react/line-duotone/volume-loud';
import { AddIcon as AddLine } from '@solar-icons/react/line-duotone/add';
import { AltArrowDownIcon as ChevronDownLine } from '@solar-icons/react/line-duotone/alt-arrow-down';
import { AltArrowLeftIcon as ChevronLeftLine } from '@solar-icons/react/line-duotone/alt-arrow-left';
import { AltArrowRightIcon as ChevronRightLine } from '@solar-icons/react/line-duotone/alt-arrow-right';
import { AltArrowUpIcon as ChevronUpLine } from '@solar-icons/react/line-duotone/alt-arrow-up';
import { ArrowDownIcon as ArrowDownLine } from '@solar-icons/react/line-duotone/arrow-down';
import { ArrowLeftIcon as ArrowLeftLine } from '@solar-icons/react/line-duotone/arrow-left';
import { ArrowUpIcon as ArrowUpLine } from '@solar-icons/react/line-duotone/arrow-up';
import { BookmarkIcon as BookmarkBold } from '@solar-icons/react/bold-duotone/bookmark';
import { BookmarkIcon as BookmarkLine } from '@solar-icons/react/line-duotone/bookmark';
import { CheckCircleIcon as CheckCircleBold } from '@solar-icons/react/bold-duotone/check-circle';
import { CheckIcon as CheckLine } from '@solar-icons/react/line-duotone/check';
import { CloseIcon as CloseLine } from '@solar-icons/react/line-duotone/close';
import { Code2Icon as CodeLine } from '@solar-icons/react/line-duotone/code-2';
import { CopyIcon as CopyLine } from '@solar-icons/react/line-duotone/copy';
import { CupHotIcon as CupHotBold } from '@solar-icons/react/bold-duotone/cup-hot';
import { DoubleAltArrowUpIcon as DoubleChevronUpLine } from '@solar-icons/react/line-duotone/double-alt-arrow-up';
import { DownloadMinimalisticIcon as DownloadLine } from '@solar-icons/react/line-duotone/download-minimalistic';
import { EyeIcon as EyeBold } from '@solar-icons/react/bold-duotone/eye';
import { FilterIcon as FilterBold } from '@solar-icons/react/bold-duotone/filter';
import { FlagIcon as FlagBold } from '@solar-icons/react/bold-duotone/flag';
import { FlipHorizontalIcon as FlipHorizontalLine } from '@solar-icons/react/line-duotone/flip-horizontal';
import { GlobalIcon as GlobusBold } from '@solar-icons/react/bold-duotone/global';
import { ImportIcon as ImportLine } from '@solar-icons/react/line-duotone/import';
import { InfoCircleIcon as InfoCircleBold } from '@solar-icons/react/bold-duotone/info-circle';
import { LinkRoundIcon as LinkRoundLine } from '@solar-icons/react/line-duotone/link-round';
import { MagnifierIcon as MagnifierLine } from '@solar-icons/react/line-duotone/magnifier';
import { NotebookMinimalisticIcon as NotebookBold } from '@solar-icons/react/bold-duotone/notebook-minimalistic';
import { PenNewSquareIcon as PenNewSquareBold } from '@solar-icons/react/bold-duotone/pen-new-square';
import { QrCodeIcon as QrCodeBold } from '@solar-icons/react/bold-duotone/qr-code';
import { RankingIcon as RankingBold } from '@solar-icons/react/bold-duotone/ranking';
import { RefreshIcon as RefreshBold } from '@solar-icons/react/bold-duotone/refresh';
import { RefreshIcon as RefreshLine } from '@solar-icons/react/line-duotone/refresh';
import { RestartIcon as RestartLine } from '@solar-icons/react/line-duotone/restart';
import { SettingsIcon as SettingsBold } from '@solar-icons/react/bold-duotone/settings';
import { ShareIcon as ShareBold } from '@solar-icons/react/bold-duotone/share';
import { SortVerticalIcon as SortVerticalLine } from '@solar-icons/react/line-duotone/sort-vertical';
import { SquareArrowRightUpIcon as SquareArrowRightUpLine } from '@solar-icons/react/line-duotone/square-arrow-right-up';
import { StopIcon as StopBold } from '@solar-icons/react/bold-duotone/stop';
import { TrashBinMinimalisticIcon as TrashBold } from '@solar-icons/react/bold-duotone/trash-bin-minimalistic';
import { WidgetIcon as WidgetBold } from '@solar-icons/react/bold-duotone/widget';

export type UiIconProps = ComponentPropsWithoutRef<'svg'>;
export type UiIcon = FC<UiIconProps>;

const DEFAULT_SIZE = 'w-4 h-4';

/** Solar's own props that matter for the Line family (not part of the plain <svg> props). */
interface LineLook {
  strokeWidth?: number | string;
  secondaryOpacity?: number;
}
type SolarIcon = FC<UiIconProps & LineLook>;

/** Default look + default size class; callers can still override any prop. */
function make(Solar: SolarIcon, name: string, look: LineLook = {}): UiIcon {
  const Icon: UiIcon = ({ className = DEFAULT_SIZE, ...rest }) => <Solar className={className} {...look} {...rest} />;
  Icon.displayName = name;
  return Icon;
}

const bold = (Solar: SolarIcon, name: string) => make(Solar, name);
const line = (Solar: SolarIcon, name: string) => make(Solar, name, { strokeWidth: 2, secondaryOpacity: 0.6 });
const glyph = (Solar: SolarIcon, name: string) => make(Solar, name, { strokeWidth: 2.2, secondaryOpacity: 1 });

/** On/off look (saved, pinned): outline when off, solid duotone when on. */
function toggle(Off: UiIcon, On: UiIcon, name: string): FC<UiIconProps & { filled?: boolean }> {
  const Icon: FC<UiIconProps & { filled?: boolean }> = ({ filled = false, ...rest }) =>
    filled ? <On {...rest} /> : <Off {...rest} />;
  Icon.displayName = name;
  return Icon;
}

/* ---------- Search, dismiss, confirm ---------- */
export const SearchIcon = line(MagnifierLine, 'SearchIcon');
export const CloseIcon = glyph(CloseLine, 'CloseIcon');
export const CheckIcon = glyph(CheckLine, 'CheckIcon');
/** Round solid check: "easy" / "done" marks. */
export const CheckCircleIcon = bold(CheckCircleBold, 'CheckCircleIcon');
export const PlusIcon = glyph(AddLine, 'PlusIcon');

/* ---------- Copy, share, save ---------- */
export const CopyIcon = line(CopyLine, 'CopyIcon');
export const LinkIcon = line(LinkRoundLine, 'LinkIcon');
export const ShareIcon = bold(ShareBold, 'ShareIcon');
export const DownloadIcon = line(DownloadLine, 'DownloadIcon');
/** Bring something in (paste a game code). */
export const ImportIcon = line(ImportLine, 'ImportIcon');
export const CodeIcon = line(CodeLine, 'CodeIcon');
export const QrCodeIcon = bold(QrCodeBold, 'QrCodeIcon');
/**
 * Upright thumbtack, drawn here (owner 27/12/2026 on Solar's slanted one: "style pin quá xấu"): cap, body, collar and
 * needle stay readable at 18px. Off: outline. On: solid, same shape, so the toggle does not jump.
 */
export const PinIcon: FC<UiIconProps & { filled?: boolean }> = ({ filled = false, className = DEFAULT_SIZE, ...rest }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className} {...rest}>
    <path d="M8.5 3.5h7l-.8 6.1 2.6 2.7c.5.5.7 1 .7 1.7v.5H6v-.5c0-.7.2-1.2.7-1.7l2.6-2.7z" fill={filled ? 'currentColor' : 'none'} />
    <path d="M12 14.5v6" />
  </svg>
);
PinIcon.displayName = 'PinIcon';
export const BookmarkIcon = toggle(line(BookmarkLine, 'BookmarkOutline'), bold(BookmarkBold, 'BookmarkSolid'), 'BookmarkIcon');
export const TrashIcon = bold(TrashBold, 'TrashIcon');

/* ---------- View controls ---------- */
export const FilterIcon = bold(FilterBold, 'FilterIcon');
export const SortIcon = line(SortVerticalLine, 'SortIcon');
export const SettingsIcon = bold(SettingsBold, 'SettingsIcon');
export const InfoIcon = bold(InfoCircleBold, 'InfoIcon');
export const EyeIcon = bold(EyeBold, 'EyeIcon');
export const RefreshIcon = line(RefreshLine, 'RefreshIcon');
export const ResetIcon = line(RestartLine, 'ResetIcon');
/** The team builder's sound switch. */
export const SoundOnIcon = line(VolumeLoudLine, 'SoundOnIcon');
export const SoundOffIcon = line(VolumeCrossLine, 'SoundOffIcon');
export const MirrorIcon = line(FlipHorizontalLine, 'MirrorIcon');
/** Opens another page or the board view. */
export const ExternalLinkIcon = line(SquareArrowRightUpLine, 'ExternalLinkIcon');
export const GuideIcon = bold(NotebookBold, 'GuideIcon');
/** "All" in a filter menu: a grid of tiles. */
export const GridIcon = bold(WidgetBold, 'GridIcon');
/** "All servers" (Global) in a region picker. */
export const GlobeIcon = bold(GlobusBold, 'GlobeIcon');
export const RankingIcon = bold(RankingBold, 'RankingIcon');

/* ---------- Direction ---------- */
const CHEVRONS = {
  down: glyph(ChevronDownLine, 'ChevronDown'),
  up: glyph(ChevronUpLine, 'ChevronUp'),
  right: glyph(ChevronRightLine, 'ChevronRight'),
  left: glyph(ChevronLeftLine, 'ChevronLeft'),
} as const;

export const ChevronIcon: FC<UiIconProps & { direction?: keyof typeof CHEVRONS }> = ({ direction = 'down', ...rest }) => {
  const Chevron = CHEVRONS[direction];
  return <Chevron {...rest} />;
};
ChevronIcon.displayName = 'ChevronIcon';

export const ArrowUpIcon = glyph(ArrowUpLine, 'ArrowUpIcon');
export const ArrowDownIcon = glyph(ArrowDownLine, 'ArrowDownIcon');
export const ArrowLeftIcon = glyph(ArrowLeftLine, 'ArrowLeftIcon');

/* ---------- Game-flavoured actions (still UI chrome, so same family) ---------- */
/** Reroll / "refresh the shop": Solar Refresh, Bold Duotone (the owner's pick). */
export const RerollIcon = bold(RefreshBold, 'RerollIcon');
/** Push levels fast: stacked up-chevrons. */
export const LevelUpIcon = glyph(DoubleChevronUpLine, 'LevelUpIcon');

/* ---------- Assistant chat, support ---------- */
export const FlagIcon = bold(FlagBold, 'FlagIcon');
/** Solid square (media-control stop): no faded half. */
export const StopIcon = make(StopBold, 'StopIcon', { secondaryOpacity: 1 });
export const NewChatIcon = bold(PenNewSquareBold, 'NewChatIcon');
export const CoffeeIcon = bold(CupHotBold, 'CoffeeIcon');
