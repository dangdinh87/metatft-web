import { tx } from '../lib/i18n/tx';

/**
 * Short relative time for "data updated" labels: "vừa xong", "12 phút trước", "3 giờ trước", "2 ngày trước".
 * Returns null for a missing or unparseable timestamp so callers can hide the label.
 */
export function formatTimeAgo(iso: string | null | undefined, _lang: 'vi' | 'en', now = Date.now()): string | null {
  if (!iso) return null;
  const then = Date.parse(iso);
  if (!Number.isFinite(then)) return null;
  const min = Math.max(0, Math.round((now - then) / 60_000));
  if (min < 1) return tx('just now', 'vừa xong');
  if (min < 60) return tx('{min} min ago', '{min} phút trước', { min });
  const hours = Math.round(min / 60);
  if (hours < 24) return tx('{hours} h ago', '{hours} giờ trước', { hours });
  const days = Math.round(hours / 24);
  return tx('{days} d ago', '{days} ngày trước', { days });
}
