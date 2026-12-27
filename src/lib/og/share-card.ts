/**
 * The share card: the 1200×630 picture of a comp that a shared link shows on Facebook, Zalo, Discord… and
 * that the Share dialog copies or downloads.
 *
 * Left: the carry's art with the comp's name, tier, playstyle and numbers. Right: the board as players place
 * it (positions, items, 3-stars), then its traits. Drawn as an SVG that resvg-wasm turns into a PNG
 * (renderOgCard.ts), which sets two rules for everything here:
 * - text is only drawn from the two TTF files of loadCardFonts(), and only the characters they hold;
 * - pictures are PNG or SVG: resvg cannot decode WebP (scripts/build-share-card-assets.py makes the copies).
 */
import {
  calculateSynergies,
  champById,
  getChampionArtRecordForSet,
  getCostColor,
  itemById,
  resolveCanonicalItemId,
  tftData,
} from '../../data/gameData';
import type { BoardUnit, TierRank } from '../../types/tft';
import { orderTraits } from '../trait-order';
import { TIER_FILL } from '../ui/tier-fill';
import { traitTierTexture, TRAIT_HEX_RATIO } from '../../components/primitives/game-textures';
import {
  BOARD,
  BOARD_COLS,
  BOARD_ROWS,
  CARD_COLORS,
  CARD_HEIGHT,
  CARD_WIDTH,
  cardCarry,
  cellCentre,
  HERO,
  HEX_FRAME,
  HEX_H,
  HEX_RATIO,
  HEX_W,
  LEFT,
} from './share-card-layout';
import { CARD_DISPLAY_WIDTHS, CARD_FONT_CHARS, CARD_TEXT_WIDTHS } from './share-card-metrics';

/** Reads one of the site's own files ("/art/og/card-text.ttf"); null when it is missing. */
export type SiteFileLoader = (path: string) => Promise<Uint8Array | null>;

export interface ShareCard {
  title: string;
  /** Null on a board of the visitor's own that was given no grade */
  tier: TierRank | null;
  /** "Fast 8", "Cấp 6 đến 9"…; null when unknown */
  playstyle: string | null;
  /** Null when no ranked sample backs the comp: the card then shows no numbers */
  stats: { avgPlace: number; top4Rate: number; winRate: number } | null;
  /** "Bản 19.2 · Máy chủ Việt Nam" */
  context: string;
  lang: 'vi' | 'en';
  patch: string;
  units: BoardUnit[];
  /** Whose art fills the left side; undefined = the unit holding the most items */
  carryId?: string;
}

const FONT_FILES = ['/art/og/card-display.ttf', '/art/og/card-text.ttf'] as const;
const LOGO = '/brand/metatft-logo-horizontal.png';
const STARS_3 = '/art/tft-ui/stars-3.png';
const { ink: INK, panel: PANEL, emptyHex: EMPTY_HEX } = CARD_COLORS;
const MUTED = '#B4BAC6';

/* ==================== Text ==================== */

type CardFont = 'display' | 'text';
const FAMILY: Record<CardFont, string> = { display: 'Card Display', text: 'Card Text' };
const WIDTHS: Record<CardFont, Map<string, number>> = {
  display: new Map(Array.from(CARD_FONT_CHARS, (ch, i) => [ch, CARD_DISPLAY_WIDTHS[i]])),
  text: new Map(Array.from(CARD_FONT_CHARS, (ch, i) => [ch, CARD_TEXT_WIDTHS[i]])),
};

/** Every character is in the card's fonts. Others (Japanese, Thai, emoji…) would leave gaps in the picture. */
export function cardCanDraw(text: string): boolean {
  return Array.from(text.normalize('NFC')).every((ch) => WIDTHS.text.has(ch));
}

export function measureCardText(text: string, font: CardFont, size: number): number {
  let sum = 0;
  for (const ch of text.normalize('NFC')) sum += WIDTHS[font].get(ch) ?? 600;
  return (sum * size) / 1000;
}

