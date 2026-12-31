import { tx } from '../../lib/i18n/tx';
import type { PlaystyleTag } from '../../types/tft';

/** "Fast 8", "Reroll ở Cấp 7", "Tiêu chuẩn": what a playstyle is called where its leveling plan is shown */
export function levelingPlanLabel(playstyle: PlaystyleTag): string {
  if (playstyle === 'Standard') return tx('Standard', 'Tiêu chuẩn');
  if (playstyle.startsWith('Slow Roll ')) {
    return tx('Reroll at level {n}', 'Reroll ở Cấp {n}', { n: playstyle.slice('Slow Roll '.length) });
  }
  return playstyle;
}
