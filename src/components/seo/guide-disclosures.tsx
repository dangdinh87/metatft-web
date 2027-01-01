import React, { startTransition, useEffect, useId, useState } from 'react';

/**
 * The foldable cards of the home page guide (top comps, questions). They open with the motion of a match on the player
 * page (ProfileMatchList, 300ms) and close a little quicker; the surface lifts to the colour of an open comp row. The
 * comp row's own curve starts too fast for these: ~455px tall on a phone, it covered 123px in the first frame (now 91).
 * The text fades in from the first frame: with a delay, the card was an empty box for five frames.
 * Height eases through `grid-template-rows`, so a tap during the motion turns it around from where it is.
 * Reduced motion: no height animation, the fade stays.
 */
const EASE_OPEN = 'ease-[cubic-bezier(.2,.7,.2,1)]';
const EASE_CLOSE = 'ease-[cubic-bezier(0.4,0,0.2,1)]';
/** Clears the tier strip (TIER_STRIP_W) plus 12px, like a comp row */
const CLEAR_STRIP = 'pl-11 sm:pl-12';

export const GuideDisclosure: React.FC<{
  title: string;
  /** A comp: the tier strip of its row (TierStrip). The card then wears the row's rings too, and a name cut with "…" */
  strip?: React.ReactNode;
  /** Before the title (a portrait) */
  lead?: React.ReactNode;
  /** Under the title (the row's badges) */
  under?: React.ReactNode;
  /** Between the title and the chevron (the row's crests) */
  meta?: React.ReactNode;
  /** Pictures at the top of the open card, built when the card is first pointed at: twelve closed line-ups are 100 portraits */
  pictures?: React.ReactNode;
  children: React.ReactNode;
}> = ({ title, strip, lead, under, meta, pictures, children }) => {
  const [open, setOpen] = useState(false);
  const [seen, setSeen] = useState(false);
  const bodyId = useId();
  return (
    <div
      data-open={open}
      // The pointer arrives before the click does: the pictures are built by then, not in the first frames of the motion
      onPointerEnter={pictures ? () => startTransition(() => setSeen(true)) : undefined}
      className={`group/row relative overflow-hidden rounded-[10px] transition-colors duration-[240ms] ease-[cubic-bezier(0.23,1,0.32,1)] ${
        open ? 'bg-[#20242D]' : 'bg-[#181B22] hover:bg-[#1D2028] has-[button:active]:bg-[#20242D]'
      }`}
    >
      {strip && (
        <>
          {strip}
          {/* The amber ring of an open comp row */}
          <span
            aria-hidden="true"
            className={`pointer-events-none absolute inset-0 z-30 rounded-[10px] border border-[#F5A623]/70 transition-opacity duration-200 ${open ? 'opacity-100' : 'opacity-0'}`}
          />
        </>
      )}
      <div className={`relative flex min-h-12 items-center gap-2.5 py-2 pr-3 ${strip ? CLEAR_STRIP : 'pl-3'}`}>
        {/* The row's gold glow under the mouse. Over the header, which is the whole card while closed: a blurred shadow on
            the card itself was redrawn at every height of the animation */}
        {strip && (
          <span
            aria-hidden="true"
            className={`pointer-events-none absolute inset-0 z-30 rounded-[10px] opacity-0 shadow-[inset_0_0_0_1.5px_rgba(212,168,83,0.8),inset_0_0_30px_rgba(212,168,83,0.14)] transition-opacity duration-[160ms] ease-[cubic-bezier(0.23,1,0.32,1)] ${open ? '' : 'group-hover/row:opacity-100 group-hover/row:duration-[240ms]'}`}
          />
        )}
        {lead}
        <div className="min-w-0 flex-1">
          <h3 className={`text-[14px] font-semibold text-[#F3F4F6] ${strip ? 'truncate leading-snug' : 'py-1'}`}>
            {/* The button is the whole header (its ::after covers it), named by the title alone. It answers a press with
                the card's colour: the site's press scale would shrink a full-width row. */}
            <button
              type="button"
              aria-expanded={open}
              aria-controls={bodyId}
              onClick={() => {
                setSeen(true);
                setOpen((v) => !v);
              }}
              className="cursor-pointer text-left outline-none after:absolute after:inset-0 after:rounded-[10px] focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-[#F5C451]/70 active:transform-none!"
            >
              {title}
            </button>
          </h3>
          {under}
        </div>
        {meta}
        <svg
          viewBox="0 0 24 24"
          aria-hidden="true"
          fill="none"
          stroke="currentColor"
          strokeWidth={2}
          strokeLinecap="round"
          strokeLinejoin="round"
          className={`h-4 w-4 shrink-0 text-[#8B919C] transition-transform motion-reduce:transition-none ${
            open ? `rotate-180 duration-300 ${EASE_OPEN}` : `duration-[220ms] ${EASE_CLOSE}`
          }`}
        >
          <path d="m6 9 6 6 6-6" />
        </svg>
      </div>
      {/* Always in the page (crawlers read it); inert while closed, so Tab and screen readers skip it.
          The grid does the clipping, not its item: half way, a 0.5fr row is half the content high but the item in it
          only a quarter, so clipping there cut the text well above the card's edge. */}
      <div
        id={bodyId}
        inert={!open}
        className={`grid overflow-hidden transition-[grid-template-rows] motion-reduce:transition-none ${
          open ? `grid-rows-[1fr] duration-300 ${EASE_OPEN}` : `grid-rows-[0fr] duration-[220ms] ${EASE_CLOSE}`
        }`}
      >
        <div className={`min-h-0 transition-opacity ${open ? `opacity-100 duration-200 ${EASE_OPEN}` : `opacity-0 duration-[220ms] ${EASE_CLOSE}`}`}>
          <div className={`pr-3 pb-3 ${strip ? CLEAR_STRIP : 'pl-3'}`}>
            {seen && pictures}
            {children}
          </div>
        </div>
      </div>
    </div>
  );
};

const TWO_COLUMNS = '(min-width: 1024px)';

/** One column on phones, two independent ones from 1024px: a card that opens pushes its own column, never its neighbour's */
export const GuideDisclosureList: React.FC<{ children: React.ReactElement[] }> = ({ children }) => {
  const [two, setTwo] = useState(() => typeof window !== 'undefined' && window.matchMedia(TWO_COLUMNS).matches);
  useEffect(() => {
    const mq = window.matchMedia(TWO_COLUMNS);
    const on = () => setTwo(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  if (!two) return <div className="mt-3 space-y-2">{children}</div>;
  return (
    <div className="mt-3 grid grid-cols-2 items-start gap-2">
      {[0, 1].map((side) => (
        <div key={side} className="space-y-2">
          {children.filter((_, i) => i % 2 === side)}
        </div>
      ))}
    </div>
  );
};
