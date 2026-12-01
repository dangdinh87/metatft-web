/**
 * Set 19 "Nhạc Hội Muôn Màu" (Prismatic Tour) launch timing. Pure: shared by the landing page,
 * the home teaser and nothing else, so a date change is a one-line edit here.
 */

/** Goes live on 2 Dec 2026. The countdown targets the start of that day, Vietnam time (UTC+7). */
export const SET19_LAUNCH_MS = Date.parse('2026-12-02T00:00:00+07:00');

/**
 * Riot gives the launch day, not an hour, and regions patch at different times. During that whole
 * day (Vietnam time) we say "launches today", and only "live" from the next day on.
 */
export const SET19_LAUNCH_DAY_END_MS = SET19_LAUNCH_MS + 24 * 60 * 60 * 1000;
export const isSet19LaunchDay = (now: number) => now >= SET19_LAUNCH_MS && now < SET19_LAUNCH_DAY_END_MS;

/** The home teaser stays up for launch week (one week after release), then removes itself. */
export const SET19_TEASER_END_MS = Date.parse('2026-12-09T00:00:00+07:00');

/** Launch day as shown to readers. */
export const SET19_LAUNCH_LABEL = { vi: '2/12/2026', en: 'Dec 2, 2026' } as const;

export interface CountdownParts {
  /** true once the launch moment has passed */
  launched: boolean;
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
}

export function countdownParts(now: number, target: number = SET19_LAUNCH_MS): CountdownParts {
  const left = target - now;
  if (left <= 0) return { launched: true, days: 0, hours: 0, minutes: 0, seconds: 0 };
  const total = Math.floor(left / 1000);
  return {
    launched: false,
    days: Math.floor(total / 86400),
    hours: Math.floor((total % 86400) / 3600),
    minutes: Math.floor((total % 3600) / 60),
    seconds: total % 60,
  };
}
