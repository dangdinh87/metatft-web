/**
 * "Bạn đang có tướng nào?": the champions players put these items on, one tap each. Any other champion is found with
 * the page's search box, which narrows this row to the names it matches.
 */
import React from 'react';
import { useLanguage } from '../../../lib/i18n/LanguageContext';
import { tx } from '../../../lib/i18n/tx';
import type { Champion } from '../../../types/tft';
import { ChampionFace } from './special-item-tile';

const Face = React.memo<{ champ: Champion; name: string; picked: boolean; onPick: (id: string) => void; onPreload: (id: string) => void }>(
  ({ champ, name, picked, onPick, onPreload }) => (
    <button
      type="button"
      title={name}
      aria-label={name}
      aria-pressed={picked}
      onPointerEnter={() => onPreload(champ.apiName)}
      onClick={() => onPick(champ.apiName)}
      className={`shrink-0 cursor-pointer rounded-[6px] p-[3px] outline outline-2 -outline-offset-1 ${picked ? 'outline-white' : 'outline-transparent hover:bg-white/[0.08]'}`}
    >
      <ChampionFace id={champ.apiName} className="size-[38px]" />
    </button>
  )
);
Face.displayName = 'Face';

export const ChampionStrip: React.FC<{
  champions: readonly Champion[];
  pickedId: string | null;
  onPick: (id: string) => void;
  onPreload: (id: string) => void;
}> = ({ champions, pickedId, onPick, onPreload }) => {
  const { locName } = useLanguage();
  return (
    <section aria-label={tx('Which champion do you have?', 'Bạn đang có tướng nào?')}>
      <h2 className="text-[13px] font-semibold text-[#E5E7EB]">{tx('Which champion do you have?', 'Bạn đang có tướng nào?')}</h2>
      {/* The row keeps its height while the list is on its way */}
      <div className="scroll-row -mx-1 mt-1 flex h-[46px] items-center gap-0.5 px-1">
        {champions.map((c) => (
          <Face key={c.apiName} champ={c} name={locName(c)} picked={c.apiName === pickedId} onPick={onPick} onPreload={onPreload} />
        ))}
      </div>
    </section>
  );
};
