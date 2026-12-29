/** The admin's rules (admin/server), without network: what a number may claim and when a service may be called well */
import assert from 'node:assert/strict';
import path from 'node:path';
import { test } from 'node:test';
import { fileDb } from '../admin/dev/node-db';
import { pushSql } from '../admin/dev/push';
import { ACTIONS } from '../admin/server/action-names';
import { billingStart, sampling, type CloudflareState } from '../admin/server/cloudflare';
import { gscPages, importGoogle } from '../admin/server/import';
import { missingComps } from '../admin/server/rivals';
import type { PipelineState, SiteHealth } from '../admin/server/site';
import { countedState } from '../admin/server/site-events';
import { buildStatus, projectCost, type StatusInput } from '../admin/server/status';
import { addDays, DAY, lastDays, readSnapshots, saveDay, saveSnapshot, vnDate, type Snapshot } from '../admin/server/store';
import { TRACK_EVENTS } from '../src/lib/track';
import type { MetaComp } from '../src/types/tft';

const now = Date.parse('2026-12-29T03:00:00+07:00');
const memory = () => fileDb(':memory:', path.resolve('admin'));
const snap = <T>(body: T, at = now): Snapshot<T> => ({ body, at, error: null });
const never = { body: null, at: 0, error: null };

test('every action the site counts has a Vietnamese name, once', () => {
  assert.deepEqual([...ACTIONS.map((a) => a.id)].sort(), [...TRACK_EVENTS].sort());
  assert.equal(new Set(ACTIONS.map((a) => a.name)).size, ACTIONS.length);
});

test('the day the counter went live is never taken for a whole day', () => {
  const at = (t: string) => Date.parse(`${t}+07:00`);
  const later = at('2026-12-31T09:00:00');
  assert.equal(countedState('2026-12-29', at('2026-12-29T12:57:55'), later), 'late');
  assert.equal(countedState('2026-12-30', at('2026-12-30T00:01:10'), later), 'full');
  assert.equal(countedState('2026-12-31', at('2026-12-31T00:01:10'), later), 'partial', 'today is still running');
  assert.equal(countedState('2026-12-29', at('2026-12-29T12:57:55'), at('2026-12-29T13:14:00')), 'late', 'and not on the day itself');
});

test('Vietnamese days', () => {
  assert.equal(vnDate(Date.parse('2026-12-28T16:59:00Z')), '2026-12-28');
  assert.equal(vnDate(Date.parse('2026-12-28T17:00:00Z')), '2026-12-29');
  assert.deepEqual(lastDays('2027-01-01', 3), ['2026-12-30', '2026-12-31', '2027-01-01']);
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(vnDate(billingStart(Date.parse('2027-01-10T12:00:00Z'))).slice(0, 7), '2026-12');
});

test('sampling tells whole numbers from a one in ten sample', () => {
  const row = (count: number, sampleInterval: number) => ({ count, avg: { sampleInterval } });
  assert.equal(sampling([row(40, 1), row(8, 1)]), 1);
  assert.equal(Math.round(sampling([row(100, 10), row(50, 10)])), 10);
  assert.equal(sampling([]), 1);
});

test('a day that could not be read again keeps its good numbers', async () => {
  const db = memory();
  await saveDay(db, 'rum', '2026-12-28', 'full', { 'rum.visits': [['', 1200]] });
  await saveDay(db, 'rum', '2026-12-28', 'failed', {});
  assert.equal((await db.all<{ value: number }>("SELECT value FROM daily WHERE metric = 'rum.visits'"))[0].value, 1200);
  assert.equal((await db.all<{ state: string }>('SELECT state FROM days'))[0].state, 'full');
  await saveDay(db, 'rum', '2026-12-28', 'full', { 'rum.visits': [['', 2400]] });
  assert.equal((await db.all('SELECT * FROM daily')).length, 1);
});

test('a snapshot that fails keeps the last body and says why', async () => {
  const db = memory();
  await saveSnapshot(db, 'x', async () => ({ a: 1 }), 1000);
  const failed = await saveSnapshot(db, 'x', async () => { throw new Error('hỏng'); }, 2000);
  assert.equal(failed, false);
  const { x } = await readSnapshots(db, ['x']);
  assert.deepEqual([x.body, x.at, x.error], [{ a: 1 }, 1000, 'hỏng']);
});

