/**
 * The season's names for the comp search (comp-query.ts): champions, traits, emblems, items, augments and ways to play,
 * with their nicknames. Also what the chat assistant reads questions with (assistant-question-reader.ts), so no browser
 * module may be imported here: this file is in the Worker.
 */
import { champById, tftData, traitByName } from '../../data/gameData';
import { aliasesOf } from '../../lib/tft-aliases';
import type { Concept } from './comp-query';

export type Named = { name: string; nameEn?: string };
export const both = (e: Named): string[] => (e.nameEn && e.nameEn !== e.name ? [e.name, e.nameEn] : [e.name]);

const rollNames = (lv: number): string[] =>
  ['Reroll', 'Roll', 'Slow roll'].flatMap((r) => [`${r} cấp ${lv}`, `${r} ${lv}`, `${r} level ${lv}`, `${r} lv ${lv}`, `${r} ở cấp ${lv}`]);
// A letter alone is no tier ("a", "s"); "S+" can be nothing else
const tierNames = (t: string): string[] => [...(t === 'S+' ? [t] : []), `Bậc ${t}`, `Tier ${t}`, `${t} tier`, `Hạng ${t}`, `Tướng bậc ${t}`];

/** Ways to play: what the row's badges say, in the words players use for them */
const PLAY_CONCEPTS: Concept[] = [
  { key: 'style:fast8', names: ['Fast 8', 'F8', 'Lên 8'] },
  { key: 'style:fast9', names: ['Fast 9', 'F9', 'Lên 9'] },
  { key: 'style:fast', names: ['Fast'] },
  { key: 'style:roll', names: ['Reroll', 'Roll', 'Slow roll'] },
  { key: 'style:roll5', names: [...rollNames(5), 'Hyper roll'] },
  { key: 'style:roll6', names: rollNames(6) },
  { key: 'style:roll7', names: rollNames(7) },
  ...['S+', 'S', 'A', 'B', 'C', 'D'].map((t) => ({ key: `tier:${t}`, names: tierNames(t) })),
  { key: 'easy', names: ['Dễ chơi', 'Dễ đánh', 'Dễ thở', 'Dễ leo rank', 'Người mới', 'Tân thủ', 'Easy', 'Beginner', 'Newbie'] },
  { key: 'hard', names: ['Khó chơi', 'Khó đánh', 'Hard'] },
  { key: 'open', names: ['Ít người chơi', 'Ít người đánh', 'Ít ai chơi', 'Ít tranh', 'Ít đụng', 'Không đụng', 'Uncontested', 'Low contest'] },
  { key: 'crowded', names: ['Nhiều người chơi', 'Phổ biến', 'Contested', 'Popular'] },
  { key: 'exodia', names: ['Exodia', 'Exo'], aliases: ['xsodia'] },
  { key: 'hero', names: ['Lõi anh hùng', 'Hero augment'] },
  { key: 'offbeat', names: ['Bài dị', 'Đội hình dị', 'Offbeat', 'Off meta'] },
  // "reroll 3 vàng", "đội 4 vàng": what the comp's main carry costs
  ...[1, 2, 3, 4, 5].map((n) => ({ key: `cost:${n}`, names: ['', 'Tướng ', 'Carry ', 'Chủ lực ', 'Đội ', 'Bài '].flatMap((who) => [`${who}${n} vàng`, `${who}${n} tiền`]).concat(`${n} cost`, `${n} cost carry`) })),
  { key: 'dmg:ap', names: ['AP', 'Đội AP', 'Đội hình AP', 'Bài AP', 'Comp AP', 'AP comp', 'Carry AP', 'AP carry', 'Sát thương phép'] },
  { key: 'dmg:ad', names: ['AD', 'Đội AD', 'Đội hình AD', 'Bài AD', 'Comp AD', 'AD comp', 'Carry AD', 'AD carry', 'Sát thương vật lý'] },
  { key: 'strong', names: ['Mạnh', 'Mạnh nhất', 'Đội mạnh', 'Đội mạnh nhất', 'Đội hình mạnh', 'Đội hình mạnh nhất', 'Bài mạnh', 'Bài mạnh nhất', 'Comp mạnh', 'Comp mạnh nhất', 'Tốt nhất', 'Đội hình tốt nhất', 'Ngon nhất', 'Leo rank', 'Leo hạng', 'OP', 'Strongest', 'Strongest comps', 'Best comp', 'Best comps', 'Meta comps', 'What to play', 'Đội hình meta', 'Bài meta', 'Nên chơi gì', ...['Đội', 'Bài', 'Đội hình', 'Comp'].flatMap((what) => [`${what} tốt`, `${what} ngon`, `${what} nào mạnh`, `${what} nào mạnh nhất`, `${what} gì mạnh`, `Nên chơi ${what} nào`, `Nên chơi ${what} gì`])], soft: true },
  { key: 'top1', names: ['Top 1', 'Hay top 1', 'Dễ top 1', 'Ăn top 1', 'Win rate', 'Tỉ lệ thắng', 'Tỷ lệ thắng'], soft: true },
  { key: 'top4', names: ['Top 4', 'Hay top 4', 'Dễ top 4', 'Vào top 4', 'Ổn định', 'Consistent'], soft: true },
  { key: 'early', names: ['Đầu game', 'Đầu trận', 'Đội đầu game', 'Bài đầu game', 'Đội hình đầu game', 'Early', 'Early game', 'Early comps', 'Opener', 'Openers', ...[4, 5, 6, 7].flatMap((n) => [`Cấp ${n}`, `Đội cấp ${n}`, `Đội hình cấp ${n}`, `Level ${n}`])], soft: true },
  // Everyday words in these names ("chơi", "người") must not be guessed at one by one, and the newer ones share theirs
  // with half the game ("đội hình", "tỉ lệ", "tướng"): those count written out only
].map((c) => ({ ...c, strict: 'soft' in c || /^(cost|dmg):/.test(c.key) ? ('whole' as const) : true }));

