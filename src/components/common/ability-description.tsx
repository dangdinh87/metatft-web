import React from 'react';
import { TftStatIcon, type TftStatKey } from './TftIcons';

/**
 * Ability text the way the in-game tooltip shows it:
 *  - stat placeholders left in CommunityDragon text ("(SMCK + SMPT)", "(AP)", "(Health + AD)") become Riot's stat glyphs;
 *  - "220/330/510" star triples show the current star level at full strength and the others dimmed;
 *  - damage numbers and their phrase take the damage-type colour (physical orange, magic blue, true white),
 *    heals green and shields silver. Values that are none of these keep the neutral gold highlight.
 */

const STAT_TOKEN_KEY: Record<string, TftStatKey> = {
  SMPT: 'ap', AP: 'ap',
  SMCK: 'ad', AD: 'ad',
  Máu: 'hp', HP: 'hp', Health: 'hp',
  Giáp: 'armor', Armor: 'armor',
  'Kháng Phép': 'mr', KP: 'mr', MR: 'mr',
  TĐĐ: 'as', AS: 'as', 'Tốc Độ Đánh': 'as', 'Attack Speed': 'as',
  'Năng Lượng': 'mana', Mana: 'mana', 'Hồi Năng Lượng': 'mana', 'Mana Regen': 'mana',
  'Tỉ Lệ Chí Mạng': 'crit', 'Crit Chance': 'crit', 'ST Chí Mạng': 'critdmg', 'Crit Damage': 'critdmg',
  'Khuếch Đại ST': 'dmgamp', 'Damage Amp': 'dmgamp',
  'Chống Chịu': 'durability', Durability: 'durability',
  'Hút Máu Toàn Phần': 'omnivamp', Omnivamp: 'omnivamp',
};

const STAT_WORD = Object.keys(STAT_TOKEN_KEY).sort((a, b) => b.length - a.length).join('|');
/** "(SMPT)" or combos joined by "+" or "/" — the capture group holds the inner text. */
const STAT_TOKEN_RE = new RegExp(`\\(((?:${STAT_WORD})(?:\\s*[/+]\\s*(?:${STAT_WORD}))*)\\)`, 'g');
const STAR_TRIPLE_RE = /(\d+(?:[.,]\d+)?%?)\/(\d+(?:[.,]\d+)?%?)\/(\d+(?:[.,]\d+)?%?)/g;

type ValueKind = 'physical' | 'magic' | 'true' | 'heal' | 'shield' | 'plain';

const KIND_CLASS: Record<ValueKind, string> = {
  physical: 'text-[#FF9A4D]',
  magic: 'text-[#6CB4FF]',
  true: 'text-[#F3F4F6]',
  heal: 'text-[#5FD38D]',
  shield: 'text-[#C9D3E0]',
  plain: 'text-[#F5C451]',
};

/** Damage phrases (vi + en) and the kind they mark; also coloured themselves where they appear. */
const DAMAGE_PHRASE_RE = /(sát thương vật lý|physical damage|sát thương phép|magic damage|sát thương chuẩn|true damage)/gi;
const phraseKind = (phrase: string): ValueKind => {
  const p = phrase.toLowerCase();
  if (p.includes('vật lý') || p.includes('physical')) return 'physical';
  if (p.includes('phép') || p.includes('magic')) return 'magic';
  return 'true';
};

/** Kind of a star triple: the damage phrase that follows it in the same clause, else a heal/shield word just before. */
function valueKind(text: string, start: number, end: number): ValueKind {
  const after = text.slice(end, end + 48).split(/[.\n;]|\d+\/\d+/)[0];
  const damage = after.match(/sát thương vật lý|physical damage|sát thương phép|magic damage|sát thương chuẩn|true damage/i);
  if (damage) return phraseKind(damage[0]);
  const before = text.slice(Math.max(0, start - 28), start).toLowerCase();
  if (/(hồi|heal)/.test(before) || /^\s*(máu|health)\b/i.test(after)) return 'heal';
  if (/(lá chắn|shield)/.test(before + after.toLowerCase())) return 'shield';
  return 'plain';
}

