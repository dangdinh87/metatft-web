import {
  calculateSynergies,
  champById,
  getChampionArtRecordForSet,
  getCostColor,
  getTraitStyleBadge,
  itemById,
  resolveCanonicalItemId,
  tftData,
} from '../../data/gameData';
import { META_COMPS, OFFBEAT_COMPS } from '../../data/metaComps';
import type { BoardUnit, MetaComp, TierRank } from '../../types/tft';
import { decodeBoardState, decodeRiotTeamCode } from '../../utils/boardCodec';
import { localizeCompEnglishFields } from '../clustering/meta-engine';
import { orderTraits } from '../trait-order';
import { SITE_ENTITY_NAME, langFromPathname } from '../seo/site-config';

/* ==================== 1. PURE VECTOR GLYPH ENGINE (ZERO EXTERNAL FONT DEPENDENCY) ==================== */

const GLYPH_PATHS: Record<string, string> = {
  A: 'M0.8 12 L4.2 1.2 L7.6 12 M1.9 8.4 H6.5',
  B: 'M1 1.2 V12 H5.2 C6.9 12 7.6 10.9 7.6 9.3 C7.6 7.8 6.7 6.5 5 6.5 H1 M5 6.5 C6.5 6.5 7.2 5.5 7.2 3.8 C7.2 2.2 6.4 1.2 4.9 1.2 H1',
  C: 'M7.4 3.2 C6.7 1.8 5.6 1.2 4.2 1.2 C2.1 1.2 0.9 3.1 0.9 6.6 C0.9 10.1 2.1 12 4.2 12 C5.6 12 6.7 11.3 7.4 9.9',
  D: 'M1 1.2 V12 H4.1 C6.4 12 7.6 10 7.6 6.6 C7.6 3.2 6.4 1.2 4.1 1.2 H1',
  E: 'M7.2 1.2 H1 V12 H7.4 M1 6.5 H6.1',
  F: 'M7.2 1.2 H1 V12 M1 6.5 H5.9',
  G: 'M7.4 3.2 C6.7 1.8 5.5 1.2 4.1 1.2 C2 1.2 0.8 3.1 0.8 6.6 C0.8 10.1 2 12 4.3 12 C6.2 12 7.5 10.8 7.5 8.6 V6.8 H4.5',
  H: 'M1 1.2 V12 M7.4 1.2 V12 M1 6.5 H7.4',
  I: 'M1.8 1.2 H5.4 M3.6 1.2 V12 M1.8 12 H5.4',
  J: 'M6.4 1.2 V9.1 C6.4 11 5.3 12 3.6 12 C2.1 12 1.1 11.1 0.9 9.6',
  K: 'M1 1.2 V12 M7.3 1.2 L1.4 7.1 M3.3 5.2 L7.5 12',
  L: 'M1 1.2 V12 H7.2',
  M: 'M0.9 12 V1.2 L4.6 8.2 L8.3 1.2 V12',
  N: 'M1 12 V1.2 L7.4 12 V1.2',
  O: 'M4.2 1.2 C2 1.2 0.8 3.1 0.8 6.6 C0.8 10.1 2 12 4.2 12 C6.4 12 7.6 10.1 7.6 6.6 C7.6 3.1 6.4 1.2 4.2 1.2 Z',
  P: 'M1 12 V1.2 H5 C6.7 1.2 7.5 2.3 7.5 4.1 C7.5 5.9 6.7 7 5 7 H1',
  Q: 'M4.2 1.2 C2 1.2 0.8 3.1 0.8 6.6 C0.8 10.1 2 12 4.2 12 C6.4 12 7.6 10.1 7.6 6.6 C7.6 3.1 6.4 1.2 4.2 1.2 Z M5.2 9.5 L8 12.4',
  R: 'M1 12 V1.2 H5 C6.7 1.2 7.5 2.3 7.5 4 C7.5 5.7 6.6 6.8 4.9 6.8 H1 M4.6 6.8 L7.6 12',
  S: 'M7.1 2.9 C6.4 1.7 5.4 1.2 4.1 1.2 C2.2 1.2 1.1 2.2 1.1 3.7 C1.1 5.3 2.3 6 4.4 6.6 C6.5 7.2 7.5 8 7.5 9.6 C7.5 11.1 6.3 12 4.2 12 C2.5 12 1.4 11.3 0.8 10',
  T: 'M0.6 1.2 H7.8 M4.2 1.2 V12',
  U: 'M1 1.2 V8.5 C1 10.8 2.2 12 4.2 12 C6.2 12 7.4 10.8 7.4 8.5 V1.2',
  V: 'M0.7 1.2 L4.2 12 L7.7 1.2',
  W: 'M0.5 1.2 L2.4 12 L4.7 4.2 L7 12 L8.9 1.2',
  X: 'M0.9 1.2 L7.5 12 M7.5 1.2 L0.9 12',
  Y: 'M0.8 1.2 L4.2 6.8 L7.6 1.2 M4.2 6.8 V12',
  Z: 'M0.9 1.2 H7.5 L0.9 12 H7.5',
  '0': 'M4.2 1.2 C2.1 1.2 1 3 1 6.6 C1 10.2 2.1 12 4.2 12 C6.3 12 7.4 10.2 7.4 6.6 C7.4 3 6.3 1.2 4.2 1.2 Z M2.1 10.3 L6.3 2.9',
  '1': 'M2.1 3.2 L4.4 1.2 V12 M1.8 12 H6.8',
  '2': 'M1.2 3.6 C1.6 2 2.7 1.2 4.3 1.2 C6.1 1.2 7.3 2.2 7.3 3.9 C7.3 5.6 6.1 6.9 1 12 H7.5',
  '3': 'M1.3 2.8 C2 1.7 3 1.2 4.3 1.2 C6 1.2 7.1 2.2 7.1 3.8 C7.1 5.3 6.1 6.3 4.3 6.3 H3.2 M4.3 6.3 C6.3 6.3 7.4 7.4 7.4 9.2 C7.4 11 6.2 12 4.2 12 C2.6 12 1.5 11.4 0.9 10.2',
  '4': 'M5.7 12 V1.2 L0.8 8.6 H7.7',
  '5': 'M7 1.2 H1.5 L1.2 6.2 C2 5.5 3.1 5.2 4.3 5.2 C6.2 5.2 7.4 6.5 7.4 8.6 C7.4 10.7 6.1 12 4.1 12 C2.5 12 1.4 11.3 0.9 10.1',
  '6': 'M6.8 2.6 C6.2 1.6 5.3 1.2 4.3 1.2 C2.1 1.2 1 3.2 1 7 C1 10.2 2.2 12 4.3 12 C6.2 12 7.4 10.6 7.4 8.6 C7.4 6.7 6.2 5.5 4.4 5.5 C2.8 5.5 1.6 6.4 1.1 7.8',
  '7': 'M0.9 1.2 H7.5 L2.7 12',
  '8': 'M4.2 6.2 C2.4 6.2 1.3 5.2 1.3 3.6 C1.3 2.1 2.5 1.2 4.2 1.2 C5.9 1.2 7.1 2.1 7.1 3.6 C7.1 5.2 6 6.2 4.2 6.2 Z M4.2 6.2 C2.1 6.2 0.9 7.4 0.9 9.2 C0.9 10.9 2.2 12 4.2 12 C6.2 12 7.5 10.9 7.5 9.2 C7.5 7.4 6.3 6.2 4.2 6.2 Z',
  '9': 'M1.6 10.6 C2.2 11.5 3.1 12 4.2 12 C6.3 12 7.4 10 7.4 6.2 C7.4 2.9 6.2 1.2 4.1 1.2 C2.2 1.2 1 2.5 1 4.5 C1 6.4 2.2 7.6 4.1 7.6 C5.6 7.6 6.8 6.8 7.3 5.4',
  '.': 'M2 10.8 H3.2 V12 H2 Z',
  ',': 'M2.8 10.6 L1.8 13.4',
  ':': 'M2 4.2 H3.2 V5.4 H2 Z M2 10.2 H3.2 V11.4 H2 Z',
  '-': 'M1.2 6.6 H6.8',
  '+': 'M4 3.4 V9.8 M0.8 6.6 H7.2',
  '/': 'M1 12.2 L6.6 1',
  '%': 'M1.2 11.8 L7.4 1.4 M2.2 1.6 C1.3 1.6 0.8 2.3 0.8 3.3 C0.8 4.3 1.3 5 2.2 5 C3.1 5 3.6 4.3 3.6 3.3 C3.6 2.3 3.1 1.6 2.2 1.6 Z M6.4 8.2 C5.5 8.2 5 8.9 5 9.9 C5 10.9 5.5 11.6 6.4 11.6 C7.3 11.6 7.8 10.9 7.8 9.9 C7.8 8.9 7.3 8.2 6.4 8.2 Z',
  '#': 'M2.6 1.2 L1.8 12 M6.4 1.2 L5.6 12 M0.7 4.6 H7.6 M0.5 8.6 H7.4',
  '(': 'M4.6 0.8 C2.2 3.2 1.4 5.2 1.4 6.8 C1.4 8.4 2.2 10.4 4.6 12.8',
  ')': 'M1.2 0.8 C3.6 3.2 4.4 5.2 4.4 6.8 C4.4 8.4 3.6 10.4 1.2 12.8',
  '&': 'M7.6 12 L1.8 4.6 C1.2 3.8 1.2 2.7 1.9 1.9 C2.6 1.2 3.9 1.2 4.6 1.9 C5.3 2.6 5.2 3.8 4.2 4.7 L1.6 7 C0.8 7.8 0.7 9.2 1.3 10.4 C2 11.6 3.5 12.1 5 11.6 C6.1 11.2 6.9 10.2 7.5 8.8',
  '•': 'M2.6 5.6 C1.9 5.6 1.4 6.1 1.4 6.8 C1.4 7.5 1.9 8 2.6 8 C3.3 8 3.8 7.5 3.8 6.8 C3.8 6.1 3.3 5.6 2.6 5.6 Z',
  "'": 'M2.4 1.2 L2 4.2',
};

