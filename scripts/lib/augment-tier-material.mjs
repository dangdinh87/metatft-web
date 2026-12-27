// Renders a Set 19 augment icon the way the game shows it.
//
// From Set 19 on, the TFT client ships augment icons as shader MASKS, not finished art: a black square where
//   R = glyph silhouette (where the tier material is painted)
//   G = inner bevel line (drawn as a darker stroke of the same material)
//   B = soft blurred halo (backdrop glow, not used here)
// Shown raw they read as neon magenta/blue. The game paints R with the augment's tier material: silver, gold,
// or the iridescent prismatic texture (ui_augments/.../tier3.png, also from the client).
// Other augment sites render them the same way. This module bakes that into a transparent PNG at sync time,
// so the site keeps serving one plain image per augment.
//
// Dependency-free on purpose: a minimal PNG decoder/encoder on node:zlib (8-bit RGB/RGBA, non-interlaced,
// which is what the client exports).
import zlib from 'node:zlib';

/** Bump when the look changes: the sync script re-renders every tinted icon whose version differs. */
export const TIER_MATERIAL_VERSION = 1;

/** Client texture for the prismatic material, relative to the CDragon export root. */
export const PRISMATIC_TEXTURE_SOURCE = 'tft/plugins/gamefeatures/ui_augments/content/textures/tier3.png';

// Silver and gold have no texture in the client (the shader shades them from colour), so they are vertical ramps.
const RAMPS = {
  1: [[205, 216, 230], [140, 157, 181]], // silver: cool blue-grey
  2: [[255, 214, 86], [214, 146, 22]], // gold
};
const BEVEL_DARKEN = 0.5; // how much the G line darkens the material
const PRISMATIC_SATURATION = 1.25; // tier3.png is pastel; nudge it so it reads on a dark page

// ---------------------------------------------------------------------------
// Minimal PNG I/O
// ---------------------------------------------------------------------------
const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

/** Decodes an 8-bit non-interlaced PNG (grey, grey+alpha, RGB, palette, RGBA) to { width, height, data: RGBA Uint8Array }. */
export function decodePng(buffer) {
  if (!buffer.subarray(0, 8).equals(PNG_SIGNATURE)) throw new Error('not a PNG');
  let offset = 8;
  let width = 0;
  let height = 0;
  let channels = 0;
  let colorType = 0;
  let palette;
  let paletteAlpha;
  const idat = [];
  while (offset < buffer.length) {
    const length = buffer.readUInt32BE(offset);
    const type = buffer.toString('latin1', offset + 4, offset + 8);
    const body = buffer.subarray(offset + 8, offset + 8 + length);
    if (type === 'IHDR') {
      width = body.readUInt32BE(0);
      height = body.readUInt32BE(4);
      const [bitDepth, ct, , , interlace] = body.subarray(8, 13);
      channels = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }[ct];
      if (bitDepth !== 8 || interlace !== 0 || !channels) {
        throw new Error(`unsupported PNG (bit depth ${bitDepth}, colour type ${ct}, interlace ${interlace})`);
      }
      colorType = ct;
    } else if (type === 'PLTE') palette = body;
    else if (type === 'tRNS') paletteAlpha = body;
    else if (type === 'IDAT') idat.push(body);
    else if (type === 'IEND') break;
    offset += 12 + length;
  }
  const raw = zlib.inflateSync(Buffer.concat(idat));
  const stride = width * channels;
  const pixels = Buffer.alloc(stride * height);
  let prev = Buffer.alloc(stride);
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)];
    const line = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1));
    const out = pixels.subarray(y * stride, (y + 1) * stride);
    for (let x = 0; x < stride; x++) {
      const a = x >= channels ? out[x - channels] : 0;
      const b = prev[x];
      const c = x >= channels ? prev[x - channels] : 0;
      let v = line[x];
      if (filter === 1) v += a;
      else if (filter === 2) v += b;
      else if (filter === 3) v += (a + b) >> 1;
      else if (filter === 4) {
        const p = a + b - c;
        const pa = Math.abs(p - a);
        const pb = Math.abs(p - b);
        const pc = Math.abs(p - c);
        v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      } else if (filter !== 0) throw new Error(`bad PNG filter ${filter}`);
      out[x] = v & 0xff;
    }
    prev = out;
  }
  const data = new Uint8Array(width * height * 4);
  for (let i = 0, j = 0; i < width * height; i++, j += channels) {
    let rgba;
    if (colorType === 3) {
      const k = pixels[j];
      rgba = [palette[k * 3], palette[k * 3 + 1], palette[k * 3 + 2], paletteAlpha && k < paletteAlpha.length ? paletteAlpha[k] : 255];
    } else if (colorType === 0 || colorType === 4) {
      rgba = [pixels[j], pixels[j], pixels[j], colorType === 4 ? pixels[j + 1] : 255];
    } else rgba = [pixels[j], pixels[j + 1], pixels[j + 2], colorType === 6 ? pixels[j + 3] : 255];
    data.set(rgba, i * 4);
  }
  return { width, height, data };
}

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(buf) {
  let c = 0xffffffff;
  for (const byte of buf) c = CRC_TABLE[(c ^ byte) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, body) {
  const head = Buffer.alloc(8);
  head.writeUInt32BE(body.length, 0);
  head.write(type, 4, 'latin1');
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([head.subarray(4), body])), 0);
  return Buffer.concat([head, body, crc]);
}

