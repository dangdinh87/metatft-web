/** The Smeech page's boards, worked out in the browser on the day's list, a few comps per frame so taps stay quick. */
import { useEffect, useState } from 'react';
import { useLanguage } from '../../../lib/i18n/LanguageContext';
import { boardOfComp, fixedBoards, mergeBoards, type SmeechBoard } from '../../../lib/smeech/smeech-boards';
import type { StatsRegion } from '../../../types/tft';
import { fetchMetaComps } from '../../../utils/apiClient';
import { mergeStaticAndLiveComps } from '../../comps/merge-live-comps';

/** Longest stretch of work before the page gets the thread back */
const SLICE_MS = 12;

export function useSmeechBoards(enabled: boolean, region: StatsRegion, rankFilter: string): SmeechBoard[] | null {
  const { lang } = useLanguage();
  const [boards, setBoards] = useState<SmeechBoard[] | null>(null);
  useEffect(() => {
    if (!enabled) return;
    let live = true;
    void (async () => {
      const payload = await fetchMetaComps({ region, tier: rankFilter, lang });
      // No live list: the bundled comps' tiers are not today's, so only the hand-kept boards show
      const comps = payload.failure ? [] : mergeStaticAndLiveComps(payload.comps).filter((c) => (c.gamesSampled ?? 0) > 0 && !c.lowSample);
      const found: SmeechBoard[] = [];
      let since = performance.now();
      for (const comp of comps) {
        const board = boardOfComp(comp);
        if (board) found.push(board);
        if (performance.now() - since > SLICE_MS) {
          await new Promise((next) => setTimeout(next, 0));
          if (!live) return;
          since = performance.now();
        }
      }
      if (live) setBoards(mergeBoards(found, fixedBoards()));
    })();
    return () => {
      live = false;
    };
  }, [enabled, region, rankFilter, lang]);
  return boards;
}
