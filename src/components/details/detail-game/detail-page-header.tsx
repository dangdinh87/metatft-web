/**
 * Top of a detail page, Blitz style (owner 21/12/2026: "học hỏi style của blitz"): the entity's icon, a breadcrumb,
 * the title, and one line saying what the page holds with the patch and the server. Champion, item and trait pages
 * share it so the three read the same.
 */
import React from 'react';
import { ACTIVE_SET } from '../../../data/set-registry';
import { useLanguage } from '../../../lib/i18n/LanguageContext';
import { tx } from '../../../lib/i18n/tx';
import type { StatsRegion } from '../../../types/tft';
import { RegionFlag, regionName } from '../../Navbar';

export const DetailPageHeader: React.FC<{
  icon: React.ReactNode;
  /** "Tướng" / "Trang bị" / "Tộc / Hệ": goes back to the list */
  hubLabel: string;
  onHub: () => void;
  name: string;
  title: string;
  /** What the page holds, without the patch (added here) */
  about: string;
  region: StatsRegion;
  right?: React.ReactNode;
}> = ({ icon, hubLabel, onHub, name, title, about, region, right }) => {
  const { t } = useLanguage();
  return (
    <header className="flex flex-wrap items-center gap-x-3.5 gap-y-3">
      {icon}
      <div className="min-w-0 flex-1 basis-[calc(100%-90px)] sm:basis-auto">
        <nav aria-label={tx('Breadcrumb', 'Đường dẫn')} className="flex items-center gap-1 text-[12px] text-[#9CA3AF]">
          <button type="button" onClick={onHub} className="hover:text-white cursor-pointer">
            {hubLabel}
          </button>
          <span aria-hidden="true">/</span>
          <span className="truncate text-[#C3C8D0]">{name}</span>
        </nav>
        <h1 className="truncate text-[22px] sm:text-[26px] font-bold leading-tight text-[#F3F4F6]">{title}</h1>
        <p className="flex flex-wrap items-center gap-x-1.5 text-[13px] text-[#9CA3AF]">
          <span>{tx('Patch {p}', 'Bản {p}', { p: ACTIVE_SET.patch })}</span>
          <span aria-hidden="true">·</span>
          {/* Phones: patch and server only. The sentence wrapped and left a "·" hanging at each line end */}
          <span className="max-sm:sr-only">{about}</span>
          <span aria-hidden="true" className="max-sm:hidden">·</span>
          <span className="inline-flex items-center gap-1">
            <RegionFlag region={region} />
            {regionName(t(`region.${region}`))}
          </span>
        </p>
      </div>
      {/* Phones: actions on their own row, so the title keeps the width */}
      {right ? <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto sm:shrink-0">{right}</div> : null}
    </header>
  );
};