export function cleanTemplateText(text: string): string {
  return text
    .replace(/(^|\s)%(?=\s|$|[,.])/g, '$1')
    .replace(/\s+([,.])/g, '$1')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}

/** Colours damage phrases inside a run of plain text. */
function renderPhrases(text: string, keyBase: string): React.ReactNode[] {
  return text.split(DAMAGE_PHRASE_RE).map((part, i) =>
    i % 2 === 1
      ? <span key={`${keyBase}-p${i}`} className={KIND_CLASS[phraseKind(part)]}>{part}</span>
      : part,
  );
}

/** `full` is the whole cleaned description and `offset` where `text` starts in it, so the damage phrase is found
 * even when a stat token sits between the number and the phrase ("200/300/400 (AP) magic damage"). */
function renderStarValues(text: string, stars: number, keyBase: string, full: string, offset: number): React.ReactNode[] {
  const current = Math.min(Math.max(stars, 1), 3) - 1;
  const out: React.ReactNode[] = [];
  let last = 0;
  STAR_TRIPLE_RE.lastIndex = 0;
  for (let m = STAR_TRIPLE_RE.exec(text); m; m = STAR_TRIPLE_RE.exec(text)) {
    if (m.index > last) out.push(...renderPhrases(text.slice(last, m.index), `${keyBase}-${last}`));
    const color = KIND_CLASS[valueKind(full, offset + m.index, offset + m.index + m[0].length)];
    out.push(
      <span key={`${keyBase}-v${m.index}`} className={`font-mono-num ${color}`}>
        {[m[1], m[2], m[3]].map((v, i) => (
          <React.Fragment key={i}>
            {i > 0 && <span className="opacity-40">/</span>}
            <span className={i === current ? 'font-semibold' : 'opacity-50'}>{v}</span>
          </React.Fragment>
        ))}
      </span>,
    );
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push(...renderPhrases(text.slice(last), `${keyBase}-${last}`));
  return out;
}

/** Ability description with stat glyphs, star-level emphasis and damage-type colours. */
export const AbilityDescription: React.FC<{ text: string; stars: number }> = ({ text, stars }) => {
  const full = cleanTemplateText(text);
  // split() with a capture group: even indexes are text, odd ones the token's inner text (token = "(" + inner + ")")
  const parts = full.split(STAT_TOKEN_RE);
  const offsets: number[] = [];
  parts.reduce((at, part, i) => { offsets[i] = at; return at + part.length + (i % 2 === 1 ? 2 : 0); }, 0);
  return (
    <>
      {parts.map((part, i) =>
        i % 2 === 1 ? (
          <StatGlyphs key={i} inner={part} />
        ) : (
          <React.Fragment key={i}>{renderStarValues(part, stars, String(i), full, offsets[i])}</React.Fragment>
        ),
      )}
    </>
  );
};

/** The stat glyphs for one "(SMCK + SMPT)" token, labelled for screen readers by the words they replace */
const StatGlyphs: React.FC<{ inner: string }> = ({ inner }) => (
  <span role="img" aria-label={inner} className="inline-flex items-center gap-0.5 mx-0.5 align-[-2px]">
    {inner.split(/\s*[/+]\s*/).map((w, j) => (
      <TftStatIcon key={j} stat={STAT_TOKEN_KEY[w] ?? 'ap'} className="w-3.5 h-3.5" />
    ))}
  </span>
);

/**
 * Trait, item and augment text: the same stat glyphs as the ability text in place of the "(Máu)", "(SMCK)",
 * "(Tốc Độ Đánh)" placeholders the data leaves behind (owner 21/12/2026, tooltip rework: these showed as raw
 * words in every trait breakpoint). No star-level logic: these texts have no 1/2/3-star triples.
 */
export const StatText: React.FC<{ text: string }> = ({ text }) => {
  const parts = cleanTemplateText(text).split(STAT_TOKEN_RE);
  return <>{parts.map((part, i) => (i % 2 === 1 ? <StatGlyphs key={i} inner={part} /> : <React.Fragment key={i}>{part}</React.Fragment>))}</>;
};
