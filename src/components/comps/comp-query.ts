/**
 * Reads what a player types in the comp search box and says which comps answer it (owner 26/12/2026: "làm lại bộ
 * search hoạt động đúng y user hơn").
 *
 * The box used to look for every typed word in one long text per comp, so a question ("có yunara thì theo bài gì") found
 * nothing, "vi" also found Viego, Vệ Sĩ and Viên Đạn, and "kaisa" found no Kai'Sa. On 50 wordings of the kind players use,
 * fewer than half came out as meant; `npm run eval:comp-search` counts them on the live list.
 *
 * Now the words are matched against names, not text: units, traits, emblems, items, augments and ways to play are
 * concepts with their names and nicknames (comp-query-index.ts builds them). The longest name wins, an exact name wins
 * over a half-typed one, a half-typed one over a misspelt one; the words around them ("nên chơi bài gì") are skipped.
 *
 * Pure functions, no React and no game data: tested by `npm run test:comp-query`.
 */
import { foldSearch } from '../../lib/search/fold-search';
import { editDistanceWithin, skippedLettersMatch, typoBudget } from './comp-search';

export interface Concept {
  /** `kind:id`: "unit:DA_Ahri19", "emblem:DA_Jazz19", "style:roll" */
  key: string;
  /** Every written form: Vietnamese, English, the page's language */
  names: string[];
  /** Nicknames and short forms ("mf", "ie") */
  aliases?: string[];
  /**
   * Long titles and everyday phrases, never guessed at from one word: `true` = the whole name or its first two words and
   * more, 'whole' = the whole name only
   */
  strict?: boolean | 'whole';
  /** Says how good the comp should be ("mạnh nhất", "top 1"): an answer by itself, left out next to a champion or an item */
  soft?: boolean;
}

interface Phrase {
  concept: Concept;
  /** As written */
  raw: string;
  text: string;
  words: string[];
  compact: string;
  /** Written with Vietnamese marks */
  marked: boolean;
}

export interface Lexicon {
  phrases: Phrase[];
  byCompact: Map<string, Phrase[]>;
  byKey: Map<string, Concept>;
  /** Concepts at least one listed comp has; half-typed and misspelt words only stand for these when any fits */
  available: ReadonlySet<string> | undefined;
}

export interface QueryNeed {
  /** Any one of these answers the need ("kiem" stands for every sword) */
  concepts: Concept[];
  /** Where its words sit in the typed text */
  start: number;
  end: number;
  /** Read through a spelling mistake: the page says what it understood */
  guessed: boolean;
}

export interface ParsedQuery {
  needs: QueryNeed[];
  /** Words that name nothing and are no everyday words either */
  unknown: string[];
  /** "counter jinx", "khắc chế jinx": asks what beats the thing named. No ranked data says that */
  counter: boolean;
}

/** Everyday words around the names, marks removed. A word here can still be part of a longer name ("co phong"). */
const FILLER = new Set(
  (
    // Vietnamese
    'a ac acc ad ae ah ai an anh bac bai ban bang bao bay beo bi bo boi cac cach cai cam can cao cap cau cay ' +
    'chac chan chang chao che chi chia chien chieu cho choi chon chu chua chuan chung chut co con cua cung cuoi cuc ' +
    'da dag dang danh dao dau day dc de dem den deu dh di dich diem dinh do doan doi dong dua duoc dung duong ' +
    'e em ga gan gap ghep gi gia giai giay gio gioi giong giu giua giup go goi hai hang hay he het hien hinh ho hoac hoi hom hon ' +
    'hop k kem kha khac khi kho khoang khong khuc kieu ko la lai lam lan lau len leo lien loai loi lon luc luon luot ly ma mai man manh ' +
    'map mat may meta minh mo moi mot mua muc muon na nam nao nay nen neu ngay nghi ngon ngu nguoi nha nhanh nhat nhe nhi nhieu ' +
    'nhin nho nhu nhung nhe no noi nua nuoc o oi ok on op phai phan phien phong phu qua quan quen ra rank rat roi rot rung ' +
    'sang sao sau scale se set sieu sinh so som sua tai tam tan tao tat tay team ten tft thang thanh thay the them theo thi thieu thich ' +
    'thoi thu thua thuc thuong tien tiep tier tim tinh to toan toc toi tom ton top tot tran tren trong truoc tu tuong tuy ty u ung ' +
    'uu va van vang vao vay ve viec vien voi vong vs vua vui xem xep xi xin xong xuat y yeu dtcl ap mau mua ngoai nhom ro shop slot ' +
    'nang truong khoa bien dat trang ba tro moc app pc kg kh dame damage dmg carry tank kich hoat ung huong dan chot lay xai giao ngo mang hu tac com ' +
    // English
    'a an and any are as at be best board build can comp comps current deck do does for from game get give good guide have how i if in is ' +
    'it item items list lvl level lv me most my need of on or play playing run should show start the this to trait traits unit units use ' +
    'what when which who why will with you early late star strong stronger strongest counter counters countered beat beats against anti'
  ).split(' ')
);
/** Phrases that hold a name by accident: "vì sao" is not Vi */
const FILLER_PHRASES = ['vi sao', 'vi tri', 'vi du', 'vi the', 'nhu vi', 'nhat ky', 'hien tai', 'kim cuong', 'do don', 'sat thu'];
/**
 * What a whole page of the site is about: "trang bị" alone is not the start of "Trang Bị Pandora" (unless "lõi" came
 * first), nor "đội hình" that of "Đội hình dị"
 */
