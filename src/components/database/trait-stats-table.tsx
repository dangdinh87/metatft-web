import React from 'react';
import type { Champion, EntityStatRow, TftItem, Trait } from '../../types/tft';
import { useLanguage } from '../../lib/i18n/LanguageContext';
import { tx } from '../../lib/i18n/tx';
import { EntityLink } from '../common/EntityLink';
import { ChampPortrait } from '../common/ChampPortrait';
import { ItemIcon } from '../common/ItemIcon';
import { TraitHexCrest } from '../primitives/TraitHexCrest';
import { TraitTierChip } from '../primitives/TraitTierChip';
import { MetallicTierBadge } from '../primitives/MetallicTierBadge';
import { TraitTooltipTrigger } from '../common/TftTooltip';
import { PLACE_BG } from '../players/player-profile/place-chip';
import { TftSelect } from '../primitives/TftSelect';

/**
 * /traits list view (owner-picked preview A, 2026-12-03): one row per trait with tier letter, crest,
 * breakpoints, roster and live rates; a row opens in place to show the mechanic, each breakpoint's
 * effect, the emblem recipe and the placement spread. Flat: fills and space only, no borders.
 * Match counts are never shown (sample size stays private).
 */

export type TraitRoleKind = 'origin' | 'class' | 'unique';
export type TraitSortKey = 'default' | 'name' | 'avg' | 'top4' | 'win' | 'pick';

export interface TraitStatsTableProps {
  traits: Trait[];
  /** Grouped under Origin / Class / Unique headings (default order, no filter) or one flat list. */
  grouped: boolean;
  kindOf: (trait: Trait) => TraitRoleKind;
  champsOf: (trait: Trait) => Champion[];
  emblemOf: (trait: Trait) => TftItem | undefined;
  /** Live rows by trait apiName; empty when the set has no observed games (columns then hide). */
  stats: Map<string, EntityStatRow>;
  sort: TraitSortKey;
  onSort: (key: TraitSortKey) => void;
  openId: string | null;
  onToggle: (apiName: string) => void;
}

const GROUP_ORDER: TraitRoleKind[] = ['origin', 'class', 'unique'];

/** "(3) text" lines are breakpoint effects; everything before the first one is the intro. */
export function splitTraitDesc(desc: string): { intro: string; byCount: Map<number, string> } {
  const intro: string[] = [];
  const byCount = new Map<number, string>();
  for (const raw of desc.split('\n')) {
    const line = raw.trim();
    if (!line) continue;
    const m = line.match(/^\((\d+)\)\s*(.*)$/);
    if (m) byCount.set(Number(m[1]), m[2]);
    else if (byCount.size === 0) intro.push(line);
  }
  return { intro: intro.join(' '), byCount };
}

const fmtAvg = (n?: number) => (n == null ? '–' : n.toFixed(2));
const fmtPct = (n?: number) => (n == null ? '–' : `${Math.round(n)}%`);

// Desktop columns; mobile collapses to tier · name · avg with the roster on a second line.
const GRID =
  'grid items-center gap-x-3 gap-y-2 grid-cols-[24px_minmax(0,1fr)_auto] ' +
  'lg:grid-cols-[26px_minmax(150px,1fr)_176px_minmax(0,2.3fr)_56px_52px_52px_72px]';
const GRID_NO_STATS =
  'grid items-center gap-x-3 gap-y-2 grid-cols-[minmax(0,1fr)] ' +
  'lg:grid-cols-[minmax(150px,1fr)_176px_minmax(0,3fr)]';

