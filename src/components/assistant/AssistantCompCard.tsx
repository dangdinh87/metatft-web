/**
 * Compact comp card rendered under an assistant answer whenever the answer links a comp
 * (/comps/<id>): tier badge, comp name, avg placement, board with cost-coloured borders,
 * carry + BIS items, and an in-app link button. Reuses the site's ChampPortrait / ItemIcon so
 * the card looks exactly like the tier list.
 */
import { useEffect, useState, type MouseEvent } from 'react';
import { META_COMPS } from '../../data/metaComps';
import { champById, getPlaceTextColor } from '../../data/gameData';
import { isModifiedClick } from '../../lib/seo/entity-link';
import { tx } from '../../lib/i18n/tx';
import type { MetaComp } from '../../types/tft';
import { pickCarry } from '../../lib/assistant/comp-carry';
import { fetchMetaComps } from '../../utils/apiClient';
import { ChampPortrait } from '../common/ChampPortrait';
import { ItemIcon } from '../common/ItemIcon';
import { MetallicTierBadge } from '../primitives/MetallicTierBadge';
import { hasObservedSample } from '../../lib/observed-stats';
import { navigateInApp, normalizeAssistantLinks, resolveAssistantHref } from './assistant-navigate';

const COMP_LINK = /\]\(\/comps\/([a-z0-9][a-z0-9-]{0,80})\)/g;
const MAX_CARDS = 2;

/** Comp ids linked in a reply, in order, de-duplicated, capped. */
export function compIdsInText(text: string): string[] {
  const ids: string[] = [];
  for (const m of normalizeAssistantLinks(text).matchAll(COMP_LINK)) if (!ids.includes(m[1])) ids.push(m[1]);
  return ids.slice(0, MAX_CARDS);
}

/**
 * When a comp card is shown, a line that is nothing but a link to that comp ("[Xem đội hình →](/comps/x)")
 * repeats the card's own button — drop it from the text.
 */
export function stripStandaloneCompLinks(text: string, ids: string[]): string {
  if (!ids.length) return text;
  return normalizeAssistantLinks(text)
    .split('\n')
    .filter((line) => {
      const m = line.trim().match(/^\[[^\]]*\]\(\/comps\/([a-z0-9-]+)\)$/);
      return !(m && ids.includes(m[1]));
    })
    .join('\n')
    .trim();
}

/** Live comps for the reader's language (same cache as the tier list), bundled comps until then. */
export function useAssistantComps(lang: 'vi' | 'en'): MetaComp[] {
  const [comps, setComps] = useState<MetaComp[]>(META_COMPS);
  useEffect(() => {
    let alive = true;
    fetchMetaComps({ lang })
      .then(({ comps: live }) => alive && live.length && setComps(live))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [lang]);
  return comps;
}

export function AssistantCompCard({
  comp,
  lang,
  onNavigate,
}: {
  comp: MetaComp;
  lang: 'vi' | 'en';
  onNavigate?: () => void;
}) {
  const name = lang === 'en' ? comp.nameEn || comp.name : comp.name;
  const href = resolveAssistantHref(`/comps/${comp.id}`) ?? `/comps/${comp.id}`;
  const carry = pickCarry(comp);
  const carryChamp = carry ? champById.get(carry.champId) : undefined;
  const carryName = carryChamp ? (lang === 'en' ? carryChamp.nameEn || carryChamp.name : carryChamp.name) : '';
  const units = [...comp.units].sort(
    (a, b) => (champById.get(a.champId)?.cost ?? 0) - (champById.get(b.champId)?.cost ?? 0)
  );

  const open = (e: MouseEvent<HTMLAnchorElement>) => {
    if (isModifiedClick(e)) return;
    e.preventDefault();
    navigateInApp(href);
    onNavigate?.();
  };

  // The whole card is the link (no separate button): header with → , board, carry + BIS items
  return (
    <a
      href={href}
      onClick={open}
      aria-label={tx('Open comp {name}', 'Mở đội hình {name}', { name })}
      className="group/card block rounded-[10px] border border-[#263040] bg-[#141A23] px-3 py-2.5 hover:border-[#3A4659] hover:bg-[#18202B] transition-colors"
    >
      <div className="flex items-center gap-2 min-w-0">
        {/* Same solid tier tile as the tier list */}
        <MetallicTierBadge tier={comp.tier} size="md" className="shrink-0" />
        <span className="min-w-0 flex-1 truncate text-[13px] font-semibold text-[#F5C451]" title={name}>
          {name}
        </span>
        {hasObservedSample(comp) && (
          <span className={`shrink-0 text-xs font-mono-num ${getPlaceTextColor(comp.avgPlace)}`}>
            {tx('Avg {n}', 'TB {n}', { n: comp.avgPlace.toFixed(2) })}
          </span>
        )}
        <span aria-hidden className="shrink-0 text-[#6B7685] group-hover/card:text-[#F3F4F6] transition-colors">→</span>
      </div>

      <div className="mt-2 flex flex-wrap gap-1">
        {units.map((u, i) => (
          <ChampPortrait key={`${u.champId}-${i}`} champId={u.champId} size="xs" link={false} />
        ))}
      </div>

      {carry && carry.items.length > 0 && (
        <div className="mt-2 flex items-center gap-1.5 min-w-0 text-xs">
          <span className="shrink-0 text-[#6B7685]">BIS</span>
          <span className="min-w-0 truncate text-[#D1D5DB]">{carryName}</span>
          <span className="flex shrink-0 gap-1">
            {carry.items.slice(0, 3).map((id, i) => (
              <ItemIcon key={`${id}-${i}`} itemId={id} size="xs" showTooltip={false} />
            ))}
          </span>
        </div>
      )}
    </a>
  );
}
