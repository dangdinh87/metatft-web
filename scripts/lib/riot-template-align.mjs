/**
 * Official localized game text with OUR numbers.
 *
 * CommunityDragon ships every ability, trait, item and augment text as a template ("Deal @Dmg@ (%i:scaleAP%) magic
 * damage") in each client language, with the same variables in every language. Our English text was checked number
 * by number against the live client, so it, not CommunityDragon's variable tables, is the source of the values:
 *
 *   1. line our English text up with Riot's English template, word by word → the value of each variable;
 *   2. put those values into the same line of the localized template.
 *
 * A line that does not say the same thing as Riot's (rewritten or corrected by us, or not in the template at all)
 * is never replaced by the official one: it comes from the translation memory (`English line → localized line`),
 * or is reported in `missing`.
 */
import fs from 'node:fs';
import path from 'node:path';

/** Stat names per locale, shared with the site (ability-description.tsx draws them as stat icons). */
function readLabels() {
  // Bundled tests run from .cache/, scripts from scripts/: both have the repo root as the working directory
  return JSON.parse(fs.readFileSync(path.resolve('src/data/i18n/stat-labels.json'), 'utf8'));
}
let labelCache;
const labelsFor = (lang) => (labelCache ??= readLabels())[lang];

const ICON_STAT = {
  scaleap: 'ap', scalead: 'ad', scalehealth: 'hp', scalearmor: 'armor', scalemr: 'mr', scaleas: 'as', scalemana: 'mana',
  scalemanaregen: 'manaregen', tftmanaregen: 'manaregen', scalecrit: 'crit', scalecritmult: 'critdmg', scaleda: 'dmgamp',
  scaledr: 'durability', scalesv: 'omnivamp',
};
/** The labels our English text uses for the same stats: "(AD + AP) 12%" */
const ENGLISH_STAT = {
  AP: 'ap', AD: 'ad', Health: 'hp', Armor: 'armor', MR: 'mr', AS: 'as', Mana: 'mana', 'Mana Regen': 'manaregen',
  'Crit Chance': 'crit', 'Crit Damage': 'critdmg', 'Damage Amp': 'dmgamp', Durability: 'durability', Omnivamp: 'omnivamp',
};
const ENGLISH_WORD = Object.keys(ENGLISH_STAT).sort((a, b) => b.length - a.length).join('|');
const ENGLISH_LABEL = new RegExp(`\\(((?:${ENGLISH_WORD})(?:\\s*[+/]\\s*(?:${ENGLISH_WORD}))*)\\)`, 'g');

/** Our text writes "2% (AD + AP) per level" in a few traits, "(AD + AP) 2%" everywhere else */
const LABEL_AFTER = new RegExp(`\\d%?\\s*\\((?:${ENGLISH_WORD})(?:\\s*[+/]\\s*(?:${ENGLISH_WORD}))*\\)(?!\\s*\\d)`);

/** Same word, written two ways (Riot's template vs our text): not a difference in meaning */
const SAME_WORD = {
  seconds: 'second', hexes: 'hex', maximum: 'max', regeneration: 'regen', wearer: 'holder', richochet: 'ricochet', richochets: 'ricochet',
  ricochets: 'ricochet', abilties: 'abilities',
};

/** Non-empty lines of a raw template; `<rules>` runs holding a live counter stay part of their line. */
export function templateLines(raw) {
  return String(raw ?? '')
    .replace(/\\r\\n|\\n|\r\n/g, '\n')
    .replace(/<br\s*\/?>|<\/?row>|<\/?li>/gi, '\n')
    .replace(/&nbsp;/gi, ' ')
    // Word joiners: they only stop a line break inside Thai words and break text search
    .replace(/[\u2060\ufeff]/g, '')
    .replace(/<[^>]+>/g, '')
    .replace(/\{\{[^}]*\}\}|\{[^}]*\}/g, '')
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l && /[\p{L}\p{N}@]/u.test(l));
}

