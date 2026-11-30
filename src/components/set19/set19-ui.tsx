/** Small pieces shared by the Set 19 landing sections and the home teaser. */
import type { MouseEvent } from 'react';
import { isPbeActive } from '../../data/set-registry';
import { isModifiedClick } from '../../lib/seo/entity-link';
import { navigateInApp } from '../assistant/assistant-navigate';

/** Trait icon from the dataset (/tft/set19/traits/k-da.svg), drawn plain like the rest of the site. */
export function TraitCrest({ icon, size = 38, label }: { icon: string | null; size?: number; label?: string }) {
  if (!icon) return <span aria-hidden="true" style={{ width: size, height: size }} className="inline-block shrink-0" />;
  return (
    <img
      src={icon}
      alt={label ?? ''}
      aria-hidden={label ? undefined : true}
      width={size}
      height={size}
      loading="lazy"
      decoding="async"
      draggable={false}
      className="shrink-0 object-contain opacity-90"
      style={{ width: size, height: size }}
    />
  );
}

/**
 * Keeps plain clicks inside the SPA. While a PBE set is the shown dataset (none right now), links
 * do a full navigation instead, so the saved set choice decides (same rule as the footer links).
 */
export function followSet19Link(e: MouseEvent<HTMLAnchorElement>): void {
  if (e.defaultPrevented || isModifiedClick(e)) return;
  if (isPbeActive()) return;
  e.preventDefault();
  navigateInApp(e.currentTarget.getAttribute('href') || '/');
}
