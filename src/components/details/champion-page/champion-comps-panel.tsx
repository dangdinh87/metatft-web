/** "Đội hình có <tướng>": the shared comp list with the page's champion ringed in gold. */
import React from 'react';
import { useLanguage } from '../../../lib/i18n/LanguageContext';
import { tx } from '../../../lib/i18n/tx';
import type { Champion, MetaComp } from '../../../types/tft';
import { DetailCompsPanel } from '../detail-game/comps-panel';

export const ChampionCompsPanel: React.FC<{ champ: Champion; comps: MetaComp[] }> = ({ champ, comps }) => {
  const { locName } = useLanguage();
  return (
    <DetailCompsPanel
      title={tx('Comps with {name}', 'Đội hình có {name}', { name: locName(champ) })}
      comps={comps}
      highlightUnitId={champ.apiName}
    />
  );
};