const GLYPH_WIDTHS: Record<string, number> = {
  I: 7.2,
  J: 8.2,
  M: 10.2,
  W: 10.4,
  '.': 5.0,
  ',': 5.0,
  ':': 5.2,
  '-': 8.0,
  '+': 8.2,
  '/': 7.8,
  '(': 6.0,
  ')': 6.0,
  '•': 5.6,
  "'": 4.6,
  ' ': 5.2,
};

type DiacriticMod = 'breve' | 'circ' | 'horn' | 'dbar';
type ToneMark = 'grave' | 'acute' | 'hook' | 'tilde' | 'dot';

interface VietDecomposition {
  base: string;
  mod?: DiacriticMod;
  tone?: ToneMark;
}

const VIET_CHAR_MAP: Record<string, VietDecomposition> = {
  À: { base: 'A', tone: 'grave' },
  Á: { base: 'A', tone: 'acute' },
  Ả: { base: 'A', tone: 'hook' },
  Ã: { base: 'A', tone: 'tilde' },
  Ạ: { base: 'A', tone: 'dot' },
  Ă: { base: 'A', mod: 'breve' },
  Ằ: { base: 'A', mod: 'breve', tone: 'grave' },
  Ắ: { base: 'A', mod: 'breve', tone: 'acute' },
  Ẳ: { base: 'A', mod: 'breve', tone: 'hook' },
  Ẵ: { base: 'A', mod: 'breve', tone: 'tilde' },
  Ặ: { base: 'A', mod: 'breve', tone: 'dot' },
  Â: { base: 'A', mod: 'circ' },
  Ầ: { base: 'A', mod: 'circ', tone: 'grave' },
  Ấ: { base: 'A', mod: 'circ', tone: 'acute' },
  Ẩ: { base: 'A', mod: 'circ', tone: 'hook' },
  Ẫ: { base: 'A', mod: 'circ', tone: 'tilde' },
  Ậ: { base: 'A', mod: 'circ', tone: 'dot' },
  Đ: { base: 'D', mod: 'dbar' },
  È: { base: 'E', tone: 'grave' },
  É: { base: 'E', tone: 'acute' },
  Ẻ: { base: 'E', tone: 'hook' },
  Ẽ: { base: 'E', tone: 'tilde' },
  Ẹ: { base: 'E', tone: 'dot' },
  Ê: { base: 'E', mod: 'circ' },
  Ề: { base: 'E', mod: 'circ', tone: 'grave' },
  Ế: { base: 'E', mod: 'circ', tone: 'acute' },
  Ể: { base: 'E', mod: 'circ', tone: 'hook' },
  Ễ: { base: 'E', mod: 'circ', tone: 'tilde' },
  Ệ: { base: 'E', mod: 'circ', tone: 'dot' },
  Ì: { base: 'I', tone: 'grave' },
  Í: { base: 'I', tone: 'acute' },
  Ỉ: { base: 'I', tone: 'hook' },
  Ĩ: { base: 'I', tone: 'tilde' },
  Ị: { base: 'I', tone: 'dot' },
  Ò: { base: 'O', tone: 'grave' },
  Ó: { base: 'O', tone: 'acute' },
  Ỏ: { base: 'O', tone: 'hook' },
  Õ: { base: 'O', tone: 'tilde' },
  Ọ: { base: 'O', tone: 'dot' },
  Ô: { base: 'O', mod: 'circ' },
  Ồ: { base: 'O', mod: 'circ', tone: 'grave' },
  Ố: { base: 'O', mod: 'circ', tone: 'acute' },
  Ổ: { base: 'O', mod: 'circ', tone: 'hook' },
  Ỗ: { base: 'O', mod: 'circ', tone: 'tilde' },
  Ộ: { base: 'O', mod: 'circ', tone: 'dot' },
  Ơ: { base: 'O', mod: 'horn' },
  Ờ: { base: 'O', mod: 'horn', tone: 'grave' },
  Ớ: { base: 'O', mod: 'horn', tone: 'acute' },
  Ở: { base: 'O', mod: 'horn', tone: 'hook' },
  Ỡ: { base: 'O', mod: 'horn', tone: 'tilde' },
  Ợ: { base: 'O', mod: 'horn', tone: 'dot' },
  Ù: { base: 'U', tone: 'grave' },
  Ú: { base: 'U', tone: 'acute' },
  Ủ: { base: 'U', tone: 'hook' },
  Ũ: { base: 'U', tone: 'tilde' },
  Ụ: { base: 'U', tone: 'dot' },
  Ư: { base: 'U', mod: 'horn' },
  Ừ: { base: 'U', mod: 'horn', tone: 'grave' },
  Ứ: { base: 'U', mod: 'horn', tone: 'acute' },
  Ử: { base: 'U', mod: 'horn', tone: 'hook' },
  Ữ: { base: 'U', mod: 'horn', tone: 'tilde' },
  Ự: { base: 'U', mod: 'horn', tone: 'dot' },
  Ỳ: { base: 'Y', tone: 'grave' },
  Ý: { base: 'Y', tone: 'acute' },
  Ỷ: { base: 'Y', tone: 'hook' },
  Ỹ: { base: 'Y', tone: 'tilde' },
  Ỵ: { base: 'Y', tone: 'dot' },
};

function decomposeChar(ch: string): VietDecomposition {
  const up = ch.toUpperCase();
  if (VIET_CHAR_MAP[up]) return VIET_CHAR_MAP[up];
  return { base: up };
}

