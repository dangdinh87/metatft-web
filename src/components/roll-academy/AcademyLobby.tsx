import { motion } from 'framer-motion';
import { useMemo } from 'react';
import { tx } from '../../lib/i18n/tx';
import { assignTacticians } from '../../lib/roll-academy/tacticians';
import type { Session } from '../../lib/roll-academy/types';
import { AcademyArtwork } from './AcademyArtwork';
import { useAcademyNames } from './academy-display';

const rivalNames = ['Sable', 'Cinder', 'Mistral', 'Sol', 'Vega', 'Indigo', 'Flint'];
export const rivalName = (index: number) => rivalNames[index];
const archetypeNames = { reroll1: 'Reroll 1', reroll2: 'Reroll 2', reroll3: 'Reroll 3', fast8: 'Fast 8', fast9: 'Fast 9', flex: 'Flex' };
const LOW_HP = 30;
const MAX_HP = 100;

/** Lobby list like the game's: Little Legend avatars, ordered by HP, thin HP bars, contested targets beside the bot. */
export function AcademyLobby({ session, legendId, scout, canScout, onScout }: {
  session: Session;
  /** The player's Little Legend from settings; bots never get the same one. */
  legendId?: string;
  scout: number | null;
  canScout: boolean;
  onScout: (index: number | null) => void;
}) {
  const name = useAcademyNames();
  const { seed, targetIds, level } = session.scenario;
  const legends = useMemo(
    () => assignTacticians(seed, session.opponents.length, legendId ?? session.scenario.tacticianId),
    [seed, session.opponents.length, legendId, session.scenario.tacticianId],
  );
  // HP is illustrative (the practice round has no combat); the list still sorts by it so a live value would reorder rows
  const rows = [
    { key: 'own', index: null as number | null, legend: legends.player, label: tx('You', 'Bạn'), sub: `${tx('Level', 'Cấp')} ${session.player.level}`, hp: MAX_HP, contested: [] as string[] },
    ...session.opponents.map((rival, index) => ({
      key: rival.id, index, legend: legends.bots[index], label: rivalNames[index],
      sub: rival.archetype === 'contester' ? tx('Contested', 'Tranh bài') : archetypeNames[rival.archetype ?? 'flex'],
      hp: Math.max(20, 104 - level * 4 - index * 5),
      contested: rival.targetIds.filter(id => targetIds.includes(id)),
    })),
  ].sort((a, b) => b.hp - a.hp);

  return (
    <aside className="ra2-rail ra2-lobby" aria-label={tx('Bots in the lobby', 'Bot trong lobby')}>
      {rows.map(row => {
        const mine = row.index === null;
        const owner = mine ? { 'data-academy-own': '' } : { 'data-academy-scout': row.index };
        return <motion.button
          layout="position" transition={{ duration: 0.24, ease: [0.23, 1, 0.32, 1] }}
          key={row.key} type="button" className="ra2-rival" {...owner}
          aria-pressed={mine ? scout === null : scout === row.index} disabled={!mine && !canScout}
          aria-label={tx('{name} · {hp} health · {behavior}', '{name} · {hp} máu · {behavior}', { name: row.label, hp: row.hp, behavior: row.sub })}
          title={[row.legend.name, row.sub, row.contested.length > 0
            ? tx('Contesting {units}', 'Đang tranh {units}', { units: row.contested.map(name).join(', ') }) : ''].filter(Boolean).join(' · ')}
          onClick={() => onScout(row.index)}>
          <span className="ra2-avatar"><img src={row.legend.src} alt="" draggable={false} /></span>
          <span className="ra2-rival-text">
            <span className="ra2-rival-name"><span>{row.label}</span></span>
            {/* the contested targets sit on the second line so the name is never cut by them */}
            <small className="ra2-rival-sub"><span>{row.sub}</span>
              {row.contested.map(id => <AcademyArtwork key={id} rules={session.rules} id={id} cost={session.champions[id]?.cost} type="square" className="ra2-rival-target" />)}
            </small>
          </span>
          <b>{row.hp}</b>
          <span className="ra2-hp" aria-hidden="true"><i data-low={row.hp < LOW_HP} style={{ transform: `scaleX(${row.hp / MAX_HP})` }} /></span>
        </motion.button>;
      })}
    </aside>
  );
}