export const TraitStatsTable: React.FC<TraitStatsTableProps> = ({
  traits,
  grouped,
  kindOf,
  champsOf,
  emblemOf,
  stats,
  sort,
  onSort,
  openId,
  onToggle,
}) => {
  const { locName } = useLanguage();
  const hasStats = stats.size > 0;
  const kindLabel: Record<TraitRoleKind, string> = {
    origin: tx('Origins', 'Tộc'),
    class: tx('Classes', 'Hệ'),
    unique: tx('Unique', 'Độc nhất'),
  };
  const kindSingular: Record<TraitRoleKind, string> = {
    origin: tx('Origin', 'Tộc'),
    class: tx('Class', 'Hệ'),
    unique: tx('Unique', 'Độc nhất'),
  };

  const sortHead = (k: TraitSortKey, label: string, left = false) => (
    <button
      type="button"
      onClick={() => onSort(sort === k ? 'default' : k)}
      aria-pressed={sort === k}
      className={`text-[12px] whitespace-nowrap transition-colors ${left ? 'text-left' : 'text-right'} ${
        sort === k ? 'text-[#F3F4F6]' : 'text-[#848B98] hover:text-[#D1D5DB]'
      }`}
    >
      {label}
      {sort === k && ' ↓'}
    </button>
  );

  const renderRow = (tr: Trait, i: number) => {
    const st = stats.get(tr.apiName);
    const open = openId === tr.apiName;
    const champs = champsOf(tr);
    return (
      <React.Fragment key={tr.apiName}>
        <div
          role="button"
          tabIndex={0}
          aria-expanded={open}
          onClick={() => onToggle(tr.apiName)}
          onKeyDown={(e) => {
            if (e.target !== e.currentTarget) return;
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              onToggle(tr.apiName);
            }
          }}
          style={{ ['--i' as string]: Math.min(i, 14) }}
          className={`anim-rise ${hasStats ? GRID : GRID_NO_STATS} px-2.5 py-2 cursor-pointer transition-colors ${
            open ? 'bg-[#1F222B] rounded-t-[8px]' : 'rounded-[8px] hover:bg-[#1C1F27]'
          }`}
        >
          {hasStats && (
            <span className="row-start-1">{st ? <MetallicTierBadge tier={st.tier} size="md" /> : null}</span>
          )}

          <div className="flex items-center gap-2.5 min-w-0 row-start-1">
            <TraitTooltipTrigger traitNameOrId={tr.name}>
              <TraitHexCrest icon={tr.icon} label={locName(tr)} size={30} />
            </TraitTooltipTrigger>
            <div className="min-w-0" onClick={(e) => e.stopPropagation()}>
              <EntityLink
                kind="trait"
                id={tr.apiName}
                className="block truncate text-[14px] font-semibold text-[#F3F4F6] hover:text-[#E9C86F] transition-colors"
              >
                {locName(tr)}
              </EntityLink>
              {!grouped && <span className="block text-[12px] text-[#848B98]">{kindSingular[kindOf(tr)]}</span>}
            </div>
          </div>

          <div className="hidden lg:flex flex-wrap gap-[3px]">
            {tr.effects.map((eff) => (
              <TraitTierChip key={eff.minUnits} count={eff.minUnits} style={eff.style} />
            ))}
          </div>

          <div
            className={`flex flex-wrap gap-1 ${
              hasStats ? 'col-start-2 col-span-2 row-start-2' : 'row-start-2'
            } lg:col-auto lg:col-span-1 lg:row-auto`}
            onClick={(e) => e.stopPropagation()}
          >
            {champs.map((c) => (
              <ChampPortrait key={c.apiName} champId={c.apiName} size="xs" />
            ))}
          </div>

          {hasStats && (
            <>
              {/* Phones show one number: the sorted rate when sorting by a rate, else the avg place */}
              <span className="row-start-1 col-start-3 lg:hidden text-right font-display-num text-[17px] font-semibold text-[#F3F4F6]">
                {sort === 'top4'
                  ? fmtPct(st?.top4Rate)
                  : sort === 'win'
                    ? fmtPct(st?.winRate)
                    : sort === 'pick'
                      ? fmtPct(st?.pickRate)
                      : fmtAvg(st?.avgPlace)}
              </span>
              <span className="hidden lg:block text-right font-display-num text-[17px] font-semibold text-[#F3F4F6]">
                {fmtAvg(st?.avgPlace)}
              </span>
              <span className="hidden lg:block text-right text-[13px] text-[#D1D5DB] font-mono-num">
                {fmtPct(st?.top4Rate)}
              </span>
              <span className="hidden lg:block text-right text-[13px] text-[#D1D5DB] font-mono-num">
                {fmtPct(st?.winRate)}
              </span>
              <span className="hidden lg:block text-right text-[13px] text-[#D1D5DB] font-mono-num">
                {fmtPct(st?.pickRate)}
              </span>
            </>
          )}
        </div>

        {open && <TraitRowDetail trait={tr} stat={st} emblem={emblemOf(tr)} indent={hasStats} />}
      </React.Fragment>
    );
  };

  let body: React.ReactNode;
  if (traits.length === 0) {
    body = (
      <p className="px-3 py-6 text-[13px] text-[#9CA3AF]">{tx('No trait matches.', 'Không có tộc/hệ khớp.')}</p>
    );
  } else if (grouped) {
    let idx = 0;
    body = GROUP_ORDER.map((k) => {
      const group = traits.filter((tr) => kindOf(tr) === k);
      if (group.length === 0) return null;
      return (
        <section key={k}>
          <h2 className="flex items-baseline gap-2 px-2.5 pt-4 pb-1.5 font-tft-display text-[16px] text-[#F3F4F6]">
            {kindLabel[k]}
            <span className="font-sans font-normal text-[12px] text-[#848B98]">{group.length}</span>
          </h2>
          {group.map((tr) => renderRow(tr, idx++))}
        </section>
      );
    });
  } else {
    body = traits.map(renderRow);
  }

  // Below lg the header row (and its sort buttons) is hidden: a "Xếp theo" picker takes its place, and
  // the one number a row keeps follows the sort (audit 10/12/2026 P2-22: phones could not sort at all)
  const sortOptions: Array<{ value: TraitSortKey; label: string }> = [
    { value: 'default', label: tx('Default', 'Mặc định') },
    { value: 'name', label: tx('Name', 'Tên') },
    ...(hasStats
      ? ([
          { value: 'avg', label: tx('Avg place', 'Hạng TB') },
          { value: 'top4', label: 'Top 4' },
          { value: 'win', label: 'Top 1' },
          { value: 'pick', label: tx('Pick rate', 'Tỷ lệ chọn') },
        ] as Array<{ value: TraitSortKey; label: string }>)
      : []),
  ];

  return (
    <div className="bg-[#181B22] rounded-[12px] p-1.5">
      <div className="lg:hidden flex justify-end px-1 pt-0.5 pb-1">
        <TftSelect<TraitSortKey>
          ariaLabel={tx('Sort by', 'Xếp theo')}
          prefix={tx('Sort by', 'Xếp theo')}
          value={sort}
          onChange={onSort}
          size="sm"
          align="end"
          menuMinWidth={170}
          options={sortOptions.map((o) => ({ value: o.value, label: o.label, textLabel: o.label }))}
        />
      </div>
      <div className={`hidden lg:grid ${hasStats ? GRID : GRID_NO_STATS} px-2.5 pt-1.5 pb-1`}>
        {hasStats && <span />}
        {sortHead('name', tx('Trait', 'Tộc/hệ'), true)}
        <span className="text-[12px] text-[#848B98]">{tx('Breakpoints', 'Mốc')}</span>
        <span className="text-[12px] text-[#848B98]">{tx('Champions', 'Tướng')}</span>
        {hasStats && (
          <>
            {sortHead('avg', tx('Avg place', 'Hạng TB'))}
            {sortHead('top4', 'Top 4')}
            {sortHead('win', 'Top 1')}
            {sortHead('pick', tx('Pick rate', 'Tỷ lệ chọn'))}
          </>
        )}
      </div>
      {body}
    </div>
  );
};