const health = (rejected: string[] = [], lagMin = 60): SiteHealth => ({
  ok: !rejected.length,
  checks: {
    newestMatch: { ok: true, ageMin: 5, crawlAgeMin: 5 }, aggregates: { ok: true, lagMin },
    rebuilds: { ok: true, oldestAgeMin: lagMin, neverBuilt: [] }, riotKey: { ok: !rejected.length, rejected },
  },
});
const pipeline = (o: Partial<PipelineState> = {}): PipelineState => ({ matches30m: 900, regions: [], keySetAt: null, lastArticle: null, lastAlert: null, matchDays: [], ...o });
const cloudflare = (o: Partial<CloudflareState> = {}): CloudflareState => ({
  requests24h: 280_000, errors24h: 0, dbBytes: 2.2e9, rowsRead24h: 6e8, cron: { runs: 144, failed: 0, heaviestMs: 17_000 }, neurons: { used: 2000, site: 2000 },
  period: { from: Date.parse('2026-12-27T00:00:00Z'), to: Date.parse('2027-01-27T00:00:00Z'), requests: 5e5, cpuMs: 7e6, accountCpuMs: 8e6, accountRequests: 6e5, rowsRead: 1e9, rowsWritten: 2e6 },
  ...o,
});
const input = (o: Partial<StatusInput> = {}): StatusInput => ({
  health: snap(health()), pipeline: snap(pipeline()), cloudflare: snap(cloudflare()), vitals: snap([]), chats: snap([]), deploys: snap([]), vietapi: snap({ credits: 20 }),
  pageErrors: [], googleAt: now, gscAt: now, ...o,
});
const find = (i: StatusInput, id: string) => buildStatus(i, now).groups.flatMap((g) => g.rows).find((r) => r.id === id)!;

test('Riot key: refused with nothing arriving is an error, refused with matches arriving is recovering', () => {
  assert.equal(find(input(), 'riot-key').level, 'ok');
  assert.equal(find(input({ health: snap(health(['VN2'])), pipeline: snap(pipeline({ matches30m: 0 })) }), 'riot-key').level, 'error');
  assert.equal(find(input({ health: snap(health(['VN2'])) }), 'riot-key').level, 'recovering');
  assert.equal(find(input({ pipeline: snap(pipeline({ keySetAt: now - DAY + 3_600_000 })) }), 'riot-key').level, 'warn');
});

test('late numbers recover while matches arrive and are an error when they do not', () => {
  assert.equal(find(input({ health: snap(health([], 400)) }), 'stats').level, 'recovering');
  assert.equal(find(input({ health: snap(health([], 400)), pipeline: snap(pipeline({ matches30m: 0 })) }), 'stats').level, 'error');
});

test('nothing read, or read long ago, is never shown as well', () => {
  const blind = buildStatus(input({ health: never, pipeline: never, cloudflare: never, vitals: never, chats: never, deploys: never, vietapi: never, pageErrors: null, googleAt: null, gscAt: null }), now);
  assert.equal(blind.counts.ok, 0);
  assert.ok(blind.groups.flatMap((g) => g.rows).every((r) => r.level === 'unknown'));
  assert.equal(find(input({ pipeline: snap(pipeline(), now - 2 * 3_600_000) }), 'matches').level, 'unknown');
});

test('thresholds that ask for the owner', () => {
  assert.equal(find(input({ vietapi: snap({ credits: 9.5 }) }), 'vietapi').level, 'warn');
  assert.equal(find(input({ vietapi: snap({ credits: 2 }) }), 'vietapi').level, 'error');
  assert.equal(find(input({ cloudflare: snap(cloudflare({ neurons: { used: 8500, site: 8500 } })) }), 'workers-ai').level, 'warn');
  assert.equal(find(input({ cloudflare: snap(cloudflare({ errors24h: 20_000 })) }), 'web').level, 'error');
  assert.equal(find(input({ pageErrors: [{ what: 'TypeError', people: 12 }] }), 'errors').level, 'error');
});

test('the bill follows the pace so far, and never less than a whole day of it', () => {
  const { parts, usd } = projectCost(cloudflare(), Date.parse('2026-12-29T00:00:00Z'));
  assert.equal(parts[1].end, 8e6 * (31 / 2));
  assert.ok(Math.abs(usd - ((124e6 - 30e6) / 1e6) * 0.02) < 1e-9);
  assert.equal(projectCost(cloudflare(), Date.parse('2026-12-27T01:00:00Z')).parts[1].end, 8e6 * 31);
});

