/**
 * What a chat question names, read with the comp search box's reader (comp-query.ts): the nicknames, short forms, missing
 * marks and slips it knows ("moder", "ấn trưe damge", "hearstel") count here too. Until 27/12/2026 the assistant matched
 * whole names only and answered about something else, or asked back, on questions the search box understood.
 *
 * On top of it, what a sentence needs and a search box does not: half an augment's name after "lõi", several emblems
 * after one "ấn", and a question that names nothing ("chơi sao?") going back to the one before.
 */
import { parseCompQuery, buildLexicon, isEveryday, type Lexicon, type QueryNeed } from '../../components/comps/comp-query';
import { seasonConcepts } from '../../components/comps/comp-query-names';
import { tftData } from '../../data/gameData';
import { foldSearch } from '../search/fold-search';
import type { AssistantChatMessage } from './assistant-shared-types';

export interface QuestionNames {
  units: string[];
  /** Items of every kind, emblems and components included */
  items: string[];
  traits: string[];
  augments: string[];
  /** Ways to play ("easy", "open", "exodia", "style:roll"): comp-query-index's own keys */
  play: string[];
}

export interface ReadQuestion extends QuestionNames {
  /** Names an augment ("lõi …") that is none of the season's */
  unknownAugment: boolean;
  /** Names an artifact ("tạo tác …") that is none of the season's */
  unknownItem: boolean;
  /** Read from an earlier question: the latest one names nothing */
  earlier: boolean;
}

/** How many questions back a bare "chơi sao?" may refer to */
const MAX_BACK = 2;
/** A word that may be more things than this says none of them ("kiếm") */
const MAX_READINGS = 2;

// The lexicon is the season's: built once, without the comp list (names do not depend on it), about 10 ms
let built: { data: typeof tftData; lexicon: Lexicon } | null = null;
function lexicon(): Lexicon {
  if (built?.data !== tftData) built = { data: tftData, lexicon: buildLexicon(seasonConcepts(new Set())) };
  return built.lexicon;
}

/** Folded, with "ký" and "kí" the same syllable */
const spelt = (s: string): string => foldSearch(s).replace(/\b(k|l|m|h|t|s|qu)y\b/g, '$1i');
const compact = (s: string): string => spelt(s).replace(/ /g, '');
/** Words that open a name or stand for a kind of thing; alone they name nothing ("lõi" is not Lõi Bình Minh) */
const KIND_WORDS = new Set(['loi', 'do', 'an', 'toc', 'he', 'tuong', 'bai', 'mon', 'tao', 'tac', 'vat', 'emblem', 'augment', 'item', 'trait', 'hero', 'anh', 'hung']);

/** A question in English: its everyday words may look like the start, or a slip, of a name */
const ENGLISH = /\b(?:the|how|what|which|when|where|why|should|would|could|my|with|best|is|are|does|i|im|you|your|need|any|please)\b/;
const ENGLISH_WORDS = new Set(
  ('board boards an one well tell sell fell hit win won reach each teach even front more most both really free lock streak player players rate second seconds count counter heart press push pull pass past part ' +
    'care came case cash chase change chance clear cheap close could course did done down draw drop else ever every feel few field fill final first fix flip force form fun gets getting goes gone great group guess half ' +
    'happen hate high hold hope huge idea into job keep kind last late later least left less let lets like line little long look lose losing loss lot love low made main make many mean might much must name near never new next nice ' +
    'now number off old once only open order other our over own pair pick piece place point power pretty put quick quite rather read ready real right round same save say see seem sense set shop short side since single site slow small ' +
    'some soon sorry spend spot stack stage stay still stop such sure take talk than that their them then there these they thing things think third those time today together too total tried true try turn two until upgrade used ' +
    'useful using very wait want was way weak week went were while whole win wins without work worth wrong yet').split(' ')
);

/** The typed words are the whole name, or enough letters of it to tell */
function saysEnough(typed: string, need: QueryNeed, english: boolean): boolean {
  if (need.concepts.some((c) => [...c.names, ...(c.aliases ?? [])].some((n) => compact(n) === compact(typed)))) return true;
  if (english && ENGLISH_WORDS.has(foldSearch(typed))) return false;
  const own = foldSearch(typed).split(' ').filter((w) => !KIND_WORDS.has(w));
  return own.length > 0 && own[own.length - 1].length >= 3;
}

/** Between two emblems of one "ấn": "ấn jazz, rock và heartsteel" */
const LIST_GAP = /^(?:[\s,;&+/]|và|va|and|với|voi)*$/iu;

/** "ấn heastel": a slip the emblem's own name is too long to forgive is read as the trait, but "ấn" came first */
const AFTER_AN = /(?:^|[^\p{L}])(?:ấn|emblem)\s+$/iu;

export function emblemOfTrait(traitId: string): string | undefined {
  const t = tftData.traits.find((x) => x.apiName === traitId);
  return t && tftData.items.find((i) => i.category === 'emblem' && i.emblemTraitName && [t.name, t.nameEn].includes(i.emblemTraitName))?.apiName;
}

