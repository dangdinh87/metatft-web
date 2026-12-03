/**
 * Waiting state of a Choncc reply, before the first token arrives: Choncc glances around the
 * board while a short line in ĐTCL player voice steps forward (stops on the last one) with a
 * gold sheen running across it. Reduced motion: still face, still text, lines still advance.
 */
import { useEffect, useState } from 'react';
import { tx } from '../../lib/i18n/tx';
import { MascotAvatar, type MascotLook } from '../common/mascot';

/** How long each line stays before the next one (ms). */
const LINE_MS = 2200;
/** How long Choncc holds each glance (ms). */
const GLANCE_MS = 650;
/** Looking up and around = thinking it over. */
const GLANCES: MascotLook[] = ['up', 'up-left', 'up', 'up-right'];

const reducedMotion = () =>
  typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function linesFor(readingRiot: boolean): string[] {
  return readingRiot
    ? [
        tx("Checking Riot's patch notes…", 'Choncc đang đọc patch note của Riot…'),
        tx('Finding the buffs and nerfs…', 'Đang dò buff, nerf…'),
        tx('Almost there…', 'Sắp xong rồi…'),
      ]
    : [
        tx('Choncc is scouting the meta…', 'Choncc đang soi meta…'),
        tx('Checking the top comps…', 'Đang lật lại đội hình top…'),
        tx('Putting the items together…', 'Đang ráp đồ…'),
        tx('Almost there…', 'Sắp xong rồi…'),
      ];
}

export function AssistantThinkingStatus({ readingRiot }: { readingRiot: boolean }) {
  const lines = linesFor(readingRiot);
  const [line, setLine] = useState(0);
  const [glance, setGlance] = useState(0);

  useEffect(() => {
    if (line >= lines.length - 1) return;
    const t = window.setTimeout(() => setLine((i) => i + 1), LINE_MS);
    return () => window.clearTimeout(t);
  }, [line, lines.length]);

  useEffect(() => {
    if (reducedMotion()) return;
    const t = window.setInterval(() => setGlance((i) => (i + 1) % GLANCES.length), GLANCE_MS);
    return () => window.clearInterval(t);
  }, []);

  return (
    <p className="flex h-8 items-center gap-2" role="status">
      <MascotAvatar size={28} look={GLANCES[glance]} className="-ml-0.5" />
      <span key={line} className="assistant-thinking-line text-[13px] font-medium">
        {lines[line]}
      </span>
    </p>
  );
}
