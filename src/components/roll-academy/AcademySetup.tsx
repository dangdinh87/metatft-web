import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useReducedMotion } from 'framer-motion';
import { tx } from '../../lib/i18n/tx';
import { buildDailyScenario, buildScenario } from '../../lib/roll-academy/scenarios';
import type { AcademyChampion, AcademyRules, LobbyPreset } from '../../lib/roll-academy/types';
import { AdvancedSetup } from './AdvancedSetup';
import { ChallengeConfig } from './ChallengeConfig';
import { ChallengeTiles } from './ChallengeTiles';
import { DailyHero, utcDay } from './DailyHero';
import { challengeById, type ChallengeId } from './challenge-catalog';
import { challengeState, importedTargets, initialSetup, MAX_TARGETS, type AcademyPreset, type SetupState } from './challenge-state';
import type { HistoryEntry } from './academy-storage';
import './challenge-picker.css';
import './challenge-config.css';

export type { AcademyPreset } from './challenge-state';
type Scenario = ReturnType<typeof buildScenario>;

const LEAVE_MS = 250;
const REACTION_REFRESH_MS = { easy: 4200, standard: 3000, hard: 2100 } as const;

export function AcademySetup({ rules, roster, preset, previous, previousHighlight, preloading, history, onStart }: {
  rules: AcademyRules;
  roster: readonly AcademyChampion[];
  preset?: AcademyPreset;
  previous: Scenario | null;
  previousHighlight: boolean;
  preloading: boolean;
  history: readonly HistoryEntry[];
  onStart: (scenario: Scenario, highlight: boolean) => void;
}) {
  const reduced = useReducedMotion();
  const [opening] = useState(() => initialSetup(rules, roster, preset, previous, previousHighlight));
  const [selected, setSelected] = useState<ChallengeId>(opening.id);
  const [state, setState] = useState<SetupState>(opening.state);
  const [day, setDay] = useState(utcDay);
  const [error, setError] = useState('');
  const [leaving, setLeaving] = useState(false);
  const timer = useRef(0);
  const config = useRef<HTMLDivElement>(null);
  const def = challengeById(selected);
  const linked = useMemo(() => importedTargets(roster, preset), [roster, preset]);

  const daily = useMemo(() => buildDailyScenario(rules, roster, day), [rules, roster, day]);
  const best = history.reduce<number | null>((top, entry) => (
    entry.mode === 'daily' && entry.score !== null && utcDay(entry.date) === day ? Math.max(top ?? 0, entry.score) : top
  ), null);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  const set = useCallback((patch: Partial<SetupState>) => {
    setError('');
    setState((current) => ({ ...current, ...patch }));
  }, []);

  const select = (id: ChallengeId, byPointer: boolean) => {
    if (id === selected) return;
    setSelected(id);
    setError('');
    setState(challengeState(challengeById(id), roster, linked));
    // On a phone the strip sits below the fold: bring it (and Start) within thumb reach.
    if (byPointer && window.matchMedia('(max-width: 760px)').matches) {
      requestAnimationFrame(() => config.current?.scrollIntoView({ block: 'nearest', behavior: reduced ? 'auto' : 'smooth' }));
    }
  };

  const changeLobby = (lobby: LobbyPreset) => {
    const seconds = lobby === 'free' && def.mode !== 'reaction' ? 0 : lobby !== 'free' && state.seconds === 0 ? 45 : state.seconds;
    set({ lobby, seconds });
  };

  const toggleTarget = (id: string) => {
    const { targetIds } = state;
    if (targetIds.includes(id)) set({ targetIds: targetIds.filter((target) => target !== id) });
    else if (def.mode === 'reroll') set({ targetIds: [id] });
    else if (targetIds.length < MAX_TARGETS) set({ targetIds: [...targetIds, id] });
  };

  const launch = (scenario: Scenario, highlight: boolean) => {
    if (leaving) return;
    const run = () => {
      try {
        onStart(scenario, highlight);
      } catch {
        setLeaving(false);
        setError(tx('Could not start this exercise.', 'Không thể bắt đầu bài tập này.'));
      }
    };
    if (reduced) { run(); return; }
    setLeaving(true);
    timer.current = window.setTimeout(run, LEAVE_MS);
  };

  const startDaily = () => launch(daily, false);

  const start = () => {
    if (state.targetIds.length === 0) {
      setError(tx('Choose at least one target.', 'Chọn ít nhất một tướng mục tiêu.'));
      return;
    }
    const contesting = state.lobby === 'contested' || state.lobby === 'custom' || state.lobby === 'dynamic';
    try {
      const fixture = buildScenario(rules, {
        mode: def.mode,
        lobby: state.lobby,
        difficulty: state.difficulty,
        level: state.level,
        gold: state.gold,
        targetIds: state.targetIds,
        targetStars: state.stars,
        ownedCopies: Object.fromEntries(state.targetIds.map((id) => [id, state.ownedCopies[id] ?? 0])),
        removedCopies: state.lobby === 'custom' ? state.removedCopies : {},
        durationMs: state.seconds === 0 ? null : state.seconds * 1_000,
        opponentCount: contesting ? state.contesting : undefined,
        autoRefreshMs: def.mode === 'reaction' ? REACTION_REFRESH_MS[state.difficulty] : undefined,
        progressive: def.mode === 'reaction' && state.progressive,
        seed: state.seed.trim() || globalThis.crypto.getRandomValues(new Uint32Array(1))[0].toString(36),
      });
      setError('');
      launch(fixture, state.highlight && state.difficulty !== 'hard');
    } catch {
      setError(tx('Check the starting gold, time and copy limits for this exercise.', 'Kiểm tra vàng, thời gian và số bản sao đã chọn cho bài tập.'));
    }
  };

  const costOf = new Map(roster.map((champion) => [champion.id, champion.cost]));
  const absent = state.targetIds.filter((id) => rules.oddsByLevel[state.level]?.[(costOf.get(id) ?? 1) - 1] === 0);

  return (
    <div className="ra-setup" data-leaving={leaving}>
      <DailyHero day={day} scenario={daily} rules={rules} best={best} disabled={preloading || leaving}
        onPlay={startDaily} onRollover={() => setDay(utcDay())} />
      <ChallengeTiles selected={selected} onSelect={select} onStart={start} />
      <div className="ra-config-wrap" ref={config}>
        <ChallengeConfig def={def} state={state} set={set} rules={rules} roster={roster} preset={preset} absent={absent}
          error={error} disabled={preloading || leaving} preparing={preloading} onToggleTarget={toggleTarget} onStart={start} />
      </div>
      <AdvancedSetup def={def} state={state} set={set} rules={rules} roster={roster} onLobby={changeLobby} />
    </div>
  );
}
