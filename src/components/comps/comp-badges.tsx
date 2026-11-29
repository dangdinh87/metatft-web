/**
 * Outlined playstyle and difficulty badges for comp rows, with a hover explanation.
 * Fast (push levels) = blue, reroll ("Cấp N") = brass, difficulty: easy green, medium amber, hard red.
 */
import type { ReactNode } from 'react';
import type { MetaComp, PlaystyleTag } from '../../types/tft';
import { tx } from '../../lib/i18n/tx';
import { HintTooltip } from '../common/TftTooltip';

function Glyph({ children }: { children: ReactNode }) {
  return (
    <svg viewBox="0 0 16 16" className="w-3 h-3 shrink-0" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      {children}
    </svg>
  );
}
const FastGlyph = () => (
  <Glyph>
    <path d="M4 8.5 8 4.5l4 4" />
    <path d="M4 12.5 8 8.5l4 4" />
  </Glyph>
);
// Reroll = rolling the shop: a die reads as "roll" at a glance, unlike a generic refresh arrow
const RerollGlyph = () => (
  <svg viewBox="0 0 16 16" className="w-3 h-3 shrink-0" aria-hidden>
    <rect x="1.5" y="1.5" width="13" height="13" rx="2.5" fill="none" stroke="currentColor" strokeWidth="1.8" />
    <circle cx="5.2" cy="5.2" r="1.25" fill="currentColor" />
    <circle cx="8" cy="8" r="1.25" fill="currentColor" />
    <circle cx="10.8" cy="10.8" r="1.25" fill="currentColor" />
  </svg>
);

/** One source of truth for playstyle colour + icon (badges here, filter menu, anything else). */
export const PLAYSTYLE_TOKENS = {
  fast: { text: '#60A5FA', border: '#3B82F6' },
  reroll: { text: '#D9B66A', border: '#C9A45C' },
} as const;
export { FastGlyph, RerollGlyph };

// Solid tinted fill, no outline (flat game UI)
const BADGE = 'inline-flex items-center gap-1 h-5 px-1.5 text-[11px] font-semibold leading-none cursor-help whitespace-nowrap';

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
        <span className={BADGE} style={{ color: PLAYSTYLE_TOKENS.fast.text, backgroundColor: `${PLAYSTYLE_TOKENS.fast.border}2E` }}>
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
      <span className={BADGE} style={{ color: PLAYSTYLE_TOKENS.reroll.text, backgroundColor: `${PLAYSTYLE_TOKENS.reroll.border}2E` }}>
        <RerollGlyph />
        {tx(`Lv ${level}`, `Cấp ${level}`)}
      </span>
    </HintTooltip>
  );
}

const DIFFICULTY: Record<MetaComp['difficulty'], { cls: string; en: string; vi: string; hintEn: string; hintVi: string }> = {
  'Dễ': {
    cls: 'bg-[#22C55E]/[0.16] text-[#4ADE80]',
    en: 'Easy',
    vi: 'Dễ',
    hintEn: 'Simple plan and forgiving items: a good pick while learning the set.',
    hintVi: 'Lối chơi đơn giản, đồ dễ ghép: hợp khi mới làm quen mùa.',
  },
  'Trung bình': {
    cls: 'bg-[#F59E0B]/[0.16] text-[#FBBF24]',
    en: 'Medium',
    vi: 'Vừa',
    hintEn: 'Needs the right items or timing, but the plan is clear.',
    hintVi: 'Cần đúng đồ hoặc đúng thời điểm, nhưng hướng đi rõ ràng.',
  },
  'Khó': {
    cls: 'bg-[#F43F5E]/[0.16] text-[#FB7185]',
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
      <span className={`${BADGE} ${d.cls}`}>{tx(d.en, d.vi)}</span>
    </HintTooltip>
  );
}