function buildDiacriticPath(mod?: DiacriticMod, tone?: ToneMark): string {
  let d = '';
  const hasHat = mod === 'breve' || mod === 'circ';
  if (mod === 'dbar') {
    d += ' M0.1 6.5 H4.8';
  } else if (mod === 'breve') {
    d += ' M2.1 -2.2 C3.1 -0.6 5.3 -0.6 6.3 -2.2';
  } else if (mod === 'circ') {
    d += ' M2.0 -0.7 L4.2 -2.8 L6.4 -0.7';
  } else if (mod === 'horn') {
    d += ' M7.3 2.0 C8.7 1.8 9.1 0.5 8.2 -0.6';
  }

  const ty = hasHat ? -3.4 : -1.2;
  const tx = hasHat ? 5.2 : 4.2;
  if (tone === 'acute') {
    d += ` M${tx - 0.8} ${ty + 0.4} L${tx + 1.5} ${ty - 1.7}`;
  } else if (tone === 'grave') {
    const gx = hasHat ? 3.2 : 4.2;
    d += ` M${gx + 0.8} ${ty + 0.4} L${gx - 1.5} ${ty - 1.7}`;
  } else if (tone === 'hook') {
    d += ` M${tx - 0.7} ${ty - 1.8} C${tx + 1.0} ${ty - 2.0} ${tx + 1.1} ${ty - 0.5} ${tx - 0.2} ${ty + 0.2}`;
  } else if (tone === 'tilde') {
    d += ` M2.1 ${ty - 0.8} C3.1 ${ty - 1.9} 5.1 ${ty + 0.3} 6.3 ${ty - 0.8}`;
  } else if (tone === 'dot') {
    d += ' M3.7 14.1 H4.7 V15.0 H3.7 Z';
  }
  return d;
}

export function measureVectorText(
  text: string,
  fontSize: number,
  letterSpacing = 0.08
): number {
  const scale = fontSize / 13.5;
  let cursor = 0;
  const chars = Array.from(text || '');
  for (let i = 0; i < chars.length; i++) {
    const { base } = decomposeChar(chars[i]);
    const w = GLYPH_WIDTHS[base] ?? 9.0;
    cursor += w * scale;
    if (i < chars.length - 1) {
      cursor += fontSize * letterSpacing;
    }
  }
  return cursor;
}

function renderVectorText(
  rawText: string,
  x: number,
  y: number,
  options: {
    size: number;
    color: string;
    weight?: 'regular' | 'semibold' | 'bold' | 'heavy';
    align?: 'left' | 'center' | 'right';
    letterSpacing?: number;
    maxWidth?: number;
    opacity?: number;
  }
): string {
  const letterSpacing = options.letterSpacing ?? 0.08;
  let text = String(rawText || '').trim();
  if (!text) return '';

  if (options.maxWidth && options.maxWidth > 20) {
    while (text.length > 3 && measureVectorText(text, options.size, letterSpacing) > options.maxWidth) {
      text = `${text.slice(0, -2).trim()}…`;
      if (text.endsWith('…')) {
        const clean = text.slice(0, -1);
        if (measureVectorText(`${clean}..`, options.size, letterSpacing) <= options.maxWidth) {
          text = `${clean}..`;
          break;
        }
        text = clean;
      }
    }
  }

  const totalW = measureVectorText(text, options.size, letterSpacing);
  let startX = x;
  if (options.align === 'center') startX = x - totalW / 2;
  else if (options.align === 'right') startX = x - totalW;

  const scale = options.size / 13.5;
  const weightMap = {
    regular: 1.35,
    semibold: 1.75,
    bold: 2.15,
    heavy: 2.55,
  };
  const strokeW = weightMap[options.weight || 'bold'];
  const opacityAttr =
    options.opacity !== undefined && options.opacity < 1
      ? ` opacity="${options.opacity.toFixed(2)}"`
      : '';

  let cursorX = startX;
  const parts: string[] = [];

  for (const ch of Array.from(text)) {
    if (ch === ' ') {
      cursorX += (GLYPH_WIDTHS[' '] ?? 5.2) * scale + options.size * letterSpacing;
      continue;
    }
    const { base, mod, tone } = decomposeChar(ch);
    const basePath = GLYPH_PATHS[base] || GLYPH_PATHS['•'];
    const diaPath = buildDiacriticPath(mod, tone);
    const fullPath = `${basePath}${diaPath}`;
    parts.push(
      `<path d="${fullPath}" transform="translate(${cursorX.toFixed(1)},${y.toFixed(
        1
      )}) scale(${scale.toFixed(4)})" />`
    );
    const w = GLYPH_WIDTHS[base] ?? 9.0;
    cursorX += w * scale + options.size * letterSpacing;
  }

  return `<g stroke="${options.color}" stroke-width="${strokeW}" stroke-linecap="round" stroke-linejoin="round" fill="none"${opacityAttr}>${parts.join(
    ''
  )}</g>`;
}

function renderFivePointStar(cx: number, cy: number, rOuter: number, fill: string): string {
  const rInner = rOuter * 0.44;
  const pts: string[] = [];
  for (let i = 0; i < 10; i++) {
    const angle = -Math.PI / 2 + (i * Math.PI) / 5;
    const r = i % 2 === 0 ? rOuter : rInner;
    pts.push(`${(cx + Math.cos(angle) * r).toFixed(1)},${(cy + Math.sin(angle) * r).toFixed(1)}`);
  }
  return `<polygon points="${pts.join(' ')}" fill="${fill}" />`;
}

function escapeXml(str: string): string {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/* ==================== 2. REMOTE ASSET BASE64 L1 CACHE & BOUNDED POOL ==================== */

const imageDataUriCache = new Map<string, string>();
const OG_FETCH_CONCURRENCY = 4;
const OG_FETCH_TIMEOUT_MS = 4500;
const OG_RETRY_DELAY_MS = 250;

function delayMs(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchSingleAttemptDataUri(url: string): Promise<string | null> {
  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': 'MetaTFT-OGRenderer/2.1' },
      signal: AbortSignal.timeout(OG_FETCH_TIMEOUT_MS),
    });
    if (!res.ok) return null;
    const buf = new Uint8Array(await res.arrayBuffer());
    if (buf.byteLength === 0 || buf.byteLength > 1_500_000) return null;

    let binary = '';
    const chunk = 8192;
    for (let i = 0; i < buf.length; i += chunk) {
      binary += String.fromCharCode(...buf.subarray(i, i + chunk));
    }
    const b64 = btoa(binary);
    const ct = res.headers.get('content-type')?.split(';')[0] || 'image/png';
    return `data:${ct};base64,${b64}`;
  } catch {
    return null;
  }
}

async function fetchIconDataUri(url?: string): Promise<string | null> {
  if (!url || !url.startsWith('http')) return null;
  const cached = imageDataUriCache.get(url);
  if (cached) return cached;

  let dataUri = await fetchSingleAttemptDataUri(url);
  if (!dataUri) {
    await delayMs(OG_RETRY_DELAY_MS);
    const retryUrl = `${url}${url.includes('?') ? '&' : '?'}r=1`;
    dataUri = await fetchSingleAttemptDataUri(retryUrl);
  }
  if (!dataUri) return null;

  if (imageDataUriCache.size > 500) {
    const oldest = imageDataUriCache.keys().next().value;
    if (oldest) imageDataUriCache.delete(oldest);
  }
  imageDataUriCache.set(url, dataUri);
  return dataUri;
}

