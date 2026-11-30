import { useState } from 'react';
import { champById, getCostColor } from '../../data/gameData';
import { tx } from '../../lib/i18n/tx';
import { buildDailyScenario, buildScenario } from '../../lib/roll-academy/scenarios';
import type { AcademyChampion, AcademyRules } from '../../lib/roll-academy/types';
import { entityMatchesSearch, normalizeSearch } from '../../lib/tft-aliases';
import { CheckIcon, PlusIcon } from '../common/ui-icons';
import { TftSearchInput } from '../primitives/TftSearchInput';
import { TftSegmented } from '../primitives/TftSegmented';
import { TftSelect } from '../primitives/TftSelect';
import { AcademyArtwork } from './AcademyArtwork';
import { AcademyCost, academyLobbyName, academyModeName, useAcademyNames } from './academy-display';

type Draft = Parameters<typeof buildScenario>[1];
type Scenario = ReturnType<typeof buildScenario>;
type Mode = NonNullable<Draft['mode']>;
type Lobby = NonNullable<Draft['lobby']>;
type Difficulty = NonNullable<Draft['difficulty']>;

export interface AcademyPreset {
  level?: number;
  championIds?: readonly string[];
  label?: string;
  excludedCount?: number;
}

const MODES: readonly Mode[] = ['rolldown', 'contested', 'reaction', 'reroll', 'daily'];
const LOBBIES: readonly Lobby[] = ['realistic', 'contested', 'dynamic', 'free', 'custom'];
const DIFFICULTIES: readonly Difficulty[] = ['easy', 'standard', 'hard'];
const MAX_TARGETS = 12;

function modeHelp(mode: Mode) {
  switch (mode) {
    case 'contested':
      return tx('Practice with opponents holding the same units, then review how the shared pool changed.', 'Luyện roll khi đối thủ giữ cùng tướng, rồi xem bể chung thay đổi ra sao.');
    case 'reaction':
      return tx('The shop rotates on a timer. Buy your targets before the next shop.', 'Cửa hàng tự đổi theo nhịp. Mua tướng mục tiêu trước khi shop thay đổi.');
    case 'reroll':
      return tx('Choose one unit and manage the bench and gold to reach three stars.', 'Chọn một tướng và quản lý vàng, hàng chờ để nâng lên 3 sao.');
    case 'daily':
      return tx('The date and rules version set the same starting board, seed and time for everyone.', 'Ngày và phiên bản bộ luật ấn định cùng trạng thái đầu, seed và thời gian cho mọi người.');
    default:
      return tx('Spend a large gold budget within one preparation window to complete your targets.', 'Roll nhiều vàng trong một lượt chuẩn bị để hoàn thành các mục tiêu đã chọn.');
  }
}

function difficultyName(difficulty: Difficulty) {
  if (difficulty === 'easy') return tx('Easy', 'Dễ');
  if (difficulty === 'hard') return tx('Hard', 'Khó');
  return tx('Standard', 'Vừa');
}

function defaultTargets(roster: readonly AcademyChampion[], level: number) {
  const tier = level >= 8 ? 4 : level >= 6 ? 3 : 2;
  const candidates = roster.filter((champion) => champion.cost === tier);
  const frontline = candidates.find((champion) => champById.get(champion.id)?.role === 'Tank');
  const carry = candidates.find((champion) => !['Tank', 'Support'].includes(champById.get(champion.id)?.role ?? ''));
  return [...new Set([carry?.id, frontline?.id, ...candidates.map((champion) => champion.id)])]
    .filter((id): id is string => !!id)
    .slice(0, 2);
}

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

