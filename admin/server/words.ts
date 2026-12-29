/** Numbers and times as the admin writes them */
import { DAY, vnDate } from './store';

export const num = (n: number) => Math.round(n).toLocaleString('vi-VN');
export const dec = (n: number, digits = 1) => n.toLocaleString('vi-VN', { maximumFractionDigits: digits });
export const clock = (ms: number) => new Date(ms + 7 * 3_600_000).toISOString().slice(11, 16);
export const dayMonth = (day: string) => `${Number(day.slice(8, 10))}/${Number(day.slice(5, 7))}`;
/** "14:05" today, "14:05 ngày 28/12" otherwise */
export const when = (ms: number, now: number) => (vnDate(ms) === vnDate(now) ? clock(ms) : `${clock(ms)} ngày ${dayMonth(vnDate(ms))}`);
export function lasting(ms: number): string {
  const min = Math.max(0, Math.round(ms / 60_000));
  if (min < 60) return `${min} phút`;
  if (ms < DAY) return `${Math.floor(min / 60)} giờ${min % 60 ? ` ${min % 60} phút` : ''}`;
  return `${Math.floor(ms / DAY)} ngày`;
}
