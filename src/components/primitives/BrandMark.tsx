/// <reference types="vite/client" />
import React from 'react';
// Inlined as a data URI so the mark shows instantly, even while the network is slow (loading states)
import brandMarkSrc from '../../assets/brand-mark.svg?inline';

/**
 * MetaTFT brand mark (the gold hex "M" crest, same art as /favicon.svg) for empty, error and loading states.
 *
 * - `muted`: desaturated + faint, so the one-line message under it stays the thing you read.
 * - `loading`: gentle "breathing" opacity; respects prefers-reduced-motion.
 * Decorative only (aria-hidden): the surrounding text carries the meaning.
 */
export interface BrandMarkProps {
  variant?: 'muted' | 'loading';
  size?: number;
  className?: string;
}

export const BrandMark: React.FC<BrandMarkProps> = ({ variant = 'muted', size = 32, className = '' }) => (
  <img
    src={brandMarkSrc}
    alt=""
    aria-hidden="true"
    width={size}
    height={size}
    draggable={false}
    className={`select-none shrink-0 ${
      variant === 'loading'
        ? 'opacity-80 animate-[brand-breathe_1.6s_ease-in-out_infinite] motion-reduce:animate-none'
        : 'opacity-40 grayscale'
    } ${className}`}
  />
);

export default BrandMark;
