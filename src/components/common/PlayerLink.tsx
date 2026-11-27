/**
 * Crawlable link to a player profile: `<a href="/players/vn2/Name-TAG">`. A plain click opens the
 * profile in-app (OPEN_PLAYER_EVENT → App), modifier clicks open a new tab. Players without a valid
 * Riot ID ("Name#TAG") render as plain text.
 */
import React from 'react';
import { openPlayerProfile } from '../details/detailTypes';
import { isModifiedClick } from '../../lib/seo/entity-link';
import { langFromPathname } from '../../lib/seo/site-config';
import { buildSitePath, playerSlug } from '../../lib/seo/site-routes';

export interface PlayerLinkProps
  extends Omit<React.AnchorHTMLAttributes<HTMLAnchorElement>, 'href' | 'onClick'> {
  region: string;
  riotId: string;
  /** In-page handler for a plain click (e.g. the lookup page loads the profile itself). */
  onOpen?: () => void;
  children: React.ReactNode;
}

export function playerHref(region: string, riotId: string): string | null {
  if (!playerSlug(riotId)) return null;
  const lang = typeof window !== 'undefined' ? langFromPathname(window.location.pathname) : 'vi';
  return buildSitePath({ lang, tab: 'players', detail: null, player: { region, riotId } }).pathname;
}

export const PlayerLink: React.FC<PlayerLinkProps> = ({
  region,
  riotId,
  onOpen,
  children,
  className,
  ...rest
}) => {
  const href = playerHref(region, riotId);
  if (!href) return <span className={className}>{children}</span>;
  return (
    <a
      {...rest}
      className={className}
      href={href}
      onClick={(e) => {
        e.stopPropagation();
        if (isModifiedClick(e)) return;
        e.preventDefault();
        if (onOpen) onOpen();
        else openPlayerProfile(region, riotId);
      }}
    >
      {children}
    </a>
  );
};
