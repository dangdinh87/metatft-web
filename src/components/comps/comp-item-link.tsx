/**
 * Shared by the comp's Trang bị tab (comp-items-panel.tsx) and its lazily loaded "Ấn hay ghép" block
 * (comp-emblem-use.tsx): the item icon that opens the item page, and the one hairline list frame (DESIGN.md: item
 * icons link to the item page; one container per list, never one card per list item).
 */
import React from 'react';
import { itemById } from '../../data/gameData';
import { EntityLink } from '../common/EntityLink';
import { ItemIcon, type ItemIconProps } from '../common/ItemIcon';
import { ItemTooltipTrigger } from '../common/TftTooltip';

/** A list's frame: rows inside split by `border-b border-white/[0.04]`. Full width (owner 17/12/2026: "phù hợp với
 *  màn hình"): it used to stop at 480px and leave the drawer half empty */
export const ITEM_LIST_FRAME = 'overflow-hidden rounded-[10px] border border-white/[0.06] bg-[#181B22] grid';

/** Item icon that opens the item page, with its tooltip */
export const ItemLink: React.FC<{ itemId: string; size?: ItemIconProps['size']; className?: string }> = ({
  itemId,
  size = 'md',
  className = '',
}) =>
  itemById.has(itemId) ? (
    <ItemTooltipTrigger itemId={itemId}>
      <EntityLink kind="item" id={itemId} className="inline-flex shrink-0">
        <ItemIcon itemId={itemId} size={size} showTooltip={false} className={`cursor-pointer ${className}`} />
      </EntityLink>
    </ItemTooltipTrigger>
  ) : null;
