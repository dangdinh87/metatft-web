// Translates the Set 19 lines Riot's client does not have in a language (our trait intros, lines corrected after
// CommunityDragon's export, every Indonesian sentence) with Claude Code on the Max plan (`claude -p`, no API bill).
// Each answer must keep every number, "(AP)"-style stat label and "(3)" row of the English line, or it is asked again.
// Writes scripts/data/set19-locale-lines/{locale}.json as it goes: run it again to continue where it stopped.
//
//   npm run i18n:set19:translate -- [--lang=ko,ja] [--model=sonnet] [--concurrency=2]
// then `npm run i18n:set19` puts the lines into the tables.
import fs from 'node:fs';
import path from 'node:path';
import { claudeCliLlm } from './lib/claude-cli-llm';
import { numberProblem, stillEnglish, textProblem } from './lib/localized-text-check.mjs';
import { SET19_LOCALES, buildLocaleTable, linesFile, loadCdragon, readLines } from './lib/set19-locale-sources.mjs';
import { localizeLabels } from './lib/riot-template-align.mjs';

type Missing = { line: string; kind: string; apiName: string; riotEn: string; riotLoc: string };
type Entry = { name: string; abilityName?: string };
type Table = Record<'champions' | 'traits' | 'items' | 'augments', Record<string, Entry>>;
/** The short names our guides use */
const SHORT_NAMES: Record<string, string> = { Nunu: 'DA_Nunu19', Renata: 'DA_RenataGlasc19', Akali: 'DA_Akali_TrueDamage19' };

const ROOT = process.cwd();
const arg = (name: string) => process.argv.find((a) => a.startsWith(`--${name}=`))?.split('=')[1];
const locales = arg('lang')?.split(',') ?? Object.keys(SET19_LOCALES);
const llm = claudeCliLlm(arg('model') ?? 'sonnet');
// Each `claude -p` is its own process (~400 MB)
const concurrency = Number(arg('concurrency') ?? 2);
const BATCH = 30;
const ROUNDS = 3;

const LANGUAGE: Record<string, string> = {
  ko: 'Korean (the Korean Teamfight Tactics client: 전략적 팀 전투, polite "-습니다" sentences in ability and trait text)',
  ja: 'Japanese (the Japanese Teamfight Tactics client: plain "する" style, trait names in 「」)',
  'zh-tw': 'Traditional Chinese (the Taiwanese client: 聯盟戰棋)',
  th: 'Thai (the Thai client; trait, item and augment names stay in English)',
  id: 'Indonesian (the Indonesian client: Indonesian sentences that keep TFT terms in English, e.g. "Mendapatkan 9% Health maksimum. Tiap 2 detik, heal 2.5% Health maksimum.", "Saat musuh cast Ability, menghasilkan magic damage setara 20% Mana yang digunakan.", "Timmu mendapatkan +1 jumlah unit tim maksimum.", "Awal combat: ...", "Sekali per combat saat Health mencapai 50%, mendapatkan Shield ...")',
  'pt-br': 'Brazilian Portuguese (the Brazilian client: third person, "Recebe…", "causa … de Dano Mágico")',
  es: 'Latin American Spanish (the Latin American client: "Obtienes…", "inflige … de daño mágico")',
};

const SYSTEM = (locale: string) => `You translate Teamfight Tactics Set 19 game text from English to ${LANGUAGE[locale]}, for a stats website players use next to the game.
Rules:
- Write what the official client would write: its terms for stats, damage types, crowd control, items and traits. Natural sentences, not word for word.
- "riot" and "riot_local" are Riot's own text for the same champion, trait, item or augment (variables shown as @Name@). Reuse the wording of riot_local wherever it says the same thing. Where "en" differs, "en" is right.
- "names" gives the official local names of the champions, traits and items mentioned. Use them exactly.
- Keep every number exactly as written (2.5%, 27/40/400, 1,000), with a dot for decimals, and write no number the English does not have. Keep a leading "(3) ".
- A line "of" a comp is our own coaching note or comp title: write it the way a guide for players of this language is written, short and natural. 3★ and "3-star" follow the local habit; stage-round numbers such as 4-2 stay as they are. A title stays a title.
- Keep stat labels such as (AP), (AD), (AD + AP), (Health), (Armor + MR), (AS), (Mana), (Damage Amp) exactly as written, in English, in front of the same number: they become icons.
- One line in, one line out. No notes, no quotes around the text.
Answer with a JSON object only: {"<id>": "<translation>", ...} with every id you were given.`;

function parseAnswer(text: string): Record<string, string> {
  return JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1)) as Record<string, string>;
}

const dataset = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/data/tft-set19.json'), 'utf8')) as Record<keyof Table, Array<{ apiName: string; nameEn: string }>>;
const labels = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/data/i18n/stat-labels.json'), 'utf8')) as Record<string, Record<string, string>>;
const en = await loadCdragon(ROOT, 'en_us');