/** "Name*100" and "Name" are the same variable written with its scale */
const VAR = /@([^@]+)@/g;
const ICONS = /%i:([^%]+)%/g;
const isSlot = (t) => t.charCodeAt(0) === 0xe001;

/** Words and numbers of a template line; variables become slots "\ue001<index>" */
function templateTokens(line) {
  const vars = [];
  const text = line.replace(ICONS, ' ').replace(VAR, (_, e) => ` \ue001${vars.push(e) - 1}\ue002 `);
  return { vars, tokens: tokenize(text) };
}
const fold = (w) => SAME_WORD[w] ?? w;
function tokenize(text) {
  const t = text.toLowerCase().replace(/(\d)[, ](\d{3})\b/g, '$1$2');
  return (t.match(/\ue001\d+(?=\ue002)|\d+(?:\.\d+)?%?(?:\/\d+(?:\.\d+)?%?)*|\p{L}+/gu) ?? []).map(fold);
}
const ownTokens = (line) => tokenize(line.replace(ENGLISH_LABEL, ' '));
/** A number token without the "%" that follows it in the sentence; "5%/30%/30%" keeps the inner ones */
const bare = (t) => (/^\d/.test(t) ? t.replace(/%$/, '') : t);

/**
 * Value of each variable of `line` when our line says exactly the same, else null. Parenthesized live counters
 * ("(@Stack@/7)") that our text leaves out are allowed and listed in `dropped`.
 */
function matchLine(line, ours) {
  const own = ownTokens(ours);
  const attempt = (template) => {
    const { vars, tokens } = templateTokens(template);
    if (tokens.length !== own.length) return null;
    const values = {};
    for (let i = 0; i < tokens.length; i++) {
      if (isSlot(tokens[i])) {
        if (!/^\d/.test(own[i])) return null;
        (values[vars[+tokens[i].slice(1)]] ??= []).push(own[i]);
      } else if (bare(tokens[i]) !== bare(own[i])) return null;
    }
    return values;
  };
  const whole = attempt(line);
  if (whole) return { values: whole, counters: false };
  const withoutCounters = dropCounters(line);
  const rest = withoutCounters === line ? null : attempt(withoutCounters);
  return rest && { values: rest, counters: true };
}
/** "(…@Stack@…)" and "(Total: @Stack@)" */
const dropCounters = (line) => line.replace(/\s*[(（][^()（）]*@(?:Stack\d*|TFTUnitProperty[^@]*)@[^()（）]*[)）]/g, '');

/** Riot left the line in English (a row of numbers and icons only is the same in every language) */
const hasWords = (line) => /\p{L}/u.test(line.replace(VAR, '').replace(ICONS, ''));

const ROW = /^[(（]?\s*(\d+)\s*(?:%i:star%)?\s*[)）]\s*/;