export const SUBJECTS: ReadonlySet<string> = new Set(['trang bi', 'doi hinh', 'toc he', 'do don']);
/** What beats something, not the comps that play it. Said before or after its name */
const COUNTER_WORDS = /(^| )(counters?|khac che|khac tinh|anti)( |$)/;
/** Words that may open an emblem's name; elsewhere they are filler */
const EMBLEM_WORDS = new Set(['an', 'emblem']);
/** "lõi nâng tầm": what follows is the augment's name, typed as if it stood alone */
const AUGMENT_WORDS = new Set(['loi', 'augment']);

const MAX_WORDS = 6;
const HAS_MARKS = /[̀-ͯ]|đ/i;

const kindOf = (key: string): string => key.slice(0, key.indexOf(':') < 0 ? undefined : key.indexOf(':'));
/** A name shared by several kinds means the first of them: "Ionic Spark" is the trait before the item */
const kindRank = (key: string): number => ({ item: 1, component: 1, augment: 2 })[kindOf(key)] ?? 0;
/** The things a player holds or wants, as opposed to how the comp is played */
const ENTITY_KINDS = new Set(['unit', 'trait', 'emblem', 'item', 'component', 'augment', 'hero']);

/** The query names a thing of the game, not only a way to play */
export const namesEntity = (needs: readonly QueryNeed[]): boolean => needs.some((n) => n.concepts.some((c) => ENTITY_KINDS.has(kindOf(c.key))));

/** foldSearch, with the "+" of tier S+ kept as a word of its own */
const fold = (raw: string): string => foldSearch(raw.replace(/(^|[^\p{L}\p{N}])s\+/giu, '$1splus'));

/** "ký" and "kí", "sĩ" and "sỹ" are one syllable written two ways: a name with one is also known by the other */
const otherSpellings = (text: string): string[] => [text.replace(/\b(k|l|m|h|t|s|qu)y\b/g, '$1i'), text.replace(/\b(k|l|m|h|t|s|qu)i\b/g, '$1y')];

export function buildLexicon(concepts: readonly Concept[], available?: ReadonlySet<string>): Lexicon {
  const phrases: Phrase[] = [];
  const byCompact = new Map<string, Phrase[]>();
  const byKey = new Map<string, Concept>();
  for (const concept of concepts) {
    byKey.set(concept.key, concept);
    const seen = new Set<string>();
    const written = [...concept.names, ...(concept.aliases ?? [])].map((raw) => ({ raw, text: fold(raw) }));
    for (const { raw, text } of [...written, ...written.flatMap(({ raw, text }) => otherSpellings(text).map((t) => ({ raw, text: t })))]) {
      if (!text || seen.has(text)) continue;
      seen.add(text);
      const compact = text.replace(/ /g, '');
      const phrase: Phrase = { concept, raw, text, words: text.split(' '), compact, marked: HAS_MARKS.test(raw.normalize('NFD')) };
      phrases.push(phrase);
      const same = byCompact.get(compact);
      if (same) same.push(phrase);
      else byCompact.set(compact, [phrase]);
    }
  }
  return { phrases, byCompact, byKey, available };
}

