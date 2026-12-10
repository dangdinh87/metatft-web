import {
  BADGE_IDS, CHALLENGE_KEYS, emptyBadgeProgress, evaluateRun, type BadgeId, type BadgeProgress, type RunFacts,
} from '../../lib/roll-academy/achievements';
import { DEFAULT_ARENA_ID, isArenaId } from '../../lib/roll-academy/arenas';
import { comparisonKey, type buildReport } from '../../lib/roll-academy/report';
import type { createSession } from '../../lib/roll-academy/engine';
import { hashSeed } from '../../lib/roll-academy/seed';
import { TACTICIANS, isTacticianId } from '../../lib/roll-academy/tacticians';
import { isMusicTrackId, type MusicTrackId } from './academy-music';

export type Shortcut = 'refresh' | 'sell' | 'buyXp' | 'assign';
export type Quality = 'low' | 'medium' | 'high';
export type AcademyLayout = 'immersive' | 'training';
export interface AcademySettings {
  shortcuts: Record<Shortcut, string>;
  /** Master switch: nothing plays (effects or music) while this is off. */
  sound: boolean;
  masterVolume: number;
  sfxVolume: number;
  musicVolume: number;
  music: boolean;
  musicTrack: MusicTrackId;
  effects: boolean;
  quality: Quality;
  layout: AcademyLayout;
  /** Default Academy arena or a cosmetic arena ID from arenas.json. */
  arena: string;
  /** Little Legend id from tacticians.json shown on the player's lobby row. */
  tacticianId: string;
  showOdds: boolean;
  showSellValue: boolean;
  highlightTargets: boolean;
}

export const DEFAULT_SETTINGS: AcademySettings = {
  shortcuts: { refresh: 'KeyD', sell: 'KeyE', buyXp: 'KeyF', assign: 'KeyW' },
  sound: false,
  masterVolume: 0.65,
  sfxVolume: 0.8,
  musicVolume: 0.5,
  music: true,
  musicTrack: 'chill',
  quality: 'medium',
  layout: 'training',
  arena: DEFAULT_ARENA_ID,
  tacticianId: TACTICIANS[0].id,
  effects: true,
  showOdds: true,
  showSellValue: true,
  highlightTargets: true,
};

export const SETTINGS_KEY = 'metatft:roll-academy:settings:v2';
/** Read once to carry a player's old choices over; never written again. */
export const LEGACY_SETTINGS_KEY = 'metatft:roll-academy:settings:v1';
const HISTORY_KEY = 'metatft:roll-academy:history:v1';
const HISTORY_LIMIT = 20;

type Session = ReturnType<typeof createSession>;
type Report = ReturnType<typeof buildReport>;

export interface HistoryEntry {
  id: string;
  date: number;
  version: string;
  mode: Session['scenario']['mode'];
  lobby: Session['scenario']['lobby'];
  score: Report['score'];
  completionPct: number;
  rolls: number;
  comparison?: string;
}

export function canAssignKey(code: string): boolean {
  return /^Key[A-Z]$|^Digit[0-9]$/.test(code);
}

export function keyLabel(code: string): string {
  return code.replace(/^Key|^Digit/, '');
}

export function keyboardTargetIsEditable(target: EventTarget | null): boolean {
  return target instanceof Element && Boolean(target.closest('input, textarea, select, [contenteditable], [role="combobox"]'));
}

function readStorage(key: string): unknown {
  try {
    const item = globalThis.localStorage.getItem(key);
    return item === null ? null : JSON.parse(item);
  } catch {
    return null;
  }
}

function writeStorage(key: string, value: unknown): void {
  try {
    globalThis.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // The active session still works when browser storage is full or unavailable.
  }
}

const record = (value: unknown): Record<string, unknown> | null =>
  typeof value === 'object' && value !== null && !Array.isArray(value) ? value as Record<string, unknown> : null;

const volume = (input: unknown, fallback: number) =>
  typeof input === 'number' && Number.isFinite(input) ? Math.min(1, Math.max(0, input)) : fallback;

function readShortcuts(input: unknown): Record<Shortcut, string> {
  const stored = record(input);
  const pick = (action: Shortcut) => {
    const code = stored?.[action];
    return typeof code === 'string' ? code : DEFAULT_SETTINGS.shortcuts[action];
  };
  const shortcuts = { refresh: pick('refresh'), sell: pick('sell'), buyXp: pick('buyXp'), assign: pick('assign') };
  const codes = Object.values(shortcuts);
  if (codes.every(canAssignKey) && new Set(codes).size === codes.length) return shortcuts;
  // V1 reserved only three keys. Preserve those if W was already assigned.
  const legacy = [shortcuts.refresh, shortcuts.sell, shortcuts.buyXp];
  if (legacy.every(canAssignKey) && new Set(legacy).size === 3) {
    return { ...shortcuts, assign: ['KeyW', 'KeyR', 'KeyT', 'KeyY'].find((key) => !legacy.includes(key))! };
  }
  return { ...DEFAULT_SETTINGS.shortcuts };
}

