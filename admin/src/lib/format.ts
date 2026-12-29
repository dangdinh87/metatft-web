import { dayStart, vnDate } from '../../server/store';

export { clock, dayMonth, dec, lasting, num, when } from '../../server/words';
const vi = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', ...o });
const weekdayShort = vi({ weekday: 'short' });
const long = vi({ weekday: 'long', day: 'numeric', month: 'long' });
export const at = (day: string) => new Date(dayStart(day) + 12 * 3_600_000);
/** "T2", "CN" */
export const weekday = (day: string) => weekdayShort.format(at(day)).replace(/^Thứ /, 'T');
export const longDay = (day: string) => long.format(at(day)).replace(/^./, (c) => c.toUpperCase());
export const pct = (x: number, digits = 0) => `${(x * 100).toLocaleString('vi-VN', { maximumFractionDigits: digits })}%`;
/** 12.480 → "12,5K": chart axes and small places only */
export const short = (n: number) => (n >= 1e6 ? `${(n / 1e6).toLocaleString('vi-VN', { maximumFractionDigits: 1 })}M` : n >= 1e4 ? `${(n / 1e3).toLocaleString('vi-VN', { maximumFractionDigits: n >= 1e5 ? 0 : 1 })}K` : Math.round(n).toLocaleString('vi-VN'));

const regions = new Intl.DisplayNames('vi', { type: 'region' });
export const country = (code: string) => { try { return regions.of(code) ?? code; } catch { return 'Không rõ'; } };

export interface Change {
  text: string;
  dir: 'up' | 'down' | 'same';
}
/** Words, not a bare percentage (`than` empty: the list itself says what it compares with); small counts are written out because a percentage of 8 means nothing */
export function change(now: number, before: number | null, than: string): Change | null {
  if (before === null) return null;
  const dir = now === before ? 'same' : now > before ? 'up' : 'down';
  if (before < 30) return { dir, text: than ? `${than} ${Math.round(before).toLocaleString('vi-VN')}` : `từ ${Math.round(before).toLocaleString('vi-VN')}` };
  const p = Math.abs(now / before - 1);
  if (p < 0.005) return { dir: 'same', text: than ? `bằng ${than}` : 'như cũ' };
  if (!than) return { dir, text: pct(p) };
  return { dir, text: `${dir === 'up' ? 'hơn' : 'kém'} ${pct(p)} so với ${than}` };
}
export { vnDate };
