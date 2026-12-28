import React, { useEffect, useId, useRef, useState } from 'react';
import { RegionFlag } from '../Navbar';
import { getRegaliaUrl } from '../../data/gameData';
import { tx } from '../../lib/i18n/tx';
import { matchRecent, recentPlayerKey, type RecentPlayer } from '../../lib/players/recent-players';
import { TftSearchInput } from '../primitives/TftSearchInput';
import { PlayerIcon, RiotIdText } from './player-row-parts';

/**
 * The Riot ID box with the browser's looked-up players under it: opens on focus, narrows while typing, arrows and
 * Enter pick. Enter without a picked row submits what was typed, as before.
 */
export const RiotIdSearchField: React.FC<{
  value: string;
  onChange: (value: string) => void;
  recent: readonly RecentPlayer[];
  /** Riot ID on screen: the box is filled with it, which is not a search */
  shownRiotId?: string;
  /** The page already lists the same players under the box: suggest only once something is typed */
  listOnPage?: boolean;
  onPick: (player: RecentPlayer) => void;
  wrapperClassName?: string;
}> = ({ value, onChange, recent, shownRiotId, listOnPage = false, onPick, wrapperClassName = '' }) => {
  const listId = useId();
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const inputRef = useRef<HTMLInputElement>(null);

  const shown = shownRiotId?.toLowerCase();
  const typed = value.trim().toLowerCase() === shown ? '' : value;
  // The player already on screen is no suggestion
  const rows = matchRecent(recent, typed).filter((p) => p.riotId.toLowerCase() !== shown);
  const visible = open && rows.length > 0 && !(listOnPage && !typed.trim());
  useEffect(() => setActive(-1), [value, open]);

  const pick = (p: RecentPlayer) => {
    setOpen(false);
    inputRef.current?.blur();
    onPick(p);
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.nativeEvent.isComposing) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      if (!rows.length) return;
      e.preventDefault();
      if (!visible) {
        setOpen(true);
        return;
      }
      const step = e.key === 'ArrowDown' ? 1 : -1;
      // -1 is the text box itself: the arrows go through it at both ends
      setActive((i) => ((i + 1 + step + rows.length + 1) % (rows.length + 1)) - 1);
    } else if (e.key === 'Enter') {
      if (visible && rows[active]) {
        e.preventDefault();
        pick(rows[active]);
      } else setOpen(false);
    } else if (e.key === 'Escape') {
      e.stopPropagation();
      if (visible) setOpen(false);
      else onChange('');
    }
  };

  return (
    <div className={`relative ${wrapperClassName}`}>
      <TftSearchInput
        ref={inputRef}
        value={value}
        onChange={(next) => {
          onChange(next);
          // The blur is what closes the list: never open it while the focus is elsewhere (the × button clears
          // from outside the box, and the list then stayed up over the ladder and the server menu)
          if (document.activeElement === inputRef.current) setOpen(true);
        }}
        onClear={() => inputRef.current?.focus()}
        onFocus={() => setOpen(true)}
        onClick={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onKeyDown={onKeyDown}
        placeholder={tx('Riot ID, e.g. Name#TAG', 'Riot ID, ví dụ Tên#TAG')}
        aria-label="Riot ID"
        role="combobox"
        aria-expanded={visible}
        aria-controls={visible ? listId : undefined}
        aria-activedescendant={visible && active >= 0 ? `${listId}-${active}` : undefined}
        aria-autocomplete="list"
        autoComplete="off"
        autoCapitalize="off"
        spellCheck={false}
      />
      {visible && (
        <div className="absolute inset-x-0 top-full z-40 mt-1 overflow-hidden rounded-[8px] bg-[#1A1D24] pb-1 shadow-[0_0_0_1px_rgba(255,255,255,0.12),0_12px_28px_rgba(0,0,0,0.45)]">
          <p className="px-3 pb-1 pt-2.5 text-[12px] text-[#8B919C]">{tx('Recently viewed', 'Đã xem gần đây')}</p>
          <ul id={listId} role="listbox" aria-label={tx('Recently viewed', 'Đã xem gần đây')} className="max-h-[320px] overflow-y-auto">
            {rows.map((p, i) => (
              <li
                key={recentPlayerKey(p)}
                id={`${listId}-${i}`}
                role="option"
                aria-selected={i === active}
                // Keep the focus in the box: its blur closes the list before the click lands
                onMouseDown={(e) => e.preventDefault()}
                onMouseMove={() => setActive(i)}
                onClick={() => pick(p)}
                className={`flex h-10 cursor-pointer items-center gap-2.5 px-3 text-[13px] ${i === active ? 'bg-white/[0.06]' : ''}`}
              >
                <PlayerIcon iconId={p.iconId} className="h-6 w-6 rounded-[6px]" />
                <span className="min-w-0 flex-1 truncate font-medium text-[#F3F4F6]">
                  <RiotIdText riotId={p.riotId} />
                </span>
                {p.tierKey && <img src={getRegaliaUrl(p.tierKey)} alt="" className="h-5 w-5 shrink-0 object-contain" />}
                <RegionFlag region={p.region} />
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
};