/** Encodes RGBA pixels as a PNG (filter 0 on every row; cwebp re-encodes it anyway). */
export function encodePng({ width, height, data }) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr.set([8, 6, 0, 0, 0], 8);
  const raw = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y++) Buffer.from(data.buffer, data.byteOffset + y * width * 4, width * 4).copy(raw, y * (width * 4 + 1) + 1);
  return Buffer.concat([PNG_SIGNATURE, chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

// ---------------------------------------------------------------------------
// Mask detection + tier material
// ---------------------------------------------------------------------------
/**
 * True for a Set 19 mask texture: opaque, black corners, blue halo wider than the red glyph, little green.
 * Finished art (older augments, hero augments drawn in full colour) fails this and is left untouched.
 */
export function isTierMaskIcon({ width, height, data }) {
  const at = (x, y) => (y * width + x) * 4;
  for (const [x, y] of [[0, 0], [width - 1, 0], [0, height - 1], [width - 1, height - 1]]) {
    const i = at(x, y);
    if (data[i + 3] !== 255 || data[i] > 24 || data[i + 1] > 24 || data[i + 2] > 40) return false;
  }
  let r = 0;
  let g = 0;
  let b = 0;
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] !== 255) return false;
    r += data[i];
    g += data[i + 1];
    b += data[i + 2];
  }
  // G is the inner bevel line: thin-lined glyphs (Mad Science) carry relatively more of it, so the bound is loose
  return r > 0 && b > r * 1.4 && g < r * 0.9;
}

/**
 * Turns a finished one-colour icon on a flat dark tile (how Data Dragon ships an augment CommunityDragon has no
 * texture for) back into a mask renderTierMaterial() can paint: glyph coverage in R, the darker half of the
 * glyph's own shading in G.
 */
export function maskFromFlatTile({ width, height, data }) {
  const luminance = (i) => 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
  const ground = luminance(0);
  let peak = ground;
  for (let i = 0; i < data.length; i += 4) peak = Math.max(peak, luminance(i));
  const from = ground + 14; // compression noise around the flat ground
  const full = ground + (peak - ground) * 0.42;
  const out = new Uint8Array(data.length);
  for (let i = 0; i < data.length; i += 4) {
    const l = luminance(i);
    const coverage = Math.max(0, Math.min(1, (l - from) / (full - from)));
    out[i] = Math.round(coverage * 255);
    out[i + 1] = coverage > 0.9 ? Math.round(Math.max(0, Math.min(1, (peak * 0.8 - l) / (peak * 0.8 - full + 1))) * 120) : 0;
    out[i + 3] = 255;
  }
  return { width, height, data: out };
}

function sample(texture, u, v) {
  const x = Math.min(texture.width - 1, Math.floor(u * texture.width));
  const y = Math.min(texture.height - 1, Math.floor(v * texture.height));
  const i = (y * texture.width + x) * 4;
  return [texture.data[i], texture.data[i + 1], texture.data[i + 2]];
}

