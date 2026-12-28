/**
 * "Đội mở khóa Smeech" on his page (owner 28/12/2026): every board that opens him at level 9. A row says what to do
 * in words (nothing, buy X, sell Y for X), rings the units to buy, and names what has to be unlocked first. Tier list
 * comps link to their guide; hand-kept boards cover lineups the list does not have.
 */
import React, { useMemo, useState } from 'react';
import { champById } from '../../../data/gameData';
import { useLanguage } from '../../../lib/i18n/LanguageContext';
import { tx } from '../../../lib/i18n/tx';
import type { SmeechBoard } from '../../../lib/smeech/smeech-boards';
import { smeechActive, smeechRule } from '../../../lib/smeech/smeech-unlock';
import { track } from '../../../lib/track';
import type { ActiveTrait, BoardUnit, Champion } from '../../../types/tft';
import { CopyTeamCodeButton } from '../../common/copy-team-code-button';
import { EntityLink } from '../../common/EntityLink';
import { TraitTooltipTrigger } from '../../common/TftTooltip';
import { MetallicTierBadge } from '../../primitives/MetallicTierBadge';
import { TftSegmented } from '../../primitives/TftSegmented';
import { Skeleton } from '../../primitives/loading-states';
import { CostPortrait, GameSection, GameTraitHex } from '../detail-game/game-primitives';

const FIRST_SHOWN = 8;
type Filter = 'all' | 'free';

/** The traits the board counts for him, amber when the units to buy are what turns them on */
const ActiveTraits: React.FC<{ traits: ActiveTrait[]; fresh: ReadonlySet<string> }> = ({ traits, fresh }) => {
  const { locName } = useLanguage();
  return (
    <div>
      <p className="mb-1.5 text-[12px] leading-snug text-[#9CA3AF]">{tx('{n} traits active', 'Bật {n} tộc/hệ', { n: traits.length })}</p>
      <ul className="flex flex-wrap gap-x-3 gap-y-1.5">
        {traits.map((s) => (
          <li key={s.trait.apiName} className="min-w-0">
            <TraitTooltipTrigger traitNameOrId={s.trait.apiName} activeCount={s.count}>
              <span className="flex min-w-0 items-center gap-1.5 text-[12px] leading-none">
                <GameTraitHex icon={s.trait.icon} style={s.style} size={20} />
                <span className="font-semibold text-[#F3F4F6]">{s.count}</span>
                <span className={`whitespace-nowrap py-0.5 ${fresh.has(s.trait.apiName) ? 'text-[#F5A623]' : 'text-[#D1D5DB]'}`}>{locName(s.trait)}</span>
              </span>
            </TraitTooltipTrigger>
          </li>
        ))}
      </ul>
    </div>
  );
};

const Row: React.FC<{ board: SmeechBoard; onOpenInBuilder: (units: BoardUnit[], title?: string) => void }> = ({ board, onOpenInBuilder }) => {
  const { locName } = useLanguage();
  const nameOf = (id: string) => {
    const c = champById.get(id);
    return c ? locName(c) : id;
  };
  const names = (ids: string[]) => ids.map(nameOf).join(', ');
  const title = board.comp ? locName(board.comp) : [board.trait && locName(board.trait), board.carry && nameOf(board.carry)].filter(Boolean).join(' ');
  const units = board.units
    .map((u) => ({ u, c: champById.get(u.champId) }))
    .filter((x): x is { u: BoardUnit; c: Champion } => Boolean(x.c))
    .sort((a, b) => a.c.cost - b.c.cost || a.c.apiName.localeCompare(b.c.apiName));
  const { traits, fresh } = useMemo(() => {
    const before = new Set(smeechActive(board.units.filter((u) => !board.added.includes(u.champId))).map((s) => s.trait.apiName));
    const active = smeechActive(board.units);
    return { traits: active, fresh: new Set(active.map((s) => s.trait.apiName).filter((id) => !before.has(id))) };
  }, [board]);
  const todo = board.removed.length
    ? tx('Sell {out}, buy {in}', 'Bán {out}, mua {in}', { out: names(board.removed), in: names(board.added) })
    : board.added.length
      ? tx('Add {in}', 'Thêm {in}', { in: names(board.added) })
      : tx('These {n} units are enough', 'Đủ {n} tướng này là mở được', { n: board.units.length });

  return (
    <li data-copy-scope className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 border-t border-white/[0.06] py-3 first:border-t-0 md:grid-cols-[minmax(0,210px)_minmax(0,1fr)_auto] md:items-start">
      <div className="min-w-0">
        <div className="flex min-w-0 items-center gap-2">
          {board.comp && <MetallicTierBadge tier={board.comp.tier} size="sm" />}
          {board.comp ? (
            <EntityLink kind="comp" id={board.comp.id} className="min-w-0 truncate text-[14px] font-semibold text-[#F3F4F6] hover:underline focus-ring-brand">
              {title}
            </EntityLink>
          ) : (
            <span className="min-w-0 truncate text-[14px] font-semibold text-[#F3F4F6]">{title}</span>
          )}
        </div>
        <p className="mt-1 text-[13px] leading-snug text-[#D1D5DB]">{todo}</p>
        {board.locked.length > 0 && (
          <p className="mt-0.5 text-[12px] leading-snug text-[#9CA3AF]">{tx('Unlock first: {names}', 'Phải mở khóa trước: {names}', { names: names(board.locked) })}</p>
        )}
        {board.stars && (
          <p className="mt-0.5 text-[12px] leading-snug text-[#9CA3AF]">
            {tx('{trait} needs {n} star levels in total: {names}', '{trait} cần tổng {n} cấp sao: {names}', {
              trait: locName(board.stars.trait),
              n: board.stars.stars,
              names: names(board.stars.units),
            })}
          </p>
        )}
      </div>
      <div className="order-last col-span-2 min-w-0 space-y-2.5 md:order-none md:col-span-1">
        <div className="flex flex-wrap items-center gap-[3px] md:gap-1.5">
          {units.map(({ u, c }) => (
          <span key={u.champId} className={`flex rounded-[5px] leading-[0] ${board.added.includes(u.champId) ? 'outline outline-2 outline-[#F5A623]' : ''}`}>
            <CostPortrait champ={c} size={30} />
          </span>
        ))}
        </div>
        <ActiveTraits traits={traits} fresh={fresh} />
      </div>
      <div className="flex items-center gap-1 self-start">
        <CopyTeamCodeButton units={board.units} place="smeech" compId={board.comp?.id} variant="icon" />
        <button
          type="button"
          onClick={() => {
            track('smeech_board_open', { item: board.comp?.id ?? board.key });
            onOpenInBuilder(board.units, title);
          }}
          className="h-8 whitespace-nowrap rounded-[8px] px-2 text-[12px] font-medium text-[#C9CDD4] hover:bg-white/[0.06] hover:text-white cursor-pointer focus-ring-brand"
        >
          {tx('Builder', 'Xếp bài')}
        </button>
      </div>
    </li>
  );
};

