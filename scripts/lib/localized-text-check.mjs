/**
 * Does a localized game text say the same as our English one, as far as a program can tell: same numbers, same stat
 * labels, same trait rows, no template leftovers. Shared by the data test and the translation script.
 */

/** Small numbers written as words in Riot's own texts ("dos estrellas", ワンカード = a hand of one of a kind) */
const NUMBER_WORDS = {
  ko: { 1: ['하나', '중복 적용 불가'], 2: ['두 ', '2'] },
  ja: { 1: ['ワンカード'], 2: ['ツーカード'], 3: ['スリーカード'], 4: ['フォーカード'], 5: ['ファイブカード'] },
  'zh-tw': { 1: ['獲得金錢'], 2: ['兩'], 3: ['三'] },
  th: { 1: ['เดียว'], 2: ['สอง'] },
  id: { 1: ['satu', 'pertama'], 2: ['dua', 'kedua'], 3: ['tiga', 'ketiga'], 4: ['empat', 'keempat'], 5: ['lima', 'kelima'] },
  'pt-br': { 1: ['um ', 'uma ', 'Carta Alta'], 2: ['dois', 'duas', 'Par'], 3: ['terceiro', 'Trinca'], 4: ['quarto', 'Quadra'], 5: ['quinto', 'Quina'] },
  es: { 1: ['un ', 'uno', 'una '], 2: ['dos'], 3: ['tres', 'tercer'], 4: ['cuatro', 'cuarto', 'cuarta'], 5: ['cinco', 'quinto'], 8: ['ocho'] },
};

/** Numbers as plain values: "1,000" / "1 000" → "1000" ("1.000" in Portuguese), "5%/30%/30%" → three numbers */
function numbers(text, locale) {
  const thousands = locale === 'pt-br' ? /(\d)[.,\u00a0 ](000)(?!\d)/g : /(\d)[,\u00a0 ](\d{3})(?!\d)/g;
  const flat = text.normalize('NFKC').replace(thousands, '$1$2').replace(/(\d),(\d)/g, '$1.$2');
  return flat.match(/\d+(?:\.\d+)?/g)?.map((n) => String(Number(n))) ?? [];
}

/**
 * '' when they agree, else what differs. A counted word ("two slots", "a second Bias") may be written as a digit, and a
 * digit as the language's word for it.
 */
export function numberProblem(en, loc, locale) {
  const left = new Map();
  // "2,300 HP" may be "2.300 de Vida" in Portuguese, Spanish and Indonesian, which reads as 2.3 on its own
  for (const n of numbers(en)) {
    if (Number(n) >= 1000) for (const style of ['de-DE', 'en-US']) loc = loc.replaceAll(Number(n).toLocaleString(style), n);
  }
  for (const n of numbers(loc, locale)) left.set(n, (left.get(n) ?? 0) + 1);
  const lost = [];
  for (const n of numbers(en)) {
    if (left.get(n)) left.set(n, left.get(n) - 1);
    else if (!NUMBER_WORDS[locale]?.[n]?.some((w) => loc.includes(w))) lost.push(n);
  }
  const extra = [...left].filter(([n, count]) => count > 0 && !(Number.isInteger(Number(n)) && Number(n) <= 10)).map(([n]) => n);
  return [lost.length ? `lost ${lost.join(', ')}` : '', extra.length ? `added ${extra.join(', ')}` : ''].filter(Boolean).join('; ');
}

/** An unchanged text that should have been translated. Names, numbers and labels ("(AD) +10%", "1 Big Shot") may stay */
export function stillEnglish(en, loc) {
  const words = en.replace(/\([^)]*\)/g, ' ').split(/[^\p{L}'-]+/u).filter((w) => /^\p{Ll}{2,}/u.test(w));
  return loc.trim() === en.trim() && words.length > 3;
}

const ENGLISH = ['Health', 'Armor', 'MR', 'AD', 'AP', 'AS', 'Mana Regen', 'Mana', 'Crit Chance', 'Crit Damage', 'Damage Amp', 'Durability', 'Omnivamp'];
const countLabels = (text, words) => {
  const one = [...words].sort((a, b) => b.length - a.length).map((w) => w.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')).join('|');
  return [...text.matchAll(new RegExp(`\\((?:${one})(?:\\s*[+/]\\s*(?:${one}))*\\)`, 'g'))].length;
};
const rows = (text) => (text.match(/^\(\d+\)/gm) ?? []).join('');

/** '' when the text is well formed, else why not. `labels`: the locale's stat names (stat-labels.json) */
export function textProblem(en, loc, labels) {
  if (/@|%i:|\{|\}|<[a-z/]|&nbsp;|\(\s*\)|（\s*）|undefined|null/i.test(loc)) return 'template leftovers';
  if (/[\u2060\ufeff]/.test(loc)) return 'invisible characters';
  if (rows(en) !== rows(loc)) return `rows ${rows(loc)} instead of ${rows(en)}`;
  const [a, b] = [countLabels(en, ENGLISH), countLabels(loc, Object.values(labels))];
  return a === b ? '' : `${b} stat labels instead of ${a}`;
}
