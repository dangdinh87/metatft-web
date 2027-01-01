/**
 * Privacy, legal and brand fixes from the 10/12/2026 audit: the /legal text matches what the site does
 * (P0-2, P2-26, P3-26), donations off (P0-1), /legal /faq /contact heads in the page locale (P2-8),
 * thin augment pages out of the index and the sitemap (P2-15), crawl cadence wording (P3-8),
 * "MetaTFT.cc" in self-references (P2-27) and Consent Mode in index.html (P2-26).
 * Run: npm run test:privacy-legal
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';
import { tftData } from '../src/data/gameData';
import { META_COMPS } from '../src/data/metaComps';
import { CHAT_LOG_RETENTION_DAYS, LEGAL_UPDATED, legalCopy, SUPPORT_ENABLED } from '../src/lib/legal-content';
import { RECENT_PLAYERS_MAX } from '../src/lib/players/recent-players';
import { buildLlmsTxt, buildLocaleSitemapXml, buildPageSeo, type SeoSyncInfo } from '../src/lib/seo/page-seo';
import { PBE_COPY, ROLL_ACADEMY_SEO } from '../src/lib/seo/seo-copy';
import { buildSitePath, type SiteRoute } from '../src/lib/seo/site-routes';
import type { SiteLang } from '../src/lib/seo/site-config';

const origin = 'https://metatft.cc';
const pathOf = (route: Omit<SiteRoute, 'lang'>, lang: SiteLang = 'vi') => buildSitePath({ ...route, lang } as SiteRoute).pathname;
const textOf = (html: string) => html.replace(/<[^>]+>/g, ' ');
const liveComps = () =>
  META_COMPS.map((c, i) => ({ ...c, gamesSampled: 5000, lowSample: false, avgPlace: 3.5 + i * 0.05, top4Rate: 60 - i, winRate: 20, pickRate: 1 + (i % 7) }));

test('the privacy text says what is stored, for how long, and where it goes', () => {
  assert.equal(CHAT_LOG_RETENTION_DAYS, 90);
  assert.equal(LEGAL_UPDATED, '2026-12-29');
  for (const lang of ['vi', 'en'] as const) {
    const privacy = legalCopy(lang).sections.find((s) => s.id === 'privacy')!.paragraphs.join(' ');
    assert.ok(privacy.includes(`${CHAT_LOG_RETENTION_DAYS}`), `${lang}: retention`);
    assert.match(privacy, lang === 'vi' ? /Câu hỏi bạn gửi Choncc và câu trả lời/ : /Questions you send to Choncc and Choncc's answers/);
    // AI providers and report delivery are disclosed as categories; vendors and internals stay out of
    // the public copy (owner 11/12/2026)
    assert.match(privacy, lang === 'vi' ? /nhà cung cấp AI bên thứ ba/ : /third-party AI providers/);
    assert.match(privacy, lang === 'vi' ? /gửi tới chủ trang/ : /sent to the site owner/);
    assert.doesNotMatch(privacy, /Workers AI|AI Gateway|VietAPI|Gemini|User-Agent|mã băm|hash/);
    assert.match(privacy, /_ga/);
    // Looked-up players kept in the browser (28/12/2026): said, with the number the code keeps
    assert.match(privacy, lang === 'vi' ? new RegExp(`${RECENT_PLAYERS_MAX} kỳ thủ bạn xem gần nhất`) : new RegExp(`last ${RECENT_PLAYERS_MAX} players`));
    // The strip that kept the last copied comp in the browser is gone (27/12/2026)
    assert.doesNotMatch(privacy, /chép mã gần nhất|copied last/);
    // The old claims that were false: chat only on the device, "anonymous"
    assert.doesNotMatch(privacy, /chỉ nằm trên máy bạn|stays on your device/);
    assert.doesNotMatch(privacy.replace(/không phải ẩn danh|not anonymity/g, ''), /ẩn danh|anonym/i);
  }
});

test('public player data has its own section with a way to ask for removal; LoL Wiki is credited', () => {
  for (const lang of ['vi', 'en'] as const) {
    const copy = legalCopy(lang);
    const players = copy.sections.find((s) => s.id === 'players');
    assert.ok(players, `${lang}: players section`);
    assert.match(players.paragraphs.join(' '), /Riot ID/);
    assert.match(players.paragraphs.at(-1)!, /email|Telegram/);
    assert.match(copy.sections.find((s) => s.id === 'sources')!.paragraphs.join(' '), /League of Legends Wiki.*CC BY-SA 3\.0/);
    assert.match(copy.sections.find((s) => s.id === 'terms')!.paragraphs.join(' '), /metatft\.com/);
  }
});

test('player data retention in /legal matches the tables: rank history and looked-up profiles are never pruned', () => {
  // Every .ts under src/ and worker/: is there any code path deleting these per-player rows?
  const files = (dir: string): string[] =>
    fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
      e.isDirectory() ? files(`${dir}/${e.name}`) : /\.tsx?$/.test(e.name) ? [`${dir}/${e.name}`] : []
    );
  const code = ['src', 'worker'].flatMap(files).map((f) => fs.readFileSync(f, 'utf8')).join('\n');
  const pruned = (table: string) => new RegExp(`DELETE\\s+FROM\\s+${table}\\b`, 'i').test(code);
  assert.ok(pruned('player_games') && pruned('match_boards'), 'matches are pruned (pruneOldMatches)');
  const neverPruned = !pruned('rank_snapshots') && !pruned('players_cache');
  for (const lang of ['vi', 'en'] as const) {
    const copy = legalCopy(lang);
    const players = copy.sections.find((s) => s.id === 'players')!.paragraphs.join(' ');
    const privacy = copy.sections.find((s) => s.id === 'privacy')!.paragraphs.join(' ');
    if (neverPruned) {
      // Said plainly, not only "matches are deleted after a few days"
      assert.match(players, lang === 'vi' ? /lịch sử rank và LP/ : /rank and LP history/, `${lang}: rank history named`);
      assert.match(players, lang === 'vi' ? /hồ sơ lưu sẵn/ : /cached profile/, `${lang}: cached profile named`);
      assert.match(players, lang === 'vi' ? /không có hạn tự xóa/ : /no automatic deletion/, `${lang}: no expiry stated`);
      assert.match(privacy, lang === 'vi' ? /không có hạn tự xóa/ : /no automatic deletion/, `${lang}: lookup paragraph`);
    }
  }
});

// Audit P0-1 hid them while the site runs on a Riot dev key; the owner turned them back on (11/12/2026).
// Pinned so a flip either way is a deliberate change.
test('donation buttons: on by owner decision 11/12/2026', () => {
  assert.equal(SUPPORT_ENABLED, true);
});

test('/legal, /faq and /contact follow the page locale; the English legal text is marked as such', () => {
  const sync: SeoSyncInfo = { matchesSampled: 1000, lastSyncAt: '2026-12-10T01:00:00Z', windowDays: 7 };
  const legalKo = buildPageSeo({ pathname: pathOf({ tab: 'comps', detail: null, legal: true }, 'ko'), origin });
  assert.match(legalKo.title, /법적 고지/);
  assert.match(legalKo.bodyHtml, /<section id="privacy" lang="en">/);
  const legalVi = buildPageSeo({ pathname: pathOf({ tab: 'comps', detail: null, legal: true }), origin });
  assert.match(legalVi.title, /Thông tin pháp lý/);
  assert.match(legalVi.bodyHtml, /<section id="privacy">/);
  assert.match(legalVi.bodyHtml, /<section id="players">/);

  const faqKo = buildPageSeo({ pathname: pathOf({ tab: 'comps', detail: null, faq: true }, 'ko'), origin, comps: liveComps(), sync });
  assert.match(faqKo.title, /자주 묻는 질문/);
  assert.doesNotMatch(faqKo.bodyHtml, /<dl lang=/);
  assert.match(faqKo.bodyHtml, /<dt[^>]*>[^<]*[가-힣]/);
  const faqEn = buildPageSeo({ pathname: pathOf({ tab: 'comps', detail: null, faq: true }, 'en'), origin, comps: liveComps(), sync });
  assert.doesNotMatch(faqEn.bodyHtml, /<dl lang=/);

  const contactEs = buildPageSeo({ pathname: pathOf({ tab: 'comps', detail: null, contact: true }, 'es'), origin });
  assert.match(contactEs.title, /Contacto de MetaTFT\.cc/);
  assert.match(textOf(contactEs.bodyHtml), /Únete a la comunidad/);
  const contactVi = buildPageSeo({ pathname: pathOf({ tab: 'comps', detail: null, contact: true }), origin });
  assert.match(contactVi.title, /Liên hệ MetaTFT\.cc/);
});

test('augment pages: indexed when the game offers them (or a comp guide picks them), and the sitemap agrees', () => {
  const picked = new Set(META_COMPS.flatMap((c) => c.bestAugments ?? []));
  const yes = tftData.augments.find((a) => picked.has(a.apiName) && a.desc.length >= 40)!;
  const offered = tftData.augments.find((a) => !picked.has(a.apiName) && a.desc.length >= 40 && (a.stages?.length ?? 0) > 0 && a.apiName !== 'DA_CognitiveTax')!;
  // Left over from the PBE snapshot: Riot's own data does not have it
  const no = tftData.augments.find((a) => a.apiName === 'DA_CognitiveTax')!;
  assert.ok(yes && offered && no);
  const page = (id: string) => buildPageSeo({ pathname: pathOf({ tab: 'database', detail: { kind: 'augment', id } }), origin });
  assert.match(page(yes.apiName).robots, /^index/);
  assert.match(page(offered.apiName).robots, /^index/);
  assert.match(page(no.apiName).robots, /^noindex/);
  for (const comps of [undefined, liveComps()]) {
    const xml = buildLocaleSitemapXml(origin, 'vi', comps)!;
    assert.ok(xml.includes(`<loc>${origin}${pathOf({ tab: 'database', detail: { kind: 'augment', id: yes.apiName } })}</loc>`), 'picked augment listed');
    assert.ok(!xml.includes(`<loc>${origin}${pathOf({ tab: 'database', detail: { kind: 'augment', id: no.apiName } })}</loc>`), 'augment outside the game left out');
  }
  // No comp promise in any augment snippet
  for (const a of [offered, no]) assert.doesNotMatch(page(a.apiName).description, /đội hình hợp với lõi|comps that fit/i);
});

test('crawl cadence is the cron\'s 10 minutes everywhere it is stated', () => {
  const sync: SeoSyncInfo = { matchesSampled: 1000, lastSyncAt: '2026-12-10T01:00:00Z', windowDays: 7 };
  const pages = ['/', '/en', pathOf({ tab: 'comps', detail: null, faq: true }), pathOf({ tab: 'comps', detail: null, faq: true }, 'en')];
  for (const pathname of pages) {
    const seo = buildPageSeo({ pathname, origin, comps: liveComps(), sync });
    const all = `${textOf(seo.bodyHtml)} ${JSON.stringify(seo.jsonLd)}`;
    assert.doesNotMatch(all, /30 phút|30 minutes/, pathname);
    assert.match(all, /10 phút|10 minutes/, pathname);
  }
  assert.match(buildLlmsTxt(origin, liveComps(), [], sync), /every 10 minutes/);
});

test('self-references say MetaTFT.cc (titles, manifest)', () => {
  for (const [lang, copy] of Object.entries(ROLL_ACADEMY_SEO)) assert.match(copy.title, /\| MetaTFT\.cc$/, lang);
  assert.match(PBE_COPY.vi!.title(19, '19.1'), /^MetaTFT\.cc PBE/);
  assert.match(PBE_COPY.en!.title(19, '19.1'), /^MetaTFT\.cc PBE/);
  const manifest = JSON.parse(fs.readFileSync('public/site.webmanifest', 'utf8')) as { short_name: string };
  assert.equal(manifest.short_name, 'MetaTFT.cc');
});

test('index.html: Consent Mode denies storage in the EEA, UK and Switzerland before GA is configured', () => {
  const html = fs.readFileSync('index.html', 'utf8');
  const consent = html.indexOf("gtag('consent', 'default'");
  const config = html.indexOf("gtag('config'");
  assert.ok(consent > 0 && consent < config, 'consent default comes first');
  const block = html.slice(consent, config);
  assert.match(block, /analytics_storage: 'denied'/);
  assert.match(block, /ad_storage: 'denied'/);
  for (const cc of ['DE', 'FR', 'IE', 'NO', 'IS', 'LI', 'GB', 'CH']) assert.ok(block.includes(`'${cc}'`), cc);
  assert.ok(!block.includes("'VN'"), 'elsewhere nothing changes');
  assert.match(html, /<meta property="og:site_name" content="MetaTFT\.cc" \/>/);
});
