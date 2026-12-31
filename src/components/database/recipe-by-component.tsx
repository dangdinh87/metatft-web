/** /items, under the item tiles: what each component builds into, by name (text and data: lib/seo/recipe-guide.ts). */
import React, { useState } from 'react';
import { useLanguage } from '../../lib/i18n/LanguageContext';
import { recipeGroups, recipeGuideCopy } from '../../lib/seo/recipe-guide';
import { EntityLink } from '../common/EntityLink';

/** Ten open lists are five phone screens: on phones they start closed, each one tap away */
const startsOpen = () => typeof window === 'undefined' || window.matchMedia('(min-width: 640px)').matches;

export const RecipeByComponent: React.FC = () => {
  const { locale, locName } = useLanguage();
  const [open] = useState(startsOpen);
  const copy = recipeGuideCopy(locale);
  if (!copy) return null;
  return (
    <section aria-label={copy.heading}>
      <h2 className="mb-2.5 text-[18px] font-semibold text-[#F3F4F6]">{copy.heading}</h2>
      <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
        {recipeGroups().map(({ component, recipes }) => (
          <details key={component.apiName} open={open} className="self-start rounded-[10px] border border-white/[0.07] bg-[#15181F] sm:h-full">
            <summary className="flex min-h-11 cursor-pointer items-center gap-2 px-3 py-2">
              <img src={component.icon} alt="" loading="lazy" className="h-7 w-7 rounded-[5px] object-cover" />
              <h3 className="min-w-0 flex-1 text-[14px] font-semibold text-[#F3F4F6]">{copy.groupHeading(locName(component))}</h3>
              <span aria-hidden="true" className="font-mono-num text-[12px] text-[#848B98]">{recipes.length}</span>
            </summary>
            <ul className="px-3 pb-2.5">
              {recipes.map(({ other, result }) => (
                <li key={result.apiName} className="flex min-h-9 items-center gap-1.5 text-[13px] text-[#9CA3AF]">
                  <span>+</span>
                  <img src={other.icon} alt="" loading="lazy" className="h-5 w-5 shrink-0 rounded-[4px] object-cover" />
                  <span className="min-w-0">{locName(other)}</span>
                  <span>=</span>
                  <img src={result.icon} alt="" loading="lazy" className="h-5 w-5 shrink-0 rounded-[4px] object-cover" />
                  <EntityLink kind="item" id={result.apiName} className="min-w-0 cursor-pointer font-semibold text-[#E5E7EB] hover:text-white">
                    {locName(result)}
                  </EntityLink>
                </li>
              ))}
            </ul>
          </details>
        ))}
      </div>
    </section>
  );
};