/** In-place detail: mechanic, one line per breakpoint, emblem recipe, placement spread. */
const TraitRowDetail: React.FC<{
  trait: Trait;
  stat?: EntityStatRow;
  emblem?: TftItem;
  indent: boolean;
}> = ({ trait, stat, emblem, indent }) => {
  const { locName, locDesc } = useLanguage();
  const { intro, byCount } = splitTraitDesc(locDesc(trait));
  const hist = stat?.placeHist?.length === 8 ? stat.placeHist : null;
  const peak = hist ? Math.max(...hist, 1) : 1;
  return (
    <div
      className={`bg-[#1F222B] rounded-b-[8px] mb-1 pt-1.5 pb-5 px-3 ${indent ? 'lg:pl-[50px]' : ''} grid gap-6 ${
        hist ? 'lg:grid-cols-[minmax(0,1fr)_220px]' : ''
      }`}
    >
      <div className="min-w-0">
        {intro && <p className="text-[13px] leading-relaxed text-[#9CA3AF] max-w-[72ch] mb-3.5">{intro}</p>}
        <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-2.5 gap-y-2 items-start">
          {trait.effects.map((eff) => (
            <React.Fragment key={eff.minUnits}>
              <TraitTierChip count={eff.minUnits} style={eff.style} />
              <p className="m-0 text-[13px] leading-relaxed text-[#D1D5DB]">{byCount.get(eff.minUnits) || '—'}</p>
            </React.Fragment>
          ))}
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2">
          {emblem && (
            <EntityLink
              kind="item"
              id={emblem.apiName}
              className="inline-flex items-center gap-1.5 text-[12px] text-[#9CA3AF] hover:text-[#F3F4F6] transition-colors"
            >
              <ItemIcon itemId={emblem.apiName} size="xs" />
              {emblem.composition.length === 2 ? (
                <>
                  <span>=</span>
                  <ItemIcon itemId={emblem.composition[0]} size="xs" />
                  <span>+</span>
                  <ItemIcon itemId={emblem.composition[1]} size="xs" />
                </>
              ) : (
                <span>{locName(emblem)}</span>
              )}
            </EntityLink>
          )}
          <EntityLink
            kind="trait"
            id={trait.apiName}
            className="text-[12px] text-[#9CA3AF] hover:text-[#F3F4F6] transition-colors"
          >
            {tx('Open trait page', 'Mở trang tộc/hệ')} →
          </EntityLink>
        </div>
      </div>

      {hist && (
        <div>
          <div className="text-[12px] text-[#848B98] mb-2">{tx('Placement spread', 'Phân bố hạng')}</div>
          <div className="flex items-end gap-[3px] h-11">
            {hist.map((p, idx) => (
              <span
                key={idx}
                title={`${tx('Place', 'Hạng')} ${idx + 1}: ${p}%`}
                className="anim-grow-y flex-1 rounded-t-[2px]"
                style={{
                  height: `${Math.max(4, (p / peak) * 100)}%`,
                  backgroundColor: PLACE_BG[idx + 1] ?? '#2B303B',
                  ['--i' as string]: idx,
                }}
              />
            ))}
          </div>
          <div className="flex justify-between text-[12px] text-[#848B98] mt-1">
            <span>{tx('1st', 'Hạng 1')}</span>
            <span>8</span>
          </div>
        </div>
      )}
    </div>
  );
};

export default TraitStatsTable;
