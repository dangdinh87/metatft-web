/**
 * Compact comp card rendered under an assistant answer whenever the answer links a comp
 * (/comps/<id>): tier badge, comp name, avg placement, board with cost-coloured borders,
 * carry + best items ("Đồ chuẩn"), and a "Copy game code" action. Reuses the site's ChampPortrait /
 * ItemIcon so the card looks exactly like the tier list.
 */
import { useEffect, useState, type MouseEvent } from 'react';
import { META_COMPS } from '../../data/metaComps';
import { champById, getPlaceTextColor } from '../../data/gameData';
import { isModifiedClick } from '../../lib/seo/entity-link';
import { tx } from '../../lib/i18n/tx';
import type { MetaComp, StatsRegion } from '../../types/tft';
import { pickCarry } from '../../lib/assistant/comp-carry';
import { fetchMetaComps } from '../../utils/apiClient';
import { CopyTeamCodeButton } from '../common/copy-team-code-button';
import { ChampPortrait } from '../common/ChampPortrait';
import { ItemIcon } from '../common/ItemIcon';
import { MetallicTierBadge } from '../primitives/MetallicTierBadge';
import { hasObservedSample } from '../../lib/observed-stats';
import { normalizeAssistantLinks } from '../../lib/assistant/answer-links';
import { navigateInApp, resolveAssistantHref } from './assistant-navigate';
import { COMP_ID_SOURCE } from '../../lib/comp-id-pattern';

const COMP_LINK = new RegExp(`\\]\\(/comps/(${COMP_ID_SOURCE})\\)`, 'g');
const COMP_LINK_LINE = new RegExp(`^\\[[^\\]]*\\]\\(/comps/(${COMP_ID_SOURCE})\\)$`);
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
      const m = line.trim().match(COMP_LINK_LINE);
      return !(m && ids.includes(m[1]));
    })
    .join('\n')
    .trim();
}

/**
 * Live comps of the server the reader is viewing (same cache as the tier list), bundled comps until then. The server
 * matters: Choncc answers from that server's list, and on 27/12/2026 5 of VN2's 41 comps were not on GLOBAL's. With
 * GLOBAL's list here they had no card, and "R&B Rell" was sent to an id VN2 has no page for.
 */
export function useAssistantComps(lang: 'vi' | 'en', region: StatsRegion): { comps: MetaComp[]; live: boolean } {
  const [loaded, setLoaded] = useState<{ key: string; comps: MetaComp[] } | null>(null);
  const key = `${lang}:${region}`;
  useEffect(() => {
    let alive = true;
    fetchMetaComps({ lang, region })
      .then(({ comps, failure }) => alive && comps.length && !failure && setLoaded({ key, comps }))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [key, lang, region]);
  return loaded?.key === key ? { comps: loaded.comps, live: true } : { comps: META_COMPS, live: false };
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

  // The card body is the link: header with → , board, carry + best items. The copy action sits
  // outside the <a> (a button inside a link is invalid), pinned to the bottom-left corner.
  return (
    <div data-copy-scope className="group/card relative rounded-[10px] bg-[#1F222B] hover:bg-[#262A34] transition-colors">
      <a
        href={href}
        onClick={open}
        aria-label={tx('Open comp {name}', 'Mở đội hình {name}', { name })}
        className="block rounded-[10px] px-3 pt-2.5 pb-10"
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
            <span className="shrink-0 text-[#848B98]">{tx('Best items', 'Đồ chuẩn')}</span>
            <span className="min-w-0 truncate text-[#D1D5DB]">{carryName}</span>
            <span className="flex shrink-0 gap-1">
              {carry.items.slice(0, 3).map((id, i) => (
                <ItemIcon key={`${id}-${i}`} itemId={id} size="xs" showTooltip={false} />
              ))}
            </span>
          </div>
        )}
      </a>
      <span className="absolute bottom-2 left-1.5">
        <CopyTeamCodeButton
          units={comp.units}
          place="choncc"
          compId={comp.id}
          className="h-7 rounded-[6px] px-1.5 text-xs text-[#9CA3AF] hover:bg-[#2E3340] hover:text-[#F3F4F6]"
          iconClassName="size-3.5"
        />
      </span>
    </div>
  );
}