export const SmeechUnlockPanel: React.FC<{ boards: SmeechBoard[] | null; onOpenInBuilder: (units: BoardUnit[], title?: string) => void }> = ({ boards, onOpenInBuilder }) => {
  const [filter, setFilter] = useState<Filter>('all');
  const [open, setOpen] = useState(false);
  const rule = smeechRule();
  const free = useMemo(() => (boards ?? []).filter((b) => b.locked.length === 0), [boards]);
  if (!rule || boards?.length === 0) return null;
  const list = filter === 'free' ? free : (boards ?? []);
  const shown = open ? list : list.slice(0, FIRST_SHOWN);

  return (
    <GameSection
      title={tx('Boards that unlock Smeech', 'Đội mở khóa Smeech')}
      sub={tx(
        'At level {lv} with {n} active traits. A trait only one champion has does not count.',
        'Lên cấp {lv} và bật đủ {n} tộc/hệ. Tộc/hệ chỉ một tướng có thì không tính.',
        { lv: rule.level, n: rule.traits }
      ) + ' ' + tx('Orange marks the units to buy and the traits they turn on.', 'Màu cam là tướng cần mua và tộc/hệ được bật nhờ tướng đó.')}
    >
      {boards && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        {free.length > 0 && <TftSegmented<Filter>
          value={filter}
          onChange={setFilter}
          ariaLabel={tx('Filter boards', 'Lọc đội')}
          options={[
            { value: 'all', label: tx('All {n}', 'Tất cả {n}', { n: boards.length }) },
            { value: 'free', label: tx('Nothing to unlock first {n}', 'Không cần mở khóa trước {n}', { n: free.length }) },
          ]}
        />}
        <span className="text-[12px] text-[#9CA3AF]">{tx('Meta order, strongest first', 'Xếp theo meta, đội mạnh ở trên')}</span>
        </div>
      )}
      {!boards ? (
        <div className="space-y-3" aria-hidden="true">
          {Array.from({ length: FIRST_SHOWN }, (_, i) => (
            <Skeleton key={i} className="h-[100px] w-full rounded-[8px] max-md:h-[190px]" />
          ))}
        </div>
      ) : (
        <ul className="mt-1">
          {shown.map((b) => (
            <Row key={b.key} board={b} onOpenInBuilder={onOpenInBuilder} />
          ))}
        </ul>
      )}
      {boards && list.length > FIRST_SHOWN && (
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen((v) => !v)}
          className="mt-2 h-9 w-full rounded-[8px] bg-[#1F222B] text-[13px] font-semibold text-[#E5E7EB] hover:bg-[#262A34] cursor-pointer focus-ring-brand"
        >
          {open ? tx('Show less', 'Thu gọn') : tx('Show all {n} boards', 'Xem đủ {n} đội', { n: list.length })}
        </button>
      )}
    </GameSection>
  );
};