export function AcademySetup({ rules, roster, preset, previous, previousHighlight, preloading, onStart }: {
  rules: AcademyRules;
  roster: readonly AcademyChampion[];
  preset?: AcademyPreset;
  previous: Scenario | null;
  previousHighlight: boolean;
  preloading: boolean;
  onStart: (scenario: Scenario, highlight: boolean) => void;
}) {
  const name = useAcademyNames();
  const startLevel = Math.min(rules.maxLevel, Math.max(rules.minLevel, previous?.level ?? preset?.level ?? 8));
  const [mode, setMode] = useState<Mode>(previous?.mode ?? 'rolldown');
  const [lobby, setLobby] = useState<Lobby>(previous?.lobby ?? 'realistic');
  const [difficulty, setDifficulty] = useState<Difficulty>(previous?.difficulty ?? 'standard');
  const [level, setLevel] = useState(startLevel);
  const [gold, setGold] = useState(previous?.gold ?? 50);
  const [seconds, setSeconds] = useState(previous ? (previous.durationMs ?? 0) / 1000 : 45);
  const [contesting, setContesting] = useState(previous?.opponentCount ?? 1);
  const [targetStars, setTargetStars] = useState<1 | 2 | 3>(previous?.targetStars ?? 2);
  const [targetIds, setTargetIds] = useState<string[]>(() => {
    const eligible = new Set(roster.map((champion) => champion.id));
    const imported = [...new Set(previous?.targetIds ?? preset?.championIds)].filter((id) => eligible.has(id));
    return imported.length ? imported.slice(0, MAX_TARGETS) : defaultTargets(roster, startLevel);
  });
  const [ownedCopies, setOwnedCopies] = useState<Record<string, number>>({ ...previous?.ownedCopies });
  const [removedCopies, setRemovedCopies] = useState<Record<string, number>>({ ...previous?.removedCopies });
  const [poolSelection, setPoolSelection] = useState('');
  const [search, setSearch] = useState('');
  const [highlight, setHighlight] = useState(previousHighlight);
  const [progressive, setProgressive] = useState(previous?.progressive ?? false);
  const [seed, setSeed] = useState(previous?.mode === 'daily' ? '' : previous?.seed ?? '');
  const [error, setError] = useState('');

  const daily = mode === 'daily';
  const dailyDate = daily ? new Date().toISOString().slice(0, 10) : '';
  const dailyScenario = daily ? buildDailyScenario(rules, roster, dailyDate) : null;
  const selectedIds = dailyScenario?.targetIds ?? targetIds;
  const rosterById = new Map(roster.map((champion) => [champion.id, champion]));
  const query = search.trim().toLocaleLowerCase();
  const normalizedQuery = normalizeSearch(query);
  const available = roster.filter(({ id }) => {
    if (!query || name(id).toLocaleLowerCase().includes(query)) return true;
    const champion = champById.get(id);
    return !!champion && !!normalizedQuery && entityMatchesSearch(champion, normalizedQuery);
  });
  const contestingEnabled = lobby === 'contested' || lobby === 'custom' || lobby === 'dynamic';
  const initiallyAbsent = selectedIds.filter((id) => {
    const champion = rosterById.get(id);
    return champion && rules.oddsByLevel[level]?.[champion.cost - 1] === 0;
  });
  const copiesAlreadyOwned = (id: string) => targetIds.includes(id) ? ownedCopies[id] ?? 0 : 0;
  const removableCopies = (id: string) => Math.max(0, rules.poolByCost[rosterById.get(id)?.cost ?? 1] - copiesAlreadyOwned(id));
  const eligibleOwnedCopies = ({ id, cost }: AcademyChampion) => Math.max(0, rules.poolByCost[cost] - (lobby === 'custom' ? removedCopies[id] ?? 0 : 0));

  const changeMode = (next: Mode) => {
    setMode(next);
    setError('');
    if (next === 'contested') {
      setLobby('contested');
      setContesting(Math.max(1, contesting));
    }
    if (next === 'reaction') {
      setLobby('free');
      setSeconds(30);
    }
    if (next === 'reroll') {
      setLevel(6);
      setTargetIds(defaultTargets(roster, 6).slice(0, 1));
      setTargetStars(3);
      setSeconds(60);
    } else {
      setTargetStars(next === 'reaction' ? 1 : 2);
    }
    if (next === 'rolldown' || next === 'contested') {
      setSeconds(lobby === 'free' && next === 'rolldown' ? 0 : 45);
    }
  };

  const changeLobby = (next: Lobby) => {
    setLobby(next);
    if (next === 'free' && mode !== 'reaction') setSeconds(0);
    if (next !== 'free' && seconds === 0) setSeconds(45);
  };

  const toggleTarget = (id: string) => {
    setError('');
    if (targetIds.includes(id)) {
      setTargetIds(targetIds.filter((target) => target !== id));
    } else if (mode === 'reroll') {
      setTargetIds([id]);
    } else if (targetIds.length < MAX_TARGETS) {
      setTargetIds([...targetIds, id]);
    }
  };

  const start = () => {
    if (dailyScenario) {
      onStart(dailyScenario, false);
      return;
    }
    if (targetIds.length === 0) {
      setError(tx('Choose at least one target.', 'Chọn ít nhất một tướng mục tiêu.'));
      return;
    }
    try {
      const startingCopies = Object.fromEntries(targetIds.map((id) => [id, ownedCopies[id] ?? 0]));
      const fixture = buildScenario(rules, {
        mode,
        lobby,
        difficulty,
        level,
        gold,
        targetIds,
        targetStars,
        ownedCopies: startingCopies,
        removedCopies: lobby === 'custom' ? removedCopies : {},
        durationMs: seconds === 0 ? null : seconds * 1_000,
        opponentCount: contestingEnabled ? contesting : undefined,
        autoRefreshMs: mode === 'reaction' ? { easy: 4200, standard: 3000, hard: 2100 }[difficulty] : undefined,
        progressive: mode === 'reaction' && progressive,
        seed: seed.trim() || globalThis.crypto.getRandomValues(new Uint32Array(1))[0].toString(36),
      });
      onStart(fixture, highlight && difficulty !== 'hard');
      setError('');
    } catch {
      setError(tx('Check the starting gold, time and copy limits for this exercise.', 'Kiểm tra vàng, thời gian và số bản sao đã chọn cho bài tập.'));
    }
  };

  const modeTabs = MODES.map((value) => ({ value, label: academyModeName(value) }));
  const levels = Array.from({ length: rules.maxLevel - rules.minLevel + 1 }, (_, index) => ({
    value: String(index + rules.minLevel),
    label: tx('Level {level}', 'Cấp {level}', { level: index + rules.minLevel }),
  }));

  return (
    <div className="ra-setup">
      <div className="ra-mode-row">
        <TftSegmented value={mode} options={modeTabs} onChange={changeMode} ariaLabel={tx('Training mode', 'Chế độ luyện tập')} />
        <p>{modeHelp(mode)}</p>
      </div>
      <div className="ra-setup-grid">
        <section className="ra-panel" aria-label={tx('Exercise setup', 'Thiết lập bài tập')}>
          <div className="ra-panel-head">
            <h2>{tx('Exercise setup', 'Thiết lập bài tập')}</h2>
            {preset?.label && !daily && <span className="ra-preset" title={preset.label}>{preset.label}</span>}
          </div>
          {dailyScenario ? (
            <div className="ra-section ra-daily">
              <strong className="font-mono-num">{dailyDate} UTC</strong>
              <span>{tx('Level {level} · {gold} gold · {seconds}s', 'Cấp {level} · {gold} vàng · {seconds} giây', {
                level: dailyScenario.level, gold: dailyScenario.gold, seconds: Math.round((dailyScenario.durationMs ?? 0) / 1000),
              })}</span>
              <span>{academyLobbyName(dailyScenario.lobby)}</span>
            </div>
          ) : (
            <div className="ra-section ra-setup-fields">
              <div className="ra-field">
                <span>{tx('Lobby', 'Lobby')}</span>
                <TftSelect value={lobby} options={LOBBIES.map((value) => ({ value, label: academyLobbyName(value) }))} onChange={changeLobby} ariaLabel={tx('Lobby', 'Lobby')} />
              </div>
              <div className="ra-field">
                <span>{tx('Difficulty', 'Độ khó')}</span>
                <TftSelect value={difficulty} options={DIFFICULTIES.map((value) => ({ value, label: difficultyName(value) }))} onChange={setDifficulty} ariaLabel={tx('Difficulty', 'Độ khó')} />
              </div>
              <div className="ra-field">
                <span>{tx('Starting level', 'Cấp khởi đầu')}</span>
                <TftSelect value={String(level)} options={levels} onChange={(value) => setLevel(Number(value))} ariaLabel={tx('Starting level', 'Cấp khởi đầu')} />
              </div>
              <NumberField label={tx('Starting gold', 'Vàng khởi đầu')} value={gold} onChange={setGold} min={0} max={999} />
              <NumberField label={mode === 'reaction' ? tx('Seconds', 'Giây') : tx('Seconds (0 = no limit)', 'Giây (0 = không giới hạn)')}
                value={seconds} onChange={setSeconds} min={mode === 'reaction' ? 1 : 0} max={300} />
              {contestingEnabled && (
                <NumberField label={tx('Contesting opponents', 'Đối thủ tranh bài')} value={contesting} onChange={setContesting} min={0} max={7} />
              )}
              {mode !== 'reroll' && (
                <div className="ra-field">
                  <span>{tx('Target star level', 'Mốc sao mục tiêu')}</span>
                  <TftSelect
                    value={String(targetStars)}
                    options={[1, 2, 3].map((value) => ({ value: String(value), label: tx('{n} star', '{n} sao', { n: value }) }))}
                    onChange={(value) => setTargetStars(Number(value) as 1 | 2 | 3)}
                    ariaLabel={tx('Target star level', 'Mốc sao mục tiêu')}
                  />
                </div>
              )}
              <label className="ra-field">
                <span>{tx('Seed (optional)', 'Seed (tùy chọn)')}</span>
                <input className="ra-number font-mono-num" type="text" value={seed} onChange={(event) => setSeed(event.currentTarget.value)} maxLength={80} placeholder={tx('Random', 'Ngẫu nhiên')} />
              </label>
              {difficulty !== 'hard' && (
                <label className="ra-checkbox">
                  <input type="checkbox" checked={highlight} onChange={(event) => setHighlight(event.currentTarget.checked)} />
                  {tx('Highlight targets in the shop', 'Đánh dấu tướng mục tiêu trong shop')}
                </label>
              )}
              {mode === 'reaction' && (
                <label className="ra-checkbox">
                  <input type="checkbox" checked={progressive} onChange={(event) => setProgressive(event.currentTarget.checked)} />
                  {tx('Increase shop speed during practice', 'Tăng dần tốc độ đổi shop')}
                </label>
              )}
            </div>
          )}
          {!daily && lobby === 'custom' && (
            <div className="ra-section ra-pool-settings">
              <h3>{tx('Pool available at start', 'Bể tướng lúc bắt đầu')}</h3>
              <p>{tx('Remove copies to practice against a smaller pool.', 'Rút bớt bản sao để luyện với bể tướng nhỏ hơn.')}</p>
              <TftSelect value={poolSelection} options={[
                { value: '', label: tx('Choose a champion', 'Chọn tướng') },
                ...roster.map(({ id }) => ({ value: id, label: name(id) })),
              ]} onChange={setPoolSelection} ariaLabel={tx('Champion to remove from pool', 'Tướng rút khỏi bể')} />
              {poolSelection && (
                <NumberField label={tx('Removed copies', 'Số bản bị rút')} value={removedCopies[poolSelection] ?? 0} min={0}
                  max={removableCopies(poolSelection)}
                  onChange={(value) => setRemovedCopies({ ...removedCopies, [poolSelection]: value })} />
              )}
              <ul>{Object.entries(removedCopies).filter(([, copies]) => copies > 0).map(([id, copies]) => (
                <li key={id}>{name(id)} <span className="font-mono-num">−{copies}</span></li>
              ))}</ul>
            </div>
          )}
          <div className="ra-section ra-setup-footer">
            <button type="button" className="ra-button ra-primary" disabled={preloading} onClick={start}>
              {tx('Start practice', 'Bắt đầu luyện')}
            </button>
            {preloading && <p role="status" className="ra-setting-help">{tx('Preparing practice art…', 'Đang chuẩn bị hình ảnh…')}</p>}
            {error && <p role="alert" className="ra-error">{error}</p>}
          </div>
        </section>
        <section className="ra-panel ra-targets" aria-label={tx('Target champions', 'Tướng mục tiêu')}>
          <div className="ra-panel-head">
            <h2>{tx('Target champions', 'Tướng mục tiêu')}</h2>
            <span className="font-mono-num">{selectedIds.length}{daily || mode === 'reroll' ? '' : ` / ${MAX_TARGETS}`}</span>
          </div>
          <div className="ra-section ra-selected-targets">
            {preset?.excludedCount ? <p className="ra-setting-help">{tx(
              '{n} units from this comp are outside the practice roster.',
              '{n} tướng trong đội hình nằm ngoài danh sách luyện tập.',
              { n: preset.excludedCount },
            )}</p> : null}
            {!daily && initiallyAbsent.length > 0 && <p className="ra-setting-help">{tx(
              'Cannot appear at the starting level: {names}',
              'Chưa xuất hiện ở cấp khởi đầu: {names}',
              { names: initiallyAbsent.map(name).join(', ') },
            )}</p>}
            {selectedIds.length === 0 && <p className="ra-setting-help">{tx('Select a champion from the roster below.', 'Chọn tướng từ danh sách bên dưới.')}</p>}
            {selectedIds.map((id) => {
              const champion = rosterById.get(id);
              if (!champion) return null;
              return (
                <div className="ra-selected-row" key={id}>
                  <AcademyArtwork rules={rules} id={id} cost={champion.cost} type="square" className="ra-art" />
                  <strong>{name(id)}</strong>
                  <AcademyCost cost={champion.cost} />
                  {!daily && <NumberField label={tx('Copies of {name} owned', 'Bản {name} đang có', { name: name(id) })}
                    value={ownedCopies[id] ?? 0} onChange={(value) => setOwnedCopies({ ...ownedCopies, [id]: value })} min={0} max={eligibleOwnedCopies(champion)} />}
                </div>
              );
            })}
          </div>
          {!daily && (
            <div className="ra-section ra-roster-section">
              <TftSearchInput value={search} onChange={setSearch} aria-label={tx('Find a champion', 'Tìm tướng')} placeholder={tx('Find a champion…', 'Tìm tướng…')} type="search" />
              <div className="ra-roster" aria-label={tx('Practice roster', 'Danh sách tướng luyện tập')}>
                {available.map((champion) => {
                  const chosen = targetIds.includes(champion.id);
                  return (
                    <button
                      className="ra-roster-tile"
                      style={{ borderBottomColor: getCostColor(champion.cost).border }}
                      key={champion.id}
                      type="button"
                      aria-pressed={chosen}
                      disabled={!chosen && mode !== 'reroll' && targetIds.length === MAX_TARGETS}
                      onClick={() => toggleTarget(champion.id)}
                    >
                      <AcademyArtwork rules={rules} id={champion.id} cost={champion.cost} type="square" className="ra-art" />
                      <span>{name(champion.id)}</span>
                      {chosen ? <CheckIcon className="size-3" /> : <PlusIcon className="size-3" />}
                    </button>
                  );
                })}
                {available.length === 0 && <p className="ra-setting-help">{tx('No champions match.', 'Không tìm thấy tướng.')}</p>}
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
