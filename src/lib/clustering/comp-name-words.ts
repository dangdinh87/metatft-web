/** The words of a comp name: its traits and champions, and the same name in another language. */
import { tftData } from '../../data/gameData';
import { parseCompName, type NameParts } from './comp-name-tidy';

/** Vietnamese name split into the set's traits and champions; null for a name with any other word in it */
export function readCompName(name: string): NameParts | null {
  return parseCompName(name, { traits: tftData.traits.map((t) => t.name), champions: tftData.champions.map((c) => c.name) });
}

/** "Biên Đạo Sona" → the page's language: a comp name is made of the set's own trait and champion names. Null = unknown word. */
export function translateCompName(name: string, locName: (x: { name: string; nameEn?: string }) => string): string | null {
  const parts = readCompName(name);
  if (!parts) return null;
  const word = (list: ReadonlyArray<{ name: string; nameEn?: string }>) => (n: string) => {
    const hit = list.find((x) => x.name === n);
    return hit ? locName(hit) : n;
  };
  return [...parts.traits.map(word(tftData.traits)), ...parts.champions.map(word(tftData.champions))].join(' ');
}
