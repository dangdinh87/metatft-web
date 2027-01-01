import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { HIDDEN_COMP_IDS, META_COMPS, withCuratedDefinition } from '../../data/metaComps';
import { findCompOrMergeHome } from '../../lib/comp-merge-home';
import { rememberComp } from '../../lib/comps/recent-comps';
import { useLanguage } from '../../lib/i18n/LanguageContext';
import { tx } from '../../lib/i18n/tx';
import type { MetaComp } from '../../types/tft';
import { fetchMetaComps, retryWhenOnline } from '../../utils/apiClient';
import { loadCompEmblemUse } from '../comps/comp-emblem-use-loader';
import { emblemLabPool } from '../comps/emblem-pool';
import { LoadFailedState, TacticalStateView } from '../primitives/TacticalStateView';
import { CompDetailBody } from './comp-detail-body';
import { useTrackLiveLoad } from './detail-live-loading';
import type { DetailPageCommonProps } from './detailTypes';

/** /comps/<id>: loads the comp (the bundled guide at once, then the server's live numbers); comp-detail-body.tsx draws it. */

function mergeStaticAndLiveComps(liveComps: MetaComp[]): MetaComp[] {
  if (!liveComps || liveComps.length === 0) return META_COMPS;
  const staticById = new Map(META_COMPS.map((c) => [c.id, c]));
  // A payload cached in the browser can still hold a comp the owner has since hidden
  const merged = liveComps.filter((lc) => !HIDDEN_COMP_IDS.has(lc.id)).map((lc) => {
    const base = staticById.get(lc.id);
    if (!base) return lc;
    return withCuratedDefinition({
      ...base,
      ...lc,
      nameEn: lc.nameEn || base.nameEn,
      subtitleEn: lc.subtitleEn || base.subtitleEn,
      earlyUnits: lc.earlyUnits?.length ? lc.earlyUnits : base.earlyUnits,
      carouselPriority: lc.carouselPriority?.length ? lc.carouselPriority : base.carouselPriority,
      bestAugments: lc.bestAugments?.length ? lc.bestAugments : base.bestAugments,
      whenToPlay: lc.whenToPlay?.length ? lc.whenToPlay : base.whenToPlay,
      // The bundled plan ("Lên cấp: ... Cấp 7 @ 5-1") belongs to the playstyle it was written for: under ranked games
      // that now go fast 8 it put level 7 after level 8 (Encore Ahri)
      guide: lc.guide?.length ? lc.guide : lc.playstyle === base.playstyle ? base.guide : [],
    });
  });
  // Static comps the live engine dropped on purpose (unseen in ranked) stay reachable by direct link and
  // in the switcher, but without their bundled numbers: 'gamesSampled: 0' makes every stat render '—'
  // (they used to come back with old PBE numbers shown as current)
  // A variant folded into another comp (archetype-merge) is not "unseen": its link opens that comp
  const seen = new Set(merged.flatMap((c) => [c.id, ...(c.mergedIds ?? [])]));
  for (const sc of META_COMPS) {
    if (!seen.has(sc.id)) merged.push({ ...sc, gamesSampled: 0 });
  }
  return merged;
}

export const CompDetailPage: React.FC<DetailPageCommonProps> = (props) => {
  const { id, region, rankFilter, onBack } = props;
  const { lang } = useLanguage();

  const [comps, setComps] = useState<MetaComp[]>(() => META_COMPS);
  // Emblem Lab's comps for the payload on screen (emblem-pool.ts; this page's own merge appends the comps the live
  // payload dropped, Emblem Lab's does not): "Ấn hay ghép" names an emblem only on a comp Emblem Lab lists for it
  const [emblemPool, setEmblemPool] = useState<MetaComp[] | null>(null);
  const [loadedLive, setLoadedLive] = useState(false);
  // The live request failed (5xx, 429, offline, timeout): what is on screen stays, plus a retry line.
  // A comp that only exists in live data must not read as "not found" then.
  const [liveFailed, setLiveFailed] = useState(false);
  const [liveReload, setLiveReload] = useState(0);

  // "Vừa xem" in the tier list's empty search box
  useEffect(() => rememberComp(id), [id]);
  // The "Ấn hay ghép" chunk, fetched while the live numbers load (comp-emblem-use-loader.ts)
  useEffect(() => {
    void loadCompEmblemUse().catch(() => undefined);
  }, []);

  // Live numbers replace the bundled baseline; the page's thin top bar runs until they land
  const trackLive = useTrackLiveLoad();
  useEffect(() => {
    let cancelled = false;
    // A retry of a live-only comp waits quietly again (not "not found" while the request runs)
    setLoadedLive(false);
    setLiveFailed(false);
    trackLive(fetchMetaComps({ region, tier: rankFilter, lang }))
      .then((res) => {
        if (cancelled) return;
        // A failed request answers with the bundled comps: keep whatever is shown (the bundled guide,
        // or the last live numbers) instead of re-merging the baseline as if it were live
        if (res.failure) setLiveFailed(true);
        else if (Array.isArray(res.comps) && res.comps.length > 0) {
          setComps(mergeStaticAndLiveComps(res.comps));
          // The PBE / an archive set answers with its guides: no ranked boards, no Emblem Lab answer
          setEmblemPool(res.comps === META_COMPS ? null : emblemLabPool(res.comps));
        }
        setLoadedLive(true);
      })
      .catch(() => {
        if (cancelled) return;
        setLiveFailed(true);
        setLoadedLive(true);
      });
    return () => {
      cancelled = true;
    };
  }, [region, rankFilter, lang, trackLive, liveReload]);
  const retryLive = useCallback(() => setLiveReload((n) => n + 1), []);
  useEffect(() => (liveFailed ? retryWhenOnline(retryLive) : undefined), [liveFailed, retryLive]);

  const comp = useMemo(() => findCompOrMergeHome(comps, id), [comps, id]);

  // A comp that only exists in live data isn't there until the fetch lands: wait quietly instead of
  // flashing "not found" (announced as a status to screen readers) on a valid link
  if (!comp && !loadedLive) return <div className="min-h-[480px]" aria-busy="true" />;
  // Live-only comp and the live request failed: it may well exist, so no "not found"
  if (!comp && liveFailed) return <LoadFailedState onRetry={retryLive} />;
  if (!comp) {
    return (
      <TacticalStateView
        variant="empty-search"
        title={tx('Composition "{id}" was not found', 'Không tìm thấy đội hình "{id}"', { id })}
        subtitle={tx(
          'Go back to the comp list or pick another one.',
          'Quay lại danh sách đội hình hoặc chọn đội hình khác.'
        )}
        actionLabel={tx('Back', 'Quay lại')}
        onAction={onBack}
      />
    );
  }

  // Keyed by comp: the picked level, the mirrored board and an open share card belong to the comp left behind
  return <CompDetailBody key={comp.id} {...props} comp={comp} comps={comps} emblemPool={emblemPool} retryLive={liveFailed ? retryLive : undefined} />;
};