function saturate([r, g, b], amount) {
  const grey = 0.299 * r + 0.587 * g + 0.114 * b;
  return [r, g, b].map((c) => Math.max(0, Math.min(255, grey + (c - grey) * amount)));
}

/**
 * Paints a mask icon with its tier material. `tier` is 1 (silver), 2 (gold) or 3 (prismatic);
 * `prismatic` is the decoded tier3.png (required for tier 3). Returns RGBA pixels with a transparent background.
 */
export function renderTierMaterial(mask, tier, prismatic) {
  if (tier === 3 && !prismatic) throw new Error('prismatic texture required for tier 3');
  const { width, height, data } = mask;
  const out = new Uint8Array(data.length);
  for (let y = 0; y < height; y++) {
    const v = y / (height - 1);
    const ramp = RAMPS[tier];
    const rowColor = ramp ? ramp[0].map((c, k) => c + (ramp[1][k] - c) * v) : null;
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      const coverage = data[i] / 255;
      if (coverage === 0) continue;
      const base = rowColor ?? saturate(sample(prismatic, x / width, v), PRISMATIC_SATURATION);
      const shade = 1 - BEVEL_DARKEN * (data[i + 1] / 255);
      out[i] = Math.round(base[0] * shade);
      out[i + 1] = Math.round(base[1] * shade);
      out[i + 2] = Math.round(base[2] * shade);
      out[i + 3] = Math.round(coverage * 255);
    }
  }
  return { width, height, data: out };
}

/** Tier 1..3 for an augment row: its tierLevel, else inferred from the apiName suffix; default silver. */
export function augmentTier(augment) {
  if ([1, 2, 3].includes(augment.tierLevel)) return augment.tierLevel;
  if (/Prismatic|III$/.test(augment.apiName)) return 3;
  if (/Gold|II$/.test(augment.apiName)) return 2;
  return 1;
}

// ---------------------------------------------------------------------------
// Glyph silhouette match (guards swapping an older icon for a Set 19 mask)
// ---------------------------------------------------------------------------
const GRID = 48;
/**
 * Box-downsampled coverage grid: the mask's R channel, or for a finished icon "opaque and brighter than the
 * dark plate" (older CDragon icons are opaque squares with the glyph lit on a near-black background).
 */
function coverageGrid({ width, height, data }, fromMask) {
  const grid = new Float32Array(GRID * GRID);
  const count = new Uint16Array(GRID * GRID);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      const cell = Math.floor((y * GRID) / height) * GRID + Math.floor((x * GRID) / width);
      const lit = Math.max(data[i], data[i + 1], data[i + 2]) > 64 ? 1 : 0;
      grid[cell] += fromMask ? data[i] / 255 : (data[i + 3] / 255) * lit;
      count[cell]++;
    }
  }
  return grid.map((v, k) => v / count[k]);
}
/** Bounding box of covered cells, so a glyph drawn a little smaller or offset still lines up. */
function crop(grid) {
  let [x0, y0, x1, y1] = [GRID, GRID, -1, -1];
  for (let y = 0; y < GRID; y++) for (let x = 0; x < GRID; x++) if (grid[y * GRID + x] > 0.5) [x0, y0, x1, y1] = [Math.min(x0, x), Math.min(y0, y), Math.max(x1, x), Math.max(y1, y)];
  return x1 < 0 ? null : { x0, y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}
/**
 * Intersection-over-union of two glyph silhouettes (0..1), each normalised to its own bounding box.
 * Same glyph in old and new style scores high; a different glyph scores low.
 */
export function glyphSimilarity(finishedIcon, maskIcon) {
  const a = coverageGrid(finishedIcon, false);
  const b = coverageGrid(maskIcon, true);
  const ba = crop(a);
  const bb = crop(b);
  if (!ba || !bb) return 0;
  const N = 32;
  let inter = 0;
  let union = 0;
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const pa = a[(ba.y0 + Math.floor((y * ba.h) / N)) * GRID + ba.x0 + Math.floor((x * ba.w) / N)] > 0.5;
      const pb = b[(bb.y0 + Math.floor((y * bb.h) / N)) * GRID + bb.x0 + Math.floor((x * bb.w) / N)] > 0.5;
      if (pa && pb) inter++;
      if (pa || pb) union++;
    }
  }
  return union ? inter / union : 0;
}
