import { useState } from 'react';
import { tx } from '../../lib/i18n/tx';
import type { AcademyChampion, AcademyDifficulty, AcademyRules, LobbyPreset } from '../../lib/roll-academy/types';
import { ChevronIcon } from '../common/ui-icons';
import { TftSelect } from '../primitives/TftSelect';
import { academyLobbyName, useAcademyNames } from './academy-display';
import type { ChallengeDef } from './challenge-catalog';
import { difficultyName } from './challenge-pills';
import type { SetupState } from './challenge-state';

const LOBBIES: readonly LobbyPreset[] = ['realistic', 'contested', 'dynamic', 'free', 'custom'];
const DIFFICULTIES: readonly AcademyDifficulty[] = ['easy', 'standard', 'hard'];

function NumberField({ label, value, onChange, min, max }: {
  label: string;
  value: number;
  onChange: (value: number) => void;
  min: number;
  max: number;
}) {
  return (
    <label className="ra-field">
      <span>{label}</span>
      <input
        className="ra-number font-mono-num"
        type="number"
        inputMode="numeric"
        min={min}
        max={max}
        value={value}
        aria-invalid={!Number.isInteger(value) || value < min || value > max}
        onChange={(event) => onChange(Number(event.currentTarget.value))}
      />
    </label>
  );
}

/** Everything the quick setup leaves out: lobby, difficulty, exact numbers, seed, pool and owned copies. */
export function AdvancedSetup({ def, state, set, rules, roster, onLobby }: {
  def: ChallengeDef;
  state: SetupState;
  set: (patch: Partial<SetupState>) => void;
  rules: AcademyRules;
  roster: readonly AcademyChampion[];
  onLobby: (lobby: LobbyPreset) => void;
}) {
  const name = useAcademyNames();
  const [poolSelection, setPoolSelection] = useState('');
  const rosterById = new Map(roster.map((champion) => [champion.id, champion]));
  const reaction = def.mode === 'reaction';
  const contestingEnabled = state.lobby === 'contested' || state.lobby === 'custom' || state.lobby === 'dynamic';
  const removableCopies = (id: string) => Math.max(0, rules.poolByCost[rosterById.get(id)?.cost ?? 1] - (state.ownedCopies[id] ?? 0));
  const eligibleOwned = ({ id, cost }: AcademyChampion) =>
    Math.max(0, rules.poolByCost[cost] - (state.lobby === 'custom' ? state.removedCopies[id] ?? 0 : 0));

  return (
    <details className="ra-preferences ra-advanced">
      <summary>{tx('Advanced', 'Tùy chỉnh nâng cao')}<ChevronIcon className="ra-advanced-chevron" /></summary>
      <div className="ra-preferences-body">
        <div className="ra-setup-fields">
          <div className="ra-field">
            <span>{tx('Lobby', 'Lobby')}</span>
            <TftSelect value={state.lobby} options={LOBBIES.map((value) => ({ value, label: academyLobbyName(value) }))} onChange={onLobby} ariaLabel={tx('Lobby', 'Lobby')} />
          </div>
          <div className="ra-field">
            <span>{tx('Difficulty', 'Độ khó')}</span>
            <TftSelect value={state.difficulty} options={DIFFICULTIES.map((value) => ({ value, label: difficultyName(value) }))}
              onChange={(difficulty) => set({ difficulty })} ariaLabel={tx('Difficulty', 'Độ khó')} />
          </div>
          <NumberField label={tx('Starting gold', 'Vàng khởi đầu')} value={state.gold} onChange={(gold) => set({ gold })} min={0} max={999} />
          <NumberField label={reaction ? tx('Seconds', 'Giây') : tx('Seconds (0 = no limit)', 'Giây (0 = không giới hạn)')}
            value={state.seconds} onChange={(seconds) => set({ seconds })} min={reaction ? 1 : 0} max={300} />
          {contestingEnabled && (
            <NumberField label={tx('Contesting opponents', 'Đối thủ tranh bài')} value={state.contesting} onChange={(contesting) => set({ contesting })} min={0} max={7} />
          )}
          {def.mode !== 'reroll' && (
            <div className="ra-field">
              <span>{tx('Target star level', 'Mốc sao mục tiêu')}</span>
              <TftSelect
                value={String(state.stars)}
                options={[1, 2, 3].map((value) => ({ value: String(value), label: tx('{n} star', '{n} sao', { n: value }) }))}
                onChange={(value) => set({ stars: Number(value) as SetupState['stars'] })}
                ariaLabel={tx('Target star level', 'Mốc sao mục tiêu')}
              />
            </div>
          )}
          <label className="ra-field">
            <span>{tx('Seed', 'Seed')}</span>
            <input className="ra-number font-mono-num" type="text" value={state.seed} onChange={(event) => set({ seed: event.currentTarget.value })} maxLength={80} placeholder={tx('Random', 'Ngẫu nhiên')} />
          </label>
          {state.difficulty !== 'hard' && (
            <label className="ra-checkbox">
              <input type="checkbox" checked={state.highlight} onChange={(event) => set({ highlight: event.currentTarget.checked })} />
              {tx('Highlight targets in the shop', 'Đánh dấu tướng mục tiêu trong shop')}
            </label>
          )}
          {reaction && (
            <label className="ra-checkbox">
              <input type="checkbox" checked={state.progressive} onChange={(event) => set({ progressive: event.currentTarget.checked })} />
              {tx('Speed up the shop over time', 'Tăng dần tốc độ đổi shop')}
            </label>
          )}
        </div>
        {state.targetIds.length > 0 && (
          <div className="ra-owned">
            {state.targetIds.map((id) => {
              const champion = rosterById.get(id);
              return champion && (
                <NumberField key={id} label={tx('Copies of {name} owned', 'Bản {name} đang có', { name: name(id) })}
                  value={state.ownedCopies[id] ?? 0} min={0} max={eligibleOwned(champion)}
                  onChange={(value) => set({ ownedCopies: { ...state.ownedCopies, [id]: value } })} />
              );
            })}
          </div>
        )}
        {state.lobby === 'custom' && (
          <div className="ra-pool-settings">
            <h3>{tx('Pool available at start', 'Bể tướng lúc bắt đầu')}</h3>
            <TftSelect value={poolSelection} options={[
              { value: '', label: tx('Choose a champion', 'Chọn tướng') },
              ...roster.map(({ id }) => ({ value: id, label: name(id) })),
            ]} onChange={setPoolSelection} ariaLabel={tx('Champion to remove from pool', 'Tướng rút khỏi bể')} />
            {poolSelection && (
              <NumberField label={tx('Removed copies', 'Số bản bị rút')} value={state.removedCopies[poolSelection] ?? 0} min={0}
                max={removableCopies(poolSelection)}
                onChange={(value) => set({ removedCopies: { ...state.removedCopies, [poolSelection]: value } })} />
            )}
            <ul>{Object.entries(state.removedCopies).filter(([, copies]) => copies > 0).map(([id, copies]) => (
              <li key={id}>{name(id)} <span className="font-mono-num">−{copies}</span></li>
            ))}</ul>
          </div>
        )}
      </div>
    </details>
  );
}
