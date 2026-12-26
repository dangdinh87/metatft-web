/**
 * The comp the player is on: the last one whose game code they copied, kept in localStorage on this device only.
 *
 * About half of the people who open a comp copy its code (counted 24–26/12/2026). They take it into the game, and mid game
 * they come back for its level boards, items and positions, which used to mean finding the comp again.
 */
import { findCompOrMergeHome } from './comp-merge-home';

const KEY = 'metatft:playing-comp';
const HOUR = 3_600_000;
/** A session of a few games on one comp. Later it is a comp they played, and the strip was in the way of picking the next */
const KEEP_MS = 3 * HOUR;

export interface PlayingComp {
  id: string;
  /** When the code was copied (ms) */
  at: number;
}

export function parsePlayingComp(raw: string | null, now: number): PlayingComp | null {
  if (!raw) return null;
  try {
    const v = JSON.parse(raw) as Partial<PlayingComp> | null;
    if (typeof v?.id !== 'string' || typeof v.at !== 'number') return null;
    const age = now - v.at;
    return age >= 0 && age <= KEEP_MS ? { id: v.id, at: v.at } : null;
  } catch {
    return null;
  }
}

/** The comp in the list on screen: under its own id, inside the one it was folded into, or among the bài dị */
export function resolvePlayingComp<T extends { id: string; mergedIds?: string[] }>(
  id: string,
  comps: readonly T[],
  offbeat: readonly T[]
): T | undefined {
  return findCompOrMergeHome(comps, id) ?? offbeat.find((c) => c.id === id);
}

export function readPlayingComp(): PlayingComp | null {
  try {
    const raw = window.localStorage.getItem(KEY);
    const playing = parsePlayingComp(raw, Date.now());
    // Past its session (or broken): off the device too, as /legal#privacy says
    if (raw && !playing) window.localStorage.removeItem(KEY);
    return playing;
  } catch {
    return null; // storage blocked
  }
}

export function rememberPlayingComp(id: string): void {
  try {
    window.localStorage.setItem(KEY, JSON.stringify({ id, at: Date.now() } satisfies PlayingComp));
  } catch {
    /* storage blocked or full: no strip next time */
  }
}

export function forgetPlayingComp(): void {
  try {
    window.localStorage.removeItem(KEY);
  } catch {
    /* storage blocked */
  }
}