/** The localized template line with our values in place, stat icons as "(label)" before their number. */
function fillLine(line, match, lang, ours) {
  const labelAfter = LABEL_AFTER.test(ours);
  // Our text writes some stats only as words: no icon label then, in any language
  const withLabels = new RegExp(ENGLISH_LABEL.source).test(ours);
  const labels = labelsFor(lang);
  const used = {};
  let bad = false;
  let out = match.counters ? dropCounters(line) : line;
  out = out.replace(/@([^@]+)@(%?)/g, (_, name, pct) => {
    const list = match.values[name];
    if (!list) {
      bad = true;
      return '';
    }
    // Same variable twice in one line: in order, the last value repeating
    const at = (used[name] = (used[name] ?? -1) + 1);
    const value = list[Math.min(at, list.length - 1)];
    return `\ue003${/%$/.test(value) || !pct ? value : value + pct}\ue004`;
  });
  if (bad) return null;
  const label = (icons) => {
    if (!withLabels) return '';
    const words = [...icons.matchAll(ICONS)].map((m) => ICON_STAT[m[1].toLowerCase()]).filter(Boolean).map((k) => labels[k]);
    return words.length ? `(${words.join(' + ')})` : '';
  };
  const RUN = '((?:%i:[^%]+%\\s*)+)';
  out = out
    // "VALUE (icons)" / "VALUE icons" → "(labels) VALUE"
    .replace(new RegExp(`\\ue003([^\\ue004]*)\\ue004\\s*(?:[(（]\\s*${RUN}[)）]|${RUN})`, 'g'), (_, value, a, b) => {
      const run = a ?? b;
      const l = label(run);
      const space = !a && /\s$/.test(run) ? ' ' : '';
      if (!l) return value + space;
      return labelAfter ? `${value} ${l}${space}` : `${l} ${value}${space}`;
    })
    .replace(/[\ue003\ue004]/g, '')
    .replace(new RegExp(`[(（]\\s*${RUN}[)）]`, 'g'), (_, run) => label(run))
    .replace(new RegExp(RUN, 'g'), (run) => label(run) + (/\s$/.test(run) ? ' ' : ''));
  out = tidy(out);
  // "(Crit Chance) +20% …": a label Riot's component texts do not have
  const lead = new RegExp(`^${ENGLISH_LABEL.source}`).exec(ours);
  return lead && !line.includes('%i:') ? `${localizeLabels(lead[0], lang)} ${out}` : out;
}

/** Spacing left over from removed markup */
function tidy(text) {
  return text
    .replace(/[(（]\s*[)）]/g, '')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/\s+([,.;:!?、。，；：])/g, '$1')
    .trim();
}

/** "(AD + AP)" in a translated line → the locale's stat names */
export function localizeLabels(text, lang) {
  const labels = labelsFor(lang);
  return text.replace(ENGLISH_LABEL, (_, inner) => `(${inner.split(/\s*[+/]\s*/).map((w) => labels[ENGLISH_STAT[w]]).join(' + ')})`);
}

/**
 * Our English text in another language. `memory` maps an English line to its translation, for the lines Riot's
 * template does not have. Returns the text (null while a line is missing), the missing English lines, and how many
 * lines came from Riot. `accept(english, localized)` may refuse an official line (it lost a number, say).
 */
export function localizeText({ rawEn, rawLoc, ours, lang, memory = {}, accept }) {
  const en = templateLines(rawEn);
  const loc = templateLines(rawLoc);
  const usable = en.length > 0 && en.length === loc.length;
  const usedLines = new Set();
  const missing = [];
  let official = 0;
  const lines = String(ours ?? '').split('\n').map((line) => {
    if (!line.trim()) return '';
    const row = ROW.exec(line)?.[1];
    // Riot writes unique traits without the "(1)" our list shows: compare the sentence alone, then put it back
    const body = row ? line.replace(ROW, '') : line;
    for (let i = 0; usable && i < en.length; i++) {
      if (usedLines.has(i) || (en[i] === loc[i] && hasWords(en[i]))) continue;
      const enRow = ROW.exec(en[i])?.[1];
      if (enRow && enRow !== row) continue;
      const match = matchLine(en[i].replace(ROW, ''), body);
      if (!match) continue;
      const filled = fillLine(loc[i].replace(ROW, ''), match, lang, body);
      if (!filled || (accept && !accept(line, `${row ? `(${row}) ` : ''}${filled}`))) continue;
      usedLines.add(i);
      official++;
      return `${row ? `(${row}) ` : ''}${filled}`;
    }
    if (memory[line]) return localizeLabels(memory[line], lang);
    // Nothing to translate in a line of numbers ("50000")
    if (!/\p{L}/u.test(line)) return line;
    missing.push(line);
    return line;
  });
  return { text: missing.length ? null : lines.join('\n').replace(/\n{3,}/g, '\n\n').trim(), missing, official };
}
