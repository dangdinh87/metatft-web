/**
 * "Ấn hay ghép" in a comp's Trang bị tab (drawer and comp page): the emblems players add to this comp on enough of
 * its boards, with the share of boards and who holds each. It answers "I play this comp and got emblem Y: does it
 * fit, on whom?" where most visitors already are, and reads Emblem Lab's own helper (holderBlockForComp) over Emblem
 * Lab's own comps (EmblemPoolContext, emblem-pool.ts), so it names an emblem only on a comp Emblem Lab lists for it,
 * with the same holder. No pool from the page = no block. One hairline list like the tab's other lists.
 *
 * Loaded lazily by comp-items-panel.tsx (comp-emblem-use-loader.ts, preloaded when the drawer opens): the emblem
 * rules stay out of the home page's first bundle.
 */
import React, { useContext, useMemo } from 'react';
import { itemById } from '../../data/gameData';
import { holderBlockForComp } from '../../lib/emblem-lab/emblem-finder';
import { getEmblemRules } from '../../lib/emblem-lab/emblem-rules';
import { useLanguage } from '../../lib/i18n/LanguageContext';
import { tx } from '../../lib/i18n/tx';
import { useActiveSetNumber } from '../../lib/sets/use-active-set';
import type { MetaComp } from '../../types/tft';
import { ChampPortrait } from '../common/ChampPortrait';
import { EmblemHolderName } from '../emblem-lab/emblem-holder';
import { ITEM_LIST_FRAME, ItemLink } from './comp-item-link';
import { DrawerSectionTitle } from './comp-list-ui';
import { EmblemPoolContext } from './emblem-pool';

export interface CompEmblemUseProps {
  comp: MetaComp;
  /** The tab's sample note ("các trận gần nhất" / "gộp mọi server" when the details are pooled from every server) */
  note: string;
}

const CompEmblemUse: React.FC<CompEmblemUseProps> = ({ comp, note }) => {
  const { locName } = useLanguage();
  // getEmblemRules caches per loaded dataset, so asking on every render is a lookup
  const rules = getEmblemRules(useActiveSetNumber());
  // The comps Emblem Lab ranks for this comp's server and rank: without them a line could name an emblem Emblem Lab
  // and the tier list never send here, so the block stays out
  const pool = useContext(EmblemPoolContext);
  const lines = useMemo(() => (rules && pool ? holderBlockForComp(comp, rules, pool) : []), [comp, rules, pool]);
  if (lines.length === 0) return null;

  return (
    <section className="space-y-2.5">
      <DrawerSectionTitle note={note}>{tx('Emblems players add', 'Ấn hay ghép')}</DrawerSectionTitle>
      <div className={`${ITEM_LIST_FRAME} sm:grid-cols-2 lg:grid-cols-3`}>
        {lines.map((line) => (
          <div key={line.emblemId} className="flex items-center gap-2.5 border-b border-white/[0.04] px-3 py-1.5">
            <ItemLink itemId={line.emblemId} size="sm" />
            {/* In the 2-3 column grid the holder's portrait follows the text (at the cell's far end it sat ~300px from the
                name, 1440px); on phones (one column) it keeps the row's end, one aligned column of faces */}
            <div className="min-w-0 max-sm:flex-1">
              <div className="truncate text-[13px] text-[#E5E7EB]">{locName(itemById.get(line.emblemId))}</div>
              <div className="text-[12px] leading-snug text-[#8B919C]">
                {tx('{pct}% of boards', '{pct}% số trận', { pct: Math.round(line.share * 100) })}
                {line.holderId && (
                  <>
                    {' · '}
                    <EmblemHolderName
                      holderId={line.holderId}
                      lateGame={line.lateGame}
                      earlyHolderId={line.earlyHolderId}
                      nameClassName="text-[#D1D5DB]"
                    />
                  </>
                )}
              </div>
            </div>
            {line.holderId && <ChampPortrait champId={line.holderId} size="xs" className="shrink-0" />}
          </div>
        ))}
      </div>
    </section>
  );
};

export default CompEmblemUse;