/** Everything the box can name; `used` = the concepts some listed comp has. `localName` adds the page's own language (Korean, Thai…) to Vietnamese and English. */
export function seasonConcepts(used: ReadonlySet<string>, localName?: (e: Named) => string): Concept[] {
  const names = (e: Named): string[] => (localName ? [...both(e), localName(e)] : both(e));
  const out: Concept[] = [];
  for (const c of champById.values()) if (!out.some((o) => o.key === `unit:${c.apiName}`)) out.push({ key: `unit:${c.apiName}`, names: names(c), aliases: [...aliasesOf(c)] });
  for (const t of tftData.traits) out.push({ key: `trait:${t.apiName}`, names: names(t), aliases: [...aliasesOf(t)] });
  for (const item of tftData.items) {
    // Every item has a radiant twin with the same name and more: only the ones a comp shows
    if (item.category === 'radiant' && !used.has(`item:${item.apiName}`)) continue;
    if (item.category === 'emblem') {
      const trait = item.emblemTraitName ? traitByName.get(item.emblemTraitName) : undefined;
      out.push({ key: `emblem:${item.apiName}`, names: [...names(item), ...(trait ? [...both(trait), ...aliasesOf(trait)].flatMap((n) => [`Ấn ${n}`, `Emblem ${n}`]) : [])] });
    } else {
      const kind = item.category === 'component' ? 'component' : 'item';
      out.push({ key: `${kind}:${item.apiName}`, names: names(item), aliases: [...aliasesOf(item)] });
    }
  }
  for (const augment of tftData.augments) {
    const hero = /^(.*)_HeroAugment$/.exec(augment.apiName)?.[1];
    const champ = hero ? champById.get(hero) : undefined;
    if (champ) out.push({ key: `hero:${champ.apiName}`, names: [...names(augment), `Lõi ${champ.name}`, `Lõi anh hùng ${champ.name}`, `${champ.nameEn ?? champ.name} hero augment`, `Hero ${champ.nameEn ?? champ.name}`], aliases: [...aliasesOf(augment)], strict: true });
    // One no comp names is only read when written out, so the page can say there is no comp for it
    else out.push({ key: `augment:${augment.apiName}`, names: names(augment), aliases: [...aliasesOf(augment)], strict: used.has(`augment:${augment.apiName}`) ? true : 'whole' });
  }
  const seen = new Set<string>();
  return [...out, ...PLAY_CONCEPTS].filter((c) => !seen.has(c.key) && Boolean(seen.add(c.key)));
}