async function fetchIconsBoundedPool(
  urls: Iterable<string>,
  concurrency = OG_FETCH_CONCURRENCY
): Promise<Map<string, string>> {
  const uniqueUrls = Array.from(
    new Set(Array.from(urls).filter((u): u is string => Boolean(u && u.startsWith('http'))))
  );
  const resolved = new Map<string, string>();
  const uncached: string[] = [];

  for (const url of uniqueUrls) {
    const hit = imageDataUriCache.get(url);
    if (hit) {
      resolved.set(url, hit);
    } else {
      uncached.push(url);
    }
  }

  if (uncached.length === 0) return resolved;

  let cursor = 0;
  const workerCount = Math.min(concurrency, uncached.length);
  const workers = Array.from({ length: workerCount }, async () => {
    while (cursor < uncached.length) {
      const idx = cursor++;
      const targetUrl = uncached[idx];
      const uri = await fetchIconDataUri(targetUrl);
      if (uri) {
        resolved.set(targetUrl, uri);
      }
    }
  });

  await Promise.all(workers);
  return resolved;
}

/* ==================== 3. TIER PALETTES & HEX GEOMETRY ==================== */

function getTierMetallicColors(tier: string): {
  rimStart: string;
  rimEnd: string;
  coreBg: string;
  text: string;
  accent: string;
} {
  switch (tier.toUpperCase()) {
    case 'S':
      return {
        rimStart: '#FDE68A',
        rimEnd: '#F43F5E',
        coreBg: '#230C14',
        text: '#FDA4AF',
        accent: '#F59E0B',
      };
    case 'A':
      return {
        rimStart: '#FEF08A',
        rimEnd: '#B45309',
        coreBg: '#1F170B',
        text: '#F5D388',
        accent: '#D4A853',
      };
    case 'B':
      return {
        rimStart: '#BAE6FD',
        rimEnd: '#0284C7',
        coreBg: '#0C1926',
        text: '#7DD3FC',
        accent: '#38BDF8',
      };
    case 'C':
      return {
        rimStart: '#A7F3D0',
        rimEnd: '#059669',
        coreBg: '#0B1D17',
        text: '#6EE7B7',
        accent: '#10B981',
      };
    default:
      return {
        rimStart: '#CBD5E1',
        rimEnd: '#475569',
        coreBg: '#111620',
        text: '#94A3B8',
        accent: '#64748B',
      };
  }
}

function placeMetricColor(avgPlace: number): string {
  if (avgPlace <= 4.1) return '#10B981';
  if (avgPlace <= 4.35) return '#38BDF8';
  if (avgPlace <= 4.55) return '#E2E8F0';
  return '#F43F5E';
}

export interface OgCardParams {
  compId?: string;
  build?: string;
  title?: string;
  subtitle?: string;
  tier?: string;
  region?: string;
  patch?: string;
  lang?: 'vi' | 'en';
  format?: 'png' | 'svg';
  compsPool?: MetaComp[];
}

/** Placement numbers shown on a card. Only present when ranked boards back them. */
interface OgStats {
  avgPlace: number;
  top4Rate: number;
  winRate: number;
}

interface ResolvedOgModel {
  title: string;
  subtitle: string;
  tier: TierRank;
  /** Null when the comp has no observed sample (or the card is a custom build): the card shows no numbers */
  stats: OgStats | null;
  region: string;
  patch: string;
  lang: 'vi' | 'en';
  units: BoardUnit[];
}

/**
 * A comp's numbers go on a share card only when ranked boards back them. Hand-authored comps with no
 * boards carry placeholder values that must never be presented as observed.
 */
function observedOgStats(comp: MetaComp): OgStats | null {
  if ((comp.gamesSampled ?? 0) <= 0 || comp.lowSample) return null;
  return { avgPlace: comp.avgPlace, top4Rate: comp.top4Rate, winRate: comp.winRate };
}

/** Patch number shown on cards when none is passed, taken from the active dataset label. */
const DEFAULT_OG_PATCH = tftData.patchLabel.match(/\d+\.\d+/)?.[0] ?? `${tftData.setNumber}.1`;

/**
 * Share links put free text on a branded card and in the page preview (`?title=`, audit P3-3). It is kept
 * only on the card of a board the link really carries (a valid `build`), cleaned of control characters and
 * cut to OG_TITLE_MAX characters: `/?comp=x&title=<anything, any length>` was a ready-made phishing preview.
 */
export const OG_TITLE_MAX = 60;
/** Longest `build` read: a 12-unit board with three items each encodes to ~1,200 characters */
export const OG_BUILD_MAX = 2048;
const OG_COMP_ID_RE = /^[A-Za-z0-9_-]{1,64}$/;
const OG_TIERS: readonly TierRank[] = ['S+', 'S', 'A', 'B', 'C', 'D'];

/** Units of a share link's `build` (board code or Riot Team Planner code); [] when it is not a valid board. */
function decodeShareBuild(build: string | null | undefined): BoardUnit[] {
  if (!build || build.length > OG_BUILD_MAX) return [];
  const board = decodeBoardState(build);
  return board.length > 0 ? board : decodeRiotTeamCode(build);
}

/** Control, zero-width and bidi-override characters: they hide or reorder text in a link preview */
function isHiddenChar(cp: number): boolean {
  return cp < 0x20 || (cp >= 0x7f && cp <= 0x9f) || (cp >= 0x200b && cp <= 0x200f) || (cp >= 0x2028 && cp <= 0x202e) || (cp >= 0x2066 && cp <= 0x2069);
}

function cleanOgTitle(title: string | null | undefined): string | undefined {
  const clean = Array.from(String(title ?? ''), (ch) => (isHiddenChar(ch.codePointAt(0) ?? 0) ? ' ' : ch))
    .join('')
    .replace(/\s+/g, ' ')
    .trim();
  // By code point, so a cut never splits an emoji or a surrogate pair
  return clean ? Array.from(clean).slice(0, OG_TITLE_MAX).join('').trim() : undefined;
}

/** A tier letter the card can draw, else undefined (the comp's own tier is used). */
export function acceptedOgTier(tier: string | null | undefined): TierRank | undefined {
  const up = String(tier ?? '').trim().toUpperCase();
  return (OG_TIERS as readonly string[]).includes(up) ? (up as TierRank) : undefined;
}

/**
 * The share parameters a card or a share page actually uses, normalized: a malformed comp id, a build that
 * is not a board and a title without a valid build are dropped. Edge cache keys are built from this, so
 * junk variants of a link render (and are stored) once.
 */
export function normalizeOgShareParams(raw: {
  compId?: string | null;
  build?: string | null;
  title?: string | null;
}): { compId?: string; build?: string; title?: string } {
  const compId = String(raw.compId ?? '').trim();
  const build = String(raw.build ?? '').trim();
  const validBuild = decodeShareBuild(build).length > 0;
  const title = validBuild ? cleanOgTitle(raw.title) : undefined;
  return {
    ...(OG_COMP_ID_RE.test(compId) ? { compId } : {}),
    ...(validBuild ? { build } : {}),
    ...(title ? { title } : {}),
  };
}

/** The comp a share link names: live, bundled, or a bài dị row (/bai-di?comp=baidi-…). */
function findShareComp(compId: string | undefined, pool: readonly MetaComp[]): MetaComp | undefined {
  if (!compId) return undefined;
  const byId = (c: MetaComp) => c.id === compId;
  return pool.find(byId) ?? META_COMPS.find(byId) ?? OFFBEAT_COMPS.find(byId);
}

