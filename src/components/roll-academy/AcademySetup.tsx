import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useReducedMotion } from 'framer-motion';
import { tx } from '../../lib/i18n/tx';
import { comparisonKey } from '../../lib/roll-academy/report';
import { buildDailyScenario, buildScenario, dailyDate } from '../../lib/roll-academy/scenarios';
import type { AcademyChampion, AcademyRules, LobbyPreset } from '../../lib/roll-academy/types';
import { AdvancedSetup } from './AdvancedSetup';
import { ChallengeConfig } from './ChallengeConfig';
import { ChallengeModal } from './ChallengeModal';
import { ChallengeTiles, type TileCue } from './ChallengeTiles';
import { DailyHero } from './DailyHero';
import { challengeById, challengeText, type ChallengeId } from './challenge-catalog';
import { challengeState, importedTargets, initialSetup, MAX_TARGETS, type AcademyPreset, type SetupState } from './challenge-state';
import { findAcademyRecord, readAcademyRecords, type HistoryEntry } from './academy-storage';
import { BadgeShelf } from './academy-badges';
import { RealisticSetup } from './RealisticSetup';
import type { BadgeProgress } from '../../lib/roll-academy/achievements';
import './challenge-picker.css';
import './challenge-config.css';

export type { AcademyPreset } from './challenge-state';
type Scenario = ReturnType<typeof buildScenario>;

const LEAVE_MS = 250;
const REACTION_REFRESH_MS = { easy: 4200, standard: 3000, hard: 2100 } as const;

export function AcademySetup({ rules, roster, preset, previous, previousHighlight, preloading, history, badges, onStart, onCue }: {
  rules: AcademyRules;
  roster: readonly AcademyChampion[];
  preset?: AcademyPreset;
  previous: Scenario | null;
  previousHighlight: boolean;
  preloading: boolean;
  history: readonly HistoryEntry[];
  badges: BadgeProgress['earned'];
  onStart: (scenario: Scenario, highlight: boolean) => void;
  /** Tile hover / press feedback (the page plays its sound cues here when sound is on). */
  onCue?: (cue: TileCue) => void;
}) {
  const reduced = useReducedMotion();
  const [opening] = useState(() => initialSetup(rules, roster, preset, previous, previousHighlight));
  const [selected, setSelected] = useState<ChallengeId>(opening.id);
  const [state, setState] = useState<SetupState>(opening.state);
  const [day, setDay] = useState(() => dailyDate());
  const [error, setError] = useState('');
  const [leaving, setLeaving] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [opener, setOpener] = useState<HTMLElement | null>(null);
  const timer = useRef(0);
  /** What the modal opened with, so Cancel puts it back. */
  const entry = useRef<SetupState>(opening.state);
  const def = challengeById(selected);
  const linked = useMemo(() => importedTargets(roster, preset), [roster, preset]);

  const daily = useMemo(() => buildDailyScenario(rules, roster, day), [rules, roster, day]);
  const best = useMemo(() => {
    const fromHistory = history.reduce<number | null>((top, entry) => (
      entry.mode === 'daily' && entry.score !== null && dailyDate(entry.date) === day ? Math.max(top ?? 0, entry.score) : top
    ), null);
    // The record store outlives the 20-run history: today's best stays even after many other runs
    const record = findAcademyRecord(readAcademyRecords(), comparisonKey(daily), rules.version);
    const fromRecord = record && dailyDate(record.date) === day ? record.best : null;
    return fromHistory === null ? fromRecord : fromRecord === null ? fromHistory : Math.max(fromHistory, fromRecord);
  }, [history, day, daily, rules.version]);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  const set = useCallback((patch: Partial<SetupState>) => {
    setError('');
    setState((current) => ({ ...current, ...patch }));
  }, []);

  /** A tile opens its setup modal. The tile the page opened on keeps the state it was seeded with (last run or linked comp). */
  const openChallenge = (id: ChallengeId, from: HTMLElement) => {
    const next = id === selected ? state : challengeState(challengeById(id), roster, linked);
    entry.current = next;
    setSelected(id);
    setState(next);
    setError('');
    setOpener(from);
    setModalOpen(true);
  };

  const cancel = useCallback(() => {
    setModalOpen(false);
    setError('');
    setState(entry.current);
  }, []);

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
        setError(tx('Could not start. Try again.', 'Không bắt đầu được. Thử lại nhé.'));
      }
    };
    if (reduced) { run(); return; }
    setLeaving(true);
    timer.current = window.setTimeout(run, LEAVE_MS);
  };

  const startDaily = () => launch(daily, false);

  const start = () => {
    if (state.targetIds.length === 0) {
      setError(tx('Pick at least one target.', 'Chọn ít nhất 1 tướng mục tiêu.'));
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
      setModalOpen(false);
      launch(fixture, state.highlight && state.difficulty !== 'hard');
    } catch {
      setError(tx('Those numbers do not fit. Check gold, time and owned copies.', 'Số liệu chưa hợp lệ. Xem lại vàng, thời gian và số bản đang có.'));
    }
  };

  const costOf = new Map(roster.map((champion) => [champion.id, champion.cost]));
  const absent = state.targetIds.filter((id) => rules.oddsByLevel[state.level]?.[(costOf.get(id) ?? 1) - 1] === 0);

  return (
    <div className="ra-setup" data-leaving={leaving}>
      <DailyHero day={day} scenario={daily} rules={rules} best={best} disabled={preloading || leaving}
        onPlay={startDaily} onRollover={() => setDay(dailyDate())} />
      <h2 className="ra-section-heading font-tft-display">{tx('Roll-only challenges', 'Bài luyện chỉ roll')}</h2>
      <ChallengeTiles onOpen={openChallenge} onCue={onCue} />
      <RealisticSetup rules={rules} roster={roster} disabled={preloading || leaving} onStart={launch} onCue={onCue} />
      <BadgeShelf earned={badges} />
      {error && !modalOpen && <p role="alert" className="ra-error">{error}</p>}
      <ChallengeModal open={modalOpen} head={{ id: def.id, ...challengeText(def.id), difficulty: def.difficulty, art: def.art, artFocus: def.artFocus }} opener={opener} startDisabled={preloading || leaving} onStart={start} onCancel={cancel}>
        <ChallengeConfig def={def} state={state} set={set} rules={rules} roster={roster} preset={preset} absent={absent}
          error={error} preparing={preloading} onToggleTarget={toggleTarget} />
        <AdvancedSetup def={def} state={state} set={set} rules={rules} roster={roster} onLobby={changeLobby} />
      </ChallengeModal>
    </div>
  );
}
