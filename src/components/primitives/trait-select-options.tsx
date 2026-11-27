import type { Trait } from '../../types/tft';
import type { TftSelectOption } from './TftSelect';

/**
 * Shared option list for every "Tộc/Hệ" dropdown, so each one shows the trait crest
 * next to its name and sorts the same way. Pass the "all" option label per screen.
 */
export function buildTraitSelectOptions(
  traits: ReadonlyArray<Trait>,
  locName: (t: Trait) => string,
  allLabel: string,
  allValue = ''
): TftSelectOption<string>[] {
  const sorted = [...traits].sort((a, b) => locName(a).localeCompare(locName(b), 'vi'));
  return [
    { value: allValue, label: allLabel },
    ...sorted.map((tr) => ({
      value: tr.name,
      label: locName(tr),
      textLabel: locName(tr),
      icon: tr.icon ? (
        <img src={tr.icon} alt="" loading="lazy" className="w-4 h-4 object-contain brightness-125" />
      ) : undefined,
    })),
  ];
}
