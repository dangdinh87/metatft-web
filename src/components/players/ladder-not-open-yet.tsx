import '@fontsource/oswald/latin-700.css';
import '@fontsource/oswald/vietnamese-700.css';
import { getRegaliaUrl } from '../../data/gameData';
import { tx } from '../../lib/i18n/tx';
import { liveSetArt } from '../common/SetBackdrop';

/** Apex tiers shown as a locked ladder under the title, lowest first */
const LOCKED_TIERS = ['MASTER', 'GRANDMASTER', 'CHALLENGER'] as const;

/**
 * Ladder empty state, the in-game "ranked locked" way: Riot answered but nobody has a ranked placement
 * yet (first hours of a set). Live-set key art behind, the Challenger crest, a poster title and the
 * apex tiers greyed out as still locked. Never used when Riot is unreachable (that is an error).
 */
export function LadderNotOpenYet({
  setNumber,
  regionName,
  tierName,
  compsHref,
  onLookup,
}: {
  setNumber: number;
  regionName: string;
  /** Localized tier name for an upper-case key (rank.* strings) */
  tierName: (key: string) => string;
  compsHref: string;
  onLookup: () => void;
}) {
  const art = liveSetArt();
  const crest = getRegaliaUrl('Challenger');
  return (
    <div className="relative overflow-hidden rounded-[14px] bg-[#0B0D11] min-h-[440px] grid place-items-center text-center">
      <picture aria-hidden="true">
        <source media="(min-width: 1280px)" srcSet={art.wide} />
        <img src={art.narrow} alt="" className="absolute inset-0 w-full h-full object-cover opacity-55" />
      </picture>
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgba(11,13,17,0.55)_0%,rgba(11,13,17,0.92)_62%,#0B0D11_100%)]"
      />
      <div className="relative px-5 py-8">
        {crest && <img src={crest} alt="" className="mx-auto w-28 h-28 sm:w-[148px] sm:h-[148px] object-contain" />}
        <p className="mt-1.5 text-[12px] font-semibold tracking-[0.06em] text-[#E9C86F]">
          {tx('SET {set} · {region}', 'MÙA {set} · {region}', { set: setNumber, region: regionName.toUpperCase() })}
        </p>
        <h2 className="mt-1.5 mb-2 font-['Oswald','Be_Vietnam_Pro',sans-serif] font-bold uppercase leading-none tracking-[0.02em] text-white text-[34px] sm:text-[48px]">
          {tx('The ladder is not open yet', 'Bảng xếp hạng chưa mở')}
        </h2>
        <p className="mx-auto mb-5 max-w-[460px] text-[13px] sm:text-[14px] text-[#C9CDD5]">
          {tx(
            'The new set just started and nobody has a ranked placement yet. The ladder appears as soon as players climb.',
            'Mùa mới vừa bắt đầu, chưa kỳ thủ nào có hạng. Bảng tự hiện khi có người lên hạng.'
          )}
        </p>
        <ul className="mb-6 flex justify-center gap-5 sm:gap-6" aria-label={tx('Locked tiers', 'Các bậc đang khoá')}>
          {LOCKED_TIERS.map((key) => {
            const icon = getRegaliaUrl(key);
            return (
              <li key={key} className="flex flex-col items-center gap-1 text-[11px] text-[#8B919C]">
                {/* Greyed crest = still locked (a static state, not a hover effect) */}
                {icon && <img src={icon} alt="" className="w-12 h-12 object-contain opacity-75 grayscale brightness-[1.15]" />}
                {tierName(key)}
              </li>
            );
          })}
        </ul>
        <div className="flex flex-wrap justify-center gap-2">
          <a href={compsHref} className="btn-primary h-10 px-[18px] text-[14px] inline-flex items-center">
            {tx('See the strongest comps', 'Xem đội hình mạnh')}
          </a>
          <button
            type="button"
            onClick={onLookup}
            className="h-10 px-4 rounded-[8px] text-[14px] font-semibold bg-white/[0.08] hover:bg-white/[0.12] text-[#F3F4F6] cursor-pointer transition-colors"
          >
            {tx('Look up a player', 'Tra cứu kỳ thủ')}
          </button>
        </div>
      </div>
    </div>
  );
}
