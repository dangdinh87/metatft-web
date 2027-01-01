import React from 'react';
import statLabels from '../../data/i18n/stat-labels.json';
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
// The other languages' names for the same stats, as our localized texts write them: "(주문력) 27/40/400"
for (const names of Object.values(statLabels)) {
  for (const [stat, word] of Object.entries(names)) STAT_TOKEN_KEY[word] ??= stat === 'manaregen' ? 'mana' : (stat as TftStatKey);
}

const STAT_WORD = Object.keys(STAT_TOKEN_KEY).sort((a, b) => b.length - a.length).map((w) => w.replace(/[.]/g, '\\.')).join('|');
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

/** Damage phrases (vi + en, then ko, ja, zh-tw, th, pt-br, es) and the kind they mark; also coloured themselves where they appear. */
const DAMAGE_PHRASES: Record<'physical' | 'magic' | 'true', string[]> = {
  physical: ['sát thương vật lý', 'physical damage', '물리 피해', '物理ダメージ', '物理傷害', 'ความเสียหายกายภาพ', 'dano físico', 'daño físico'],
  magic: ['sát thương phép', 'magic damage', '마법 피해', '魔法ダメージ', '魔法傷害', 'ความเสียหายเวท', 'dano mágico', 'daño mágico'],
  true: ['sát thương chuẩn', 'true damage', '고정 피해', '確定ダメージ', '真實傷害', 'ความเสียหายจริง', 'dano verdadeiro', 'daño verdadero'],
};
const PHRASE_KIND = new Map(Object.entries(DAMAGE_PHRASES).flatMap(([kind, phrases]) => phrases.map((p) => [p, kind as ValueKind] as const)));
const DAMAGE_PHRASE = [...PHRASE_KIND.keys()].join('|');
const DAMAGE_PHRASE_RE = new RegExp(`(${DAMAGE_PHRASE})`, 'gi');
const DAMAGE_PHRASE_ONCE_RE = new RegExp(DAMAGE_PHRASE, 'i');
const phraseKind = (phrase: string): ValueKind => PHRASE_KIND.get(phrase.toLowerCase()) ?? 'true';
/** Thai names the damage before its number: "ความเสียหายเวท (…) 100/150/2500" */
const THAI_PHRASE_BEFORE_RE = /(ความเสียหาย(?:กายภาพ|เวท|จริง))[^.\n;]{0,24}$/;
const HEAL_BEFORE_RE = /(hồi|heal|회복|回復|治療|ฮีล|cura)/;
const HEAL_AFTER_RE = /^\s*(máu|health)\b|^[^.\n;。]{0,8}(회복|回復)/i;
const SHIELD_RE = /(lá chắn|shield|보호막|シールド|護盾|โล่|escudo)/;

/** Kind of a star triple: the damage phrase that follows it in the same clause, else a heal/shield word just before. */
function valueKind(text: string, start: number, end: number): ValueKind {
  const after = text.slice(end, end + 48).split(/[.\n;。]|\d+\/\d+/)[0];
  const damage = after.match(DAMAGE_PHRASE_ONCE_RE);
  if (damage) return phraseKind(damage[0]);
  const thai = THAI_PHRASE_BEFORE_RE.exec(text.slice(Math.max(0, start - 48), start));
  if (thai) return phraseKind(thai[1]);
  const before = text.slice(Math.max(0, start - 28), start).toLowerCase();
  if (HEAL_BEFORE_RE.test(before) || HEAL_AFTER_RE.test(after)) return 'heal';
  if (SHIELD_RE.test(before + after.toLowerCase())) return 'shield';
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
