/**
 * What a new patch changes on the site, and how to see whether each part is done (docs/patch-day.md).
 *
 * readRepo() and readOutside() collect evidence: file contents, the dates inside them, git dates, Riot's published
 * files, the live site. patchSteps() only judges it, so scripts/test-patch-check.ts can feed it any state. No step
 * reads a list somebody ticks: a step is done when the files (or the live site) show it.
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { augmentOwnerId } from '../src/lib/comp-guide-facts';
import { DDRAGON, comparableText, fetchDdragonReleases } from './lib/riot-ddragon.mjs';
import { isPlaceholderIcon } from './lib/set19-cdragon-icons.mjs';
import { readSet19RiotCorrections } from './lib/set19-riot-corrections.mjs';
import { applySet19TextCorrections, readSet19TextCorrections } from './lib/set19-text-corrections.mjs';

export type StepStatus = 'done' | 'todo' | 'unknown';

export interface PatchStep {
  /** Never changes: the admin page keys on it */
  id: string;
  /** gate: Riot's side; day: patch day; week: once enough games of the patch are in */
  group: 'gate' | 'day' | 'week';
  title: string;
  status: StepStatus;
  /** What was seen */
  detail: string;
  /** What to do, '' when done */
  next: string;
  command?: string;
  /** Path in the repo */
  file?: string;
  url?: string;
  /** What the site gets wrong while this is skipped */
  why: string;
  /** Not worth starting before this day */
  from?: string;
}

export interface SchedulePatch {
  patch: string;
  date: string;
  sure: boolean;
  noteVi?: string;
  source?: string;
}

interface Entity { apiName: string; name?: string; nameEn?: string; descEn?: string; cost?: number; icon?: string; ability?: { icon?: string }; isSummon?: boolean }
interface Dataset { setNumber: number; patchLabel: string; patchLabelEn: string; champions: Entity[]; traits: Entity[]; items: Entity[]; augments: Entity[] }
interface CorrectionsDoc {
  sourceUrl?: string;
  checkedAt?: string;
  changes?: Array<{ kind: string; apiName: string }>;
  notApplied?: Array<{ entity?: string; apiName?: string }>;
}

export interface RepoEvidence {
  setNumber: number;
  schedule: SchedulePatch[];
  /** The patch each file says it is, by file */
  labels: Record<string, string | null>;
  dataset: Dataset;
  /** Data Dragon release the reviewed augment text came from */
  augmentSource: { version: string | null; checkedAt: string | null };
  /** Augments whose text Riot's file supplies */
  riotTextIds: string[];
  /** page-seo.ts AUGMENTS_NOT_IN_RIOT_DATA: kept out of search engines */
  hiddenAugments: string[];
  corrections: CorrectionsDoc[];
  /** Error text when a correction is not in the dataset, '' when all are */
  correctionsError: string;
  missingIcons: string[];
  roleItemsClient: string | null;
  roleItemsDate: string | null;
  rulesPatch: string | null;
  cheatSheetPatch: string | null;
  /** Names in public/cheat-sheet */
  pictures: string[];
  cheatSheetDate: string | null;
  picturesDate: string | null;
  articles: Array<{ slug: string; category: string; patch: string | null; languages: number }>;
  /** Other articles that link the climb guide under a patch number */
  guideMentions: Array<{ file: string; patch: string }>;
  unsortedAugments: string[];
  augmentPicks: Record<string, string[]>;
  augmentPicksDate: string | null;
  openersDate: string | null;
  cosmeticsDate: string | null;
  /** Comp id → its units, as boards are matched against */
  templates: Record<string, string[]>;
}

interface RiotEntry { name: string; description?: string; cost?: number }
type RiotTable = Record<string, RiotEntry>;
type Kind = 'augments' | 'champion' | 'item' | 'trait';
const KINDS: readonly Kind[] = ['augments', 'champion', 'item', 'trait'];

/** null: could not be read (offline, a host down) */
export interface OutsideEvidence {
  notesPublished: boolean | null;
  /** TFT patch of the live game client */
  livePatch: string | null;
  /** League client the role lists come from ("16.24") */
  leagueClient: string | null;
  riotData: {
    version: string;
    publishedAt: string;
    en: Record<Kind, RiotTable>;
    vi: Record<Kind, RiotTable>;
    /** Ids of the release one patch earlier */
    before: Record<Kind, string[]>;
  } | null;
  site: {
    patch: string | null;
    articleOnline: boolean | null;
    changes: { patch: string; rows: Array<{ kind: string; id: string; label?: string; from?: string; to?: string }> } | null;
    comps: Array<{ id: string; ids: string[]; name: string; pickRate: number; units: string[] }> | null;
  };
}

