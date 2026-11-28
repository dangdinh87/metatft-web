import React, { useEffect, useRef, useState } from 'react';
import { regionName } from '../Navbar';
import { getRegaliaUrl } from '../../data/gameData';
import type { RegionCode } from '../../types/tft';
import { useLanguage } from '../../lib/i18n/LanguageContext';
import { tx } from '../../lib/i18n/tx';
import { fetchTftPlayer } from '../../utils/apiClient';
import { langFromPathname } from '../../lib/seo/site-config';
import { buildSitePath } from '../../lib/seo/site-routes';
import { leader, readCompareIds, summarizePlayer, withCompareIds, type CompareSide } from '../../lib/players/compare';
import { ChampPortrait } from '../common/ChampPortrait';
import { PlayerLink } from '../common/PlayerLink';
import { ButtonSpinner, DelayedReveal, FrameProgressBar, LoadingStatus, Skeleton } from '../primitives/loading-states';
import { TftSearchInput } from '../primitives/TftSearchInput';
import { TftSelect } from '../primitives/TftSelect';

const REGIONS: RegionCode[] = ['VN2', 'KR', 'NA1', 'EUW1', 'OC1', 'JP1'];

type SideResult = { ok: true; side: CompareSide } | { ok: false; riotId: string };

export interface ComparePlayersProps {
  region: RegionCode;
  onRegionChange: (r: RegionCode) => void;
  /** Riot IDs from a shared link, or the profile the user came from (second one empty). */
  initialIds?: [string, string] | null;
  /** Opens a player's profile page (leaves compare mode). */
  onOpenProfile: (riotId: string) => void;
  onExit: () => void;
}

const placeChip = (p: number) =>
  p === 1 ? 'bg-[#F5A623]/15 text-[#F5A623]' : p <= 4 ? 'bg-white/[0.06] text-[#E5E7EB]' : 'bg-white/[0.03] text-[#848B98]';

/** Rewrites ?vs= in the address bar (replace, no history entry) so the comparison can be shared. */
function syncUrl(ids: [string, string] | null) {
  try {
    const { pathname, search, hash } = window.location;
    const next = `${pathname}${withCompareIds(search, ids)}${hash}`;
    if (next !== `${pathname}${search}${hash}`) window.history.replaceState(window.history.state, '', next);
  } catch {
    // history API blocked: the comparison still works, it just is not linkable
  }
}