interface Word {
  raw: string;
  text: string;
  start: number;
  end: number;
  marked: boolean;
}

function wordsOf(raw: string): Word[] {
  const out: Word[] = [];
  for (const m of raw.matchAll(/[\p{L}\p{M}\p{N}]+\+?/gu)) {
    const text = fold(m[0]);
    if (text) out.push({ raw: m[0], text, start: m.index, end: m.index + m[0].length, marked: HAS_MARKS.test(m[0].normalize('NFD')) });
  }
  return out;
}

const isFiller = (w: Word): boolean => FILLER.has(w.text) || /^\d+$/.test(w.text);

/** Whether every word is an everyday one ("chơi gì ngon"): such a phrase names nothing by itself */
export const isEveryday = (text: string): boolean => wordsOf(text).every(isFiller);

const conceptsOf = (phrases: readonly Phrase[]): Concept[] => [...new Set(phrases.map((p) => p.concept))];

/** Candidates some listed comp has, or all of them when none has any */
function preferAvailable(found: Phrase[], lexicon: Lexicon): Phrase[] {
  const { available } = lexicon;
  if (!available) return found;
  const listed = found.filter((p) => available.has(p.concept.key));
  return listed.length > 0 ? listed : found;
}

/** A short word typed with marks is that Vietnamese word, not a foreign name without them ("vì" is not Vi) */
const marksFit = (words: readonly Word[], p: Phrase, maxLen: number): boolean =>
  p.marked || words.length > 1 || !words[0].marked || words[0].text.length > maxLen;

const letters = (s: string): string[] => [...s.toLowerCase().replace(/đ/g, 'd\u0335').normalize('NFD')];

/** The marks typed all belong to a word of the name: "lõi" is not the start of "Lời", "hoả" is "Hỏa" */
function toneFits(w: Word, p: Phrase): boolean {
  if (!w.marked || !p.marked) return true;
  return p.raw.split(/\s+/).some((name) => {
    const left = letters(name);
    return letters(w.raw).every((ch) => {
      const at = left.indexOf(ch);
      if (at < 0) return false;
      left.splice(at, 1);
      return true;
    });
  });
}

function exact(words: readonly Word[], lexicon: Lexicon): Phrase[] {
  const found = (lexicon.byCompact.get(words.map((w) => w.text).join('')) ?? []).filter(
    (p) => marksFit(words, p, 3) && (words.length > 1 || toneFits(words[0], p))
  );
  const best = Math.min(...found.map((p) => kindRank(p.concept.key)));
  return found.filter((p) => kindRank(p.concept.key) === best);
}

/**
 * Half a name can fit several kinds of thing at once ("pentak…" the trait and its emblem, "ionic" the trait and the
 * item): it means the trait. Emblems are asked for with "ấn" / "emblem".
 */
function plainest(found: Phrase[]): Phrase[] {
  const bestOf = new Map<string, number>();
  for (const p of found) bestOf.set(p.text, Math.min(kindRank(p.concept.key), bestOf.get(p.text) ?? Infinity));
  const oneKind = found.filter((p) => kindRank(p.concept.key) === bestOf.get(p.text));
  const rest = oneKind.filter((p) => kindOf(p.concept.key) !== 'emblem');
  return rest.length > 0 ? rest : oneKind;
}

/** Where a word stands: a whole query of its own, near the end of a short one, or inside a sentence */
interface Spot {
  alone: boolean;
  /** The last word of at most three: probably a name being typed */
  typing: boolean;
  /** At most three words in all */
  short: boolean;
  /** These words are all there is, an opening "lõi" aside */
  whole?: boolean;
  /** An opening "lõi" says an augment's name follows */
  titled?: boolean;
}

/**
 * Whether one word may stand for this longer name. On its own, any word of any name ("kiem" → every sword). In a
 * sentence a Vietnamese syllable names nothing by itself ("kích", "chính", "khai" are everyday words), so only names
 * without marks count there, from their first word; champions by any of theirs ("fortune", "mundo").
 */
