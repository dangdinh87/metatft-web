/**
 * "How to unlock" callout for Set 19 locked champions, shared by the champion detail page and the
 * champion tooltip. Riot's unlockable-champion badge sits inline with the label so the condition
 * gets the full width; the gold-tinted fill makes it read as the key fact of the card. Flat (no borders/shadows)
 * per the site's UI rules, text never below 12px.
 */
import { UnlockBadge } from './UnlockBadge';

interface UnlockConditionCalloutProps {
  label: string;
  text: string;
  className?: string;
}

export function UnlockConditionCallout({ label, text, className = '' }: UnlockConditionCalloutProps) {
  return (
    <section className={`rounded-[6px] bg-[#D9B66A]/[0.13] px-2.5 py-2 ${className}`}>
      <div className="flex items-center gap-1.5">
        <UnlockBadge className="h-4 w-4" />
        <span className="text-[12px] font-semibold uppercase leading-none tracking-wide text-[#E8C677]">{label}</span>
      </div>
      <p className="mt-1 text-[13px] font-medium leading-[1.45] text-[#F3F4F6]">{text}</p>
    </section>
  );
}
