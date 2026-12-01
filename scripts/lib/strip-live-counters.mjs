/**
 * Remove in-game live counters from tooltip text. The game fills them while you play
 * ("Gold generated this game: ?", "(?/7)", "(Total: ?)"); on the website they only show a bare "?".
 * Real missing numbers inside a sentence ("deals ? bonus magic damage") are left alone on purpose.
 */
const COUNTER_LINE = /^[^\n.!]{0,48}:\s*\?(?:\/\d+)?(?:\s+[^\n.!]{0,24})?$/; // "Current Score: ?", "Current: ? Bonus (Health)"
const COUNTER_PAREN = /\s*\((?:[^()\n]*:\s*)?\?(?:\/\d+)?\)/g; // "(?/7)", "(Total: ?)", "(Tổng mức tăng: ?)"
const MAX_COUNTER = /\((max|tối đa):\s*\?\/(\d+)\)/gi; // "(max: ?/3)" -> "(max 3)"

export function stripLiveCounters(text) {
  if (!text || !text.includes('?')) return text;
  return text
    .replace(MAX_COUNTER, '($1 $2)')
    .replace(COUNTER_PAREN, '')
    .split('\n')
    .filter((line) => !COUNTER_LINE.test(line.trim()))
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}