/**
 * English → local names of what a batch mentions. Traits come first, unchanged names included: "Ionic Spark" is a band
 * (left in English in Korean) before it is an item.
 */
function namesIn(text: string, table: Table): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [name, apiName] of Object.entries(SHORT_NAMES)) {
    const local = table.champions[apiName]?.name;
    if (local && text.includes(name)) out[name] = local;
  }
  for (const kind of ['traits', 'champions', 'items', 'augments'] as const) {
    for (const e of dataset[kind]) {
      const local = table[kind][e.apiName]?.name;
      // One-word augment names ("Hedge") are too often just words
      if (kind === 'augments' && !e.nameEn.includes(' ')) continue;
      if (local && e.nameEn.length > 2 && text.includes(e.nameEn)) out[e.nameEn] ??= local;
    }
  }
  return out;
}

/** House style the model does not keep on its own */
function tidy(locale: string, text: string): string {
  const t = text.trim();
  if (locale === 'pt-br') return t.replace(/(\d),(?=\d{3}(?!\d))/g, '$1.');
  if (locale !== 'zh-tw') return t;
  const wide: Record<string, string> = { ',': '，', ':': '：', ';': '；' };
  return t.replaceAll('強化符文', '增幅裝置').replace(/([\p{Script=Han}）)」])([,:;])\s*/gu, (_m, before: string, mark: string) => before + wide[mark]);
}

function problem(locale: string, line: string, translated: unknown): string {
  if (typeof translated !== 'string' || !translated.trim()) return 'no answer';
  if (translated.includes('\n')) return 'more than one line';
  if (stillEnglish(line, translated)) return 'still English';
  return numberProblem(line, translated, locale) || textProblem(line, localizeLabels(translated, locale), labels[locale]);
}

async function translateLocale(locale: string, queue: Array<() => Promise<void>>): Promise<void> {
  const loc = await loadCdragon(ROOT, SET19_LOCALES[locale as keyof typeof SET19_LOCALES]);
  const { table, missing } = buildLocaleTable({ root: ROOT, locale, dataset, en, loc }) as unknown as { table: Table; missing: Missing[] };
  const save = (found: Record<string, string>) => {
    const all: Record<string, string> = { ...readLines(ROOT, locale), ...found };
    fs.mkdirSync(path.dirname(linesFile(ROOT, locale)), { recursive: true });
    fs.writeFileSync(linesFile(ROOT, locale), JSON.stringify(Object.fromEntries(Object.entries(all).sort(([a], [b]) => (a < b ? -1 : 1))), null, 1) + '\n');
  };
  const ask = async (batch: Missing[], why: Map<string, string>) => {
    const items = batch.map((m, i) => ({
      id: String(i + 1),
      of: `${m.kind.slice(0, -1)} ${en[m.apiName]?.name ?? dataset[m.kind as keyof Table]?.find((e) => e.apiName === m.apiName)?.nameEn ?? m.apiName}`.trim(),
      en: m.line,
      ...(m.riotLoc ? { riot: m.riotEn, riot_local: m.riotLoc } : {}),
      ...(why.has(m.line) ? { note: `your last answer was refused: ${why.get(m.line)}` } : {}),
    }));
    const user = JSON.stringify({ names: namesIn(batch.map((m) => m.line).join('\n'), table), lines: items }, null, 1);
    const answer = parseAnswer(await llm.call(SYSTEM(locale), user, { timeoutMs: 600_000 } as Parameters<typeof llm.call>[2]));
    const good: Record<string, string> = {};
    for (const [i, m] of batch.entries()) {
      const t = answer[String(i + 1)];
      const bad = problem(locale, m.line, t);
      if (bad) why.set(m.line, bad);
      else good[m.line] = tidy(locale, t);
    }
    save(good);
    return batch.filter((m) => !(m.line in good));
  };
  for (let i = 0; i < missing.length; i += BATCH) {
    const first = missing.slice(i, i + BATCH);
    queue.push(async () => {
      const why = new Map<string, string>();
      let left = first;
      for (let round = 1; left.length && round <= ROUNDS; round++) {
        try {
          left = await ask(left, why);
        } catch (e) {
          console.log(`  ${locale} ${i + 1}: ${(e as Error).message.slice(0, 160)}`);
        }
      }
      console.log(`${locale} ${i + 1}–${i + first.length}: ${first.length - left.length}/${first.length}`);
      for (const m of left) console.log(`  ✖ ${m.line.slice(0, 100)} — ${why.get(m.line) ?? 'no answer'}`);
    });
  }
  console.log(`${locale}: ${missing.length} lines`);
}

const queue: Array<() => Promise<void>> = [];
for (const locale of locales) await translateLocale(locale, queue);
const started = Date.now();
await Promise.all(Array.from({ length: concurrency }, async () => {
  for (let job = queue.shift(); job; job = queue.shift()) await job();
}));
console.log(`done in ${Math.round((Date.now() - started) / 1000)} s`);