export function resolveOgCardModel(params: OgCardParams): ResolvedOgModel {
  const lang = params.lang === 'en' ? 'en' : 'vi';
  const region = (params.region || 'VN2').toUpperCase();
  const patch = params.patch || DEFAULT_OG_PATCH;
  const pool = params.compsPool && params.compsPool.length > 0 ? params.compsPool : META_COMPS;
  const decoded = decodeShareBuild(params.build);
  // Free text only rides on a card for a real board (P3-3); every other card names the comp itself
  const customTitle = decoded.length > 0 ? cleanOgTitle(params.title) : undefined;
  const tier = acceptedOgTier(params.tier);

  if (params.compId) {
    const hit = findShareComp(params.compId, pool);
    if (hit) {
      const en = localizeCompEnglishFields(hit);
      return {
        title: customTitle || (lang === 'en' ? en.nameEn : hit.name),
        subtitle: params.subtitle || (lang === 'en' ? en.subtitleEn : hit.subtitle),
        tier: tier || hit.tier,
        stats: observedOgStats(hit),
        region,
        patch,
        lang,
        units: hit.units,
      };
    }
  }

  if (params.build) {
    if (decoded.length > 0) {
      const syns = orderTraits(calculateSynergies(decoded)).filter((s) => s.style > 0);
      const traitLine = syns
        .slice(0, 3)
        .map((s) => `${s.count} ${lang === 'en' ? s.trait.nameEn || s.trait.name : s.trait.name}`)
        .join(' • ');
      return {
        title:
          customTitle ||
          (lang === 'en'
            ? `Custom Set ${tftData.setNumber} Tactical Lineup`
            : `Đội Hình Tùy Chỉnh Mùa ${tftData.setNumber}`),
        subtitle:
          params.subtitle ||
          traitLine ||
          (lang === 'en'
            ? `MetaTFT Team Builder • Set ${tftData.setNumber}`
            : `Công Cụ Xếp Bài MetaTFT • Mùa ${tftData.setNumber}`),
        tier: tier || 'S',
        // A custom build has no ranked sample of its own
        stats: null,
        region,
        patch,
        lang,
        units: decoded,
      };
    }
  }

  const fallbackComp = pool[0] || META_COMPS[0];
  const en = localizeCompEnglishFields(fallbackComp);
  return {
    title: customTitle || (lang === 'en' ? en.nameEn : fallbackComp.name),
    subtitle:
      params.subtitle ||
      (lang === 'en'
        ? `${en.subtitleEn} • Set ${tftData.setNumber} Challenger Meta`
        : `${fallbackComp.subtitle} • Phân Tích Meta Thách Đấu Mùa ${tftData.setNumber}`),
    tier: tier || fallbackComp.tier,
    stats: observedOgStats(fallbackComp),
    region,
    patch,
    lang,
    units: fallbackComp.units,
  };
}