function wordStandsFor(w: Word, p: Phrase, spot: Spot): boolean {
  const q = w.text;
  if (p.concept.strict) return p.concept.strict === true && p.words.length === 1 && q.length > 2 && (spot.alone || spot.typing) && p.text.startsWith(q);
  if (!marksFit([w], p, 4) || !toneFits(w, p)) return false;
  const kind = kindOf(p.concept.key);
  const starts = p.text.startsWith(q) || (q.length > 2 && p.compact.startsWith(q));
  if (spot.alone) return starts || p.text.includes(` ${q}`);
  if (q.length < 3 && !spot.typing) return false;
  if (p.marked || (p.words.length > 1 && kind !== 'unit' && kind !== 'trait')) return starts && (p.marked ? spot.typing : spot.short);
  return starts || (kind === 'unit' && p.text.includes(` ${q}`));
}

/** Names these words are the start of ("vo cuc" → Vô Cực Kiếm), or hold them inside ("tu than" → Kiếm Tử Thần) */
function halfTyped(words: readonly Word[], lexicon: Lexicon, spot: Spot): Phrase[] {
  const q = words.map((w) => w.text).join(' ');
  const fits = (p: Phrase): boolean => {
    if (words.length === 1) return wordStandsFor(words[0], p, spot);
    if (p.concept.strict) return p.concept.strict === true && p.text.startsWith(q);
    return p.text.startsWith(q) || p.text.includes(` ${q}`);
  };
  const found = lexicon.phrases.filter(fits);
  // Augment names are many and made of everyday words: half of one counts when no unit, trait or item starts that way,
  // and in a sentence not from an everyday word ("có găng hư không": the gloves, not "Cố Gắng…")
  const subject = SUBJECTS.has(q) && !spot.titled;
  const others = found.filter((p) => kindOf(p.concept.key) !== 'augment' && !(subject && p.concept.strict));
  if (others.length === 0 && (!spot.whole || subject) && isFiller(words[0])) return [];
  return plainest(preferAvailable(others.length > 0 ? others : found, lexicon));
}

/**
 * Whether these words can be the start of a longer name. Their last word decides: one letter, or an everyday word that
 * is only part of a word in the name, after a full name is something else being said ("jazz e…", "jazz em…").
 */
function goesOn(span: readonly Word[], atEnd: boolean, whole: boolean, lexicon: Lexicon): boolean {
  if (span.every(isFiller) && !whole) return false;
  const last = span[span.length - 1];
  if (last.text.length > 1 && !isFiller(last)) return true;
  const q = span.map((w) => w.text).join(' ');
  if (last.text.length > 1 && lexicon.phrases.some((p) => ` ${p.text} `.includes(` ${q} `))) return true;
  return atEnd && exact(span.slice(0, -1), lexicon).length === 0;
}

const sortedLetters = (s: string): string => [...s].sort().join('');
const singleLetters = (s: string): string => s.replace(/(.)\1+/g, '$1');

/** Typing mistakes allowed; one more when the letters are all there in another order ("mazarha" → Malzahar) */
function mistakesAllowed(typed: string, name: string): number {
  const budget = typed.length >= 10 ? 3 : typoBudget(typed.length);
  if (typed.length < 6 || typed[0] !== name[0]) return budget;
  return editDistanceWithin(sortedLetters(typed), sortedLetters(name), 1) <= 1 ? budget + 1 : budget;
}

function nearest(typed: string, candidates: Iterable<[string, Phrase]>, lexicon: Lexicon): Phrase[] {
  let best = Infinity;
  let found: Phrase[] = [];
  for (const [name, phrase] of candidates) {
    const allowed = mistakesAllowed(typed, name);
    if (allowed === 0 || Math.abs(name.length - typed.length) > allowed) continue;
    let d = editDistanceWithin(typed, name, allowed);
    if (d > allowed) continue;
    // A letter doubled or not ("sonna" → Sona, not Senna) is the nearest slip there is
    if (singleLetters(typed) === singleLetters(name)) d = 0;
    if (d > best) continue;
    if (d < best) {
      best = d;
      found = [];
    }
    found.push(phrase);
  }
  return plainest(preferAvailable(found, lexicon));
}

/** Two or three words that together spell a name wrong ("true damege", "heart stel") */
function misspeltPhrase(words: readonly Word[], lexicon: Lexicon): Phrase[] {
  const inner = EMBLEM_WORDS.has(words[0].text) ? words.slice(1) : words;
  if (inner.length === 0 || inner.some((w) => isFiller(w) || exact([w], lexicon).length > 0)) return [];
  const typed = words.map((w) => w.text).join('');
  return nearest(
    typed,
    (function* () {
      for (const p of lexicon.phrases) {
        if (!p.concept.strict && p.compact[0] === typed[0] && Math.abs(p.words.length - words.length) <= 1) yield [p.compact, p] as [string, Phrase];
      }
    })(),
    lexicon
  );
}