function ellipsize(text: string, font: CardFont, size: number, maxWidth: number): string {
  if (measureCardText(text, font, size) <= maxWidth) return text;
  const chars = Array.from(text);
  while (chars.length > 1 && measureCardText(`${chars.join('').trimEnd()}…`, font, size) > maxWidth) chars.pop();
  return `${chars.join('').trimEnd()}…`;
}

/** Greedy wrap on spaces; a last line that still does not fit is cut with an ellipsis. */
function wrap(text: string, font: CardFont, size: number, maxWidth: number, maxLines: number): string[] | null {
  const lines: string[] = [];
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const last = lines[lines.length - 1];
    if (last !== undefined && measureCardText(`${last} ${word}`, font, size) <= maxWidth) lines[lines.length - 1] = `${last} ${word}`;
    else lines.push(word);
  }
  return lines.length <= maxLines && lines.every((l) => measureCardText(l, font, size) <= maxWidth) ? lines : null;
}

/** The title at the largest size that fits: two lines first, three for a long name. */
export function fitCardTitle(title: string, maxWidth: number): { lines: string[]; size: number } {
  for (const [size, maxLines] of [[64, 2], [58, 2], [52, 2], [50, 3], [44, 3], [38, 3]] as const) {
    const lines = wrap(title, 'display', size, maxWidth, maxLines);
    if (lines) return { lines, size };
  }
  const size = 38;
  const lines = wrap(title, 'display', size, maxWidth, 99) ?? [title];
  const kept = lines.slice(0, 3);
  if (lines.length > 3) kept[2] = `${kept[2]} ${lines[3]}`;
  return { lines: kept.map((l) => ellipsize(l, 'display', size, maxWidth)), size };
}

function esc(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function label(
  text: string,
  x: number,
  y: number,
  o: { font?: CardFont; size: number; fill?: string; anchor?: 'start' | 'middle' | 'end' }
): string {
  return `<text x="${x}" y="${y}" font-family="${FAMILY[o.font ?? 'text']}" font-size="${o.size}" fill="${o.fill ?? '#FFFFFF'}"${
    o.anchor ? ` text-anchor="${o.anchor}"` : ''
  }>${esc(text.normalize('NFC'))}</text>`;
}

/* ==================== Pictures ==================== */

const FETCH_CONCURRENCY = 6;
const FETCH_TIMEOUT_MS = 4500;
const MAX_PICTURE_BYTES = 1_500_000;
/** Pictures already read by this isolate, as data URIs */
const pictures = new Map<string, string>();

function toDataUri(bytes: Uint8Array, type: string): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 8192) binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return `data:${type};base64,${btoa(binary)}`;
}

/** The PNG copy of an item icon that ships as WebP; any other path as is. */
export function cardPicturePath(url: string): string {
  const webp = /^\/art\/set\d+-icons\/items\/([^/]+)\.webp$/.exec(url);
  return webp ? `/art/og/items/${webp[1]}.png` : url;
}

async function readPicture(url: string, readFile: SiteFileLoader): Promise<string | null> {
  if (url.startsWith('/')) {
    const bytes = await readFile(url).catch(() => null);
    if (!bytes) return null;
    if (!url.endsWith('.svg')) return toDataUri(bytes, 'image/png');
    // Trait glyphs are dark on the lit hexes, as on the site; the files draw them white or gold
    const dark = new TextDecoder()
      .decode(bytes)
      .replace(/fill="(?!none)[^"]*"/g, `fill="${INK}"`)
      .replace(/fill:\s*#[0-9a-f]{3,8}/gi, `fill:${INK}`);
    return toDataUri(new TextEncoder().encode(dark), 'image/svg+xml');
  }
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await fetch(url, {
        headers: { 'User-Agent': 'MetaTFT-OGRenderer/3.0' },
        signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      });
      if (res.ok) {
        const bytes = new Uint8Array(await res.arrayBuffer());
        if (bytes.byteLength > 0 && bytes.byteLength <= MAX_PICTURE_BYTES) {
          return toDataUri(bytes, res.headers.get('content-type')?.split(';')[0] || 'image/png');
        }
      }
    } catch {
      // Tried once more below, then drawn without the picture
    }
  }
  return null;
}

