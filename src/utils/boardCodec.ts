import { champById, itemById, resolveCanonicalItemId, tftData } from '../data/gameData';
import type { BoardUnit, Champion, SavedComp } from '../types/tft';

// Set number in the key keeps saves from different sets (e.g. Set 18) from colliding.
/** Saved comps are per set (read at call time: the active set can switch in place). */
const storageKey = () => `metatft_vn_saved_comps_set${tftData.setNumber}_v1`;

export function encodeBoardState(units: BoardUnit[]): string {
  try {
    const compact = units.map((u) =>
      u.luxElement
        ? [u.champId, u.row, u.col, u.stars, u.items, u.luxElement]
        : [u.champId, u.row, u.col, u.stars, u.items]
    );
    const json = JSON.stringify(compact);
    const bytes = new TextEncoder().encode(json);
    let bin = '';
    for (const b of bytes) bin += String.fromCharCode(b);
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  } catch {
    return '';
  }
}

export function decodeBoardState(encoded: string): BoardUnit[] {
  try {
    const b64 = encoded.replace(/-/g, '+').replace(/_/g, '/');
    const pad = b64.length % 4 === 0 ? b64 : b64 + '='.repeat(4 - (b64.length % 4));
    const bin = atob(pad);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const json = new TextDecoder().decode(bytes);
    const parsed = JSON.parse(json);
    if (!Array.isArray(parsed)) return [];
    // A link from another set (or a hand-edited one) can name units/items this set doesn't have:
    // they used to load as invisible "ghost" units that still took slots. Keep only known units and
    // items, one unit per hex, and a sane board size.
    const taken = new Set<string>();
    const units: BoardUnit[] = [];
    for (const row of parsed) {
      if (!Array.isArray(row) || typeof row[0] !== 'string' || !champById.has(row[0])) continue;
      const r = Math.max(0, Math.min(3, Number(row[1]) || 0));
      const c = Math.max(0, Math.min(6, Number(row[2]) || 0));
      if (taken.has(`${r},${c}`)) continue;
      taken.add(`${r},${c}`);
      units.push({
        champId: row[0],
        row: r,
        col: c,
        stars: (Number(row[3]) === 2 ? 2 : Number(row[3]) === 3 ? 3 : 1) as 1 | 2 | 3,
        items: Array.isArray(row[4])
          ? row[4]
              .map((id: unknown) => resolveCanonicalItemId(String(id)))
              .filter((id: string) => itemById.has(id))
              .slice(0, 3)
          : [],
        ...(typeof row[5] === 'string' ? { luxElement: row[5] } : {}),
      });
      if (units.length >= 28) break; // 4 x 7 hexes
    }
    return units;
  } catch {
    return [];
  }
}

/**
 * Encodes up to 10 unique board champions into Riot's official v2 Team Planner code:
 * '02' + 10 x 3-hex-digit champion codes + 'TFTSet<N>' (40 chars total).
 */
export function encodeRiotTeamCode(units: BoardUnit[]): string {
  const uniqueIds = Array.from(new Set(units.map((u) => u.champId)));
  const slots: string[] = [];

  for (const cid of uniqueIds) {
    if (slots.length >= 10) break;
    const ch = champById.get(cid);
    if (ch?.teamPlannerCode && ch.teamPlannerCode > 0) {
      slots.push(ch.teamPlannerCode.toString(16).toLowerCase().padStart(3, '0'));
    }
  }

  while (slots.length < 10) {
    slots.push('000');
  }

  return `02${slots.join('')}TFTSet${tftData.setNumber}`;
}

/**
 * Decodes a Riot v2 Team Planner code ('02...TFTSet<N>') into positioned BoardUnits.
 */
export function decodeRiotTeamCode(rawCode: string): BoardUnit[] {
  const trimmed = rawCode.trim();
  const match = trimmed.match(/^02([0-9a-fA-F]{30})TFTSet(\d+)$/);
  if (!match) return [];
  // Planner codes from another set map to different champions, so reject them.
  if (Number(match[2]) !== tftData.setNumber) return [];

  const hexBody = match[1];
  const codeToChamp = new Map<number, Champion>();
  for (const ch of tftData.champions) {
    if (ch.teamPlannerCode) codeToChamp.set(ch.teamPlannerCode, ch);
  }

  const champs: Champion[] = [];
  for (let i = 0; i < 10; i++) {
    const slotHex = hexBody.slice(i * 3, i * 3 + 3);
    const num = parseInt(slotHex, 16);
    if (!num) continue;
    const ch = codeToChamp.get(num);
    if (ch && !champs.some((x) => x.apiName === ch.apiName)) {
      champs.push(ch);
    }
  }

  // Place frontliners on row 0, midliners on row 1, ranged on row 3
  let frontCol = 1;
  let midCol = 1;
  let backCol = 6;
  const units: BoardUnit[] = [];

  for (const ch of champs) {
    const range = ch.stats.range;
    let row = 0;
    let col = 0;
    if (range >= 3) {
      row = 3;
      col = Math.max(0, backCol--);
    } else if (range === 2) {
      row = 1;
      col = Math.min(6, midCol++);
    } else {
      row = frontCol <= 5 ? 0 : 1;
      col = frontCol <= 5 ? frontCol++ : Math.min(6, midCol++);
    }

    // The column counters clamp at the board edge, so an 8th ranged unit (or 7+ midliners) landed on a
    // hex already taken: move to the first free hex, scanning the unit's preferred rows first
    const taken = (r: number, c: number) => units.some((u) => u.row === r && u.col === c);
    if (taken(row, col)) {
      const rows = range >= 3 ? [3, 2, 1, 0] : range === 2 ? [1, 2, 0, 3] : [0, 1, 2, 3];
      let placed = false;
      for (const r of rows) {
        for (let c = 0; c <= 6 && !placed; c++) {
          if (!taken(r, c)) {
            row = r;
            col = c;
            placed = true;
          }
        }
        if (placed) break;
      }
      if (!placed) continue; // 28 hexes full: drop the extra unit rather than stack it
    }

    units.push({
      champId: ch.apiName,
      row,
      col,
      stars: 2,
      items: [],
    });
  }

  return units;
}

export function loadSavedComps(): SavedComp[] {
  try {
    const raw = localStorage.getItem(storageKey());
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveCompToStorage(comp: SavedComp): SavedComp[] {
  const existing = loadSavedComps().filter((c) => c.id !== comp.id);
  const next = [comp, ...existing].slice(0, 20);
  try {
    localStorage.setItem(storageKey(), JSON.stringify(next));
  } catch {
    // ignore quota error
  }
  return next;
}

export function deleteCompFromStorage(id: string): SavedComp[] {
  const next = loadSavedComps().filter((c) => c.id !== id);
  try {
    localStorage.setItem(storageKey(), JSON.stringify(next));
  } catch {
    // ignore
  }
  return next;
}