/**
 * Builds settings from whatever storage held. Every field is validated on its own, so one bad value (or a
 * corrupt blob, or a v1 record from the old release) can never throw or take the other choices down with it.
 * v2 wins over v1; a v1-only profile keeps its keys, volumes, quality and effects and starts with music off
 * (the player never opted in to it) and the default arena (v1 arenas were abstract palettes, not maps).
 */
export function parseAcademySettings(v2: unknown, v1: unknown = null): AcademySettings {
  const current = record(v2);
  const stored = current ?? record(v1);
  const fromV1 = !current;
  const flag = (key: string, fallback: boolean) => {
    const value = stored?.[key];
    return typeof value === 'boolean' ? value : fallback;
  };
  const quality = stored?.quality;
  const layout = stored?.layout;
  return {
    shortcuts: readShortcuts(stored?.shortcuts),
    sound: stored?.sound === true,
    masterVolume: volume(stored?.masterVolume, DEFAULT_SETTINGS.masterVolume),
    sfxVolume: volume(stored?.sfxVolume, DEFAULT_SETTINGS.sfxVolume),
    musicVolume: volume(stored?.musicVolume, DEFAULT_SETTINGS.musicVolume),
    music: fromV1 && stored ? false : flag('music', DEFAULT_SETTINGS.music),
    musicTrack: isMusicTrackId(stored?.musicTrack) ? stored.musicTrack : DEFAULT_SETTINGS.musicTrack,
    quality: quality === 'low' || quality === 'high' ? quality : 'medium',
    layout: layout === 'training' || layout === 'immersive' ? layout : DEFAULT_SETTINGS.layout,
    arena: isArenaId(stored?.arena) ? stored.arena : DEFAULT_SETTINGS.arena,
    tacticianId: isTacticianId(stored?.tacticianId) ? stored.tacticianId : DEFAULT_SETTINGS.tacticianId,
    effects: flag('effects', true),
    showOdds: flag('showOdds', true),
    showSellValue: flag('showSellValue', true),
    highlightTargets: flag('highlightTargets', DEFAULT_SETTINGS.highlightTargets),
  };
}

export function readAcademySettings(): AcademySettings {
  return parseAcademySettings(readStorage(SETTINGS_KEY), readStorage(LEGACY_SETTINGS_KEY));
}

export function writeAcademySettings(value: AcademySettings): void {
  writeStorage(SETTINGS_KEY, value);
}

function isHistoryEntry(value: unknown): value is HistoryEntry {
  if (typeof value !== 'object' || value === null) return false;
  const entry = value as Partial<HistoryEntry>;
  return typeof entry.id === 'string' && entry.id.length <= 120
    && typeof entry.version === 'string' && entry.version.length <= 80
    && typeof entry.date === 'number' && Math.abs(entry.date) <= 8.64e15
    && (entry.score === null || (typeof entry.score === 'number' && Number.isFinite(entry.score)))
    && typeof entry.completionPct === 'number' && Number.isFinite(entry.completionPct)
    && typeof entry.rolls === 'number' && Number.isFinite(entry.rolls)
    && (entry.comparison === undefined || (typeof entry.comparison === 'string' && entry.comparison.length <= 8192))
    && typeof entry.mode === 'string' && typeof entry.lobby === 'string';
}

export function readAcademyHistory(): HistoryEntry[] {
  const stored = readStorage(HISTORY_KEY);
  return Array.isArray(stored) ? stored.filter(isHistoryEntry).slice(0, HISTORY_LIMIT) : [];
}

const RECORDS_KEY = 'metatft:roll-academy:records:v1';
/** Distinct challenges remembered; the oldest-touched record goes first. Each record is ~100 bytes. */
const RECORDS_LIMIT = 300;

/**
 * Best score per challenge (same rules, any seed), kept apart from the 20-run history so a record survives
 * twenty other runs. `before` is the best prior to the run `runId`, so the report of that run can still
 * say "new record" after the record was written.
 */
export interface AcademyRecord {
  /** Short hash of the comparison key (the full key can be kilobytes). */
  key: string;
  version: string;
  best: number;
  date: number;
  runId: string;
  before: number | null;
}

/** 64-bit hash of a comparison key, as two base-36 halves. */
export function recordKey(comparison: string): string {
  return `${hashSeed(comparison).toString(36)}.${hashSeed(`${comparison}#`).toString(36)}`;
}

