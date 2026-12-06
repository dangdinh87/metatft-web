/**
 * Marks for an augment Riot has switched off in the current patch (see use-disabled-augments.ts):
 * a solid "Đang tắt" pill next to its name, and a one-line note for the augment's own page/tooltip.
 * Flat fills only (no borders), text never below 12px.
 */
import React from 'react';
import { tx } from '../../lib/i18n/tx';
import { useDisabledAugments } from '../../lib/use-disabled-augments';

export function useIsAugmentDisabled(apiName: string | undefined): boolean {
  const { ids } = useDisabledAugments();
  return apiName ? ids.has(apiName) : false;
}

export const DisabledAugmentPill: React.FC<{ className?: string }> = ({ className = '' }) => (
  <span
    className={`inline-flex items-center h-[18px] px-1.5 rounded-[4px] bg-[#4A1F26] text-[12px] font-semibold leading-none text-[#FCA5A5] whitespace-nowrap ${className}`}
  >
    {tx('Disabled', 'Đang tắt')}
  </span>
);

/** One line under the augment's name: Riot turned it off this patch, with a link to the patch notes when asked. */
export const DisabledAugmentNote: React.FC<{ apiName: string; withLink?: boolean; className?: string }> = ({
  apiName,
  withLink = false,
  className = '',
}) => {
  const { ids, patch, sourceUrl } = useDisabledAugments();
  if (!ids.has(apiName)) return null;
  return (
    <p className={`rounded-[6px] bg-[#4A1F26]/70 px-2.5 py-1.5 text-[12px] leading-snug text-[#FECACA] ${className}`}>
      {patch
        ? tx('Riot has disabled this augment in patch {patch}: it is not offered in game.', 'Riot đang tạm tắt lõi này ở bản {patch}: trong game sẽ không gặp.', { patch })
        : tx('Riot has disabled this augment: it is not offered in game.', 'Riot đang tạm tắt lõi này: trong game sẽ không gặp.')}
      {withLink && sourceUrl && (
        <>
          {' '}
          <a href={sourceUrl} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2 text-[#FCA5A5] hover:text-white">
            {tx('Patch notes', 'Xem ghi chú bản cập nhật')}
          </a>
        </>
      )}
    </p>
  );
};