/**
 * The whole text as one name written wrong ("khien hng dong", "tho rn dai"): a slip for every six letters, three at
 * most. The only guess that reaches the augments' long titles.
 */
function misspeltWhole(words: readonly Word[], lexicon: Lexicon): Phrase[] {
  const typed = words.map((w) => w.text).join('');
  if (words.length < 2 || typed.length < 6) return [];
  // Everyday words only ("cơn khá vàng"): a title of ten letters or more with one slip, else it is just what they say
  const everyday = words.every(isFiller);
  if (everyday && typed.length < 10) return [];
  let best = everyday ? 1 : Math.min(3, Math.floor(typed.length / 6));
  let found: Phrase[] = [];
  for (const p of lexicon.phrases) {
    if (!ENTITY_KINDS.has(kindOf(p.concept.key)) || Math.abs(p.compact.length - typed.length) > best) continue;
    const d = editDistanceWithin(typed, p.compact, best);
    if (d > best) continue;
    if (d < best) found = [];
    best = d;
    found.push(p);
  }
  const rank = Math.min(...found.map((p) => kindRank(p.concept.key)));
  return preferAvailable(found.filter((p) => kindRank(p.concept.key) === rank), lexicon);
}

/** Names one misspelt word can be near to; in a sentence, only names without marks and the words that identify them */
function* namesNear(word: Word, lexicon: Lexicon, spot: Spot): Generator<[string, Phrase]> {
  for (const p of lexicon.phrases) {
    if (p.concept.strict || (p.marked && !spot.alone) || (word.marked && !p.marked)) continue;
    const kind = kindOf(p.concept.key);
    for (const [at, w] of p.words.entries()) {
      const telling = p.words.length === 1 || kind === 'unit' || (kind === 'trait' && at === 0) || spot.alone;
      // Three letters are too few to be near anything but the same word with a letter doubled
      if (telling && (w.length >= 4 || singleLetters(w) === singleLetters(word.text))) yield [w, p];
    }
    if (p.words.length > 1) yield [p.compact, p];
  }
}

function misspeltWord(word: Word, lexicon: Lexicon, spot: Spot): Phrase[] {
  const near = nearest(word.text, namesNear(word, lexicon, spot), lexicon);
  if (near.length > 0) return near;
  // Letters left out ("reton" → Renekton); four letters are too few to go by inside a sentence
  if (!spot.alone && word.text.length < 5) return [];
  const skipped = [...namesNear(word, lexicon, spot)].filter(([w]) => skippedLettersMatch(word.text, w)).map(([, p]) => p);
  return plainest(preferAvailable(skipped, lexicon));
}