export async function generateOgCardSvg(
  params: OgCardParams,
  options?: { embedRemoteIcons?: boolean }
): Promise<string> {
  const model = resolveOgCardModel(params);
  const tierColors = getTierMetallicColors(model.tier);
  const synergies = orderTraits(calculateSynergies(model.units), model.title)
    .filter((s) => s.style > 0)
    .slice(0, 6);

  // Order up to 9 core units: carries & high-cost featured cleanly
  const displayUnits = [...model.units]
    .sort((a, b) => {
      const ca = champById.get(a.champId)?.cost ?? 1;
      const cb = champById.get(b.champId)?.cost ?? 1;
      return b.items.length * 4 + cb - (a.items.length * 4 + ca);
    })
    .slice(0, 9);

  // Fetch base64 portraits & item icons via deduplicated 4-worker bounded concurrency pool
  const champIcons = new Map<string, string>();
  const itemIcons = new Map<string, string>();
  if (options?.embedRemoteIcons !== false) {
    const urlsToFetch = new Set<string>();
    const champPrimaryUrl = new Map<string, string>();
    const itemPrimaryUrl = new Map<string, string>();

    for (const u of displayUnits) {
      const portrait = getChampionArtRecordForSet(tftData.setNumber, u.champId, 'portrait', undefined, model.patch);
      if (portrait) {
        const url = portrait.channel === 'live' ? `${portrait.sourceUrl}?v=${portrait.sha256}` : portrait.sourceUrl;
        champPrimaryUrl.set(u.champId, url);
        urlsToFetch.add(url);
      }
      for (const rawIt of u.items.slice(0, 3)) {
        const cid = resolveCanonicalItemId(rawIt);
        const it = itemById.get(cid);
        if (it?.icon) {
          itemPrimaryUrl.set(cid, it.icon);
          urlsToFetch.add(it.icon);
        }
      }
    }

    const uriByUrl = await fetchIconsBoundedPool(urlsToFetch, OG_FETCH_CONCURRENCY);

    for (const [champId, url] of champPrimaryUrl.entries()) {
      const hit = uriByUrl.get(url);
      if (hit) champIcons.set(champId, hit);
    }

    for (const [cid, url] of itemPrimaryUrl.entries()) {
      const hit = uriByUrl.get(url);
      if (hit) itemIcons.set(cid, hit);
    }
  }

  // Subtle tactical hex background pattern
  const hexBgPolys: string[] = [];
  for (let row = 0; row < 7; row++) {
    for (let col = 0; col < 14; col++) {
      const cx = col * 92 + (row % 2 === 1 ? 46 : 0);
      const cy = row * 80 + 24;
      const r = 42;
      const pts = [0, 1, 2, 3, 4, 5]
        .map((k) => {
          const ang = -Math.PI / 2 + (k * Math.PI) / 3;
          return `${(cx + Math.cos(ang) * r).toFixed(1)},${(cy + Math.sin(ang) * r).toFixed(1)}`;
        })
        .join(' ');
      hexBgPolys.push(`<polygon points="${pts}" fill="none" stroke="#1A2232" stroke-width="1" opacity="0.32"/>`);
    }
  }

  // Active Trait Hex Pills (y = 264)
  let traitCursorX = 56;
  const traitPillsSvg: string[] = [];
  for (const syn of synergies) {
    const badge = getTraitStyleBadge(syn.style);
    const tLabel = `${syn.count} ${
      model.lang === 'en' ? syn.trait.nameEn || syn.trait.name : syn.trait.name
    }`;
    const textW = measureVectorText(tLabel, 13, 0.07);
    const pillW = Math.ceil(textW + 44);
    if (traitCursorX + pillW > 1144) break;

    const hx = traitCursorX + 16;
    const hy = 282;
    traitPillsSvg.push(`
      <g>
        <polygon points="${traitCursorX + 8},264 ${traitCursorX + pillW - 8},264 ${
          traitCursorX + pillW
        },272 ${traitCursorX + pillW},292 ${traitCursorX + pillW - 8},300 ${
          traitCursorX + 8
        },300 ${traitCursorX},292 ${traitCursorX},272" fill="${badge.bg}" stroke="${
          badge.border
        }" stroke-width="1.4"/>
        <polygon points="${hx},${hy - 8} ${hx + 7},${hy - 4} ${hx + 7},${hy + 4} ${hx},${
          hy + 8
        } ${hx - 7},${hy + 4} ${hx - 7},${hy - 4}" fill="${badge.border}" fill-opacity="0.28" stroke="${
          badge.border
        }" stroke-width="1.2"/>
        ${renderVectorText(tLabel, traitCursorX + 30, 276, {
          size: 13,
          color: badge.text,
          weight: 'bold',
          letterSpacing: 0.07,
        })}
      </g>
    `);
    traitCursorX += pillW + 10;
  }

  // Up to 9 Champion Cards (y = 336..568)
  const count = Math.max(1, displayUnits.length);
  const gap = 12;
  const maxCardW = 109;
  const totalAvailW = 1088;
  const cardW = Math.min(maxCardW, Math.floor((totalAvailW - gap * (count - 1)) / count));
  const portraitH = cardW;
  const cardH = portraitH + 66;
  const startCardsX = 56;
  const cardTopY = 336;

  const clipDefs: string[] = [];
  const champCardsSvg: string[] = [];

  displayUnits.forEach((u, idx) => {
    const ch = champById.get(u.champId);
    const cost = ch?.cost ?? 3;
    const costStyle = getCostColor(cost);
    const cx = startCardsX + idx * (cardW + gap);
    const cy = cardTopY;
    const clipId = `og-champ-clip-${idx}`;

    clipDefs.push(
      `<clipPath id="${clipId}"><rect x="${cx + 3}" y="${cy + 3}" width="${cardW - 6}" height="${
        portraitH - 6
      }" rx="4"/></clipPath>`
    );

    const portraitUri = champIcons.get(u.champId);
    const champName =
      (model.lang === 'en' ? ch?.nameEn || ch?.name : ch?.name) ||
      u.champId.replace(/^DA_(\d+_)?/, '');

    // Stars row at top of portrait
    const starColor = u.stars === 3 ? '#FDE047' : u.stars === 2 ? '#E2E8F0' : '#94A3B8';
    const starCount = u.stars;
    const starSpacing = 13;
    const starStartX = cx + cardW / 2 - ((starCount - 1) * starSpacing) / 2;
    const starsSvg = Array.from({ length: starCount })
      .map((_, sIdx) => renderFivePointStar(starStartX + sIdx * starSpacing, cy + 13, 5.6, starColor))
      .join('');

    // Equipped Item Badges (up to 3 docked across bottom of portrait)
    const items = u.items.slice(0, 3).map((id) => resolveCanonicalItemId(id));
    const itemBox = 24;
    const itemGap = 4;
    const itemsRowW = items.length * itemBox + Math.max(0, items.length - 1) * itemGap;
    const itemsStartX = cx + cardW / 2 - itemsRowW / 2;
    const itemsY = cy + portraitH - itemBox / 2 - 2;

    const itemBadgesSvg = items
      .map((iid, iIdx) => {
        const ix = itemsStartX + iIdx * (itemBox + itemGap);
        const itDef = itemById.get(iid);
        const iUri = itemIcons.get(iid);
        const iClipId = `og-item-clip-${idx}-${iIdx}`;
        clipDefs.push(
          `<clipPath id="${iClipId}"><rect x="${ix + 1.5}" y="${itemsY + 1.5}" width="${
            itemBox - 3
          }" height="${itemBox - 3}" rx="3"/></clipPath>`
        );
        const shortInitial = (model.lang === 'en' ? itDef?.nameEn : itDef?.name)?.slice(0, 2) || 'IT';
        const borderCol =
          itDef?.category === 'radiant'
            ? '#FDE047'
            : itDef?.category === 'emblem'
              ? '#D4A853'
              : itDef?.category === 'artifact'
                ? '#EA580C'
                : '#38BDF8';
        return `
          <g>
            <rect x="${ix}" y="${itemsY}" width="${itemBox}" height="${itemBox}" rx="4" fill="#0B0E15" stroke="${borderCol}" stroke-width="1.4"/>
            ${
              iUri
                ? `<image x="${ix + 1.5}" y="${itemsY + 1.5}" width="${itemBox - 3}" height="${
                    itemBox - 3
                  }" href="${iUri}" preserveAspectRatio="xMidYMid slice" clip-path="url(#${iClipId})"/>`
                : renderVectorText(shortInitial, ix + itemBox / 2, itemsY + 6, {
                    size: 10,
                    color: '#F8FAFC',
                    align: 'center',
                    weight: 'bold',
                  })
            }
          </g>
        `;
      })
      .join('');

    champCardsSvg.push(`
      <g>
        <!-- Card Obsidian Frame + Cost Border -->
        <rect x="${cx}" y="${cy}" width="${cardW}" height="${cardH}" rx="6" fill="#181B22" stroke="#262A34" stroke-width="1.2"/>
        <rect x="${cx + 1.5}" y="${cy + 1.5}" width="${cardW - 3}" height="${portraitH - 3}" rx="5" fill="${
          costStyle.bg
        }" stroke="${costStyle.border}" stroke-width="2.2"/>

        ${
          portraitUri
            ? `<image x="${cx + 3}" y="${cy + 3}" width="${cardW - 6}" height="${
                portraitH - 6
              }" href="${portraitUri}" preserveAspectRatio="xMidYMid slice" clip-path="url(#${clipId})"/>`
            : `
              <polygon points="${cx + cardW / 2},${cy + 24} ${cx + cardW - 22},${
                cy + portraitH / 2
              } ${cx + cardW / 2},${cy + portraitH - 24} ${cx + 22},${cy + portraitH / 2}" fill="#0B0F17" stroke="${
                costStyle.border
              }" stroke-width="1.6"/>
              ${renderVectorText(champName.slice(0, 3), cx + cardW / 2, cy + portraitH / 2 - 8, {
                size: 18,
                color: costStyle.text,
                align: 'center',
                weight: 'heavy',
              })}
            `
        }

        <!-- Top Star Ribbon -->
        <rect x="${cx + cardW / 2 - (starCount * 7 + 8)}" y="${cy + 4}" width="${
          starCount * 14 + 16
        }" height="18" rx="4" fill="#111318" fill-opacity="0.82"/>
        ${starsSvg}

        <!-- Cost Corner Pip -->
        <rect x="${cx + cardW - 24}" y="${cy + 5}" width="19" height="16" rx="3" fill="#111318" fill-opacity="0.86" stroke="${
          costStyle.border
        }" stroke-width="1"/>
        ${renderVectorText(`${cost}G`, cx + cardW - 14.5, cy + 8, {
          size: 9.5,
          color: costStyle.text,
          align: 'center',
          weight: 'bold',
        })}

        <!-- Item Badges -->
        ${itemBadgesSvg}

        <!-- Champion Name Caption -->
        ${renderVectorText(champName, cx + cardW / 2, cy + portraitH + 22, {
          size: 12.5,
          color: '#E2E8F0',
          align: 'center',
          weight: 'bold',
          maxWidth: cardW - 10,
          letterSpacing: 0.05,
        })}
        <line x1="${cx + 14}" y1="${cy + cardH - 10}" x2="${cx + cardW - 14}" y2="${
          cy + cardH - 10
        }" stroke="${costStyle.border}" stroke-width="2" stroke-opacity="0.75"/>
      </g>
    `);
  });

  // Metric Labels (Bilingual)
  const lblAvg = model.lang === 'en' ? 'AVG PLACE' : 'HẠNG TB';
  const lblTop4 = model.lang === 'en' ? 'TOP 4%' : 'TỈ LỆ TOP 4';
  const lblWin = model.lang === 'en' ? 'WIN%' : 'TOP 1%';
  const footerLeft =
    model.lang === 'en'
      ? `SET ${tftData.setNumber} RANKED ANALYTICS • METATFT`
      : `PHÂN TÍCH XẾP HẠNG MÙA ${tftData.setNumber} • METATFT`;
  // Sample size is never shown publicly
  const footerRight = `PATCH ${model.patch}`;

  const stats = model.stats;
  const avgStr = stats ? `#${stats.avgPlace.toFixed(2)}` : '';
  const top4Str = stats ? `${stats.top4Rate.toFixed(1)}%` : '';
  const winStr = stats ? `${stats.winRate.toFixed(1)}%` : '';

  // Metrics ledger: only with observed numbers. A card without them gives the title the width instead.
  const ledgerSvg = stats
    ? `<!-- Right 3-Column Tabular Metrics Ledger -->
  <g>
    <rect x="720" y="126" width="424" height="88" rx="6" fill="#181B22" stroke="#262A34" stroke-width="1.4"/>
    <line x1="861" y1="138" x2="861" y2="202" stroke="#262A34" stroke-width="1.2"/>
    <line x1="1002" y1="138" x2="1002" y2="202" stroke="#262A34" stroke-width="1.2"/>

    ${renderVectorText(lblAvg, 790, 142, {
      size: 11.5,
      color: '#94A3B8',
      align: 'center',
      weight: 'bold',
      letterSpacing: 0.1,
    })}
    ${renderVectorText(avgStr, 790, 168, {
      size: 27,
      color: placeMetricColor(stats?.avgPlace ?? 4.5),
      align: 'center',
      weight: 'heavy',
      letterSpacing: 0.05,
    })}

    ${renderVectorText(lblTop4, 931, 142, {
      size: 11.5,
      color: '#94A3B8',
      align: 'center',
      weight: 'bold',
      letterSpacing: 0.1,
    })}
    ${renderVectorText(top4Str, 931, 168, {
      size: 27,
      color: '#38BDF8',
      align: 'center',
      weight: 'heavy',
      letterSpacing: 0.05,
    })}

    ${renderVectorText(lblWin, 1073, 142, {
      size: 11.5,
      color: '#94A3B8',
      align: 'center',
      weight: 'bold',
      letterSpacing: 0.1,
    })}
    ${renderVectorText(winStr, 1073, 168, {
      size: 27,
      color: '#F59E0B',
      align: 'center',
      weight: 'heavy',
      letterSpacing: 0.05,
    })}
  </g>
`
    : '';
  const titleWidth = stats ? 530 : 976;


  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630" fill="none">
  <title>${escapeXml(model.title)} — MetaTFT ${escapeXml(model.region)}</title>
  <defs>
    <linearGradient id="og-bg" x1="0" y1="0" x2="1200" y2="630" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#111318"/>
      <stop offset="55%" stop-color="#0D111A"/>
      <stop offset="100%" stop-color="#080A0F"/>
    </linearGradient>
    <linearGradient id="og-gold" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#FDE68A"/>
      <stop offset="50%" stop-color="#D4A853"/>
      <stop offset="100%" stop-color="#8B6320"/>
    </linearGradient>
    <linearGradient id="og-tier-rim" x1="56" y1="118" x2="142" y2="204" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="${tierColors.rimStart}"/>
      <stop offset="100%" stop-color="${tierColors.rimEnd}"/>
    </linearGradient>
    ${clipDefs.join('\n    ')}
  </defs>

  <!-- Deep Obsidian Tactical Canvas -->
  <rect width="1200" height="630" fill="url(#og-bg)"/>
  <g>${hexBgPolys.join('')}</g>

  <!-- Outer Precision Bevel Ledger Border -->
  <rect x="20" y="20" width="1160" height="590" rx="6" fill="#0B0E15" fill-opacity="0.76" stroke="#262A34" stroke-width="1.5"/>
  <line x1="20" y1="20" x2="360" y2="20" stroke="#D4A853" stroke-width="2.5"/>
  <line x1="362" y1="20" x2="430" y2="20" stroke="#38BDF8" stroke-width="2.5"/>

  <!-- Top Header Bar: Hexagonal "M" Crown Crest + METATFT Wordmark + Region/Patch Pill -->
  <g transform="translate(56, 44) scale(0.72)">
    <polygon points="32,3.5 56.5,17.7 56.5,46.3 32,60.5 7.5,46.3 7.5,17.7" fill="#0F131C" stroke="#D4A853" stroke-width="2.2"/>
    <polygon points="32,12.2 49.1,22.1 49.1,41.9 32,51.8 14.9,41.9 14.9,22.1" fill="#111318"/>
    <polygon points="32,16.2 27.7,22.8 22.8,20 24.6,26.2 32,30.2" fill="#F5D589"/>
    <polygon points="32,16.2 36.3,22.8 41.2,20 39.4,26.2 32,30.2" fill="#BD8E38"/>
    <polygon points="32,20.8 35,24.8 32,28.8 29,24.8" fill="#38BDF8"/>
    <polygon points="19.5,25.5 32,33.2 44.5,25.5 44.5,41.2 39.2,44.6 39.2,33.8 32,38.3 24.8,33.8 24.8,44.6 19.5,41.2" fill="url(#og-gold)"/>
  </g>

  <!-- Geometric METATFT Wordmark -->
  <g transform="translate(82, 48) scale(1.22)">
    <path d="M35 21V6H38.5L43 13.1L47.5 6H51V21H47.7V11.6L43.1 18.5H42.9L38.3 11.6V21H35Z M54 21V6H65.6L64.4 9H57.3V12H63.9L62.9 14.8H57.3V18H65.6V21H54Z M67.4 6H79.6L78.5 9.1H75.1V21H71.8V9.1H67.4V6Z M80.4 21L85.9 6H89.3L94.8 21H91.3L90 17.3H85.2L83.9 21H80.4ZM86.1 14.5H89.1L87.6 10.1L86.1 14.5Z" fill="#F1F5F9" fill-rule="evenodd"/>
    <path d="M97.6 6H109.8L108.7 9.1H105.3V21H102V9.1H98.6L97.6 6Z M111.8 21V6H123.3L122.1 9.1H115.1V12.3H121.4L120.4 15.2H115.1V21H111.8Z M124.8 6H137L135.9 9.1H132.5V21H129.2V9.1H124.8V6Z" fill="url(#og-gold)"/>
    <polygon points="97.8,23 135.5,23 137,24.6 96.6,24.6" fill="#38BDF8"/>
  </g>

  <!-- Region & Patch Chamfered Pill -->
  <g>
    <polygon points="908,48 1136,48 1144,56 1144,82 1136,90 908,90 900,82 900,56" fill="#181B22" stroke="#D4A853" stroke-opacity="0.55" stroke-width="1.4"/>
    <circle cx="922" cy="69" r="4.5" fill="#10B981"/>
    ${renderVectorText(`${model.region} • PATCH ${model.patch}`, 1030, 62, {
      size: 14,
      color: '#F5D388',
      align: 'center',
      weight: 'bold',
      letterSpacing: 0.09,
    })}
  </g>

  <line x1="56" y1="106" x2="1144" y2="106" stroke="#262A34" stroke-width="1"/>

  <!-- Chamfered Metallic Tier Badge (S/A/B/C/D) -->
  <g>
    <polygon points="74,126 124,126 142,144 142,194 124,212 74,212 56,194 56,144" fill="url(#og-tier-rim)"/>
    <polygon points="77,131 121,131 137,147 137,191 121,207 77,207 61,191 61,147" fill="${tierColors.coreBg}"/>
    ${renderVectorText(model.tier, 99, 149, {
      size: 42,
      color: tierColors.text,
      align: 'center',
      weight: 'heavy',
    })}
  </g>

  <!-- Comp / Build Title & Subtitle -->
  ${renderVectorText(model.title, 164, 138, {
    size: 32,
    color: '#F8FAFC',
    weight: 'heavy',
    maxWidth: titleWidth,
    letterSpacing: 0.06,
  })}
  ${renderVectorText(model.subtitle, 164, 186, {
    size: 15.5,
    color: '#94A3B8',
    weight: 'semibold',
    maxWidth: titleWidth,
    letterSpacing: 0.06,
  })}

  ${ledgerSvg}

  <!-- Active Trait Hex Pills -->
  ${traitPillsSvg.join('\n  ')}

  <line x1="56" y1="318" x2="1144" y2="318" stroke="#262A34" stroke-width="1"/>

  <!-- Up to 9 Champion Tactical Cards -->
  ${champCardsSvg.join('\n  ')}

  <!-- Footer Strip -->
  <line x1="56" y1="568" x2="1144" y2="568" stroke="#262A34" stroke-width="1"/>
  ${renderVectorText(footerLeft, 56, 583, {
    size: 11.5,
    color: '#64748B',
    weight: 'bold',
    letterSpacing: 0.1,
  })}
  ${renderVectorText(footerRight, 1144, 583, {
    size: 11.5,
    color: '#D4A853',
    align: 'right',
    weight: 'bold',
    letterSpacing: 0.1,
  })}
