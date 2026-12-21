/**
 * One look for every floating layer of the site: entity cards (champion / item / trait / augment), rich cards
 * and the small hint bubble (owner 21/12/2026: "làm lại toàn bộ hệ thống tooltip hover của cả web site").
 *
 * - The surface sits one step above the panels (#181B22) so a card opened over a panel still has an edge;
 *   the old #151821 was the panel colour itself and the card melted into what it covered.
 * - The edge is a 1px ring drawn with box-shadow (not a border) so it never changes the measured size,
 *   plus a soft drop shadow: the same recipe as the in-game tooltip and the big TFT sites.
 */
import type React from 'react';

export const TOOLTIP_BG = '#1D2029';
/** Wells inside a card (icon frames, the footer link) */
export const TOOLTIP_WELL = '#14161D';

export const TOOLTIP_SHADOW =
  '0 0 0 1px rgba(255,255,255,0.09), 0 16px 40px -8px rgba(0,0,0,0.7), 0 4px 12px rgba(0,0,0,0.4)';

export const TOOLTIP_SURFACE_STYLE: React.CSSProperties = {
  backgroundColor: TOOLTIP_BG,
  boxShadow: TOOLTIP_SHADOW,
};