/** Reads the typed text as a list of needs; what is left over is either everyday words or unknown ones. */
export function parseCompQuery(raw: string, lexicon: Lexicon): ParsedQuery {
  const words = wordsOf(raw);
  const counter = COUNTER_WORDS.test(words.map((w) => w.text).join(' '));
  const needs: QueryNeed[] = [];
  const unknownWords: Word[] = [];
  const alone = words.length === 1;
  const short = words.length <= 3;
  const seen = new Set<string>();
  const nameAt = words.length > 1 && AUGMENT_WORDS.has(words[0].text) ? 1 : 0;
  const add = (found: Phrase[], from: Word, to: Word, guessed: boolean) => {
    const concepts = conceptsOf(found);
    const id = concepts.map((c) => c.key).sort().join('|');
    if (seen.has(id)) return;
    seen.add(id);
    needs.push({ concepts, start: from.start, end: to.end, guessed });
  };

  let i = 0;
  while (i < words.length) {
    const word = words[i];
    const spot: Spot = { alone, short, typing: short && i === words.length - 1 };
    let taken = 0;

    for (let n = Math.min(MAX_WORDS, words.length - i); n >= 2 && !taken; n--) {
      const span = words.slice(i, i + n);
      let found = exact(span, lexicon);
      let guessed = false;
      const whole = i <= nameAt && i + n === words.length;
      if (found.length === 0 && goesOn(span, i + n === words.length, whole, lexicon)) {
        found = halfTyped(span, lexicon, { ...spot, whole, titled: nameAt === 1 });
        // "ấn truê damge": two good words of a name whose third is misspelt are that name
        for (let m = Math.min(4, words.length - i); found.length > 0 && m > n && !guessed; m--) {
          const wider = misspeltPhrase(words.slice(i, i + m), lexicon);
          if (wider.length === 0) continue;
          found = wider;
          guessed = true;
          n = m;
        }
      }
      if (found.length > 0) {
        add(found, word, words[i + n - 1], guessed);
        taken = n;
      }
    }
    if (!taken) {
      const skip = FILLER_PHRASES.find((f) => words.slice(i, i + f.split(' ').length).map((w) => w.text).join(' ') === f);
      if (skip) taken = skip.split(' ').length;
    }
    if (!taken && (alone || !isFiller(word))) {
      const found = exact([word], lexicon);
      if (found.length > 0) {
        add(found, word, word, false);
        taken = 1;
      }
    }
    for (let n = Math.min(4, words.length - i); n >= 2 && !taken; n--) {
      const span = words.slice(i, i + n);
      const found = misspeltPhrase(span, lexicon);
      if (found.length > 0) {
        add(found, word, span[n - 1], true);
        taken = n;
      }
    }
    if (!taken && !alone && isFiller(word)) taken = 1;
    // A single letter next to other words is still being typed
    if (!taken && !alone && word.text.length === 1) taken = 1;
    if (!taken) {
      const half = halfTyped([word], lexicon, spot).filter((p) => !isFiller(word) || !lexicon.available || lexicon.available.has(p.concept.key));
      const found = half.length > 0 || isFiller(word) ? half : misspeltWord(word, lexicon, spot);
      if (found.length > 0) add(found, word, word, half.length === 0);
      else if (!isFiller(word)) unknownWords.push(word);
      taken = 1;
    }
    i += taken;
  }

  // One word nothing starts with: letters from the middle of a name ("um" → Braum)
  if (alone && unknownWords.length === 1 && words[0].text.length >= 2 && !words[0].marked) {
    const inside = lexicon.phrases.filter((p) => !p.concept.strict && p.words.some((w) => w.includes(words[0].text)));
    if (inside.length > 0) {
      add(plainest(preferAvailable(inside, lexicon)), words[0], words[0], false);
      unknownWords.pop();
    }
  }
  // Read only in part, or by guessing: the whole of it may be one name with a slip in it
  if (needs.length === 0 || unknownWords.length > 0 || needs.some((n) => n.guessed)) {
    const named = words.slice(nameAt);
    const meant = misspeltWhole(named, lexicon);
    if (meant.length > 0) {
      const span = { start: named[0].start, end: named[named.length - 1].end };
      return { needs: [{ concepts: conceptsOf(meant), ...span, guessed: true }], unknown: [], counter };
    }
  }
  // "đội jinx mạnh nhất": the Jinx comps, best first as ever, not only the ones in tier S
  const kept = namesEntity(needs) ? needs.filter((n) => !n.concepts.every((c) => c.soft)) : needs;
  return { needs: kept, unknown: unknownWords.map((w) => w.text), counter };
}

/** The typed text without one need's words; empty when only everyday words are left. */
export function queryWithout(raw: string, need: Pick<QueryNeed, 'start' | 'end'>): string {
  const rest = `${raw.slice(0, need.start)} ${raw.slice(need.end)}`.replace(/\s+/g, ' ').trim();
  return wordsOf(rest).every(isFiller) ? '' : rest;
}

/** Suggestions picked from the menu, as exact needs */
export function chipNeeds(chips: ReadonlyArray<{ kind: string; id: string }>, lexicon: Lexicon): QueryNeed[] {
  return chips.map(({ kind, id }) => {
    // An emblem is picked as an item, and asks for what the emblem is good for
    const key = kind === 'item' && lexicon.byKey.has(`emblem:${id}`) ? `emblem:${id}` : `${kind}:${id}`;
    return { concepts: [lexicon.byKey.get(key) ?? { key, names: [id] }], start: 0, end: 0, guessed: false };
  });
}

/* ---------------- Which comps answer ---------------- */

/** Where a unit missing from the comp's usual board is: its opener, the board of a level, or a unit players add */
export type UnitPlace = 'early' | number | 'option';

