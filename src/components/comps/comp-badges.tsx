/**
 * Playstyle and difficulty badges for comp rows, with a hover explanation.
 * Solid pills. Fast (push levels) = blue, reroll ("Cấp N") = brass, difficulty: solid green / blue / red.
 */
import type { MetaComp, PlaystyleTag } from '../../types/tft';
import { tx } from '../../lib/i18n/tx';
import { HintTooltip } from '../common/TftTooltip';

// The game's own HUD icons (CommunityDragon): Buy XP for fast-level plans, the shop Refresh for reroll
const GLYPH = 'w-3.5 h-3.5 shrink-0 object-contain pointer-events-none select-none';
const FastGlyph = ({ className = GLYPH }: { className?: string }) => (
  <img src="/art/tft-ui/buy-xp.png" alt="" aria-hidden="true" width={14} height={14} draggable={false} className={className} />
);
const RerollGlyph = ({ className = GLYPH }: { className?: string }) => (
  <img src="/art/tft-ui/reroll.png" alt="" aria-hidden="true" width={14} height={14} draggable={false} className={className} />
);

/**
 * One source of truth for playstyle colour (badges); the icons are FastGlyph / RerollGlyph below.
 * `fill` is the solid badge background (always white text, every fill passes 4.5:1).
 */
export const PLAYSTYLE_TOKENS = {
  fast: { fill: '#1E3A5F' },
  // Dark navy / dark brass like the in-game Buy XP and Roll buttons, so the game icons stand out
  reroll: { fill: '#4A3A18' },
} as const;
export { FastGlyph, RerollGlyph };

// Solid fill, no outline (flat game UI); text is always white
const BADGE_INK = '#FFFFFF';
const BADGE = 'inline-flex items-center gap-1 h-5 px-1.5 rounded-[5px] text-[11px] font-semibold leading-none cursor-help whitespace-nowrap';

/**
 * Plain-text playstyle in the badges' own words ("Standard" → "Tiêu chuẩn", "Slow Roll 6" → "Cấp 6"),
 * for text spots that can't hold a badge. Fast 8 / Fast 9 are the game's terms in every language.
 */
export function playstyleLabel(playstyle: PlaystyleTag): string {
  if (playstyle === 'Standard') return tx('Standard', 'Tiêu chuẩn');
  if (playstyle.startsWith('Slow Roll ')) {
    return tx('Lv {n} reroll', 'Cấp {n}', { n: playstyle.slice('Slow Roll '.length) });
  }
  return playstyle;
}

export function PlaystyleBadge({ playstyle }: { playstyle: PlaystyleTag }) {
  if (playstyle === 'Standard') {
    return (
      <HintTooltip
        title={tx('Standard', 'Tiêu chuẩn')}
        text={tx('Level on curve and roll at 8 for your carries.', 'Lên cấp theo nhịp thường, roll ở cấp 8 tìm chủ lực.')}
      >
        <span className={`${BADGE} bg-white/[0.08] text-[#C9CDD4]`}>{tx('Standard', 'Tiêu chuẩn')}</span>
      </HintTooltip>
    );
  }
  const level = playstyle.slice(-1);
  if (playstyle.startsWith('Fast')) {
    return (
      <HintTooltip
        title={`Fast ${level}`}
        text={tx(
          `Save gold and level fast to ${level}, then roll there for 4 and 5-cost carries.`,
          `Giữ vàng, lên nhanh cấp ${level} rồi mới roll tìm chủ lực 4–5 vàng.`
        )}
      >
        <span className={`${BADGE} font-bold`} style={{ color: BADGE_INK, backgroundColor: PLAYSTYLE_TOKENS.fast.fill }}>
          <FastGlyph />
          Fast {level}
        </span>
      </HintTooltip>
    );
  }
  return (
    <HintTooltip
      title={tx(`Reroll at level ${level}`, `Reroll ở cấp ${level}`)}
      text={tx(
        `Stay at level ${level} and roll above 50 gold until your cheap carries are 3-star.`,
        `Dừng ở cấp ${level}, giữ trên 50 vàng và roll dần tới khi chủ lực giá rẻ lên 3 sao.`
      )}
    >
      <span className={`${BADGE} font-bold`} style={{ color: BADGE_INK, backgroundColor: PLAYSTYLE_TOKENS.reroll.fill }}>
        <RerollGlyph />
        {tx(`Lv ${level}`, `Cấp ${level}`)}
      </span>
    </HintTooltip>
  );
}

/**
 * Solid difficulty pills, white text: green / blue / red (hard reads as a warning at a glance).
 * Fills are the 2 / 3-cost hues and red, darkened where needed so white text passes 4.5:1.
 */
const DIFFICULTY: Record<MetaComp['difficulty'], { bg: string; en: string; vi: string; hintEn: string; hintVi: string }> = {
  'Dễ': {
    bg: '#0F7F5C',
    en: 'Easy',
    vi: 'Dễ',
    hintEn: 'Simple plan and forgiving items: a good pick while learning the set.',
    hintVi: 'Lối chơi đơn giản, đồ dễ ghép: hợp khi mới làm quen mùa.',
  },
  'Trung bình': {
    bg: '#207AC7',
    en: 'Medium',
    vi: 'Trung bình',
    hintEn: 'Needs the right items or timing, but the plan is clear.',
    hintVi: 'Cần đúng đồ hoặc đúng thời điểm, nhưng hướng đi rõ ràng.',
  },
  'Khó': {
    bg: '#D7383E',
    en: 'Hard',
    vi: 'Khó',
    hintEn: 'Tight economy, specific items or careful positioning: for experienced players.',
    hintVi: 'Kinh tế chặt, cần đồ đặc thù hoặc xếp vị trí kỹ: dành cho người chơi quen tay.',
  },
};

export function DifficultyBadge({ difficulty }: { difficulty: MetaComp['difficulty'] }) {
  const d = DIFFICULTY[difficulty] ?? DIFFICULTY['Trung bình'];
  return (
    <HintTooltip title={tx(`Difficulty: ${d.en}`, `Độ khó: ${d.vi}`)} text={tx(d.hintEn, d.hintVi)}>
      <span
        className={`${BADGE} font-bold`}
        style={{ backgroundColor: d.bg, color: BADGE_INK }}
      >
        {tx(d.en, d.vi)}
      </span>
    </HintTooltip>
  );
}
