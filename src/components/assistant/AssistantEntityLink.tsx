/**
 * Inline link for a site entity inside an assistant answer, styled like the rest of the site
 * instead of a generic underlined web link:
 *   champion → tiny square portrait with a cost-coloured ring + name in the cost colour
 *   item / augment / trait → its icon + name
 *   comp → name in the tier list's comp-name gold
 *   other pages (Stats, Database…) → plain text with a dotted underline
 * Clicking navigates in-app (no reload) through the same path as every other link.
 */
import type { MouseEvent } from 'react';
import { augmentById, champById, costRingStyle, getCostColor, itemById, traitById } from '../../data/gameData';
import { isModifiedClick } from '../../lib/seo/entity-link';
import { parseSitePath } from '../../lib/seo/site-routes';
import { ChampionImage } from '../common/ChampionImage';
import { navigateInApp } from './assistant-navigate';

function entityVisual(href: string): { icon?: string; championId?: string; color?: string; ring?: string; roundIcon?: boolean; kind: string } {
  const detail = parseSitePath(href.split('?')[0])?.detail;
  if (!detail) return { kind: 'page' };
  switch (detail.kind) {
    case 'unit': {
      const c = champById.get(detail.id);
      const cost = c ? getCostColor(c.cost) : undefined;
      return { kind: 'unit', championId: c?.apiName, color: cost?.text, ring: c ? String(c.cost) : undefined };
    }
    case 'item':
      return { kind: 'item', icon: itemById.get(detail.id)?.icon };
    case 'augment':
      return { kind: 'augment', icon: augmentById.get(detail.id)?.icon };
    case 'trait':
      return { kind: 'trait', icon: traitById.get(detail.id)?.icon, roundIcon: true };
    case 'comp':
      return { kind: 'comp', color: '#F5C451' };
    default:
      return { kind: 'page' };
  }
}

export function AssistantEntityLink({
  href,
  label,
  onNavigate,
}: {
  href: string;
  label: string;
  onNavigate?: () => void;
}) {
  const v = entityVisual(href);
  const onClick = (e: MouseEvent<HTMLAnchorElement>) => {
    if (isModifiedClick(e)) return;
    e.preventDefault();
    navigateInApp(href);
    onNavigate?.();
  };

  if (v.kind === 'page') {
    return (
      <a href={href} onClick={onClick} className="text-[#E5E7EB] underline decoration-dotted decoration-white/40 underline-offset-[3px] hover:decoration-solid hover:decoration-white/70">
        {label}
      </a>
    );
  }

  return (
    <a
      href={href}
      onClick={onClick}
      className="group/ent inline font-medium hover:underline underline-offset-[3px] decoration-current/50"
      style={{ color: v.color ?? '#E5E7EB' }}
    >
      {v.championId ? (
        <ChampionImage
          championId={v.championId}
          width={16}
          height={16}
          className="mr-1 inline-block size-4 align-[-3px] rounded-[3px] object-cover"
          style={v.ring ? costRingStyle(Number(v.ring), 1, '#181B22') : undefined}
        />
      ) : v.icon && (
        <img
          src={v.icon}
          alt=""
          width={16}
          height={16}
          loading="lazy"
          className={`mr-1 inline-block size-4 align-[-3px] object-cover ${
            v.roundIcon ? 'rounded-full bg-[#263040] p-px' : 'rounded-[3px]'
          }`}
          onError={(e) => {
            e.currentTarget.style.display = 'none';
          }}
        />
      )}
      {label}
    </a>
  );
}
