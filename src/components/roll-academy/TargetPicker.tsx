import { useState } from 'react';
import { champById } from '../../data/gameData';
import { tx } from '../../lib/i18n/tx';
import type { AcademyChampion, AcademyRules } from '../../lib/roll-academy/types';
import { entityMatchesSearch, normalizeSearch } from '../../lib/tft-aliases';
import { TftSearchInput } from '../primitives/TftSearchInput';
import { AcademyArtwork } from './AcademyArtwork';
import { useAcademyNames } from './academy-display';
import { CostPill } from './challenge-pills';
import { MAX_TARGETS } from './challenge-state';

/** Search and toggle practice targets (one at a time in reroll). */
export function TargetPicker({ rules, roster, targetIds, single, onToggle }: {
  rules: AcademyRules;
  roster: readonly AcademyChampion[];
  targetIds: readonly string[];
  single: boolean;
  onToggle: (id: string) => void;
}) {
  const name = useAcademyNames();
  const [search, setSearch] = useState('');
  const query = search.trim().toLocaleLowerCase();
  const normalized = normalizeSearch(query);
  const available = roster.filter(({ id }) => {
    if (!query || name(id).toLocaleLowerCase().includes(query)) return true;
    const champion = champById.get(id);
    return !!champion && !!normalized && entityMatchesSearch(champion, normalized);
  });
  // Enter on a search takes the first match you do not have yet, so a name and Enter is all the keyboard needs
  const takeFirst = () => {
    const next = available.find(({ id }) => !targetIds.includes(id));
    if (!query || !next || (!single && targetIds.length >= MAX_TARGETS)) return;
    onToggle(next.id);
    setSearch('');
  };
  return (
    <div className="ra-picker">
      <TftSearchInput autoFocus value={search} onChange={setSearch} aria-label={tx('Find a champion', 'Tìm tướng')}
        placeholder={tx('Find a champion…', 'Tìm tướng…')} type="search"
        onKeyDown={event => { if (event.key === 'Enter' && !event.nativeEvent.isComposing) { event.preventDefault(); takeFirst(); } }} />
      <div className="ra-roster" role="group" aria-label={tx('Practice roster', 'Danh sách tướng luyện tập')}>
        {available.map((champion) => {
          const chosen = targetIds.includes(champion.id);
          return (
            <button
              className="ra-roster-tile"
              key={champion.id}
              type="button"
              aria-pressed={chosen}
              disabled={!chosen && !single && targetIds.length >= MAX_TARGETS}
              onClick={() => onToggle(champion.id)}
            >
              <AcademyArtwork rules={rules} id={champion.id} cost={champion.cost} type="square" className="ra-art" />
              <span>{name(champion.id)}</span>
              <CostPill cost={champion.cost} />
            </button>
          );
        })}
        {available.length === 0 && <p className="ra-setting-help">{tx('No champions match.', 'Không tìm thấy tướng.')}</p>}
      </div>
    </div>
  );
}