/** Words many augments share, or that describe one instead of naming it */
const COMMON_AUGMENT_WORDS = new Set(['nang', 'cap', 'kim', 'cuong', 'vang', 'bac', 'anh', 'hung', 'moi', 'prismatic', 'toc', 'he', 'trang', 'bi', 'tuong']);
const MAX_AUGMENT_WORDS = 8;
/** Letters a part of a title needs to stand for it */
const MIN_PART = 6;
/** "Băng Trộm II+" and "Băng Trộm" are one augment in several strengths */
const family = (name: string): string => foldSearch(name).replace(/(?: (?:i{1,3}|iv|v|plus))+$/, '').trim();

/** The augment whose name holds these words, when only one (in all its strengths) does: "sơ khai" → Bài Học Sơ Khai */
function augmentByPart(part: string): string | undefined {
  if (part.replace(/ /g, '').length < MIN_PART || isEveryday(part) || part.split(' ').every((w) => COMMON_AUGMENT_WORDS.has(w))) return undefined;
  const hits = tftData.augments.filter((a) => [a.name, a.nameEn].some((n) => n && ` ${spelt(n)} `.includes(` ${part} `)));
  return new Set(hits.map((a) => family(a.name))).size === 1 ? hits[0].apiName : undefined;
}

/** After "lõi" (often typed "lỗi"), the longest run of words that is part of one augment's name */
function augmentAfterLoi(text: string): string | undefined {
  const words = spelt(text).split(' ');
  for (const [at, w] of words.entries()) {
    if (w !== 'loi' && w !== 'augment') continue;
    const rest = words.slice(at + 1, at + 1 + MAX_AUGMENT_WORDS);
    for (let n = rest.length; n >= 2; n--)
      for (let from = 0; from + n <= rest.length; from++) {
        const id = augmentByPart(rest.slice(from, from + n).join(' '));
        if (id) return id;
      }
  }
  return undefined;
}

/** What follows "lõi" without naming one: "lõi nào ngon", "lõi để chốt bài", "lõi kinh tế" */
const AFTER_LOI = new Set(
  ('nao gi cho hop manh ngon hay nhat anh hung kim cuong vang bac nay do kia ay moi cu tot nang cap de theo va voi thi la khong ko k hong duoc dc co nen chon lay lam an danh choi len xuong ' +
    'bai doi hinh tuong toc he trang bi mon dau game tran giua cuoi som muon vong mua ban trong tren khi neu luc cua ma cung nhung cac mot hai ba bon the sao nhu bao nhieu xep hang tier ' +
    'kinh te hoi mau sat thuong roll reroll do don carry chu luc set for is are the best with in on to which what gold silver prismatic hero stats list').split(' ')
);
const MIN_UNKNOWN_WORDS = 2;

/** Two words or more right after "lõi" that no augment's name has */
function namesUnknownAugment(text: string): boolean {
  // "lỗi" is left out: often a real error ("lỗi hiển thị")
  const after = /(?:^|[^\p{L}])(?:lõi|loi|augment)\s+(.+)$/isu.exec(text.normalize('NFC'))?.[1];
  const words = spelt(after ?? '').split(' ').filter(Boolean);
  const end = words.findIndex((w) => AFTER_LOI.has(w));
  const own = (end < 0 ? words : words.slice(0, end)).slice(0, MAX_AUGMENT_WORDS);
  if (own.length < MIN_UNKNOWN_WORDS || own.join('').length < MIN_PART) return false;
  const pairs = own.slice(1).map((w, i) => `${own[i]} ${w}`);
  return !tftData.augments.some((a) => pairs.some((p) => ` ${spelt(a.name)} | ${spelt(a.nameEn ?? '')} `.includes(` ${p} `)));
}

/** Two words right after "tạo tác" that no item's name has; "vọng" is not the "vòng" of the list above */
function namesUnknownItem(text: string): boolean {
  const after = /(?:^|[^\p{L}])(?:tạo tác|tao tac|tạo vật|tao vat|artifact)\s+(.+)$/isu.exec(text.normalize('NFC'))?.[1];
  const words = spelt(after ?? '').split(' ').filter(Boolean);
  const end = words.findIndex((w, i) => w !== 'vong' && !(w === 'trang' && words[i + 1] !== 'bi') && (AFTER_LOI.has(w) || /^\d/.test(w)));
  const own = (end < 0 ? words : words.slice(0, end)).slice(0, MAX_AUGMENT_WORDS);
  if (own.length < MIN_UNKNOWN_WORDS || own.join('').length < MIN_PART) return false;
  return !tftData.items.some((i) => own.some((w) => w.length > 2 && ` ${spelt(i.name)} ${spelt(i.nameEn ?? '')} `.includes(` ${w} `)));
}

