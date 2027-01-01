/** A comp's name, commit conditions and notes in the page's language. */
import { COMP_COACHING_EN } from '../../data/metaComps';
import { calculateSynergies } from '../../data/gameData';
import type { Language } from '../../lib/i18n/LanguageContext';
import type { MetaComp } from '../../types/tft';
import { compCoachingLines } from '../comps/comp-coaching-lines';
import { compCoreRoles } from '../comps/ItemBagOptimizer';

const VI_DIACRITIC_RE =
  /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]/i;

/** Comp text with its commit conditions / notes matched to the comp's own board (comp-coaching-lines). */
export function getCompLocalizedBundle(comp: MetaComp, lang: Language): ReturnType<typeof getCompLocalizedBundleRaw> {
  const raw = getCompLocalizedBundleRaw(comp, lang);
  return { ...raw, ...compCoachingLines(comp, raw.whenToPlay, raw.guide, lang !== 'vi') };
}

function getCompLocalizedBundleRaw(comp: MetaComp, lang: Language): {
  name: string;
  whenToPlay: string[];
  guide: string[];
} {
  if (lang === 'vi') return { name: comp.name, whenToPlay: comp.whenToPlay ?? [], guide: comp.guide ?? [] };

  const enEntry = COMP_COACHING_EN[comp.id];
  const synergies = calculateSynergies(comp.units).filter((s) => s.style > 0);
  const { carryChamp } = compCoreRoles(comp);
  const carryEn = carryChamp?.nameEn || carryChamp?.name || 'Primary carry';

  const safeName =
    comp.nameEn && !VI_DIACRITIC_RE.test(comp.nameEn)
      ? comp.nameEn
      : !VI_DIACRITIC_RE.test(comp.name)
        ? comp.name
        : `${synergies
            .slice(0, 2)
            .map((s) => s.trait.nameEn || s.trait.name)
            .join(' ')} ${carryEn}`.trim();

  // Vietnamese lines stay off the other languages' pages; the commit conditions themselves come from the board
  const readable = (lines: string[] | undefined) => (lines?.every((l) => !VI_DIACRITIC_RE.test(l)) ? lines : []);
  return {
    name: safeName,
    whenToPlay: enEntry?.whenToPlay ?? readable(comp.whenToPlay),
    guide: enEntry?.guide ?? readable(comp.guide),
  };
}