async function loadPictures(urls: Iterable<string>, readFile: SiteFileLoader): Promise<Map<string, string>> {
  const queue = [...new Set(urls)].filter((u) => !pictures.has(u));
  await Promise.all(
    Array.from({ length: Math.min(FETCH_CONCURRENCY, queue.length) }, async () => {
      for (let url = queue.shift(); url !== undefined; url = queue.shift()) {
        const uri = await readPicture(url, readFile);
        if (!uri) continue;
        // Oldest first: a new patch brings new art
        if (pictures.size > 400) pictures.delete(pictures.keys().next().value as string);
        pictures.set(url, uri);
      }
    })
  );
  return pictures;
}

let fonts: Promise<Uint8Array[]> | null = null;

/** The card's two fonts. Throws when one cannot be read: a card without its text must never be published. */
export function loadCardFonts(readFile: SiteFileLoader): Promise<Uint8Array[]> {
  fonts ??= Promise.all(
    FONT_FILES.map(async (path) => {
      const bytes = await readFile(path);
      if (!bytes) throw new Error(`Share card font missing: ${path}`);
      return bytes;
    })
  ).catch((err: unknown) => {
    fonts = null;
    throw err;
  });
  return fonts;
}

/* ==================== Drawing ==================== */

const ITEM = 27;

function hexPoints(cx: number, cy: number, width: number): string {
  const w = width / 2;
  const h = (width * HEX_RATIO) / 2;
  return [[0, -h], [w, -h / 2], [w, h / 2], [0, h], [-w, h / 2], [-w, -h / 2]]
    .map(([dx, dy]) => `${(cx + dx).toFixed(1)},${(cy + dy).toFixed(1)}`)
    .join(' ');
}

/** Lit traits, the comp's own first and the one-champion ones last: they say the least about the comp. */
export function cardTraits(units: BoardUnit[], title: string): ReturnType<typeof calculateSynergies> {
  const lit = orderTraits(calculateSynergies(units), title).filter((s) => s.style > 0);
  return [...lit.filter((s) => s.count > 1), ...lit.filter((s) => s.count <= 1)];
}

