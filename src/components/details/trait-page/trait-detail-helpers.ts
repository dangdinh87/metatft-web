/**
 * Trait page helpers, moved unchanged from the previous TraitDetailPage: dataset text parsing, trait kind,
 * and the "open in builder" core board.
 */
import { itemById, resolveCanonicalItemId } from '../../../data/gameData';
import { traitKind } from '../../../lib/trait-kind';
import { cleanTraitDescLines, readableStatText } from '../../../lib/trait-desc-lines';
import type { BoardUnit, Champion, Trait } from '../../../types/tft';

export function formatBreakpointRange(minUnits: number, maxUnits: number): string {
  if (maxUnits >= 100) return `${minUnits}+`;
  return minUnits === maxUnits ? `${minUnits}` : `${minUnits}–${maxUnits}`;
}

/**
 * Dataset trait text ships with its numeric variables stripped
 * ("% (SMPT) , +% (SMPT) mỗi lần thi triển"). Keep the intro line, and pair one
 * effect line per breakpoint only when that shape is clean. Otherwise the caller
 * falls back to the unit range ("2–3 tướng"). Score tables and a "(1) …" repeat of the intro are
 * dropped (shared with the tooltip).
 */
function parseTraitDescRaw(
  desc: string,
  effectCount: number
): { intro: string[]; effectTexts: string[] } {
  const lines = cleanTraitDescLines(desc, (l) => !/[:：]\s*[,;%][,;\s%]*$/.test(l));
  const tail = lines.slice(1);
  // Digit-less breakpoint lines are empty templates, but a unique trait's extra lines are prose
  const tailIsTemplateOnly = effectCount >= 2 && tail.length > 0 && tail.every((l) => !/\d/.test(l));
  const pairable =
    !tailIsTemplateOnly &&
    effectCount >= 2 &&
    lines.length === effectCount + 1 &&
    tail.every((l) => /\p{L}/u.test(l) && !/^[,;.:)|]/.test(l));
  if (pairable) return { intro: [lines[0]], effectTexts: lines.slice(1) };
  if (tailIsTemplateOnly) return { intro: lines.slice(0, 1), effectTexts: [] };
  // Drop lines whose numbers were stripped ("Yorick: +% Máu", "Zyra: + Đòn Đánh").
  const GARBLED = /(^|[\s(:])[+\-−]\s*%|(^|[\s:])\+\s+\p{L}|\([^)]*\)\s*,/u;
  return { intro: lines.filter((l) => !GARBLED.test(l)), effectTexts: [] };
}

/** parseTraitDesc with stat names readable ("(Tốc Độ Đánh) 25%" → "Tốc Độ Đánh 25%"), for display. */
export function parseTraitDesc(desc: string, effectCount: number): { intro: string[]; effectTexts: string[] } {
  const { intro, effectTexts } = parseTraitDescRaw(desc, effectCount);
  return { intro: intro.map(readableStatText), effectTexts: effectTexts.map(readableStatText) };
}

export const CORE_ORIGIN_NAMES = new Set<string>([
  'Hoa Linh',
  'Thần Rừng',
  'Quái Rừng',
  'Tiên Hắc Ám',
  'Hỏa Ngục',
  'Tinh Nghịch',
  'Gai Đen',
  'Mặt Trăng',
  'Mặt Trời',
  'Nguyên Sinh',
  'Tiên Linh',
  'Thực Vật',
]);

export const CORE_CLASS_NAMES = new Set<string>([
  'Đấu Sĩ',
  'Dũng Sĩ',
  'Vệ Quân',
  'Tiên Phong',
  'Tàn Phá',
  'Đao Phủ',
  'Thợ Săn',
  'Liên Kích',
  'Thuật Sư',
  'Thuật Sĩ',
  'Thích Ứng',
  'Triệu Hồi',
]);

/** Dataset kind first (Set 19 band traits are origins); the Set 18 name lists only for older data. */
export function getTraitKind(trait: Trait): 'origin' | 'class' | 'unique' {
  return traitKind(trait, { origins: CORE_ORIGIN_NAMES, classes: CORE_CLASS_NAMES });
}

export function buildTraitBoardLayout(champions: Champion[], trait: Trait): BoardUnit[] {
  const sorted = [...champions].sort((a, b) => a.cost - b.cost);
  const selected = sorted.slice(0, 9);

  // Identify primary tank & primary carry to equip recommended BiS items
  const bestTank = [...selected]
    .filter((c) => c.stats.range <= 1 || c.role === 'Tank')
    .sort((a, b) => b.cost - a.cost || a.avgPlace - b.avgPlace)[0];
  const bestCarry = [...selected]
    .filter((c) => c.apiName !== bestTank?.apiName)
    .sort((a, b) => b.cost - a.cost || a.avgPlace - b.avgPlace)[0];

  const frontCols = [3, 2, 4, 1, 5, 0, 6];
  const midCols = [3, 4, 2, 5, 1, 6, 0];
  const backCols = [6, 0, 5, 1, 4, 2, 3];
  let fIdx = 0;
  let mIdx = 0;
  let bIdx = 0;

  return selected.map((c) => {
    let row = 0;
    let col = 3;
    if (c.stats.range <= 1) {
      row = 0;
      col = frontCols[fIdx % frontCols.length];
      fIdx += 1;
    } else if (c.stats.range === 2) {
      row = 1;
      col = midCols[mIdx % midCols.length];
      mIdx += 1;
    } else {
      row = 3;
      col = backCols[bIdx % backCols.length];
      bIdx += 1;
    }

    const equipBis =
      c.apiName === bestTank?.apiName || c.apiName === bestCarry?.apiName
        ? c.recommendedItems
            .map((id) => resolveCanonicalItemId(id))
            .filter((id) => itemById.has(id))
            .slice(0, 3)
        : [];

    const unit: BoardUnit = {
      champId: c.apiName,
      row,
      col,
      stars: 2,
      items: equipBis,
    };

    if (c.apiName === 'DA_Lux18_Base' && CORE_ORIGIN_NAMES.has(trait.name)) {
      unit.luxElement = trait.name;
    }

    return unit;
  });
}

