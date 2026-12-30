/**
 * Playstyle and difficulty badges for comp rows, with a hover explanation.
 * Solid pills. Fast (push levels) = blue, reroll ("Cấp N") = brass, difficulty: solid green / blue / red.
 */
import type { MetaComp, PlaystyleTag } from '../../types/tft';
import { tx } from '../../lib/i18n/tx';
import { rerollEndLevel, type EndLevelShare } from '../../lib/reroll-end-level';
import { HintTooltip } from '../common/TftTooltip';
import { DIAMOND_INK, DIAMOND_TIER_BG } from '../primitives/MetallicTierBadge';
import { champById, itemById } from '../../data/gameData';
import { useLanguage } from '../../lib/i18n/LanguageContext';
import type { CompHeroAugment } from '../../lib/hero-augment';
import { isExodiaComp } from '../../lib/exodia';

// The game's own HUD icons (CommunityDragon): Buy XP for fast-level plans, the shop Refresh for reroll
const GLYPH = 'w-3.5 h-3.5 shrink-0 object-contain pointer-events-none select-none';
const FastGlyph = ({ className = GLYPH }: { className?: string }) => (
  <img src="/art/tft-ui/buy-xp.png" alt="" aria-hidden="true" width={14} height={14} draggable={false} className={className} />
);
const RerollGlyph = ({ className = GLYPH }: { className?: string }) => (
  <img src="/art/tft-ui/reroll.png" alt="" aria-hidden="true" width={14} height={14} draggable={false} className={className} />
);

/** Five facets fitted into one gem, in the prismatic hues of 7-cost units (gameData COST7_PRISMATIC; owner 30/12/2026) */
const ExodiaGlyph = ({ className = GLYPH }: { className?: string }) => (
  <img src="/art/tft-ui/exodia.svg" alt="" aria-hidden="true" width={14} height={14} draggable={false} className={className} />
);

/**
 * One source of truth for playstyle colour (badges); the icons are FastGlyph / RerollGlyph below.
 * `fill` is the solid badge background (always white text, every fill passes 4.5:1).
 */
export const PLAYSTYLE_TOKENS = {
  fast: { fill: '#1E3A5F' },
  // Dark navy / dark brass like the in-game Buy XP and Roll buttons, so the game icons stand out
  reroll: { fill: '#4A3A18' },
  // Deep violet: the pastel gem reads on it, and white text keeps 11:1
  exodia: { fill: '#3A2A66' },
} as const;
export { ExodiaGlyph, FastGlyph, RerollGlyph };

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

/**
 * `levelBoards`: the comp's end-level shares; a reroll badge then also names the level most games end at
 * ("Cấp 6 → 9", reroll-end-level.ts).
 */
export function PlaystyleBadge({
  playstyle,
  levelBoards,
}: {
  playstyle: PlaystyleTag;
  levelBoards?: readonly EndLevelShare[];
}) {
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
          'Save gold and level fast to {level}, then roll there for 4 and 5-cost carries.',
          'Giữ vàng, lên nhanh cấp {level} rồi mới roll tìm chủ lực 4–5 vàng.',
          { level }
        )}
      >
        <span className={`${BADGE} font-bold`} style={{ color: BADGE_INK, backgroundColor: PLAYSTYLE_TOKENS.fast.fill }}>
          <FastGlyph />
          Fast {level}
        </span>
      </HintTooltip>
    );
  }
  const endLevel = rerollEndLevel(playstyle, levelBoards);
  return (
    <HintTooltip
      title={tx('Reroll at level {level}', 'Reroll ở cấp {level}', { level })}
      text={tx(
        'Stay at level {level} and roll above 50 gold until your cheap carries are 3-star.',
        'Dừng ở cấp {level}, giữ trên 50 vàng và roll dần tới khi chủ lực giá rẻ lên 3 sao.',
        { level }
      )}
    >
      <span className={`${BADGE} font-bold`} style={{ color: BADGE_INK, backgroundColor: PLAYSTYLE_TOKENS.reroll.fill }}>
        <RerollGlyph />
        {tx('Lv {level}', 'Cấp {level}', { level })}
        {endLevel ? ` → ${endLevel}` : ''}
      </span>
    </HintTooltip>
  );
}

/** Next to the Fast 9 badge of a comp players call Exodia (lib/exodia.ts); renders nothing for the others */
export function ExodiaBadge({ comp }: { comp: Pick<MetaComp, 'units' | 'bisDeltas' | 'playstyle'> }) {
  if (!isExodiaComp(comp)) return null;
  return (
    <HintTooltip
      title="Exodia"
      text={tx(
        'A board stacked with 5-cost units. It costs a lot of gold: go for it with plenty of health, and reach level 10 if you can.',
        'Đội dồn nhiều tướng 5 vàng. Rất tốn vàng: chỉ nên theo khi còn nhiều máu, và lên được cấp 10 thì càng mạnh.'
      )}
    >
      <span className={`${BADGE} font-bold`} style={{ color: BADGE_INK, backgroundColor: PLAYSTYLE_TOKENS.exodia.fill }}>
        <ExodiaGlyph />
        Exodia
      </span>
    </HintTooltip>
  );
}

/**
 * Solid difficulty pills, white text: green / blue / red (hard reads as a warning at a glance).
 * Fills are the 2 / 3-cost hues and red, darkened where needed so white text passes 4.5:1.
 */
