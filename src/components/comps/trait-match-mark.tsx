import React from 'react';
import { AnimatePresence, motion } from 'framer-motion';

/**
 * Marks a trait crest in a comp row as matching a picked "Tộc/Hệ" filter trait, with the game's
 * trait-activation feel: the hex flashes white and pops, a glint sweeps across it, a gold hex ring
 * bursts out and fades (within FittedTraitRow's 8px bleed), and a
 * gold tick springs onto the crest's corner (it stays while the trait is picked). Crests of one row
 * light up one after another (`order`). The count next to the crest turns gold.
 *
 * Wraps one crest (TraitBadge `crest`, the rows' 34×39 hex), and the effects are laid over the whole
 * wrapper, so they sit centred on the crest whatever its size (a fixed 22×25 box, the old mini badge's
 * crest, flashed only the left two thirds of the hex and drew the ring off to the left, 22/12/2026).
 * Nothing here changes layout (absolute overlays + transforms only), so the row's crest fitting
 * (FittedTraitRow) is unaffected. Reduced motion: MotionConfig skips the movement.
 */

const HEX_CLIP = 'polygon(50% 0, 100% 25%, 100% 75%, 50% 100%, 0 75%, 0 25%)';
const GOLD = '#E9C86F';
const STAGGER_S = 0.09;

export const TraitMatchMark: React.FC<{
  matched: boolean;
  order?: number;
  /** false: no tick, the crest carries a mark of its own on that corner (Emblem Lab: the emblem adding to the trait;
   *  a tick and an emblem icon on one crest hid most of its art) */
  tick?: boolean;
  children: React.ReactNode;
}> = ({ matched, order = 0, tick = true, children }) => {
  const delay = order * STAGGER_S;
  return (
    <span
      className="relative inline-flex shrink-0"
      // Count text goes gold while matched (the badge's own number inherits this colour)
      style={matched ? { color: GOLD } : undefined}
    >
      {/* Pop: the whole badge springs up once when it becomes a match */}
      <motion.span
        key={matched ? 'on' : 'off'}
        className={`inline-flex ${matched ? '[&_*]:!text-[#E9C86F]' : ''}`}
        initial={matched ? { scale: 1 } : false}
        animate={matched ? { scale: [1, 1.28, 0.96, 1] } : { scale: 1 }}
        transition={{ duration: 0.5, delay, times: [0, 0.35, 0.7, 1], ease: 'easeOut' }}
      >
        {children}
      </motion.span>

      <AnimatePresence>
        {matched && (
          <motion.span
            key="fx"
            aria-hidden="true"
            className="pointer-events-none absolute inset-0"
            exit={{ opacity: 0, transition: { duration: 0.15 } }}
          >
            {/* Activation flash over the hex */}
            <motion.span
              className="absolute inset-0 bg-white"
              style={{ clipPath: HEX_CLIP }}
              initial={{ opacity: 0.95 }}
              animate={{ opacity: 0 }}
              transition={{ duration: 0.45, delay, ease: 'easeOut' }}
            />
            {/* Glint: one bright diagonal band sweeps across the hex right after the flash */}
            <span className="absolute inset-0 overflow-hidden" style={{ clipPath: HEX_CLIP }}>
              <motion.span
                className="absolute inset-y-0 w-[60%] -skew-x-[20deg] bg-gradient-to-r from-transparent via-white/80 to-transparent"
                initial={{ x: '-120%' }}
                animate={{ x: '220%' }}
                transition={{ duration: 0.55, delay: delay + 0.12, ease: [0.4, 0, 0.2, 1] }}
              />
            </span>
            {/* Gold hex ring bursting out and fading */}
            <motion.svg
              viewBox="0 0 22 25"
              className="absolute inset-0 h-full w-full overflow-visible"
              initial={{ scale: 0.9, opacity: 1 }}
              animate={{ scale: 1.6, opacity: 0 }}
              transition={{ duration: 0.7, delay: delay + 0.05, ease: [0.16, 1, 0.3, 1] }}
            >
              <polygon
                points="11,0.8 21.2,6.6 21.2,18.4 11,24.2 0.8,18.4 0.8,6.6"
                fill="none"
                stroke={GOLD}
                strokeWidth="1.6"
                strokeLinejoin="round"
                vectorEffect="non-scaling-stroke"
              />
            </motion.svg>
            {/* Tick on the corner: stays while the trait is picked */}
            {tick && (
            <motion.span
              className="absolute -right-[5px] -top-[4px] w-[13px] h-[13px] rounded-full flex items-center justify-center"
              style={{ backgroundColor: GOLD }}
              initial={{ scale: 0, rotate: -45 }}
              animate={{ scale: 1, rotate: 0 }}
              exit={{ scale: 0, opacity: 0, transition: { duration: 0.12 } }}
              transition={{ type: 'spring', stiffness: 560, damping: 18, delay: delay + 0.12 }}
            >
              <svg viewBox="0 0 16 16" className="w-[9px] h-[9px]" fill="none" stroke="#191409" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
                <path d="m3.5 8.5 3 3 6-7" />
              </svg>
            </motion.span>
            )}
          </motion.span>
        )}
      </AnimatePresence>
    </span>
  );
};

export default TraitMatchMark;
