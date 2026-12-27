import React, { useCallback, useState } from 'react';
import { AnimatePresence } from 'framer-motion';
import { track } from '../../lib/track';
import { COPIED_MS, copyText, type CopyTextOptions } from '../../lib/ui/copy-text';
import type { MetaComp, StatsRegion } from '../../types/tft';
import { buildOgImageUrl } from '../../utils/apiClient';
import { encodeBoardState } from '../../utils/boardCodec';
import { ShareCardDialog, type SharePlace } from '../common/share-card-dialog';
import { defaultBoardUnits } from './comp-default-board';
import { compNamedUnits } from './comp-lineup';

/**
 * "Chia sẻ" for a list of comps: one press copies the link and opens the dialog with the comp's picture.
 * Render `shareDialog` once; `copiedId` is the comp whose link was just copied (its button shows the tick).
 */
export function useCompShare({ region, lang, place }: { region: StatsRegion; lang: 'vi' | 'en'; place: SharePlace }): {
  copiedId: string | null;
  openShare: (comp: MetaComp, url: string) => void;
  shareDialog: React.ReactNode;
} {
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [share, setShare] = useState<{ comp: MetaComp; url: string } | null>(null);
  const close = useCallback(() => setShare(null), []);

  const copyLink = useCallback(
    async (comp: MetaComp, url: string, options?: CopyTextOptions) => {
      if (!(await copyText(url, options))) return;
      track('comp_share', { place, item: comp.id });
      setCopiedId(comp.id);
      window.setTimeout(() => setCopiedId((prev) => (prev === comp.id ? null : prev)), COPIED_MS);
    },
    [place]
  );
  const openShare = useCallback(
    (comp: MetaComp, url: string) => {
      setShare({ comp, url });
      // A blocked clipboard opens no manual-copy sheet over the dialog: its own "Chép link" button does
      void copyLink(comp, url, { onFail: false });
    },
    [copyLink]
  );

  const comp = share?.comp;
  const units = comp ? defaultBoardUnits(comp) : [];
  const title = comp ? (lang === 'en' && comp.nameEn) || comp.name : '';
  return {
    copiedId,
    openShare,
    shareDialog: (
      <AnimatePresence>
        {share && (
          <ShareCardDialog
            key={share.comp.id}
            title={title}
            units={units}
            carryId={compNamedUnits(share.comp)[0]}
            imageUrl={buildOgImageUrl({
              compId: share.comp.id,
              build: encodeBoardState(units),
              title,
              tier: share.comp.tier,
              region,
              lang,
            })}
            fileName={`metatft-${share.comp.id}.png`}
            linkUrl={share.url}
            linkCopied={copiedId === share.comp.id}
            onCopyLink={() => void copyLink(share.comp, share.url)}
            onClose={close}
            place={place}
          />
        )}
      </AnimatePresence>
    ),
  };
}