const DIFFICULTY: Record<MetaComp['difficulty'], { bg: string; label: () => string; title: () => string; hint: () => string }> = {
  'Dễ': {
    bg: '#0F7F5C',
    label: () => tx('Easy', 'Dễ'),
    title: () => tx('Difficulty: Easy', 'Độ khó: Dễ'),
    hint: () => tx('Simple plan and forgiving items: a good pick while learning the set.', 'Lối chơi đơn giản, đồ dễ ghép: hợp khi mới làm quen mùa.'),
  },
  'Trung bình': {
    bg: '#1E76C1',
    label: () => tx('Medium', 'Trung bình'),
    title: () => tx('Difficulty: Medium', 'Độ khó: Trung bình'),
    hint: () => tx('Needs the right items or timing, but the plan is clear.', 'Cần đúng đồ hoặc đúng thời điểm, nhưng hướng đi rõ ràng.'),
  },
  'Khó': {
    bg: '#D7383E',
    label: () => tx('Hard', 'Khó'),
    title: () => tx('Difficulty: Hard', 'Độ khó: Khó'),
    hint: () => tx('Tight economy, specific items or careful positioning: for experienced players.', 'Kinh tế chặt, cần đồ đặc thù hoặc xếp vị trí kỹ: dành cho người chơi quen tay.'),
  },
};

export function DifficultyBadge({ difficulty }: { difficulty: MetaComp['difficulty'] }) {
  const d = DIFFICULTY[difficulty] ?? DIFFICULTY['Trung bình'];
  return (
    <HintTooltip title={d.title()} text={d.hint()}>
      <span
        className={`${BADGE} font-bold`}
        style={{ backgroundColor: d.bg, color: BADGE_INK }}
      >
        {d.label()}
      </span>
    </HintTooltip>
  );
}

/** Owner-picked comp (tier S+): the S+ strip's diamond face, text only. */
export function CuratedBadge() {
  return (
    <HintTooltip
      title={tx('MetaTFT pick', 'MetaTFT đề xuất')}
      text={tx('Hand-picked and researched by MetaTFT, pinned to the top of the list.', 'Đội hình được MetaTFT chọn lọc và nghiên cứu kỹ, ghim lên đầu danh sách.')}
    >
      <span className={`${BADGE} font-bold`} style={{ background: DIAMOND_TIER_BG, color: DIAMOND_INK }}>
        {tx("Editor's pick", 'Đề xuất')}
      </span>
    </HintTooltip>
  );
}

/**
 * The comp is built on a Hero Augment ("Lõi Anh Hùng"): the augment's icon after the comp's name, hover for which one and why
 * it is read off the board (owner 16/12/2026: "có cách nào phân biệt được hồi có lõi anh hùng", "nên show gì cho nhận
 * biết"). The same icon sits on the hero unit's portrait.
 */
export function HeroAugmentChip({
  hero,
  share,
}: {
  hero: CompHeroAugment;
  /** heroAugmentShare(): how many of the comp's boards are played with the augment */
  share?: { share: number; boards: number } | null;
}) {
  const { locName, locDesc } = useLanguage();
  // Rounded to 5% (an estimate off item counts), never shown as 0% or 100%
  const pct = share ? Math.min(95, Math.max(5, Math.round((share.share * 100) / 5) * 5)) : null;
  const unit = locName(champById.get(hero.champId));
  const items = hero.damageItems.map((id) => locName(itemById.get(id))).filter(Boolean).join(', ');
  return (
    <HintTooltip
      title={tx('Hero Augment: {name}', 'Lõi Anh Hùng: {name}', { name: locName(hero.augment) })}
      text={
        <>
          <span className="block">{locDesc(hero.augment)}</span>
          <span className="block mt-1.5 text-[#8B919C]">
            {tx(
              'A Hero Augment comp: {unit} holds damage items ({items}), and only deals damage like that with this augment.',
              'Đội chơi Lõi Anh Hùng: {unit} cầm đồ công ({items}), và chỉ gây sát thương như vậy khi có Lõi này.',
              { unit, items }
            )}
          </span>
          {pct != null && pct < 90 && (
            <span className="block mt-1.5 text-[#E5E7EB]">
              {tx(
                'In about {pct}% of this comp\'s games {unit} holds damage items. The rest play the same units without the augment, and the comp\'s numbers count both.',
                'Khoảng {pct}% số trận của đội có {unit} cầm đồ công. Các trận còn lại chơi cùng bộ tướng nhưng không lấy Lõi, và số liệu của đội tính cả hai.',
                { pct, unit }
              )}
            </span>
          )}
        </>
      }
    >
      {/* Focusable: the tooltip opens on focus, so a tap on a phone or Tab reaches the explanation too */}
      <span
        role="img"
        tabIndex={0}
        className="inline-flex h-6 w-6 shrink-0 cursor-help overflow-hidden rounded-[6px] border border-[#F5C451]/80 bg-[#111318]"
        aria-label={tx('Hero Augment: {name}', 'Lõi Anh Hùng: {name}', { name: locName(hero.augment) })}
      >
        <img src={hero.augment.icon} alt="" loading="lazy" decoding="async" className="h-full w-full object-cover" />
      </span>
    </HintTooltip>
  );
}
