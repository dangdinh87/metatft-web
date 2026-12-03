/**
 * "How to unlock" callout for Set 19 locked champions, shared by the champion detail page and the
 * champion tooltip. Icon is Riot's own unlockable-champion badge (same as on portraits); the
 * gold-tinted fill makes the condition read as the key fact of the card. Flat (no borders/shadows)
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
    <section className={`flex items-start gap-2.5 rounded-[6px] bg-[#D9B66A]/[0.16] px-3 py-2.5 ${className}`}>
      <UnlockBadge className="mt-0.5 h-7 w-7" />
      <div className="min-w-0">
        <div className="text-[12px] font-semibold uppercase tracking-wide text-[#E8C677]">{label}</div>
        <p className="mt-0.5 text-[13px] font-medium leading-[1.5] text-white">{text}</p>
      </div>
    </section>
  );
}
