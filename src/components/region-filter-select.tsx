import React from 'react';
import { useLanguage } from '../lib/i18n/LanguageContext';
import { tx } from '../lib/i18n/tx';
import { useBusyUntilDataLands } from '../lib/use-busy-until-data-lands';
import type { StatsRegion } from '../types/tft';
import { TftSelect } from './primitives/TftSelect';
import { REGION_OPTIONS, RegionFlag, regionName } from './Navbar';

export interface RegionFilterSelectProps {
  value: StatsRegion;
  onChange: (region: StatsRegion) => void;
  size?: 'sm' | 'md';
  /** Extra classes for the trigger (e.g. full width in the mobile filter grid) */
  className?: string;
}

/**
 * Server picker that sits next to the rank picker in a page's filter bar (comps, stats explorer).
 * Lived in the site header before; moved here because it only filters stats, and the header
 * showed it on pages it does nothing for. The value is App state + `?region=`, so it still
 * follows the user across pages (detail pages inherit it, like the rank).
 */
export const RegionFilterSelect: React.FC<RegionFilterSelectProps> = ({ value, onChange, size, className }) => {
  const { t } = useLanguage();
  const [busy, markBusy] = useBusyUntilDataLands();

  return (
    <TftSelect<StatsRegion>
      ariaLabel={tx('Region', 'Khu vực')}
      value={value}
      onChange={(next) => {
        markBusy();
        onChange(next);
      }}
      busy={busy}
      size={size}
      className={className}
      menuMinWidth={180}
      options={REGION_OPTIONS.map((reg) => ({
        value: reg,
        label: regionName(t(`region.${reg}`)),
        icon: <RegionFlag region={reg} />,
        textLabel: t(`region.${reg}`),
        menuLabel: (
          <span className="inline-flex items-baseline gap-2">
            <span>{regionName(t(`region.${reg}`))}</span>
            {reg !== 'GLOBAL' && <span className="font-mono-num text-[11px] text-[#848B98]">{reg}</span>}
          </span>
        ),
      }))}
    />
  );
};
