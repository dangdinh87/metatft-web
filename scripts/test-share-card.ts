/** Share card: the picture of a comp or a board (src/lib/og), its addresses and its drawing rules. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { champById, tftData } from '../src/data/gameData';
import { META_COMPS, OFFBEAT_COMPS } from '../src/data/metaComps';
import { defaultBoardUnits } from '../src/components/comps/comp-default-board';
import { injectDynamicOgMeta, renderOgCard, resolveOgCardModel } from '../src/lib/og/renderOgCard';
import { cardCanDraw, cardPicturePath, cardTraits, fitCardTitle, measureCardText } from '../src/lib/og/share-card';
import { BOARD, cellCentre, HEX_H, HEX_W, LEFT } from '../src/lib/og/share-card-layout';
import { buildCardPath, compCardPath, parseShareCardUrl } from '../src/lib/og/share-card-url';
import { buildRobotsTxt } from '../src/lib/seo/page-seo';
import { encodeBoardState } from '../src/utils/boardCodec';

const publicFile = (p: string) => path.join(process.cwd(), 'public', p);
const readFile = async (p: string) => (fs.existsSync(publicFile(p)) ? new Uint8Array(fs.readFileSync(publicFile(p))) : null);
const ALL = [...META_COMPS, ...OFFBEAT_COMPS];

/** Remote art answered with a local PNG: the test never leaves the machine */
async function offline<T>(run: () => Promise<T>): Promise<T> {
  const real = globalThis.fetch;
  const png = fs.readFileSync(publicFile('/art/tft-ui/trait-gold.png'));
  globalThis.fetch = (async () => new Response(new Uint8Array(png), { headers: { 'content-type': 'image/png' } })) as typeof fetch;
  try {
    return await run();
  } finally {
    globalThis.fetch = real;
  }
}

test('every icon the card draws from our own files exists, and none is WebP (resvg cannot decode it)', () => {
  const missing: string[] = [];
  for (const icon of [...tftData.items.map((i) => i.icon), ...tftData.traits.map((t) => t.icon)]) {
    if (!icon?.startsWith('/')) continue;
    const file = cardPicturePath(icon);
    if (/\.webp$/i.test(file) || !fs.existsSync(publicFile(file))) missing.push(icon);
  }
  assert.deepEqual(missing, [], 'run python3 scripts/build-share-card-assets.py');
});

test('every name on a card can be drawn with the card fonts and fits its place', () => {
  const names = [
    ...ALL.flatMap((c) => [c.name, c.nameEn]),
    ...tftData.traits.flatMap((t) => [t.name, t.nameEn]),
    ...tftData.champions.flatMap((c) => [c.name, c.nameEn]),
  ].filter((n): n is string => Boolean(n));
  assert.deepEqual(names.filter((n) => !cardCanDraw(n)), []);
  const room = LEFT - 36;
  for (const name of [...ALL.map((c) => c.name), 'Đ'.repeat(60), 'Một cái tên đội hình thật là dài để xem ba dòng có đủ chỗ hay không']) {
    const { lines, size } = fitCardTitle(name, room);
    assert.ok(lines.length <= 3, name);
    for (const line of lines) assert.ok(measureCardText(line, 'display', size) <= room, `${name}: ${line}`);
  }
});

test('the board stays inside its panel and no two cells overlap', () => {
  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 7; col++) {
      const { cx, cy } = cellCentre(row, col);
      assert.ok(cx - HEX_W / 2 >= BOARD.x && cx + HEX_W / 2 <= BOARD.x + BOARD.width, `${row}-${col}`);
      assert.ok(cy - HEX_H / 2 >= BOARD.y && cy + HEX_H / 2 <= BOARD.y + BOARD.height, `${row}-${col}`);
      if (col > 0) assert.ok(cx - cellCentre(row, col - 1).cx > HEX_W);
    }
  }
});

