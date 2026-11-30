import type { buildReport } from '../../lib/roll-academy/report';
import type { createSession } from '../../lib/roll-academy/engine';

export type Shortcut = 'refresh' | 'sell' | 'buyXp' | 'assign';
export type Arena = 'dusk' | 'ember' | 'glacier';
export type Quality = 'low' | 'medium' | 'high';
export interface AcademySettings {
  shortcuts: Record<Shortcut, string>;
  sound: boolean;
  masterVolume: number;
  sfxVolume: number;
  effects: boolean;
  quality: Quality;
  arena: Arena;
}

export const DEFAULT_SETTINGS: AcademySettings = {
  shortcuts: { refresh: 'KeyD', sell: 'KeyE', buyXp: 'KeyF', assign: 'KeyW' },
  sound: false,
  masterVolume: 0.65,
  sfxVolume: 0.8,
  quality: 'medium',
  arena: 'dusk',
  effects: true,
};

const SETTINGS_KEY = 'metatft:roll-academy:settings:v1';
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

export function readAcademySettings(): AcademySettings {
  const stored = readStorage(SETTINGS_KEY) as Partial<AcademySettings> | null;
  const shortcuts = {
    refresh: stored?.shortcuts?.refresh ?? DEFAULT_SETTINGS.shortcuts.refresh,
    sell: stored?.shortcuts?.sell ?? DEFAULT_SETTINGS.shortcuts.sell,
    buyXp: stored?.shortcuts?.buyXp ?? DEFAULT_SETTINGS.shortcuts.buyXp,
    assign: stored?.shortcuts?.assign ?? DEFAULT_SETTINGS.shortcuts.assign,
  };
  const codes = Object.values(shortcuts);
  if (!codes.every((code) => typeof code === 'string' && canAssignKey(code)) || new Set(codes).size !== codes.length) {
    // V1 reserved only three keys. Preserve those if W was already assigned.
    const legacy = [shortcuts.refresh, shortcuts.sell, shortcuts.buyXp];
    if (legacy.every((code) => typeof code === 'string' && canAssignKey(code)) && new Set(legacy).size === 3) {
      shortcuts.assign = ['KeyW', 'KeyR', 'KeyT', 'KeyY'].find((key) => !legacy.includes(key))!;
    } else Object.assign(shortcuts, DEFAULT_SETTINGS.shortcuts);
  }
  const volume = (input: number | undefined, fallback: number) =>
    typeof input === 'number' && Number.isFinite(input) ? Math.min(1, Math.max(0, input)) : fallback;
  return {
    shortcuts,
    sound: stored?.sound === true,
    masterVolume: volume(stored?.masterVolume, DEFAULT_SETTINGS.masterVolume),
    sfxVolume: volume(stored?.sfxVolume, DEFAULT_SETTINGS.sfxVolume),
    quality: stored?.quality === 'low' || stored?.quality === 'high' ? stored.quality : 'medium',
    arena: stored?.arena === 'ember' || stored?.arena === 'glacier' ? stored.arena : 'dusk',
    effects: stored?.effects !== false,
  };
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

export function recordAcademySession(id: string, session: Session, report: Report): HistoryEntry[] {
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
    comparison: JSON.stringify({ ...session.scenario, seed: undefined }),
  };
  const next = [entry, ...entries.filter((stored) => stored.id !== id)].slice(0, HISTORY_LIMIT);
  writeStorage(HISTORY_KEY, next);
  return next;
}