test('a Search Console page is one page, without the words of its menu', () => {
  const pages = gscPages([
    ['https://metatft.cc/ Copy URL to clipboard Open in new tab', '100', '1,000', '10%', '8'],
    ['http://metatft.cc/', '10', '1,000', '1%', '4'],
    ['https://metatft.cc/en\nCopy URL', '300', '3,110', '9%', '7.8'],
  ]);
  assert.deepEqual(pages, [
    { name: 'https://metatft.cc/en', clicks: 300, shown: 3110, position: 7.8 },
    { name: 'https://metatft.cc/', clicks: 110, shown: 2000, position: 6 },
  ]);
});

test('a Google day is still open until the day after next', async () => {
  const db = memory();
  const read = { at: Date.parse('2026-12-28T03:00:00+07:00'), people: 1400, events: [['comp_open', 1000, 600]] as Array<[string, number, number]> };
  await importGoogle(db, { ga: { '2026-12-26': read, '2026-12-27': read }, gsc: null });
  const states = await db.all<{ state: string }>("SELECT state FROM days WHERE source = 'ga' ORDER BY day");
  assert.deepEqual(states.map((s) => s.state), ['full', 'partial']);
});

test('a rival comp is missing only when no comp of ours has its board; the same carry is named', () => {
  const comp = (name: string, ids: string[]) => ({ id: name, name, nameEn: name, tier: 'S', units: ids.map((u) => ({ champId: `DA_${u}19`, row: 0, col: 0, stars: 2, items: [] })) }) as unknown as MetaComp;
  const ours = [comp('Pentakill Kayle', ['Kayle', 'Olaf', 'Bard', 'Galio', 'Swain', 'Mel', 'Yorick', 'Smeech', 'Locke']), comp('Jax', ['Jax', 'Ashe', 'Jinx', 'Sona', 'Nami', 'Lux', 'Zed', 'Ahri'])];
  const boards: Array<[string, string[]]> = [
    ['K', ['kayle', 'locke', 'yorick', 'mordekaiser', 'viego', 'swain', 'karthus', 'olaf', 'gnar']],
    ['Vex', ['vex', 'gwen', 'poppy', 'annie', 'amumu', 'sett', 'yone']],
    ['Jax', ['jax', 'ashe', 'jinx', 'sona', 'nami', 'lux', 'zed', 'ahri']],
  ];
  const source = (id: string) => ({ source: id, comps: boards.map(([title, units]) => ({ title, units, score: 0.8, tierLabel: 'A' })) });
  const found = missingComps(ours, [source('opgg'), source('blitz')] as never);
  assert.deepEqual(found.map((m) => [m.title, m.near]), [['Vex', undefined], ['K', 'Pentakill Kayle']]);
  assert.equal(missingComps(ours, [source('opgg')] as never).length, 0);
});

test('what this computer pushes online lands the same, twice over, and brings no player chat', async () => {
  const [from, to] = [memory(), memory()];
  await saveDay(from, 'ga', '2026-12-28', 'partial', { 'ga.users': [["it's", 5], ['b', 7]] }, now);
  await saveDay(from, 'rum', '2026-12-28', 'full', { 'rum.visits': [['', 1]] }, now);
  await saveSnapshot(from, 'patch', async () => ({ note: "Kai'Sa" }), now);
  await saveSnapshot(from, 'chats', async () => ['private'], now);
  await saveDay(to, 'ga', '2026-12-28', 'partial', { 'ga.users': [['gone', 1]] }, now - 1000);
  const sql = await pushSql(from, now);
  for (let i = 0; i < 2; i++) await to.batch(sql.map((q) => [q, []]));
  assert.deepEqual((await to.all<{ key: string; value: number }>('SELECT key, value FROM daily ORDER BY key')).map((r) => [r.key, r.value]), [['b', 7], ["it's", 5]]);
  assert.deepEqual((await to.all<{ name: string; body: string }>('SELECT name, body FROM snapshots')).map((r) => [r.name, r.body]), [['patch', '{"note":"Kai\'Sa"}']]);
  assert.doesNotMatch(sql.join(), /private|rum\./);
});
