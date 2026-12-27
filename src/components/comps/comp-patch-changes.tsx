/**
 * "Bản 19.2 đổi gì": what the current patch (and its mid-patches) changed on this comp's own units, active traits,
 * items and Hero Augment, old → new number, in the open comp and on the comp page. No "stronger" / "weaker": Riot's
 * intent matched the units' placement in half of the cases (patch-entity-changes.ts), so the numbers stand alone.
 */
import React, { useMemo, useState } from 'react';
import { augmentById, champById, itemById } from '../../data/gameData';
import { LIVE_SET_NUMBER } from '../../data/set-registry';
import { compPatchChanges, withoutSharedUnit, type CompPatchGroup } from '../../lib/articles/comp-patch-changes';
import { formatMonthDay } from '../../lib/articles/midpatch-addendum-merge';
import type { PatchChangeRow } from '../../lib/articles/patch-entity-changes';
import { usePatchChanges } from '../../lib/articles/use-patch-changes';
import { useLanguage } from '../../lib/i18n/LanguageContext';
import { tx } from '../../lib/i18n/tx';
import { useActiveSetNumber } from '../../lib/sets/use-active-set';
import { track } from '../../lib/track';
import type { MetaComp } from '../../types/tft';
import { onInAppClick, useArticleHref } from '../articles/article-ui';
import { usePatchUpdate } from '../articles/use-latest-patch-update';
import { ChampPortrait } from '../common/ChampPortrait';
import { ItemIcon } from '../common/ItemIcon';
import { TraitBadge } from '../common/TraitBadge';
import { DrawerSectionTitle } from './comp-list-ui';

/** Shown before "Xem thêm": half the comps have four or fewer */
const FIRST = 4;
const TEXT_BUTTON = 'text-[13px] font-medium text-[#C9CDD4] underline underline-offset-2 decoration-[#4B5563] hover:text-white cursor-pointer focus-ring-brand';

const GroupIcon: React.FC<{ group: CompPatchGroup }> = ({ group }) => {
  if (group.kind === 'unit') return <ChampPortrait champId={group.id} size="xs" />;
  if (group.kind === 'item') return <ItemIcon itemId={group.id} size="md" />;
  if (group.kind === 'trait') return group.trait ? <TraitBadge activeTrait={group.trait} crest /> : null;
  const augment = augmentById.get(group.id);
  return augment ? <img src={augment.icon} alt="" className="h-9 w-9 rounded-[6px] bg-[#181B22] object-cover" /> : null;
};

const ChangeLine: React.FC<{ row: PatchChangeRow }> = ({ row }) => {
  const { locale } = useLanguage();
  const [month, day] = (row.day ?? '').split('-').map(Number);
  const label = [row.star ? tx('{n}-star', '{n} sao', { n: row.star }) : '', row.label ?? ''].filter(Boolean).join(' · ');
  return (
    <p className="text-[#A7ADB8]">
      {label && `${label}: `}
      {row.to ? (
        <>
          {withoutSharedUnit(row.from ?? '', row.to)} → <span className="font-semibold text-[#F3F4F6]">{row.to}</span>
        </>
      ) : (
        row.note
      )}
      {day > 0 && <span className="whitespace-nowrap text-[12px] text-[#8B919C]"> ({formatMonthDay({ month, day }, locale)})</span>}
    </p>
  );
};

export const CompPatchChanges: React.FC<{ comp: Pick<MetaComp, 'units'>; className?: string }> = ({ comp, className = '' }) => {
  const { locName } = useLanguage();
  const data = usePatchChanges();
  const setNumber = useActiveSetNumber();
  const articleHref = useArticleHref();
  const { update } = usePatchUpdate();
  const [all, setAll] = useState(false);
  const groups = useMemo(() => compPatchChanges(comp.units, data?.rows ?? []), [comp.units, data]);
  // The rows are about the live set; a comp of an older set has nothing to compare
  if (!data || setNumber !== LIVE_SET_NUMBER) return null;

  const nameOf = (g: CompPatchGroup) => {
    const entity = g.trait?.trait ?? champById.get(g.id) ?? itemById.get(g.id) ?? augmentById.get(g.id);
    return entity ? locName(entity) : '';
  };
  const shown = all ? groups : groups.slice(0, FIRST);
  const notes = update?.patch === data.patch ? (update.parent ?? update.slug) : null;
  return (
    <section className={`space-y-2.5 ${className}`}>
      <DrawerSectionTitle>{tx('What patch {p} changed', 'Bản {p} đổi gì', { p: data.patch })}</DrawerSectionTitle>
      {groups.length === 0 ? (
        <p className="text-[13px] leading-snug text-[#C9CDD4]">
          {tx("Nothing on this comp's units, traits or items.", 'Không đổi gì ở tướng, tộc/hệ và trang bị của đội này.')}
        </p>
      ) : (
        <ul className="space-y-2.5">
          {shown.map((g) => (
            <li key={`${g.kind}-${g.id}`} className="flex gap-2.5">
              <span className="flex w-9 shrink-0 justify-center pt-0.5">
                <GroupIcon group={g} />
              </span>
              <div className="min-w-0 flex-1 text-[13px] leading-snug">
                <p className="font-semibold text-[#F3F4F6]">{nameOf(g)}</p>
                {g.rows.map((row, i) => (
                  <ChangeLine key={i} row={row} />
                ))}
              </div>
            </li>
          ))}
        </ul>
      )}
      {(groups.length > FIRST || notes) && (
        <p className="flex flex-wrap gap-x-4 gap-y-1">
          {groups.length > FIRST && (
            <button type="button" onClick={() => setAll(!all)} aria-expanded={all} className={TEXT_BUTTON}>
              {all ? tx('Show less', 'Thu gọn') : tx('Show {n} more', 'Xem thêm {n}', { n: groups.length - FIRST })}
            </button>
          )}
          {notes && (
            <a
              href={articleHref(notes)}
              onClick={(e) => {
                track('comp_patch_notes');
                onInAppClick(e);
              }}
              className={TEXT_BUTTON}
            >
              {tx('All patch {p} changes', 'Mọi thay đổi bản {p}', { p: data.patch })}
            </a>
          )}
        </p>
      )}
    </section>
  );
};
