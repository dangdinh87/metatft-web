import '@fontsource/oswald/latin-700.css';
import '@fontsource/oswald/vietnamese-700.css';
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
            className={`flex items-stretch rounded-[10px] overflow-hidden ${critical ? 'bg-[#24121A]' : 'bg-[#1E1A10]'}`}
          >
            {/* In-game notice: a solid tag (Oswald) names the kind, the message follows */}
            <span
              className={`flex items-center gap-2 px-3 sm:px-3.5 shrink-0 font-['Oswald','Be_Vietnam_Pro',sans-serif] font-bold uppercase tracking-[0.02em] text-[14px] sm:text-[15px] ${
                critical ? 'bg-[#E5484D] text-white' : 'bg-[#E9C86F] text-[#191409]'
              }`}
            >
              {n.kind === 'maintenance' ? <WrenchIcon /> : <AlertIcon />}
              <span className="hidden sm:inline">
                {n.kind === 'maintenance' ? tx('Maintenance', 'Bảo trì') : tx('Incident', 'Sự cố')}
              </span>
            </span>
            <p
              className={`min-w-0 flex-1 px-3 sm:px-3.5 py-2.5 text-[13px] line-clamp-2 ${critical ? 'text-[#F7C9CB]' : 'text-[#F5E3B0]'}`}
            >
              <b className={`font-semibold ${critical ? 'text-[#FFE1E2]' : 'text-[#FFF1CC]'}`}>{n.title}</b>
              {n.body && <span> · {n.body}</span>}
            </p>
            {ago && (
              <span className={`hidden sm:flex items-center text-[12px] opacity-70 whitespace-nowrap ${critical ? 'text-[#F7C9CB]' : 'text-[#F5E3B0]'}`}>
                Riot · {ago}
              </span>
            )}
            <button
              type="button"
              onClick={() => dismiss(n)}
              aria-label={tx('Dismiss', 'Ẩn thông báo')}
              title={tx('Dismiss', 'Ẩn thông báo')}
              className={`w-9 shrink-0 grid place-items-center opacity-70 hover:opacity-100 cursor-pointer transition-opacity ${
                critical ? 'text-[#F7C9CB]' : 'text-[#F5E3B0]'
              }`}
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

function WrenchIcon() {
  return (
    <svg viewBox="0 0 24 24" className="w-[18px] h-[18px]" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L4 17l3 3 5.3-5.3a4 4 0 0 0 5.4-5.4l-2.5 2.5-2.4-.6-.6-2.4z" />
    </svg>
  );
}

function AlertIcon() {
  return (
    <svg viewBox="0 0 24 24" className="w-[18px] h-[18px]" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 8v5M12 17h.01" />
      <path d="M10.3 3.9 2.4 17.5A2 2 0 0 0 4.1 20.5h15.8a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z" />
    </svg>
  );
}