export const ComparePlayers: React.FC<ComparePlayersProps> = ({
  region,
  onRegionChange,
  initialIds,
  onOpenProfile,
  onExit,
}) => {
  const { lang, t, locTierName } = useLanguage();
  const [a, setA] = useState(initialIds?.[0] ?? '');
  const [b, setB] = useState(initialIds?.[1] ?? '');
  const [results, setResults] = useState<[SideResult, SideResult] | null>(null);
  const [loading, setLoading] = useState(false);
  const [formError, setFormError] = useState('');
  const [copied, setCopied] = useState(false);
  /** The comparison on screen (what the share link carries) */
  const [shared, setShared] = useState<{ ids: [string, string]; region: RegionCode } | null>(null);
  const seqRef = useRef(0);

  const run = async (aRaw: string, bRaw: string) => {
    const ids: [string, string] = [aRaw.trim(), bRaw.trim()];
    if (!ids[0].includes('#') || !ids[1].includes('#')) {
      setFormError(tx('Enter both Riot IDs as Name#TAG.', 'Nhập đủ hai Riot ID dạng Tên#TAG.'));
      return;
    }
    if (ids[0].toLowerCase() === ids[1].toLowerCase()) {
      setFormError(tx('Pick two different players.', 'Chọn hai kỳ thủ khác nhau.'));
      return;
    }
    setFormError('');
    const seq = ++seqRef.current;
    setLoading(true);
    const load = async (id: string): Promise<SideResult> => {
      const res = await fetchTftPlayer(region, id, lang);
      // Sample (demo) profiles are not a real player: never put them next to a real one
      return res.mode === 'live' && res.profile && res.profile.source !== 'demo'
        ? { ok: true, side: summarizePlayer(res.profile) }
        : { ok: false, riotId: id };
    };
    const pair = await Promise.all([load(ids[0]), load(ids[1])]);
    if (seq !== seqRef.current) return;
    setResults(pair);
    setLoading(false);
    if (pair.every((r) => r.ok)) {
      syncUrl(ids);
      setShared({ ids, region });
    } else {
      setShared(null);
    }
  };

  // Shared link / "compare with…" entry: run straight away when both IDs are known
  useEffect(() => {
    const ids = initialIds ?? readCompareIds(window.location.search);
    if (ids?.[0] && ids[1]) void run(ids[0], ids[1]);
    return () => {
      seqRef.current += 1;
      syncUrl(null);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- mount only; later runs come from the form
  }, []);

  const copyLink = async () => {
    if (!shared) return;
    try {
      // Always the /players form, even when compare was opened from a profile URL
      const { pathname } = buildSitePath({ lang: langFromPathname(window.location.pathname), tab: 'players', detail: null });
      const link = `${window.location.origin}${pathname}${withCompareIds(`?region=${shared.region}`, shared.ids)}`;
      await navigator.clipboard.writeText(link);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // clipboard blocked: the address bar already holds the link
    }
  };

  const ghostBtn =
    'h-9 px-3 rounded-[8px] text-[12px] font-medium bg-[#1F222B] hover:bg-[#262A34] text-[#E5E7EB] border border-white/[0.08] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors';
  const lpUnit = tx('LP', 'ĐNG');
  const failed = results?.filter((r): r is { ok: false; riotId: string } => !r.ok) ?? [];
  const sides = results && results.every((r) => r.ok) ? (results.map((r) => (r as { ok: true; side: CompareSide }).side) as [CompareSide, CompareSide]) : null;

  const cell = (win: boolean, text: React.ReactNode, accent?: string) => (
    <span className={`font-mono-num text-[15px] ${win ? 'font-semibold text-[#F3F4F6]' : 'text-[#9CA3AF]'}`} style={accent && win ? { color: accent } : undefined}>
      {text}
    </span>
  );

  const statRow = (label: string, va: number, vb: number, fmt: (n: number) => string, lowerIsBetter: boolean, accent?: (n: number) => string | undefined) => {
    const lead = leader(va, vb, lowerIsBetter);
    return (
      <Row label={label} key={label}>
        {cell(lead === 0, fmt(va), accent?.(va))}
        {cell(lead === 1, fmt(vb), accent?.(vb))}
      </Row>
    );
  };

  return (
    <div className="space-y-3">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void run(a, b);
        }}
        className="flex flex-col lg:flex-row gap-2 lg:items-center"
      >
        <TftSelect<RegionCode>
          value={region}
          onChange={onRegionChange}
          ariaLabel={tx('Select region', 'Chọn máy chủ')}
          options={REGIONS.map((r) => ({
            value: r,
            label: regionName(t(`region.${r}`)),
            menuLabel: (
              <span className="inline-flex items-baseline gap-2">
                <span>{regionName(t(`region.${r}`))}</span>
                <span className="font-mono-num text-[11px] text-[#848B98]">{r}</span>
              </span>
            ),
          }))}
          className="lg:w-44 justify-between"
        />
        <TftSearchInput value={a} onChange={setA} placeholder={tx('Player 1, e.g. Name#TAG', 'Kỳ thủ 1, ví dụ Tên#TAG')} aria-label={tx('Player 1 Riot ID', 'Riot ID kỳ thủ 1')} wrapperClassName="flex-1" />
        <TftSearchInput value={b} onChange={setB} placeholder={tx('Player 2, e.g. Name#TAG', 'Kỳ thủ 2, ví dụ Tên#TAG')} aria-label={tx('Player 2 Riot ID', 'Riot ID kỳ thủ 2')} wrapperClassName="flex-1" />
        <button
          type="submit"
          disabled={loading}
          aria-busy={loading}
          className="relative h-9 px-4 rounded-[8px] bg-[#D4A853] hover:bg-[#E5BE6E] disabled:cursor-default text-[#111318] font-semibold text-[13px] whitespace-nowrap shrink-0 cursor-pointer transition-colors"
        >
          <span className={loading ? 'invisible' : undefined}>{tx('Compare', 'So sánh')}</span>
          {loading && (
            <span className="absolute inset-0 grid place-items-center">
              <ButtonSpinner />
            </span>
          )}
        </button>
        <button type="button" onClick={onExit} className={ghostBtn}>
          {tx('Back to profiles', 'Quay lại hồ sơ')}
        </button>
      </form>

      {formError && (
        <p role="alert" className="px-3 py-2 rounded-[8px] bg-white/[0.05] text-[12px] text-[#D1D5DB]">
          {formError}
        </p>
      )}

      {failed.length > 0 && (
        <p role="alert" className="px-3 py-2 rounded-[8px] bg-white/[0.05] text-[12px] text-[#D1D5DB]">
          {tx('Could not load {names} on {region}.', 'Không tải được {names} trên máy chủ {region}.', {
            names: failed.map((f) => f.riotId).join(', '),
            region,
          })}
        </p>
      )}

      {loading && !results && (
        <DelayedReveal className="min-h-[360px]">
          <div className="bg-[#181B22] border border-white/[0.08] rounded-[10px] p-4 space-y-4">
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-6 w-2/3" />
            <Skeleton className="h-6 w-1/2" />
            <Skeleton className="h-24 w-full" />
          </div>
          <LoadingStatus label={tx('Loading players', 'Đang tải kỳ thủ')} />
        </DelayedReveal>
      )}

      {!results && !loading && !formError && (
        <p className="px-1 py-6 text-center text-[12px] text-[#9CA3AF]">
          {tx(
            'Enter two Riot IDs on the same server to compare average place, top 4 rate and most played comps.',
            'Nhập hai Riot ID cùng máy chủ để so sánh hạng trung bình, tỉ lệ top 4 và đội hình hay dùng.'
          )}
        </p>
      )}

      {sides && (
        <section className="relative bg-[#181B22] border border-white/[0.08] rounded-[10px] divide-y divide-white/[0.06]" aria-busy={loading}>
          <FrameProgressBar active={loading} label={tx('Loading players', 'Đang tải kỳ thủ')} />
          <Row label="">
            {sides.map((s) => {
              const crest = getRegaliaUrl(s.tierKey || s.tierName);
              return (
                <div key={s.riotId} className="flex items-center gap-2.5 min-w-0">
                  {s.profileIconUrl && <img src={s.profileIconUrl} alt="" className="w-9 h-9 rounded-[8px] bg-[#111318] object-cover shrink-0" />}
                  <div className="min-w-0">
                    <PlayerLink region={s.region} riotId={s.riotId} onOpen={() => onOpenProfile(s.riotId)} className="block truncate text-[13px] font-semibold text-[#F3F4F6] hover:underline">
                      {s.riotId}
                    </PlayerLink>
                    <div className="flex items-center gap-1 text-[11px] text-[#9CA3AF] min-w-0">
                      {crest && <img src={crest} alt="" className="w-4 h-4 object-contain shrink-0" />}
                      <span className="truncate">
                        {locTierName(s.tierName)} · <span className="font-mono-num">{s.lp}</span> {lpUnit}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </Row>
          {statRow(tx('Avg place', 'Hạng TB'), sides[0].avgPlace, sides[1].avgPlace, (n) => n.toFixed(2), true, (n) => (n <= 4.15 ? '#2DD4BF' : undefined))}
          {statRow('Top 4', sides[0].top4Rate, sides[1].top4Rate, (n) => `${n}%`, false)}
          {statRow(tx('Win rate', 'Top 1'), sides[0].winRate, sides[1].winRate, (n) => `${n}%`, false)}
          <Row label={tx('Recent placements', 'Hạng gần đây')}>
            {sides.map((s) => (
              <div key={s.riotId} className="flex flex-wrap gap-1">
                {s.recentPlacements.map((p, i) => (
                  <span key={i} className={`w-[22px] h-[22px] rounded-[4px] inline-flex items-center justify-center font-mono-num text-[11px] ${placeChip(p)}`}>
                    {p}
                  </span>
                ))}
              </div>
            ))}
          </Row>
          <Row label={tx('Most played comps', 'Đội hình hay dùng')}>
            {sides.map((s) => (
              <ul key={s.riotId} className="space-y-1 min-w-0">
                {s.topComps.map((c) => (
                  <li key={c.name} className="flex items-baseline justify-between gap-2 text-[12px] min-w-0">
                    <span className="truncate text-[#D1D5DB]">{c.name}</span>
                    <span className="font-mono-num text-[#9CA3AF] shrink-0">{c.avgPlace.toFixed(2)}</span>
                  </li>
                ))}
              </ul>
            ))}
          </Row>
          <Row label={tx('Most played units', 'Tướng hay dùng')}>
            {sides.map((s) => (
              <div key={s.riotId} className="flex flex-wrap gap-2">
                {s.topChamps.map((c) => (
                  <div key={c.champId} className="flex flex-col items-center">
                    <ChampPortrait champId={c.champId} size="xs" />
                    <span className="text-[10px] font-mono-num text-[#9CA3AF] mt-0.5">{c.avgPlace.toFixed(2)}</span>
                  </div>
                ))}
              </div>
            ))}
          </Row>
          <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
            <p className="text-[11px] text-[#848B98]">
              {tx('Based on each player’s recent ranked games.', 'Dựa trên các trận xếp hạng gần đây của mỗi người.')}
            </p>
            <button type="button" onClick={() => void copyLink()} className={ghostBtn} aria-live="polite">
              {copied ? tx('Link copied', 'Đã chép liên kết') : tx('Copy link', 'Sao chép liên kết')}
            </button>
          </div>
        </section>
      )}
    </div>
  );
};

/** One comparison row: label column + one cell per player. */
const Row: React.FC<{ label: string; children: React.ReactNode }> = ({ label, children }) => (
  <div className="grid grid-cols-[76px_1fr_1fr] sm:grid-cols-[132px_1fr_1fr] gap-x-3 px-4 py-3 items-start">
    <span className="text-[11px] text-[#9CA3AF] pt-0.5">{label}</span>
    {children}
  </div>
);
