/**
 * Crawlable link to an entity detail page (champion, item, trait, augment, comp).
 *
 * Renders a real `<a href="/ko/champions/ahri">` so search engines see internal links in the
 * rendered DOM, while a plain left click keeps the instant in-app navigation (openEntityDetail →
 * App history push). Ctrl/Cmd/Shift/middle click fall through to the browser (new tab / window).
 *
 * Clicks never bubble to a surrounding clickable row/card, matching the old
 * `e.stopPropagation(); openEntityDetail(...)` handlers this replaces.
 */
import React from 'react';
import { openEntityDetail, type DetailEntityKind } from '../details/detailTypes';
import { entityHref, isModifiedClick } from '../../lib/seo/entity-link';

export interface EntityLinkProps
  extends Omit<React.AnchorHTMLAttributes<HTMLAnchorElement>, 'href' | 'onClick'> {
  kind: DetailEntityKind;
  id: string;
  /** Runs before navigation on a plain click (e.g. close a popover). */
  onBeforeNavigate?: () => void;
  children: React.ReactNode;
}

export const EntityLink = React.forwardRef<HTMLAnchorElement, EntityLinkProps>(
  ({ kind, id, onBeforeNavigate, children, ...anchorProps }, ref) => (
    <a
      ref={ref}
      {...anchorProps}
      href={entityHref(kind, id)}
      onClick={(e) => {
        e.stopPropagation();
        if (isModifiedClick(e)) return;
        e.preventDefault();
        onBeforeNavigate?.();
        openEntityDetail(kind, id);
      }}
    >
      {children}
    </a>
  )
);
EntityLink.displayName = 'EntityLink';
