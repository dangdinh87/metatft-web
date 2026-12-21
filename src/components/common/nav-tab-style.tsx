/**
 * The header's tab look, shared with in-page tab rows (database page) so both read and move the same (owner
 * 21/12/2026: "tab cần mượt, dùng tab chung với header"): display font 15px, slate text that brightens when active,
 * and a gold bar under the active tab that springs to the next one (framer-motion layoutId — one id per tab row).
 */
import React from 'react';
import { motion } from 'framer-motion';

export const navTabClass = (active: boolean) =>
  `relative h-full px-2 inline-flex items-center gap-1 shrink-0 font-tft-display text-[15px] font-medium whitespace-nowrap transition-colors duration-150 cursor-pointer ${
    active ? 'text-[#F8FAFC]' : 'text-[#94A3B8] hover:text-[#E4E7EC]'
  }`;

export const NavTabIndicator: React.FC<{ layoutId: string }> = ({ layoutId }) => (
  <motion.span
    layoutId={layoutId}
    transition={{ type: 'spring', stiffness: 480, damping: 36 }}
    className="absolute inset-x-1 bottom-0 h-[2px] bg-[#D4A853] pointer-events-none"
  />
);