// ---------------------------------------------------------------------------
// Patch numbers and days
// ---------------------------------------------------------------------------
const DAY = 86_400_000;
const isPatch = (patch: string) => /^\d+\.\d+$/.test(patch);
export function comparePatch(a: string, b: string): number {
  const [x, y] = [a.split('.').map(Number), b.split('.').map(Number)];
  return x[0] - y[0] || x[1] - y[1];
}
const atLeast = (patch: string | null | undefined, target: string) => !!patch && isPatch(patch) && comparePatch(patch, target) >= 0;
export const addDays = (day: string, n: number) => new Date(Date.parse(`${day}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);
/** Today where the command runs: at 6 in the morning in Vietnam the UTC day is still yesterday */
export const localDay = () => new Date().toLocaleDateString('sv-SE');
const viDay = (day: string) => day.slice(0, 10).split('-').reverse().map(Number).join('/');

/** Its last steps need games of the patch, so a patch stays the default for this long after it lands */
const STAYS_DEFAULT_DAYS = 10;
export function defaultPatch(schedule: readonly SchedulePatch[], today: string): SchedulePatch | undefined {
  return schedule.find((p) => addDays(p.date, STAYS_DEFAULT_DAYS) >= today);
}

/** The openers and the comp lineups are read from about four days of games */
const GAMES_DAYS = 4;

// ---------------------------------------------------------------------------
// Evidence in the repo
// ---------------------------------------------------------------------------
export function readSchedule(root: string): SchedulePatch[] {
  return JSON.parse(fs.readFileSync(path.join(root, 'src/data/tft-schedule.json'), 'utf8')).patches;
}

/** Day a file last changed: today while it has uncommitted edits, else its last commit. null without git. */
function changedOn(root: string, files: string[]): string | null {
  const git = (...args: string[]) => execFileSync('git', args, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  try {
    if (git('status', '--porcelain', '--', ...files)) return new Date().toISOString();
    const at = git('log', '-1', '--format=%cI', '--', ...files);
    return at ? new Date(at).toISOString() : null;
  } catch {
    return null;
  }
}

export function readRepo(root: string): RepoEvidence {
  const text = (rel: string) => fs.readFileSync(path.join(root, rel), 'utf8');
  const json = (rel: string) => JSON.parse(text(rel));
  const find = (rel: string, re: RegExp) => re.exec(text(rel))?.[1] ?? null;
  const patchIn = (label: string) => /\d+\.\d+/.exec(label)?.[0] ?? null;

  const registry = /setNumber: (\d+), patch: '([\d.]+)', status: 'live'/.exec(text('src/data/set-registry.ts'));
  if (!registry) throw new Error("src/data/set-registry.ts: no live set in the expected form (setNumber: N, patch: 'N.N', status: 'live')");
  const dataset: Dataset = json('src/data/tft-set19.json');
  const riot = readSet19RiotCorrections(root) as { source?: string; checkedAt?: string; augments?: Record<string, unknown> } | undefined;
  const corrections = readSet19TextCorrections(root) as CorrectionsDoc[];
  let correctionsError = '';
  try {
    const counts = applySet19TextCorrections(structuredClone(dataset), corrections);
    if (counts.text + counts.stats > 0) correctionsError = `${counts.text + counts.stats} sửa đổi đã ghi nhưng chưa đưa vào dữ liệu`;
  } catch (error) {
    correctionsError = error instanceof Error ? error.message : String(error);
  }

  const missingIcon = (icon?: string) => isPlaceholderIcon(icon) || (icon!.startsWith('/') && !fs.existsSync(path.join(root, 'public', icon!)));
  const roleItems = json('scripts/data/riot-role-items.json');
  const cheatSheet = 'src/lib/cheat-sheet/cheat-sheet-data.ts';
  const pictures = fs.readdirSync(path.join(root, 'public/cheat-sheet')).filter((f) => f.endsWith('.jpg'));

  // Metadata is read as text: importing the registry would pull every article in
  const index = text('src/content/articles/articles-index.ts');
  const translations = JSON.parse(find('src/content/articles/i18n/index.ts', /ARTICLE_TRANSLATIONS[^=]*= (\{.*\});/) ?? '{}') as Record<string, string[]>;
  const articles = index.split(/\n {2}\{\n/).slice(1).flatMap((block) => {
    const slug = /^\s*slug: '([^']+)'/m.exec(block)?.[1];
    if (!slug) return [];
    return [{ slug, category: /^\s*category: '([^']+)'/m.exec(block)?.[1] ?? '', patch: /^\s*patch: '([^']+)'/m.exec(block)?.[1] ?? null, languages: translations[slug]?.length ?? 0 }];
  });
  const posts = 'src/content/articles/posts';
  const guideMentions = fs.readdirSync(path.join(root, posts)).flatMap((name) =>
    [...text(`${posts}/${name}`).matchAll(/leo rank ĐTCL (\d+\.\d+)/g)].map((m) => ({ file: `${posts}/${name}`, patch: m[1] })));

  const gives = json('src/data/augment-gives-set19.json') as Record<string, unknown>;
  const traitId = new Map(dataset.traits.map((t) => [t.apiName.toLowerCase(), t.apiName]));
  const unitId = new Set(dataset.champions.map((c) => c.apiName));
  const owned = (id: string) => augmentOwnerId(id, (x) => traitId.get(x.toLowerCase()), (x) => (unitId.has(x) ? x : undefined));
  const known = new Set(dataset.augments.map((a) => a.apiName));

  const units = (list: Array<{ champId: string }>) => list.map((u) => u.champId);
  const templates = Object.fromEntries([
    ...[...json('src/data/meta-comps-set19.json'), ...json('src/data/curated-comps-set19.json').comps].map((c) => [c.id, units(c.units)]),
    ...Object.entries(json('src/data/comp-match-lineups-set19.json').comps).map(([id, list]) => [id, units(list as Array<{ champId: string }>)]),
  ]);

  return {
    setNumber: Number(registry[1]),
    schedule: readSchedule(root),
    labels: {
      'src/data/set-registry.ts': registry[2],
      'src/data/tft-set19.json': patchIn(dataset.patchLabel) === patchIn(dataset.patchLabelEn) ? patchIn(dataset.patchLabel) : null,
      'scripts/build-set19-provisional.mjs': find('scripts/build-set19-provisional.mjs', /patchLabelEn: 'Patch (\d+\.\d+)/),
    },
    dataset,
    augmentSource: { version: /Data Dragon ([\d.]+)/.exec(riot?.source ?? '')?.[1] ?? null, checkedAt: riot?.checkedAt ?? null },
    riotTextIds: Object.keys(riot?.augments ?? {}),
    hiddenAugments: [...(find('src/lib/seo/page-seo.ts', /AUGMENTS_NOT_IN_RIOT_DATA[^[]*\[([\s\S]*?)\]\)/) ?? '').matchAll(/'(DA_\w+)'/g)].map((m) => m[1]),
    corrections,
    correctionsError,
    missingIcons: [
      ...dataset.champions.filter((c) => missingIcon(c.ability?.icon)),
      ...[...dataset.traits, ...dataset.items, ...dataset.augments].filter((x) => missingIcon(x.icon)),
    ].map((x) => x.apiName),
    roleItemsClient: /^\d+\.\d+/.exec(roleItems.clientVersion ?? '')?.[0] ?? null,
    roleItemsDate: roleItems.fetchedAt ?? null,
    rulesPatch: find('src/lib/roll-academy/rules.ts', /SET19_RULES_REVIEWED_PATCH = '([\d.]+)'/),
    cheatSheetPatch: find(cheatSheet, /CHEAT_SHEET_PATCH = '([\d.]+)'/),
    pictures,
    cheatSheetDate: changedOn(root, [cheatSheet]),
    picturesDate: changedOn(root, pictures.map((f) => `public/cheat-sheet/${f}`)),
    articles,
    guideMentions,
    unsortedAugments: [
      ...dataset.augments.map((a) => a.apiName).filter((id) => !(id in gives) && !owned(id)),
      ...Object.keys(gives).filter((id) => !known.has(id)),
    ],
    augmentPicks: Object.fromEntries(Object.entries(json('src/data/augment-comps-set19.json')).map(([id, list]) => [id, (list as Array<{ comp: string }>).map((p) => p.comp)])),
    augmentPicksDate: changedOn(root, ['src/data/augment-comps-set19.json']),
    openersDate: json('src/data/openers-set19.json').updated ?? null,
    cosmeticsDate: /"builtAt":\s*"([\d-]+)"/.exec(text('src/data/tft-cosmetics.json').slice(0, 200))?.[1] ?? null,
    templates,
  };
}

// ---------------------------------------------------------------------------
// Evidence outside the repo (reads only)
// ---------------------------------------------------------------------------
export const NOTES_URL = (patch: string, locale = 'en-us') =>
  `https://teamfighttactics.leagueoflegends.com/${locale}/news/game-updates/teamfight-tactics-patch-${patch.replace('.', '-')}/`;
const articleSlug = (patch: string) => `ban-cap-nhat-dtcl-${patch.replace('.', '-')}`;
const SITE = 'https://metatft.cc';

export const NOTHING_OUTSIDE: OutsideEvidence = {
  notesPublished: null, livePatch: null, leagueClient: null, riotData: null,
  site: { patch: null, articleOnline: null, changes: null, comps: null },
};

const get = async (url: string, method = 'GET') => fetch(url, { method, signal: AbortSignal.timeout(25_000) });
async function getJson<T>(url: string): Promise<T> {
  const res = await get(url);
  if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
  return (await res.json()) as T;
}
/** 200 → true, 404 → false, anything else says nothing */
async function exists(url: string): Promise<boolean | null> {
  const { status } = await get(url, 'HEAD');
  return status === 200 ? true : status === 404 ? false : null;
}

async function readRiotData(): Promise<OutsideEvidence['riotData']> {
  const releases = await fetchDdragonReleases();
  const version = releases[0];
  const minor = (v: string) => v.split('.').slice(0, 2).join('.');
  const earlier = releases.find((v: string) => minor(v) !== minor(version))!;
  const url = (v: string, lang: string, kind: Kind) => `${DDRAGON}/cdn/${v}/data/${lang}/tft-${kind}.json`;
  const tables = async (v: string, lang: string) =>
    Object.fromEntries(await Promise.all(KINDS.map(async (k) => [k, (await getJson<{ data: RiotTable }>(url(v, lang, k))).data]))) as Record<Kind, RiotTable>;
  const [head, en, vi, before] = await Promise.all([get(url(version, 'en_US', 'augments'), 'HEAD'), tables(version, 'en_US'), tables(version, 'vi_VN'), tables(earlier, 'en_US')]);
  const publishedAt = new Date(head.headers.get('last-modified') ?? NaN);
  if (Number.isNaN(publishedAt.getTime())) throw new Error('Data Dragon gave no publish date');
  return {
    version, publishedAt: publishedAt.toISOString(), en, vi,
    before: Object.fromEntries(KINDS.map((k) => [k, Object.keys(before[k])])) as Record<Kind, string[]>,
  };
}

export async function readOutside(patch: string): Promise<OutsideEvidence> {
  const or = <T>(p: Promise<T>) => p.catch(() => null);
  const [notesPublished, live, league, riotData, status, articleOnline, changes, comps] = await Promise.all([
    or(exists(NOTES_URL(patch))),
    or(getJson<{ meta: { pin: string } }>('https://explore.communitydragon.org/tft/latest/cdragon/export.json')),
    or(getJson<{ version: string }>('https://raw.communitydragon.org/latest/content-metadata.json')),
    or(readRiotData()),
    or(getJson<{ patchLabel: string }>(`${SITE}/api/status`)),
    or(exists(`${SITE}/news/${articleSlug(patch)}`)),
    or(getJson<NonNullable<OutsideEvidence['site']['changes']>>(`${SITE}/api/tft/patch-changes`)),
    or(getJson<{ comps: Array<{ id: string; mergedIds?: string[]; name: string; pickRate: number; units: Array<{ champId: string }> }> }>(`${SITE}/api/tft/comps?region=GLOBAL`)),
  ]);
  return {
    notesPublished,
    // "tft-live-windows-rls-19.2.0-…": the build itself carries the TFT patch
    livePatch: /-rls-(\d+\.\d+)\./.exec(live?.meta?.pin ?? '')?.[1] ?? null,
    leagueClient: /^\d+\.\d+/.exec(league?.version ?? '')?.[0] ?? null,
    riotData,
    site: {
      patch: /\d+\.\d+/.exec(status?.patchLabel ?? '')?.[0] ?? null,
      articleOnline,
      changes: changes && isPatch(changes.patch ?? '') && Array.isArray(changes.rows) ? changes : null,
      comps: comps?.comps?.map((c) => ({ id: c.id, ids: [c.id, ...(c.mergedIds ?? [])], name: c.name, pickRate: c.pickRate, units: c.units.map((u) => u.champId) })) ?? null,
    },
  };
}

// ---------------------------------------------------------------------------
// Judging
// ---------------------------------------------------------------------------
/** Riot writes DA_19_Ahri or DA_Bloodthirster where match data and the site say DA_Ahri19 or TFT_Item_Bloodthirster */
const looseId = (id: string) => id.toLowerCase().replace(/^(da|tft_item)_/, '').replace(/^component_/, '').replace(/19|_/g, '');
const sameName = (a?: string, b?: string) => comparableText(a) === comparableText(b);
const list = (ids: readonly string[], max = 8) => ids.slice(0, max).join(', ') + (ids.length > max ? ` và ${ids.length - max} mục nữa` : '');

/** A comp plays this much before its lineup is worth a look, and shares at least this much with its template */
const PLAYED_PCT = 1;
const SAME_COMP = 0.5;

export interface AugmentDiff {
  /** Text or name differs from Riot's, with the English name */
  changed: Array<{ id: string; nameEn: string }>;
  /** Riot has it, the site does not */
  added: string[];
  /** The site has it, Riot's file does not, and page-seo.ts does not know */
  gone: string[];
  /** Back in Riot's file but still kept out of search engines */
  back: string[];
}

export function diffAugments(repo: Pick<RepoEvidence, 'dataset' | 'hiddenAugments'>, riot: NonNullable<OutsideEvidence['riotData']>): AugmentDiff {
  const { en, vi } = riot;
  const ours = new Set(repo.dataset.augments.map((a) => a.apiName));
  return {
    changed: repo.dataset.augments
      .filter((a) => en.augments[a.apiName])
      .filter((a) => !sameName(a.nameEn, en.augments[a.apiName].name) || !sameName(a.name, vi.augments[a.apiName]?.name)
        || comparableText(a.descEn) !== comparableText(en.augments[a.apiName].description))
      .map((a) => ({ id: a.apiName, nameEn: en.augments[a.apiName].name.trim() })),
    added: Object.keys(en.augments).filter((id) => !ours.has(id)),
    gone: [...ours].filter((id) => !en.augments[id] && !repo.hiddenAugments.includes(id)),
    back: repo.hiddenAugments.filter((id) => en.augments[id]),
  };
}

/** Units, traits and items that came, went, or changed name or cost */
export function diffRoster(repo: Pick<RepoEvidence, 'dataset' | 'corrections'>, riot: NonNullable<OutsideEvidence['riotData']>): string[] {
  const { dataset } = repo;
  const out: string[] = [];
  // Differences somebody looked at and kept on purpose
  const kept = new Set(repo.corrections.flatMap((d) => (d.notApplied ?? []).map((s) => s.apiName)));
  for (const [kind, ours] of [['champion', dataset.champions], ['trait', dataset.traits], ['item', dataset.items]] as const) {
    const byLoose = new Map(Object.keys(riot.en[kind]).map((id) => [looseId(id), id]));
    const mine = new Set(ours.map((x) => looseId(x.apiName)));
    const before = new Set(riot.before[kind]);
    // Match data keeps ids from older sets: TFT_Item_RedBuff is Sunfire Cape. A piece Riot lists under its own name is that piece.
    const byName = new Map(Object.entries(riot.en[kind]).map(([id, x]) => [comparableText(x.name), id]));
    for (const x of ours) {
      if (kept.has(x.apiName)) continue;
      const id = byName.get(comparableText(x.nameEn)) ?? byLoose.get(looseId(x.apiName));
      if (!id) {
        // Only what this release dropped: the site also lists pieces Riot's file never had
        if (riot.before[kind].some((b) => looseId(b) === looseId(x.apiName))) out.push(`${x.name ?? x.apiName} (${x.apiName}) không còn trong dữ liệu Riot`);
        continue;
      }
      const [en, vi] = [riot.en[kind][id], riot.vi[kind][id]];
      if (!sameName(x.nameEn, en.name) || (vi && !sameName(x.name, vi.name))) out.push(`${x.apiName} đổi tên: ${vi?.name ?? en.name}`);
      if (kind === 'champion' && en.cost !== undefined && x.cost !== en.cost) out.push(`${x.nameEn} đổi giá ${x.cost} → ${en.cost} vàng`);
    }
    for (const id of Object.keys(riot.en[kind])) {
      if (!before.has(id) && !mine.has(looseId(id)) && !kept.has(id)) out.push(`${riot.vi[kind][id]?.name ?? riot.en[kind][id].name} (${id}) là mục mới, web chưa có`);
    }
  }
  return out;
}

/** Units, traits and items Riot's notes give a number for that neither the patch's file nor a later one mentions */
export function uncoveredChanges(repo: RepoEvidence, rows: NonNullable<OutsideEvidence['site']['changes']>['rows'], target: SchedulePatch): string[] {
  const recent = repo.corrections.filter((d) => d.sourceUrl === NOTES_URL(target.patch) || (d.checkedAt ?? '') >= target.date);
  const written = new Set(recent.flatMap((d) => (d.changes ?? []).map((c) => c.apiName)));
  const skipped = recent.flatMap((d) => d.notApplied ?? []);
  const all = [...repo.dataset.champions, ...repo.dataset.traits, ...repo.dataset.items];
  const out = new Set<string>();
  for (const row of rows) {
    if (row.kind === 'augment' || row.from === undefined || row.to === undefined || written.has(row.id)) continue;
    const nameEn = all.find((x) => x.apiName === row.id)?.nameEn ?? row.id;
    if (skipped.some((s) => s.apiName === row.id || s.entity?.toLowerCase().includes(nameEn.toLowerCase()))) continue;
    out.add(nameEn);
  }
  return [...out];
}

/** Is Data Dragon's newest release this patch's? Riot uploads it some hours before the patch (19.2: 15/12 21:29 UTC). */
export function freshFor(target: SchedulePatch, riot: { publishedAt: string }): boolean {
  return Date.parse(riot.publishedAt) >= Date.parse(`${target.date}T00:00:00Z`) - 1.5 * DAY;
}

type Verdict = Pick<PatchStep, 'status' | 'detail' | 'next'> & Partial<Pick<PatchStep, 'command' | 'file' | 'url' | 'from'>>;
const done = (detail: string): Verdict => ({ status: 'done', detail, next: '' });
const todo = (detail: string, next: string, extra: Partial<Verdict> = {}): Verdict => ({ status: 'todo', detail, next, ...extra });
const unknown = (detail: string, next: string, extra: Partial<Verdict> = {}): Verdict => ({ status: 'unknown', detail, next, ...extra });

export function patchSteps(target: SchedulePatch, repo: RepoEvidence, out: OutsideEvidence, today: string): PatchStep[] {
  const { patch, date } = target;
  const n = patch.split('.')[1];
  const notes = NOTES_URL(patch);
  const riot = out.riotData;
  const riotReady = riot ? freshFor(target, riot) : null;
  const gamesFrom = addDays(date, GAMES_DAYS);
  const noNet = 'Không đọc được nguồn bên ngoài';
  const waitRiot = riot ? `Dữ liệu mới nhất của Riot là ${riot.version}, đăng ${viDay(riot.publishedAt)}: chưa phải của ${patch}` : `${noNet} (dữ liệu Riot)`;
  const correctionsFile = `scripts/data/set19-patch-${repo.setNumber}-${n}-corrections.json`;

  /** Steps that compare with Riot's data say nothing before that data is the patch's own */
  const withRiot = (judge: (r: NonNullable<typeof riot>) => Verdict, step: Partial<Verdict> = {}): Verdict =>
    riotReady === null ? unknown(waitRiot, 'Chạy lại khi có mạng', step)
      : riotReady ? judge(riot!) : todo(waitRiot, 'Đợi Riot đăng dữ liệu của bản này, thường vài giờ trước khi game cập nhật', { from: date, ...step });

  const notesStep = (): Verdict =>
    out.notesPublished === null ? unknown(noNet, 'Mở trang ghi chú của Riot xem đã có chưa', { url: notes })
      : out.notesPublished ? done(`Riot đã đăng: ${notes}`)
        : todo('Riot chưa đăng ghi chú bản này', 'Đợi Riot đăng, thường một ngày trước khi game cập nhật', { url: notes, from: addDays(date, -1) });

  const gameStep = (): Verdict =>
    out.livePatch === null ? unknown(noNet, 'Mở game xem số phiên bản')
      : atLeast(out.livePatch, patch) ? done(`Game đang chạy ${out.livePatch}`)
        : todo(`Game đang chạy ${out.livePatch}`, 'Đợi game cập nhật. Đổi số phiên bản trên web trước lúc này là sai', { from: date });

  const labelStep = (): Verdict => {
    const behind = Object.entries(repo.labels).filter(([, p]) => !atLeast(p, patch));
    if (!behind.length) return done(`Cả ${Object.keys(repo.labels).length} chỗ đều ghi ${repo.labels['src/data/set-registry.ts']}`);
    return todo(`Còn ghi bản cũ: ${behind.map(([f, p]) => `${f} (${p ?? 'không khớp nhau'})`).join(', ')}`,
      'Chạy ngay khi game đã cập nhật, không chạy sớm', { command: `npm run patch:prepare -- ${patch}`, file: behind[0][0], from: date });
  };

  const siteStep = (): Verdict =>
    out.site.patch === null ? unknown(`${noNet} (metatft.cc)`, 'Mở metatft.cc xem số phiên bản')
      : atLeast(out.site.patch, patch) ? done(`metatft.cc đang ghi ${out.site.patch}`)
        : todo(`metatft.cc đang ghi ${out.site.patch}`, 'Đưa thay đổi lên nhánh main để web cập nhật', { from: date });

  const augmentStep = (): Verdict => withRiot((r) => {
    const d = diffAugments(repo, r);
    const problems = [
      d.changed.length && `${d.changed.length} Lõi khác chữ với Riot: ${list(d.changed.map((c) => c.id))}`,
      d.added.length && `${d.added.length} Lõi mới web chưa có: ${list(d.added)}`,
      d.gone.length && `${d.gone.length} Lõi Riot đã bỏ: ${list(d.gone)}`,
      d.back.length && `${d.back.length} Lõi Riot đưa trở lại: ${list(d.back)}`,
      repo.augmentSource.version !== r.version && `web đang dùng dữ liệu ${repo.augmentSource.version}, mới nhất là ${r.version}`,
    ].filter(Boolean);
    if (!problems.length) return done(`Khớp dữ liệu Riot ${r.version}`);
    const listed = new Set(repo.riotTextIds);
    const paste = d.changed.filter((c) => !listed.has(c.id)).map((c) => `${c.id}: {}, // ${c.nameEn}`);
    const how = [
      paste.length && `Thêm vào RIOT_TEXT rồi chạy lệnh:\n${paste.join('\n')}`,
      d.added.length && `Lõi mới: khai ở "addedAugments" trong ${correctionsFile} và thêm vào RIOT_TEXT`,
      (d.gone.length || d.back.length) && 'Lõi bị bỏ hoặc trở lại: sửa AUGMENTS_NOT_IN_RIOT_DATA trong src/lib/seo/page-seo.ts',
    ].filter(Boolean).join('\n');
    return todo(problems.join('. '), how || 'Chạy lệnh để lấy chữ mới', { command: 'npm run fix:set19-riot -- --refresh', file: 'scripts/fix-set19-from-riot.mjs' });
  }, { command: 'npm run fix:set19-riot -- --refresh' });

  const numbersStep = (): Verdict => {
    const extra = { command: 'npm run fix:set19-riot', file: correctionsFile };
    const doc = repo.corrections.find((d) => d.sourceUrl === notes);
    if (!doc) return todo('Chưa có tệp số liệu của bản này', `Đọc ghi chú của Riot rồi ghi từng số đổi vào tệp này (mẫu: bản ${repo.setNumber}.2), sau đó chạy lệnh`, { ...extra, from: date });
    if (!doc.changes?.length) return todo('Tệp đã tạo nhưng chưa ghi số nào', 'Đọc ghi chú của Riot rồi ghi từng số đổi vào tệp này', extra);
    if (repo.correctionsError) return todo(repo.correctionsError, 'Sửa tệp cho khớp rồi chạy lệnh', extra);
    const changes = out.site.changes;
    if (!changes) return unknown(`Đã ghi ${doc.changes.length} mục, nhưng ${noNet.toLowerCase()} để đối chiếu với ghi chú`, 'Chạy lại khi có mạng', extra);
    if (comparePatch(changes.patch, patch) > 0) return done(`Đã ghi ${doc.changes.length} mục`);
    if (changes.patch !== patch) return unknown(`Đã ghi ${doc.changes.length} mục, nhưng web chưa đọc xong ghi chú ${patch} để đối chiếu`, 'Chạy lại sau một giờ', extra);
    const missing = uncoveredChanges(repo, changes.rows, target);
    if (missing.length) return todo(`Riot có đổi số nhưng chưa ghi: ${list(missing, 12)}`, 'Ghi vào "changes", hoặc "notApplied" kèm lý do nếu web không hiện số đó', extra);
    return done(`Đã ghi ${doc.changes.length} mục, không sót tướng, tộc/hệ hay trang bị nào trong ghi chú`);
  };

  const rosterStep = (): Verdict => withRiot((r) => {
    const d = diffRoster(repo, r);
    return d.length ? todo(list(d, 6), `Sửa trong dữ liệu mùa. Nếu cố ý giữ thì ghi apiName và lý do vào "notApplied" trong ${correctionsFile}`, { file: 'src/data/tft-set19.json' }) : done(`Khớp danh sách của Riot ${r.version}`);
  }, { file: 'src/data/tft-set19.json' });

  const iconStep = (): Verdict => withRiot((r) => {
    const extra = { command: 'npm run icons:set19 -- --channel latest --apply', file: 'scripts/data/set19-cdragon-icon-overrides.json' };
    if (repo.missingIcons.length) return todo(`Thiếu hình: ${list(repo.missingIcons)}`, 'Chạy lệnh rồi xem .cache/set19-cdragon-icons-review.html trước khi nhận', extra);
    const added = diffAugments(repo, r).added;
    return added.length ? todo(`Còn ${added.length} Lõi mới chưa đưa vào web nên chưa có hình`, 'Thêm Lõi mới trước, rồi chạy lệnh', extra) : done('Kỹ năng, tộc/hệ, trang bị và Lõi nào cũng có hình');
  }, { command: 'npm run icons:set19 -- --channel latest --apply' });

  const roleStep = (): Verdict => {
    const extra = { command: 'node scripts/sync-riot-role-items.mjs --apply', file: 'scripts/data/riot-role-items.json', from: date };
    if (out.livePatch === null || out.leagueClient === null) {
      return (repo.roleItemsDate ?? '') >= date ? done(`Lấy ngày ${viDay(repo.roleItemsDate!)}`) : unknown(`${noNet}. Lần lấy gần nhất: ${repo.roleItemsDate ? viDay(repo.roleItemsDate) : 'không rõ'}`, 'Chạy lại khi có mạng', extra);
    }
    if (!atLeast(out.livePatch, patch)) return todo(`Đang theo game bản ${out.livePatch}`, 'Chạy lệnh sau khi game cập nhật', extra);
    return repo.roleItemsClient === out.leagueClient ? done(`Theo đúng bản game đang chạy (${out.leagueClient})`)
      : todo(`Đang theo bản ${repo.roleItemsClient}, game đã lên ${out.leagueClient}`, 'Chạy lệnh', extra);
  };

  const rulesStep = (): Verdict => atLeast(repo.rulesPatch, patch) ? done(`Đã đối chiếu tới ${repo.rulesPatch}`)
    : todo(`Mới đối chiếu tới ${repo.rulesPatch}`, 'Tìm trong ghi chú các mục cửa hàng, kinh nghiệm, số lượng tướng. Sửa src/lib/tft-shop.ts nếu có đổi, rồi đổi SET19_RULES_REVIEWED_PATCH', { file: 'src/lib/roll-academy/rules.ts', from: date });

  const cheatStep = (): Verdict => atLeast(repo.cheatSheetPatch, patch) ? done(`Đang ghi ${repo.cheatSheetPatch}`)
    : todo(`Đang ghi ${repo.cheatSheetPatch}`, 'Đối chiếu sát thương vòng, Kỳ Ngộ, cầu thưởng, đi chợ và phần thưởng tộc/hệ với ghi chú, rồi đổi CHEAT_SHEET_PATCH', { file: 'src/lib/cheat-sheet/cheat-sheet-data.ts', from: date });

  const pictureStep = (): Verdict => {
    const extra = { command: 'node scripts/build-cheat-sheet-images.mjs', file: 'public/cheat-sheet/' };
    const how = 'Làm sau khi số trong Sổ Tay đã đúng: mở "npx vite --port 5199", rồi chạy lệnh và xem lại 4 ảnh';
    const shown = atLeast(repo.cheatSheetPatch, patch) ? repo.cheatSheetPatch! : patch;
    const missing = ['wide-vi', 'wide-en', 'tall-vi', 'tall-en'].map((x) => `tft-set-${repo.setNumber}-patch-${shown.replace('.', '-')}-${x}.jpg`).filter((f) => !repo.pictures.includes(f));
    if (missing.length) return todo(`Thiếu ${missing.length}/4 ảnh của ${shown}`, how, { ...extra, from: date });
    if (repo.cheatSheetDate && repo.picturesDate && repo.cheatSheetDate > repo.picturesDate) return todo('Số trong Sổ Tay đã sửa sau khi chụp ảnh', how, extra);
    return done(`Đủ 4 ảnh của ${shown}`);
  };

  const articleStep = (): Verdict => {
    const slug = articleSlug(patch);
    const own = repo.articles.find((a) => a.slug === slug);
    const languages = Math.max(0, ...repo.articles.map((a) => a.languages));
    if (own && own.languages < languages) return todo(`Có bài tiếng Việt, mới dịch ${own.languages}/${languages} thứ tiếng`, 'Chạy lệnh để dịch', { command: 'npm run translate-articles', file: `src/content/articles/posts/${slug}.ts` });
    if (own) return done(`Có bài ${slug}, đủ ${languages} bản dịch`);
    if (out.site.articleOnline) return done(`Web đã tự viết bài ${slug}`);
    const extra = { file: `src/content/articles/posts/${slug}.ts`, from: date };
    return out.site.articleOnline === null ? unknown(`Chưa có bài viết tay, ${noNet.toLowerCase()} để xem web đã tự viết chưa`, 'Chạy lại khi có mạng', extra)
      : todo('Chưa có bài', 'Web tự viết khi Riot đăng ghi chú tiếng Việt. Sau vài giờ chưa thấy thì viết tay theo docs/articles-guide.md', extra);
  };

  const sortStep = (): Verdict => withRiot(() => repo.unsortedAugments.length
    ? todo(`Chưa xếp nhóm: ${list(repo.unsortedAugments)}`, 'Ghi mỗi Lõi cho người chơi thứ gì', { command: 'npm run test:augment-fit', file: 'src/data/augment-gives-set19.json' })
    : done(`Cả ${repo.dataset.augments.length} Lõi đã xếp nhóm`), { file: 'src/data/augment-gives-set19.json' });

  const picksStep = (): Verdict => {
    const extra = { command: 'npm run test:augment-comps', file: 'src/data/augment-comps-set19.json', from: gamesFrom };
    if (out.site.comps && atLeast(out.site.patch, patch)) {
      const on = new Set(out.site.comps.flatMap((c) => c.ids));
      const gone = [...new Set(Object.values(repo.augmentPicks).flat())].filter((id) => !on.has(id));
      if (gone.length) return todo(`Đội không còn trên web: ${list(gone)}`, 'Đổi sang đội đang có, hoặc bỏ dòng đó', extra);
    }
    if (!repo.augmentPicksDate) return unknown('Không đọc được ngày sửa của tệp', 'Mở tệp xem các đội còn đúng không', extra);
    return repo.augmentPicksDate.slice(0, 10) >= date ? done(`Danh sách sửa ngày ${viDay(repo.augmentPicksDate)}, đội nào cũng còn trên web`)
      : todo(`Danh sách sửa lần cuối ${viDay(repo.augmentPicksDate)}, trước bản này`, 'Khi đã có vài ngày trận mới, xem lại đội cho từng Lõi, nhất là Lõi vừa đổi', extra);
  };

  const openerStep = (): Verdict => (repo.openersDate ?? '') >= gamesFrom ? done(`Tính ngày ${viDay(repo.openersDate!)}`)
    : todo(`Tính lần cuối ${repo.openersDate ? viDay(repo.openersDate) : 'không rõ'}`, `Chạy từ ${viDay(gamesFrom)}, khi 4 ngày gần nhất toàn trận của ${patch}`, { command: 'node scripts/build-openers.mjs', file: 'src/data/openers-set19.json', from: gamesFrom });

  const lineupStep = (): Verdict => {
    const extra = { command: 'node scripts/build-comp-match-lineups.mjs', file: 'src/data/comp-match-lineups-set19.json', from: gamesFrom };
    if (today < gamesFrom) return todo(`Chưa đủ trận của ${patch}`, `Chạy lệnh từ ${viDay(gamesFrom)} để xem đội nào đã đổi người`, extra);
    if (!out.site.comps) return unknown(`${noNet} (metatft.cc)`, 'Chạy lại khi có mạng', extra);
    if (!atLeast(out.site.patch, patch)) return todo('Web chưa lên bản này', 'Đưa số phiên bản lên web trước', extra);
    const off = out.site.comps.filter((c) => c.pickRate >= PLAYED_PCT).filter((c) => {
      const template = new Set(repo.templates[c.id] ?? []);
      return c.units.filter((u) => template.has(u)).length < SAME_COMP * c.units.length;
    });
    return off.length ? todo(`Đội hình người chơi xếp đã khác quá nửa so với mẫu: ${off.map((c) => c.name).join(', ')}`, 'Chạy lệnh kèm mã đội cần cập nhật, đừng cập nhật tất cả một lượt', extra)
      : done('Đội nào phổ biến cũng còn giống mẫu ít nhất một nửa');
  };

  const GUIDE = 'doi-hinh-dtcl-mua-19-manh-nhat';
  const guideStep = (): Verdict => {
    const guide = repo.articles.find((a) => a.slug === GUIDE);
    const old = repo.guideMentions.filter((m) => !atLeast(m.patch, patch));
    const extra = { file: `src/content/articles/posts/${GUIDE}.ts`, from: gamesFrom };
    if (!atLeast(guide?.patch, patch)) return todo(`Bài đang viết cho ${guide?.patch ?? 'bản không rõ'}`, 'Viết lại từ bảng đội hình mới, đổi số phiên bản trong tiêu đề, rồi dịch lại', { ...extra, command: 'npm run translate-articles' });
    return old.length ? todo(`Bài khác còn nhắc bản cũ: ${old.map((m) => m.file).join(', ')}`, 'Đổi số phiên bản trong câu dẫn tới bài leo rank', extra) : done(`Đang viết cho ${guide!.patch}`);
  };

  const cosmeticStep = (): Verdict => (repo.cosmeticsDate ?? '') >= date ? done(`Lấy ngày ${viDay(repo.cosmeticsDate!)}`)
    : todo(`Lấy lần cuối ${repo.cosmeticsDate ? viDay(repo.cosmeticsDate) : 'không rõ'}`, 'Chạy lệnh sau khi game cập nhật', { command: 'node scripts/build-tft-cosmetics.mjs', file: 'src/data/tft-cosmetics.json', from: date });

  const nextDateStep = (): Verdict => {
    const after = repo.schedule.find((p) => comparePatch(p.patch, patch) > 0);
    return after?.sure ? done(`Bản ${after.patch}: ${viDay(after.date)}`)
      : todo(after ? `Bản ${after.patch} đang để dự kiến ${viDay(after.date)}` : 'Chưa có ngày', 'Tìm ngày trong ghi chú của Riot, sửa ngày và đổi "sure" thành true', { file: 'src/data/tft-schedule.json', from: date });
  };

  const step = (id: string, group: PatchStep['group'], title: string, why: string, verdict: Verdict): PatchStep => ({ id, group, title, why, ...verdict });
  return [
    step('notes', 'gate', 'Riot đã đăng ghi chú bản cập nhật', 'Mọi con số bên dưới lấy từ đây', notesStep()),
    step('game-live', 'gate', 'Game đã lên bản mới', 'Đổi số phiên bản trước lúc này thì trận của bản cũ bị tính vào bản mới', gameStep()),
    step('patch-label', 'day', 'Số phiên bản trong mã nguồn', 'Trận đấu không tự ghi số phiên bản: trận mới sẽ bị tính vào bản cũ cho tới khi đổi', labelStep()),
    step('site-label', 'day', 'Web thật đã hiện bản mới', 'Người xem thấy bản cũ, trận mới vẫn lưu dưới bản cũ', siteStep()),
    step('augment-text', 'day', 'Tên và mô tả Lõi theo Riot', 'Trang Lõi hiện số cũ, Lõi mới không có trang', augmentStep()),
    step('balance-numbers', 'day', 'Số của tướng, tộc/hệ, trang bị theo ghi chú', 'Trang tướng, tộc/hệ, trang bị và Choncc nói số cũ', numbersStep()),
    step('roster', 'day', 'Tướng, tộc/hệ, trang bị thêm, bớt hoặc đổi giá', 'Tướng hay đồ mới bị bỏ khỏi đội hình vì web không nhận ra', rosterStep()),
    step('icons', 'day', 'Hình của mục mới', 'Mục mới hiện dấu hỏi thay cho hình', iconStep()),
    step('role-items', 'day', 'Trang bị gợi ý theo vai trò tướng', 'Trang tướng gợi ý bộ đồ của bản trước', roleStep()),
    step('game-rules', 'day', 'Tỉ lệ cửa hàng, kinh nghiệm, số lượng tướng', 'Trang Luyện roll báo luật chưa kiểm cho bản mới, bảng tỉ lệ có thể sai', rulesStep()),
    step('cheat-sheet', 'day', 'Số trong Sổ Tay', 'Trang Sổ Tay và tiêu đề trên Google ghi bản cũ', cheatStep()),
    step('cheat-sheet-pictures', 'day', '4 ảnh Sổ Tay để tải về', 'Nút tải ảnh hỏng, bài kiểm tra chặn việc cập nhật web', pictureStep()),
    step('patch-article', 'day', 'Bài viết về bản cập nhật', 'Người xem không được báo có bản mới, bảng đội hình vẫn dẫn tới bài của bản cũ', articleStep()),
    step('augment-groups', 'day', 'Lõi được xếp nhóm để gợi ý đội', 'Lõi mới không gợi ý được đội nào, bài kiểm tra chặn việc cập nhật web', sortStep()),
    step('cosmetics', 'day', 'Linh thú, sân đấu và chưởng lực mới', 'Trang Vũ trụ ĐTCL thiếu đồ vừa ra', cosmeticStep()),
    step('next-date', 'day', 'Ngày của bản kế tiếp', 'Lịch và lần kiểm tra sau dựa vào một ngày đoán', nextDateStep()),
    step('augment-comps', 'week', 'Lõi hợp với đội nào (danh sách chọn tay)', 'Đội biến mất khỏi web thì dòng gợi ý mất theo mà không báo', picksStep()),
    step('openers', 'week', 'Tướng hay dùng đầu trận', 'Bàn gợi ý cấp 4 đến 6 dùng thói quen của bản trước', openerStep()),
    step('match-lineups', 'week', 'Đội hình mẫu để nhận ra từng bài', 'Trận của một bài bị tính sang bài khác, hạng trung bình lệch', lineupStep()),
    step('climb-guide', 'week', 'Bài hướng dẫn leo rank', 'Tiêu đề trên Google ghi bản cũ, đội khuyên chơi có thể đã yếu', guideStep()),
  ];
}

// ---------------------------------------------------------------------------
// The two edits npm run patch:prepare makes itself
// ---------------------------------------------------------------------------
/** Puts the patch number in the three files that carry it. Returns the files that changed. */
export function bumpLabels(root: string, setNumber: number, patch: string): string[] {
  const edits: Array<[file: string, find: RegExp]> = [
    ['src/data/set-registry.ts', new RegExp(`(setNumber: ${setNumber}, patch: ')([\\d.]+)(?=', status: 'live')`, 'g')],
    ['src/data/tft-set19.json', /("patchLabel(?:En)?": "(?:Bản|Patch) )(\d+\.\d+)(?= • )/g],
    ['scripts/build-set19-provisional.mjs', /(patchLabel(?:En)?: '(?:Bản|Patch) )(\d+\.\d+)(?= • )/g],
  ];
  // Everything is checked before anything is written: two of three files changed is worse than none
  const texts = edits.map(([file, find]) => {
    const before = fs.readFileSync(path.join(root, file), 'utf8');
    const found = [...before.matchAll(find)].length;
    const expected = file.endsWith('set-registry.ts') ? 1 : 2;
    if (found !== expected) throw new Error(`${file}: tìm thấy ${found} chỗ ghi số phiên bản, cần đúng ${expected}. Chưa sửa tệp nào`);
    return { file, before, after: before.replace(find, `$1${patch}`) };
  });
  const changed = texts.filter((t) => t.before !== t.after);
  for (const t of changed) fs.writeFileSync(path.join(root, t.file), t.after);
  return changed.map((t) => t.file);
}

/** An empty corrections file for the patch, ready to be filled in from the notes. Returns its path when it made one. */
export function startCorrections(root: string, setNumber: number, patch: string, today: string): string | null {
  const file = `scripts/data/set19-patch-${setNumber}-${patch.split('.')[1]}-corrections.json`;
  if (fs.existsSync(path.join(root, file))) return null;
  const doc = {
    source: `Riot patch ${patch} notes`,
    sourceUrl: NOTES_URL(patch),
    note: 'Numbers Riot changed in this patch. A change the site shows nowhere goes to notApplied with the reason.',
    checkedAt: today,
    notApplied: [],
    changes: [],
  };
  fs.writeFileSync(path.join(root, file), `${JSON.stringify(doc, null, 2)}\n`);
  return file;
}