test('a card shows the board its row opens on; a bài dị has no tier; one-champion traits come last', () => {
  for (const comp of ALL) {
    const model = resolveOgCardModel({ compId: comp.id, compsPool: ALL });
    assert.deepEqual(model.units, defaultBoardUnits(comp), comp.id);
    assert.equal(model.tier, comp.offbeat ? null : comp.tier, comp.id);
    if (model.carryId) assert.ok(model.units.some((u) => u.champId === model.carryId), comp.id);
    const counts = cardTraits(model.units, model.title).map((t) => t.count);
    const firstSingle = counts.indexOf(1);
    if (firstSingle >= 0) assert.ok(counts.slice(firstSingle).every((n) => n <= 1), comp.id);
  }
});

test('a title the fonts cannot draw falls back to the comp name', () => {
  const comp = META_COMPS[0];
  const build = encodeBoardState(comp.units);
  assert.equal(resolveOgCardModel({ compId: comp.id, build, title: 'ペンタキル', lang: 'en' }).title, comp.nameEn);
  assert.equal(resolveOgCardModel({ compId: comp.id, build, title: 'Pentakill' }).title, 'Pentakill');
});

test('preview addresses round-trip, and robots.txt lets the preview crawlers read them', () => {
  const at = (p: string) => new URL(p, 'https://metatft.cc');
  assert.deepEqual(parseShareCardUrl(at(compCardPath('s19-a--b', 'KR', 'en'))), { kind: 'comp', compId: 's19-a--b', region: 'KR', lang: 'en' });
  const build = encodeBoardState(META_COMPS[0].units);
  assert.deepEqual(parseShareCardUrl(at(buildCardPath(build, 'Đội của tôi', 'vi'))), { kind: 'build', build, title: 'Đội của tôi', lang: 'vi' });
  for (const bad of ['/og/comp/vi/XX/a.png', '/og/comp/vi/VN2/%3Cscript%3E.png', '/og/comp/vi/VN2/a.jpg', '/og/']) assert.equal(parseShareCardUrl(at(bad)), null, bad);
  // The general group: AhrefsBot has its own, without the cards (test-robots-render-apis.ts)
  const blocked = buildRobotsTxt('https://metatft.cc')
    .split('User-agent: ')
    .find((group) => group.startsWith('*'))!
    .split('\n')
    .filter((l) => l.startsWith('Disallow: '))
    .map((l) => new RegExp(`^${l.slice(10).replace(/[.+^${}()|[\]\\?]/g, '\\$&').replace(/\*/g, '.*')}`));
  for (const p of [compCardPath('s19-a', 'KR', 'en'), buildCardPath(build, 'x', 'vi')]) assert.ok(!blocked.some((re) => re.test(p)), p);
});

test('a shared link carries its own picture', () => {
  const html = '<head><title>t</title><meta property="og:image" content="x" /><meta name="twitter:image" content="x" /></head>';
  const comp = META_COMPS[0];
  const out = injectDynamicOgMeta(html, `https://metatft.cc/?comp=${comp.id}&region=KR`, META_COMPS);
  assert.ok(out.includes(`property="og:image" content="https://metatft.cc/og/comp/vi/KR/${comp.id}.png"`), out);
  assert.ok(out.includes(`name="twitter:image" content="https://metatft.cc/og/comp/vi/KR/${comp.id}.png"`));
  const build = encodeBoardState(comp.units);
  assert.ok(injectDynamicOgMeta(html, `https://metatft.cc/?build=${build}`, []).includes(`/og/build/vi/${build}.png`));
});

test('the PNG is drawn with its text; without the fonts there is no card at all', async () => {
  const comp = META_COMPS[0];
  const params = { compId: comp.id, compsPool: META_COMPS };
  await offline(async () => {
    await assert.rejects(renderOgCard(params, { readFile: async (p) => (p.endsWith('.ttf') ? null : readFile(p)) }), /font missing/);
    const card = await renderOgCard(params, { readFile });
    assert.equal(card.contentType, 'image/png');
    const view = new DataView(card.body.buffer, card.body.byteOffset);
    assert.deepEqual([view.getUint32(16), view.getUint32(20)], [1200, 630]);
    const svg = new TextDecoder().decode((await renderOgCard({ ...params, format: 'svg' }, { readFile })).body);
    assert.ok(svg.includes('metatft.cc') && !svg.includes('image/webp'));
    assert.equal((svg.match(/clipPath id="hex/g) ?? []).length, defaultBoardUnits(comp).filter((u) => champById.has(u.champId)).length);
  });
});