const heroOf = (augmentId: string): string | undefined => /^(.*)_HeroAugment$/.exec(augmentId)?.[1];

// Several blocks read the same question; only the last few texts are kept
const MAX_KEPT = 8;
const kept = new Map<string, Omit<ReadQuestion, 'earlier'>>();
function namesIn(text: string): Omit<ReadQuestion, 'earlier'> {
  const known = kept.get(text) ?? readNamesOf(text);
  kept.delete(text);
  kept.set(text, known);
  if (kept.size > MAX_KEPT) kept.delete(kept.keys().next().value!);
  return known;
}

function readNamesOf(text: string): Omit<ReadQuestion, 'earlier'> {
  const out: Record<keyof QuestionNames, Set<string>> = { units: new Set(), items: new Set(), traits: new Set(), augments: new Set(), play: new Set() };
  const addAugment = (id: string) => {
    out.augments.add(id);
    const hero = heroOf(id);
    if (hero) out.units.add(hero);
  };
  let emblemEnd = -1;
  const english = ENGLISH.test(foldSearch(text));
  for (const need of parseCompQuery(text, lexicon()).needs) {
    if (need.concepts.every((c) => c.soft)) continue;
    if (need.concepts.length > MAX_READINGS || !saysEnough(text.slice(need.start, need.end), need, english)) continue;
    const listed = emblemEnd >= 0 && LIST_GAP.test(text.slice(emblemEnd, need.start));
    for (const { key } of need.concepts) {
      const [kind, id] = key.split(/:(.*)/s);
      if (kind === 'unit') out.units.add(id);
      else if (kind === 'hero') addAugment(`${id}_HeroAugment`);
      else if (kind === 'augment') addAugment(id);
      else if (kind === 'item' || kind === 'component') out.items.add(id);
      else if (kind === 'emblem') {
        out.items.add(id);
        emblemEnd = need.end;
      } else if (kind === 'trait') {
        const emblem = listed || AFTER_AN.test(text.slice(0, need.start).normalize('NFC')) ? emblemOfTrait(id) : undefined;
        if (emblem) {
          out.items.add(emblem);
          emblemEnd = need.end;
        } else out.traits.add(id);
      } else out.play.add(key);
    }
  }
  if (!out.augments.size) {
    const id = augmentAfterLoi(text);
    if (id) addAugment(id);
  }
  const unknownAugment = !out.augments.size && !out.units.size && !out.items.size && namesUnknownAugment(text);
  // "lõi … slay": a word of the unknown name is not the trait Slayer
  if (unknownAugment) out.traits.clear();
  const unknownItem = !unknownAugment && !out.items.size && !out.units.size && !out.augments.size && namesUnknownItem(text);
  return { units: [...out.units], items: [...out.items], traits: [...out.traits], augments: [...out.augments], play: [...out.play], unknownAugment, unknownItem };
}

const saysNothing = (n: Omit<ReadQuestion, 'earlier'>): boolean => !n.unknownAugment && !n.unknownItem && !n.units.length && !n.items.length && !n.traits.length && !n.augments.length && !n.play.length;

/** "lõi này", "món đó": a thing of an earlier question, whatever else the new one names */
const THIS = '(?:này|nay|đó|ấy|kia|nãy)(?![\\p{L}])';
const POINTS_AT: Array<[kind: 'augments' | 'items', words: RegExp]> = [
  ['augments', new RegExp(`(?:lõi|lỗi|loi|augment) ${THIS}`, 'iu')],
  ['items', new RegExp(`(?:món|mon|đồ|ấn|trang bị|tạo tác|item) ${THIS}`, 'iu')],
];

/** Names in the latest question, or in the last one before it that has any */
export function readQuestion(messages: AssistantChatMessage[]): ReadQuestion {
  const questions = messages.filter((m) => m.role === 'user').map((m) => m.content).reverse();
  const read = readNames(questions);
  if (read.earlier) return read;
  for (const [kind, words] of POINTS_AT) {
    if (read[kind].length || !words.test(questions[0] ?? '')) continue;
    read[kind] = questions.slice(1, MAX_BACK + 1).map((q) => namesIn(q)[kind]).find((ids) => ids.length) ?? [];
  }
  // "có ấn hát chính" … "dùng được hát chính không": the emblem, not the trait
  const before = new Set(questions.slice(1, MAX_BACK + 1).flatMap((q) => namesIn(q).items));
  const emblems = read.traits.map(emblemOfTrait).filter((id): id is string => id !== undefined && before.has(id));
  read.items = [...new Set([...read.items, ...emblems])];
  return read;
}

function readNames(questions: string[]): ReadQuestion {
  for (const [back, text] of questions.slice(0, MAX_BACK + 1).entries()) {
    const names = namesIn(text);
    if (!saysNothing(names)) return { ...names, earlier: back > 0 };
  }
  return { units: [], items: [], traits: [], augments: [], play: [], unknownAugment: false, unknownItem: false, earlier: false };
}