function isAcademyRecord(value: unknown): value is AcademyRecord {
  const entry = record(value);
  return Boolean(entry)
    && typeof entry!.key === 'string' && entry!.key.length <= 40
    && typeof entry!.version === 'string' && entry!.version.length <= 80
    && typeof entry!.best === 'number' && Number.isFinite(entry!.best)
    && typeof entry!.date === 'number' && Number.isFinite(entry!.date)
    && typeof entry!.runId === 'string' && entry!.runId.length <= 120
    && (entry!.before === null || (typeof entry!.before === 'number' && Number.isFinite(entry!.before)));
}

export function readAcademyRecords(): AcademyRecord[] {
  const stored = readStorage(RECORDS_KEY);
  return Array.isArray(stored) ? stored.filter(isAcademyRecord).slice(0, RECORDS_LIMIT) : [];
}

/** Pure: folds one scored run into the records (most recently played first). Unscored runs change nothing. */
export function foldAcademyRecord(
  records: readonly AcademyRecord[],
  run: { comparison: string; version: string; score: number | null; runId: string; date: number },
): AcademyRecord[] {
  if (run.score === null) return [...records];
  const key = recordKey(run.comparison);
  const found = records.find((entry) => entry.key === key && entry.version === run.version);
  // Storing the same run twice keeps the best it was measured against
  const before = found ? (found.runId === run.runId ? found.before : found.best) : null;
  const best = Math.max(run.score, before ?? -Infinity);
  const next: AcademyRecord = {
    key, version: run.version, best, runId: run.runId, before,
    date: found && found.runId !== run.runId && found.best >= run.score ? found.date : run.date,
  };
  return [next, ...records.filter((entry) => entry !== found)].slice(0, RECORDS_LIMIT);
}

/** The stored record for a challenge under these rules, if any. */
export function findAcademyRecord(records: readonly AcademyRecord[], comparison: string, version: string): AcademyRecord | undefined {
  const key = recordKey(comparison);
  return records.find((entry) => entry.key === key && entry.version === version);
}

/** Best score on this challenge before the run `runId`; the overall best when `runId` is not the run that set the record. */
export function bestBeforeRun(records: readonly AcademyRecord[], comparison: string, version: string, runId?: string): number | null {
  const found = findAcademyRecord(records, comparison, version);
  if (!found) return null;
  return runId !== undefined && found.runId === runId ? found.before : found.best;
}

export function recordAcademySession(id: string, session: Session, report: Report): HistoryEntry[] {
  const comparison = comparisonKey(session.scenario);
  writeStorage(RECORDS_KEY, foldAcademyRecord(readAcademyRecords(), {
    comparison, version: session.rules.version, score: report.score, runId: id, date: Date.now(),
  }));
  const entries = readAcademyHistory();
  const entry: HistoryEntry = {
    id,
    date: Date.now(),
    version: session.rules.version,
    mode: session.scenario.mode,
    lobby: session.scenario.lobby,
    score: report.score,
    completionPct: report.completionPct,
    rolls: report.rolls,
    // Compare runs by their rules, not the random seed (a fresh seed per start would never match)
    comparison,
  };
  const next = [entry, ...entries.filter((stored) => stored.id !== id)].slice(0, HISTORY_LIMIT);
  writeStorage(HISTORY_KEY, next);
  return next;
}

const BADGES_KEY = 'metatft:roll-academy:badges:v1';

/** Badge progress from whatever storage held: every field is checked on its own, junk falls back to nothing earned. */
export function parseBadgeProgress(input: unknown): BadgeProgress {
  const stored = record(input);
  const progress = emptyBadgeProgress();
  const earned = record(stored?.earned);
  for (const id of BADGE_IDS) {
    const time = earned?.[id];
    if (typeof time === 'number' && Number.isFinite(time)) progress.earned[id] = time;
  }
  if (Array.isArray(stored?.dailyDays)) {
    const days = stored.dailyDays.filter((day): day is string => typeof day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(day));
    progress.dailyDays = [...new Set(days)].sort().slice(-30);
  }
  if (Array.isArray(stored?.cleared)) {
    progress.cleared = CHALLENGE_KEYS.filter((key) => (stored.cleared as unknown[]).includes(key));
  }
  return progress;
}

export function readAcademyBadges(): BadgeProgress {
  return parseBadgeProgress(readStorage(BADGES_KEY));
}

/** Folds a finished run into the stored badge progress; returns the new progress and the badges it unlocked. */
export function recordAcademyBadges(run: RunFacts, now = Date.now()): { progress: BadgeProgress; unlocked: BadgeId[] } {
  const before = readAcademyBadges();
  const result = evaluateRun(before, run, now);
  if (result.progress !== before) writeStorage(BADGES_KEY, result.progress);
  return result;
}
