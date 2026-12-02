import { getRegaliaUrl } from '../../data/gameData';
import { tx } from '../../lib/i18n/tx';

/** Widths of the ghost name bars, so the faded table doesn't read as identical stripes */
const GHOST_NAME_WIDTHS = ['46%', '38%', '52%', '30%', '44%', '36%', '48%', '40%'];

/**
 * Ladder empty state: Riot answered, but nobody has finished a ranked game high enough yet (first
 * hours of a set). A faded table silhouette keeps the page shaped like a ladder; the real Challenger
 * crest is the focal point. Not used when Riot is unreachable — that is an error, not "empty".
 */
export function LadderNotOpenYet({
  setNumber,
  compsHref,
  onLookup,
}: {
  setNumber: number;
  compsHref: string;
  onLookup: () => void;
}) {
  const crest = getRegaliaUrl('Challenger');
  const bar = 'h-2 rounded-[4px] bg-white/[0.06]';
  return (
    <div className="relative">
      {/* Fades out with a mask, no backdrop fill: the page's season art stays visible around it */}
      <table className="w-full [mask-image:linear-gradient(180deg,#000_0%,rgba(0,0,0,0.25)_45%,transparent_80%)]" aria-hidden="true">
        <tbody>
          {GHOST_NAME_WIDTHS.map((w, i) => (
            <tr key={i} className="h-10">
              <td className="pl-2 pr-2 w-12">
                <div className={`${bar} w-3.5`} />
              </td>
              <td className="px-2">
                <div className={bar} style={{ width: w }} />
              </td>
              <td className="px-2 w-20">
                <div className={`${bar} w-8 ml-auto`} />
              </td>
              <td className="px-2 w-28">
                <div className={`${bar} w-12 ml-auto`} />
              </td>
              <td className="pl-2 pr-2 w-20">
                <div className={`${bar} w-9 ml-auto`} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="absolute inset-0 flex flex-col items-center justify-center px-4 text-center">
        {crest && <img src={crest} alt="" className="w-[88px] h-[88px] object-contain mb-3.5" />}
        <p className="text-[20px] font-bold text-[#F3F4F6]">{tx('The ladder is not open yet', 'Bảng xếp hạng chưa mở')}</p>
        <p className="mt-1.5 mb-[18px] max-w-[440px] text-[13px] text-[#9CA3AF]">
          {tx(
            'Set {set} just started and nobody has a ranked placement yet. The ladder appears as soon as players climb.',
            'Mùa {set} vừa bắt đầu, chưa kỳ thủ nào có hạng. Bảng tự hiện khi có người lên hạng.',
            { set: setNumber }
          )}
        </p>
        <div className="flex flex-wrap justify-center gap-2">
          <a href={compsHref} className="btn-primary h-9 px-4 text-[13px] inline-flex items-center">
            {tx('See the strongest comps', 'Xem đội hình mạnh')}
          </a>
          <button
            type="button"
            onClick={onLookup}
            className="h-9 px-3.5 rounded-[8px] text-[13px] font-medium bg-[#1F222B] hover:bg-[#262A34] text-[#E5E7EB] cursor-pointer transition-colors"
          >
            {tx('Look up a player', 'Tra cứu kỳ thủ')}
          </button>
        </div>
      </div>
    </div>
  );
}
