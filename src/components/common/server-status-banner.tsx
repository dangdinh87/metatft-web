import { useEffect, useState } from 'react';
import { tx } from '../../lib/i18n/tx';
import type { SiteLang } from '../../lib/seo/site-config';
import type { RegionCode } from '../../types/tft';
import { formatTimeAgo } from '../../utils/timeAgo';

/** One notice as /api/tft/server-status returns it (src/lib/riot/server-status.ts) */
interface ServerStatusNotice {
  id: number;
  kind: 'maintenance' | 'incident';
  level: string;
  title: string;
  body?: string;
  updatedAt?: string;
}

const DISMISSED_KEY = 'metatft:dismissed-server-status';

/** A notice comes back after it is dismissed only when Riot posts an update to it */
const noticeKey = (region: RegionCode, n: ServerStatusNotice) => `${region}:${n.kind}:${n.id}:${n.updatedAt ?? ''}`;

function readDismissed(): string[] {
  try {
    const raw = JSON.parse(localStorage.getItem(DISMISSED_KEY) || '[]');
    return Array.isArray(raw) ? raw.filter((k): k is string => typeof k === 'string') : [];
  } catch {
    return [];
  }
}

/**
 * Riot's maintenance / incident notices for a server, as a fill band under the nav. Hidden when there
 * is nothing to say or the status can't be fetched. Amber = maintenance or minor incident, red = critical.
 */
export function ServerStatusBanner({ region, lang }: { region: RegionCode; lang: SiteLang }) {
  const [notices, setNotices] = useState<ServerStatusNotice[]>([]);
  const [dismissed, setDismissed] = useState<string[]>(() => (typeof window === 'undefined' ? [] : readDismissed()));

  useEffect(() => {
    let alive = true;
    fetch(`/api/tft/server-status?region=${encodeURIComponent(region)}&lang=${encodeURIComponent(lang)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { notices?: ServerStatusNotice[] } | null) => {
        if (alive) setNotices(Array.isArray(data?.notices) ? data.notices : []);
      })
      .catch(() => {
        if (alive) setNotices([]);
      });
    return () => {
      alive = false;
    };
  }, [region, lang]);

  const visible = notices.filter((n) => !dismissed.includes(noticeKey(region, n)));
  if (visible.length === 0) return null;

  const dismiss = (n: ServerStatusNotice) => {
    // Keep the list short: old keys of past maintenances are useless
    const next = [...dismissed, noticeKey(region, n)].slice(-30);
    setDismissed(next);
    try {
      localStorage.setItem(DISMISSED_KEY, JSON.stringify(next));
    } catch {
      // private mode: dismissed for this page view only
    }
  };

  return (
    <div className="max-w-[1120px] w-full mx-auto px-3 sm:px-5 pt-3 space-y-2" role="status">
      {visible.map((n) => {
        const critical = n.level === 'critical';
        const ago = n.updatedAt ? formatTimeAgo(n.updatedAt, 'vi') : null;
        return (
          <div
            key={noticeKey(region, n)}
            className={`flex items-center gap-3 rounded-[10px] px-3.5 py-2.5 text-[13px] ${
              critical ? 'bg-[#2C1517] text-[#F7C9CB]' : 'bg-[#2A2412] text-[#F5E3B0]'
            }`}
          >
            <span className={`w-2 h-2 rounded-full shrink-0 ${critical ? 'bg-[#F05252]' : 'bg-[#E9C86F]'}`} />
            <p className="min-w-0 flex-1 line-clamp-2">
              <span className={`font-semibold ${critical ? 'text-[#FFE1E2]' : 'text-[#FFF1CC]'}`}>{n.title}</span>
              {n.body && <span className="opacity-85"> · {n.body}</span>}
            </p>
            {ago && <span className="hidden sm:inline text-[12px] opacity-75 whitespace-nowrap">Riot · {ago}</span>}
            <button
              type="button"
              onClick={() => dismiss(n)}
              aria-label={tx('Dismiss', 'Ẩn thông báo')}
              title={tx('Dismiss', 'Ẩn thông báo')}
              className="w-6 h-6 shrink-0 grid place-items-center rounded-[6px] opacity-70 hover:opacity-100 hover:bg-white/[0.06] cursor-pointer transition-opacity"
            >
              <svg viewBox="0 0 16 16" className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
                <path d="M4 4l8 8M12 4l-8 8" />
              </svg>
            </button>
          </div>
        );
      })}
    </div>
  );
}