</svg>`;
}

/* ==================== 4. @resvg/resvg-wasm PNG RENDERER WITH GRACEFUL SVG FALLBACK ==================== */

let wasmState: 'idle' | 'loading' | 'ready' | 'unavailable' = 'idle';
let wasmLoadPromise: Promise<boolean> | null = null;
let cachedResvgCtor: (typeof import('@resvg/resvg-wasm'))['Resvg'] | null = null;

export async function ensureResvgWasmInitialized(customWasmSource?: unknown): Promise<boolean> {
  if (wasmState === 'ready' && cachedResvgCtor) return true;
  if (wasmState === 'unavailable' && !customWasmSource) return false;
  if (wasmLoadPromise) return wasmLoadPromise;

  wasmLoadPromise = (async () => {
    try {
      const mod = await import('@resvg/resvg-wasm');
      cachedResvgCtor = mod.Resvg;

      if (customWasmSource) {
        await mod.initWasm(customWasmSource as Parameters<typeof mod.initWasm>[0]);
        wasmState = 'ready';
        return true;
      }

      // Node 22 environment: load index_bg.wasm from node_modules/@resvg/resvg-wasm
      const isNode =
        typeof globalThis !== 'undefined' &&
        Boolean((globalThis as { process?: { versions?: { node?: string } } }).process?.versions?.node);
      if (isNode) {
        const fsMod = await import('node:fs');
        const pathMod = await import('node:path');
        const wasmPath = pathMod.resolve(
          process.cwd(),
          'node_modules/@resvg/resvg-wasm/index_bg.wasm'
        );
        const wasmBytes = fsMod.readFileSync(wasmPath);
        await mod.initWasm(wasmBytes);
        wasmState = 'ready';
        return true;
      }

      wasmState = 'unavailable';
      return false;
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (/Already initialized/i.test(msg) && cachedResvgCtor) {
        wasmState = 'ready';
        return true;
      }
      wasmState = 'unavailable';
      return false;
    } finally {
      wasmLoadPromise = null;
    }
  })();

  return wasmLoadPromise;
}

const OG_REGIONS: readonly string[] = ['VN2', 'KR', 'NA1', 'EUW1', 'OC1', 'JP1'];

export function injectDynamicOgMeta(
  html: string,
  requestUrl: string,
  compsPool?: MetaComp[]
): string {
  let urlObj: URL;
  try {
    urlObj = new URL(requestUrl, 'http://127.0.0.1:5174');
  } catch {
    return html;
  }

  const rawCompId = urlObj.searchParams.get('comp') || urlObj.searchParams.get('compId') || '';
  const rawBuild = urlObj.searchParams.get('build') || '';
  if (!rawCompId && !rawBuild) {
    return html;
  }

  // Title only with a valid build, ≤ OG_TITLE_MAX characters (audit P3-3)
  const share = normalizeOgShareParams({
    compId: rawCompId,
    build: rawBuild,
    title: urlObj.searchParams.get('title'),
  });
  // A known server only: the region is printed in the description
  const rawRegion = (urlObj.searchParams.get('region') || 'VN2').trim().toUpperCase();
  const region = rawRegion === 'ALL' || rawRegion === 'GLOBAL' ? 'GLOBAL' : OG_REGIONS.includes(rawRegion) ? rawRegion : 'VN2';
  // The card speaks the page's language: VI on root URLs, English under every other prefix
  const lang = urlObj.searchParams.get('lang') === 'en' || langFromPathname(urlObj.pathname) !== 'vi' ? 'en' : 'vi';

  // A comp that is gone (or never was) keeps the page's own head. The card model falls back to the first
  // comp of the list, so /bai-di?comp=baidi-… was shared as "Ngoại Đạo Qiyana · Bậc S" (26/12/2026).
  const sharedComp = findShareComp(share.compId, compsPool ?? []);
  if (!sharedComp && !share.build) return html;

  const model = resolveOgCardModel({
    compId: share.compId,
    build: share.build,
    title: share.title,
    region,
    lang,
    compsPool,
  });

  const originPrefix =
    urlObj.origin && urlObj.origin !== 'null' && !urlObj.origin.startsWith('http://127.0.0.1')
      ? urlObj.origin
      : '';
  // One static share image for every link; the comp only changes the title/description
  const ogImageUrl = `${originPrefix}/brand/og-default.jpg`;

  // Numbers only for comps with an observed sample; the rest is shared with the title and lineup alone
  const st = model.stats;
  const fullTitle = st
    ? lang === 'en'
      ? `${model.title} · ${model.tier} Tier · Avg ${st.avgPlace.toFixed(2)} · ${SITE_ENTITY_NAME}`
      : `${model.title} · Bậc ${model.tier} · TB ${st.avgPlace.toFixed(2)} · ${SITE_ENTITY_NAME}`
    : `${model.title} · ${SITE_ENTITY_NAME}`;
  // <title> carries no live number: the average moves every rebuild, and analytics counted one page as
  // 357 different ones in a week (GA4, 19–25/12/2026). The link card keeps the numbers.
  const pageTitle = `${model.title} | ${SITE_ENTITY_NAME}`;
  const where = `${model.region} Patch ${model.patch}`;
  const fullDesc = st
    ? lang === 'en'
      ? `${model.subtitle} • Avg place ${st.avgPlace.toFixed(2)} • Top 4 ${st.top4Rate.toFixed(
          1
        )}% • Win ${st.winRate.toFixed(1)}% (${where})`
      : `${model.subtitle} • Hạng TB ${st.avgPlace.toFixed(2)} • Top 4 ${st.top4Rate.toFixed(
          1
        )}% • Top 1 ${st.winRate.toFixed(1)}% (${where})`
    : `${(lang === 'en' ? sharedComp?.offbeat?.hookEn : sharedComp?.offbeat?.hook) ?? model.subtitle} (${where})`;

  const safeTitle = escapeXml(fullTitle);
  const safeDesc = escapeXml(fullDesc);
  const safeImg = escapeXml(ogImageUrl);

  return html
    .replace(/<title>[\s\S]*?<\/title>/i, `<title>${escapeXml(pageTitle)}</title>`)
    .replace(
      /<meta\s+property="og:title"\s+content="[^"]*"\s*\/?>/i,
      `<meta property="og:title" content="${safeTitle}" />`
    )
    .replace(
      /<meta\s+property="og:description"[\s\S]*?\/>/i,
      `<meta property="og:description" content="${safeDesc}" />`
    )
    .replace(
      /<meta\s+property="og:image"\s+content="[^"]*"\s*\/?>/i,
      `<meta property="og:image" content="${safeImg}" />`
    )
    .replace(
      /<meta\s+name="twitter:title"\s+content="[^"]*"\s*\/?>/i,
      `<meta name="twitter:title" content="${safeTitle}" />`
    )
    .replace(
      /<meta\s+name="twitter:description"[\s\S]*?\/>/i,
      `<meta name="twitter:description" content="${safeDesc}" />`
    )
    .replace(
      /<meta\s+name="twitter:image"\s+content="[^"]*"\s*\/?>/i,
      `<meta name="twitter:image" content="${safeImg}" />`
    );
}

export async function renderOgCard(
  params: OgCardParams,
  options?: { wasmSource?: unknown; embedRemoteIcons?: boolean }
): Promise<{
  body: Uint8Array;
  contentType: 'image/png' | 'image/svg+xml; charset=utf-8';
  svg: string;
}> {
  const svg = await generateOgCardSvg(params, {
    embedRemoteIcons: options?.embedRemoteIcons ?? true,
  });

  if (params.format !== 'svg') {
    const ready = await ensureResvgWasmInitialized(options?.wasmSource);
    if (ready && cachedResvgCtor) {
      try {
        const resvg = new cachedResvgCtor(svg, {
          fitTo: { mode: 'width', value: 1200 },
          background: '#111318',
          shapeRendering: 2,
        });
        const rendered = resvg.render();
        const pngBytes = rendered.asPng();
        rendered.free();
        resvg.free();
        return {
          body: pngBytes,
          contentType: 'image/png',
          svg,
        };
      } catch {
        // Fall through to crisp SVG fallback
      }
    }
  }

  return {
    body: new TextEncoder().encode(svg),
    contentType: 'image/svg+xml; charset=utf-8',
    svg,
  };
}