export async function drawShareCard(card: ShareCard, readFile: SiteFileLoader): Promise<string> {
  const vi = card.lang === 'vi';
  const nameOf = (x: { name: string; nameEn?: string }) => (vi ? x.name : x.nameEn || x.name);
  const artUrl = (champId: string, kind: 'portrait' | 'hero') =>
    getChampionArtRecordForSet(tftData.setNumber, champId, kind, undefined, card.patch)?.sourceUrl;
  const iconOf = (itemId: string) => {
    const icon = itemById.get(resolveCanonicalItemId(itemId))?.icon;
    return icon ? cardPicturePath(icon) : undefined;
  };

  const carry = cardCarry(card.units, card.carryId);
  const heroUrl = carry && artUrl(carry.champId, 'hero');
  const traits = cardTraits(card.units, card.title);
  const pics = await loadPictures(
    [
      LOGO,
      STARS_3,
      heroUrl,
      ...card.units.flatMap((u) => [artUrl(u.champId, 'portrait'), ...u.items.slice(0, 3).map(iconOf)]),
      ...traits.flatMap((s) => [traitTierTexture(s.style), s.trait.icon]),
    ].filter((u): u is string => Boolean(u)),
    readFile
  );
  const image = (url: string | undefined, x: number, y: number, w: number, h: number, extra = '') => {
    const uri = url ? pics.get(url) : undefined;
    return uri ? `<image href="${uri}" x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${w}" height="${h}" ${extra}/>` : '';
  };

  /* Left side, from the bottom up: numbers, name, tier and playstyle */
  const pad = 28;
  const textW = LEFT - pad - 8;
  const { lines, size } = fitCardTitle(card.title, textW);
  const lineH = Math.round(size * 1.16);
  const nameBottom = card.stats ? 508 : 588;
  const nameTop = nameBottom - (lines.length - 1) * lineH;
  const chipsY = nameTop - Math.round(size * 0.98) - 58;
  const tierFill = card.tier ? TIER_FILL[card.tier] : '';
  let chipX = pad;
  let chips = '';
  const chip = (text: string, font: CardFont, fontSize: number, bg: string, ink: string, minW: number) => {
    const w = Math.max(minW, Math.round(measureCardText(text, font, fontSize) + 28));
    chips += `<rect x="${chipX}" y="${chipsY}" width="${w}" height="44" rx="8" fill="${bg}"/>`;
    chips += label(text, chipX + w / 2, chipsY + 22 + fontSize * 0.36, { font, size: fontSize, fill: ink, anchor: 'middle' });
    chipX += w + 8;
  };
  if (card.tier) chip(card.tier, 'display', 30, tierFill, '#15171C', 44);
  if (card.playstyle) chip(card.playstyle, 'text', 21, '#2A303D', '#FFFFFF', 44);

  const stats = card.stats
    ? [
        [vi ? 'Hạng TB' : 'Avg place', card.stats.avgPlace.toFixed(2)],
        ['Top 4', `${card.stats.top4Rate.toFixed(1)}%`],
        ['Top 1', `${card.stats.winRate.toFixed(1)}%`],
      ]
        .map(
          ([name, value], i) =>
            label(value, pad + [0, 112, 232][i], 574, { font: 'display', size: 38 }) +
            label(name, pad + [0, 112, 232][i], 602, { size: 18, fill: MUTED })
        )
        .join('')
    : '';

  /* Board: empty cells first, then the units over them */
  const taken = new Set(card.units.map((u) => `${u.row}-${u.col}`));
  let cells = '';
  for (let row = 0; row < BOARD_ROWS; row++) {
    for (let col = 0; col < BOARD_COLS; col++) {
      if (taken.has(`${row}-${col}`)) continue;
      const { cx, cy } = cellCentre(row, col);
      cells += `<polygon points="${hexPoints(cx, cy, HEX_W)}" fill="${EMPTY_HEX}"/>`;
    }
  }
  // An item several units hold is embedded once
  const itemRefs = new Map<string, string>();
  let defs = '';
  const itemRef = (url: string) => {
    const known = itemRefs.get(url);
    if (known) return known;
    const id = `item${itemRefs.size}`;
    itemRefs.set(url, id);
    defs += image(url, 0, 0, ITEM, ITEM, `id="${id}"`);
    return id;
  };
  let units = '';
  card.units.forEach((u, i) => {
    const champ = champById.get(u.champId);
    if (!champ) return;
    const { cx, cy } = cellCentre(u.row, u.col);
    const inner = HEX_W - 2 * HEX_FRAME;
    const innerH = inner * HEX_RATIO;
    defs += `<clipPath id="hex${i}"><polygon points="${hexPoints(cx, cy, inner)}"/></clipPath>`;
    units += `<polygon points="${hexPoints(cx, cy, HEX_W)}" fill="${champ.cost === 7 ? 'url(#cost7)' : getCostColor(champ.cost).border}"/><polygon points="${hexPoints(cx, cy, inner)}" fill="${EMPTY_HEX}"/>`;
    units +=
      image(artUrl(u.champId, 'portrait'), cx - innerH / 2, cy - innerH / 2, innerH, innerH, `clip-path="url(#hex${i})"`) ||
      label(ellipsize(nameOf(champ), 'text', 17, inner - 8), cx, cy + 6, { size: 17, anchor: 'middle' });
    const icons = u.items.slice(0, 3).map(iconOf).filter((x): x is string => Boolean(x && pics.get(x)));
    const rowW = icons.length * ITEM + (icons.length - 1) * 2;
    icons.forEach((url, k) => {
      const x = cx - rowW / 2 + k * (ITEM + 2);
      const y = cy + HEX_H * 0.12;
      units += `<rect x="${(x - 1).toFixed(1)}" y="${(y - 1).toFixed(1)}" width="${ITEM + 2}" height="${ITEM + 2}" rx="3" fill="${INK}"/><use href="#${itemRef(url)}" x="${x.toFixed(1)}" y="${y.toFixed(1)}"/>`;
    });
    if (u.stars === 3) units += image(STARS_3, cx - 28, cy - HEX_H / 2 + 5, 56, 16);
  });

  /* Traits: the hex the game draws, how many units, and the name under it */
  const shown = traits.slice(0, 7);
  const cellW = Math.min(BOARD.width / shown.length, 128);
  const crestW = 48;
  const crestH = crestW * TRAIT_HEX_RATIO;
  const traitRow = shown
    .map((s, i) => {
      const count = String(s.count);
      const group = crestW + 8 + measureCardText(count, 'display', 32);
      const mid = BOARD.x + i * cellW + cellW / 2;
      const x = mid - group / 2;
      const y = 500;
      const name = nameOf(s.trait);
      const nameSize = [18, 17, 16, 15].find((px) => measureCardText(name, 'text', px) <= cellW - 8) ?? 15;
      return (
        image(traitTierTexture(s.style), x, y, crestW, crestH) +
        image(s.trait.icon, x + crestW * 0.23, y + crestH / 2 - crestW * 0.27, crestW * 0.54, crestW * 0.54) +
        label(count, x + crestW + 8, y + crestH / 2 + 12, { font: 'display', size: 32 }) +
        label(ellipsize(name, 'text', nameSize, cellW - 8), mid, y + crestH + 27, { size: nameSize, fill: '#DCE0E8', anchor: 'middle' })
      );
    })
    .join('');

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${CARD_WIDTH}" height="${CARD_HEIGHT}" viewBox="0 0 ${CARD_WIDTH} ${CARD_HEIGHT}">
<defs>
<linearGradient id="down" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${INK}" stop-opacity="0.72"/><stop offset="0.2" stop-color="${INK}" stop-opacity="0"/><stop offset="0.42" stop-color="${INK}" stop-opacity="0"/><stop offset="0.72" stop-color="${INK}" stop-opacity="0.9"/><stop offset="1" stop-color="${INK}"/></linearGradient>
<linearGradient id="right" x1="0" y1="0" x2="1" y2="0"><stop offset="0.7" stop-color="${INK}" stop-opacity="0"/><stop offset="1" stop-color="${INK}"/></linearGradient>
<linearGradient id="cost7" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#A7E9FF"/><stop offset="0.3" stop-color="#CEB4FF"/><stop offset="0.55" stop-color="#F498F4"/><stop offset="0.8" stop-color="#F5FED7"/><stop offset="1" stop-color="#C0FCC1"/></linearGradient>
<clipPath id="left"><rect width="${LEFT}" height="${CARD_HEIGHT}"/></clipPath>
${defs}
</defs>
<rect width="${CARD_WIDTH}" height="${CARD_HEIGHT}" fill="${INK}"/>
${image(heroUrl, HERO.x, HERO.y, HERO.size, HERO.size, 'clip-path="url(#left)"')}
<rect width="${LEFT}" height="${CARD_HEIGHT}" fill="url(#down)"/><rect width="${LEFT}" height="${CARD_HEIGHT}" fill="url(#right)"/>
${image(LOGO, 22, 18, 143, 52)}
${chips}
${lines.map((l, i) => label(l, pad, nameTop + i * lineH, { font: 'display', size })).join('')}
${stats}
${label(card.context, BOARD.x + 2, 44, { size: 21, fill: MUTED })}
${label('metatft.cc', BOARD.x + BOARD.width - 2, 44, { size: 23, fill: '#F2C75C', anchor: 'end' })}
<rect x="${BOARD.x}" y="${BOARD.y}" width="${BOARD.width}" height="${BOARD.height}" rx="${BOARD.radius}" fill="${PANEL}"/>
${cells}
${units}
${traitRow}
</svg>`;
}