export interface CompHit {
  /** 4 in the comp's name, 3 its carry, 2 on its board, 1 on another of its boards */
  grade: number;
  /** Not on the comp's usual board */
  where?: UnitPlace;
  /** Seen on a handful of boards: an answer only when no comp has better */
  weak?: boolean;
  /** An item the listed build lacks and the comp's boards hold: the unit wearing it most, null when none stands out */
  heldBy?: string | null;
}
/** Concept key → how the comp has it */
export type CompHits = ReadonlyMap<string, CompHit>;

export interface CompMatch {
  /** Higher first */
  rank: number;
  /** The asked things it has, in the order they were typed */
  keys: string[];
  hits: CompHit[];
  /** How many things were asked */
  asked: number;
  /** The asked things it does not have (first reading of each) */
  missing: string[];
}

export interface QueryAnswer {
  matches: Map<string, CompMatch>;
  /** No comp has everything: these have the most of it */
  partial: boolean;
}

/** A comp with few ranked games sits below played ones that match about as well, above those it clearly beats */
const THIN_PENALTY = 1.5;

export function answerQuery(
  comps: ReadonlyArray<{ id: string; hits: CompHits; thin?: boolean }>,
  needs: readonly QueryNeed[]
): QueryAnswer {
  const matches = new Map<string, CompMatch>();
  if (needs.length === 0) return { matches, partial: false };
  const scored = comps
    .map((comp) => {
      const keys: string[] = [];
      const hits: CompHit[] = [];
      const missing: string[] = [];
      let weight = 0;
      let grades = 0;
      for (const need of needs) {
        let best: CompHit | undefined;
        let bestKey = '';
        for (const c of need.concepts) {
          const hit = comp.hits.get(c.key);
          if (hit && (!best || hit.grade > best.grade)) {
            best = hit;
            bestKey = c.key;
          }
        }
        if (!best) {
          missing.push(need.concepts[0].key);
          continue;
        }
        keys.push(bestKey);
        hits.push(best);
        grades += best.grade;
        // What the player holds counts before how they want to play it
        weight += ENTITY_KINDS.has(kindOf(bestKey)) ? 10 : 1;
      }
      return { id: comp.id, keys, hits, missing, weight, grades: grades - (comp.thin ? THIN_PENALTY : 0) };
    })
    .filter((m) => m.keys.length > 0);
  const all = scored.filter((m) => m.keys.length === needs.length);
  const solid = all.filter((m) => !m.hits.some((h) => h.weak));
  const complete = solid.length > 0 ? solid : all;
  let kept = complete;
  if (complete.length === 0) {
    const most = Math.max(...scored.map((m) => m.weight));
    kept = scored.filter((m) => m.weight === most);
  } else if (needs.length >= 3 && needs.every((n) => n.concepts.every((c) => kindOf(c.key) === 'unit'))) {
    // Three units or more are a shop or an opener: a comp short of one is still an answer, after the full ones
    kept = scored.filter((m) => m.keys.length >= needs.length - 1);
  }
  for (const m of kept) {
    matches.set(m.id, { rank: m.weight * 100 + m.grades, keys: m.keys, hits: m.hits, missing: m.missing, asked: needs.length });
  }
  return { matches, partial: complete.length === 0 && kept.length > 0 };
}

export interface MatchNote {
  kind: 'early' | 'level' | 'option' | 'held' | 'missing';
  level?: number;
  keys: string[];
  /** 'held': the unit wearing the item */
  holder?: string;
}

/** What the row should say about a match the board it draws does not show: where the unit comes in, or what is missing. */
export function matchNotes(match: CompMatch, drawn?: ReadonlySet<string>): MatchNote[] {
  const notes: MatchNote[] = [];
  const put = (kind: MatchNote['kind'], key: string, level?: number) => {
    const same = notes.find((n) => n.kind === kind && n.level === level);
    if (same) same.keys.push(key);
    else notes.push(level === undefined ? { kind, keys: [key] } : { kind, level, keys: [key] });
  };
  match.hits.forEach(({ where, heldBy }, i) => {
    if (heldBy !== undefined) {
      notes.push(heldBy ? { kind: 'held', keys: [match.keys[i]], holder: heldBy } : { kind: 'held', keys: [match.keys[i]] });
      return;
    }
    if (where === undefined || drawn?.has(match.keys[i])) return;
    if (typeof where === 'number') put('level', match.keys[i], where);
    else put(where, match.keys[i]);
  });
  for (const key of match.missing) put('missing', key);
  return notes;
}
