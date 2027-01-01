/**
 * FOCUS lines for Heartsteel: what a Bias is and who can be one, and the stat each member gives the team. Players write
 * "K'Sante có bias" without naming the trait, and the model read "bias" as an opinion (01/01/2027).
 * Runs in the Worker: nothing here may import a browser module.
 */
import { champById, tftData } from '../../data/gameData';
import { foldSearch } from '../search/fold-search';
import { champName } from './assistant-knowledge';

type Lang = 'vi' | 'en';

const HEARTSTEEL = 'DA_Heartsteel19';

/**
 * What each member gives the whole team, at any star level. The trait's own text only says "bonuses"; the numbers are its
 * variables in the game files (patch 19.2, read 01/01/2027: KaynAD, SettHealth, EzrealCritChance…). Check them on a new patch.
 */
const TEAM_BONUS: ReadonlyArray<readonly [champId: string, vi: string, en: string]> = [
  ['DA_Kayn19', '7% SMCK', '7% Attack Damage'],
  ['DA_Sett19', '75 Máu', '75 Health'],
  ['DA_Ezreal19', '10% Tỉ Lệ Chí Mạng', '10% Crit Chance'],
  ['DA_KSante19', '8 Giáp và 8 Kháng Phép', '8 Armor and 8 Magic Resist'],
  ['DA_Alune19', '7% SMPT', '7% Ability Power'],
  ['DA_Yone19', '5% Hút Máu Toàn Phần', '5% Omnivamp'],
  ['DA_Aphelios19', '6% Tốc Độ Đánh', '6% Attack Speed'],
];
const EMBLEM_BONUS = { vi: '3% Chống Chịu', en: '3% Durability' };

const heartsteel = () => tftData.traits.find((t) => t.apiName === HEARTSTEEL);

export const asksBias = (text: string): boolean => /\bbias(?:es)?\b/.test(foldSearch(text));

/** The ability upgrade a member gets as the Bias, from its ability text; '' for everyone else */
function biasUpgrade(champId: string, lang: Lang): string {
  const ability = champById.get(champId)?.ability;
  const text = (lang === 'vi' ? ability?.desc : ability?.descEn) ?? '';
  return (lang === 'vi' ? /Nâng Cấp Heartsteel:\s*([\s\S]+)$/ : /Heartsteel Upgrade:\s*([\s\S]+)$/).exec(text)?.[1].replace(/\s+/g, ' ').trim() ?? '';
}

/** "K'Sante có bias hay Leona": what a Bias is, what it does for the champions asked about, who to pick */
export function biasLines(text: string, champIds: readonly string[], lang: Lang): string {
  if (!asksBias(text) || !heartsteel()) return '';
  const vi = lang === 'vi';
  const names = TEAM_BONUS.map(([id]) => champName(id, lang)).join(', ');
  const isMember = (id: string) => TEAM_BONUS.some(([x]) => x === id);
  const members = champIds.filter(isMember);
  const others = champIds.filter((id) => !isMember(id)).map((id) => champName(id, lang));
  // Nobody named: every member's upgrade, so "chọn bias ai" can be answered with what each one gets
  const shown = members.length ? members : champIds.length ? [] : TEAM_BONUS.map(([id]) => id);
  return [
    vi
      ? `- Bias là cơ chế của tộc Heartsteel /traits/heartsteel, không phải "thiên vị": đủ 3 Heartsteel thì chọn 1 tướng làm Bias để mạnh kỹ năng, đủ 5 chọn thêm 1. Làm Bias được: ${names}, hoặc tướng đeo Ấn Heartsteel (nhận thêm 125% mọi chỉ số Heartsteel)`
      : `- Bias is a mechanic of the Heartsteel trait /traits/heartsteel, not an opinion: 3 Heartsteel let you pick 1 Bias whose ability is upgraded, 5 a second one. Who can be one: ${names}, or the holder of a Heartsteel Emblem (125% more of every Heartsteel bonus)`,
    ...shown.map((id) => `  ${champName(id, lang)} ${vi ? 'làm Bias' : 'as the Bias'}: ${biasUpgrade(id, lang)}`),
    members.length && others.length
      ? vi
        ? `  ${others.join(', ')} không phải Heartsteel nên không có phần này. Trả lời: ai tốt hơn (dẫn đúng số của dòng "so sánh" nếu có), rồi ${champName(members[0], lang)} được thêm gì khi làm Bias, chỉ có khi đủ 3 Heartsteel. Bias rút ngắn khoảng cách, nhưng số liệu không tách ván có Bias nên KHÔNG nói là nhờ Bias mà ${champName(members[0], lang)} hơn ${others.join(', ')}`
        : `  ${others.join(', ')} is not Heartsteel and gets none of this. Answer: who is better (quote the numbers of the "comparison" line if there is one), then what ${champName(members[0], lang)} gains as the Bias, only with 3 Heartsteel. A Bias narrows the gap, but the stats do not split games with one, so do NOT say it puts ${champName(members[0], lang)} ahead of ${others.join(', ')}`
      : '',
    vi
      ? '  nên chọn ai: tướng chủ lực đang cầm đủ đồ, trước tướng đỡ đòn; bài 7 Heartsteel thì Aphelios trước, rồi Alune hoặc Yone đã 2 sao'
      : '  who to pick: the carry that holds your items, before a tank; with 7 Heartsteel Aphelios first, then a 2-star Alune or Yone',
  ]
    .filter(Boolean)
    .join('\n');
}

/** Under the trait when the question is about it: its text says "team bonuses" and names none */
export function heartsteelBonusLine(traitIds: readonly string[], lang: Lang): string {
  if (!traitIds.includes(HEARTSTEEL) || !heartsteel()) return '';
  const vi = lang === 'vi';
  const list = TEAM_BONUS.map(([id, viText, enText]) => `${champName(id, lang)} ${vi ? viText : enText}`).join('; ');
  return vi
    ? `- mỗi tướng Heartsteel trên sân cho CẢ ĐỘI (sao nào cũng vậy): ${list}; Ấn Heartsteel ${EMBLEM_BONUS.vi}. Ở mốc 7 chỉ riêng tướng Heartsteel được thêm`
    : `- each Heartsteel champion on the board gives the WHOLE team, at any star level: ${list}; the Heartsteel Emblem ${EMBLEM_BONUS.en}. The extra at 7 is for Heartsteel champions only`;
}
