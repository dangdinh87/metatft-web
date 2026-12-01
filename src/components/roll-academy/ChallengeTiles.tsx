import { useRef, type KeyboardEvent, type MouseEvent } from 'react';
import { motion } from 'framer-motion';
import { tx } from '../../lib/i18n/tx';
import { CHALLENGES, challengeMeta, challengeText, type ChallengeId } from './challenge-catalog';
import { DifficultyPill } from './challenge-pills';

/**
 * Portrait challenge tiles as one radio group: arrows move the selection, Enter on the
 * selected tile starts the run. The brass underline is a shared layout element, so it
 * slides from the old title to the new one.
 */
export function ChallengeTiles({ selected, onSelect, onStart }: {
  selected: ChallengeId;
  onSelect: (id: ChallengeId, byPointer: boolean) => void;
  onStart: () => void;
}) {
  const tiles = useRef<(HTMLButtonElement | null)[]>([]);

  const go = (index: number) => {
    const next = (index + CHALLENGES.length) % CHALLENGES.length;
    onSelect(CHALLENGES[next].id, false);
    tiles.current[next]?.focus();
  };

  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    switch (event.key) {
      case 'ArrowRight':
      case 'ArrowDown': go(index + 1); break;
      case 'ArrowLeft':
      case 'ArrowUp': go(index - 1); break;
      case 'Home': go(0); break;
      case 'End': go(CHALLENGES.length - 1); break;
      case 'Enter':
        if (CHALLENGES[index].id !== selected) onSelect(CHALLENGES[index].id, false);
        else onStart();
        break;
      default: return;
    }
    event.preventDefault();
  };

  return (
    <div className="ra-tiles" role="radiogroup" aria-label={tx('Challenges', 'Thử thách')}>
      {CHALLENGES.map((challenge, index) => {
        const active = challenge.id === selected;
        const { title } = challengeText(challenge.id);
        return (
          <button
            key={challenge.id}
            ref={(node) => { tiles.current[index] = node; }}
            type="button"
            role="radio"
            aria-checked={active}
            tabIndex={active ? 0 : -1}
            className="ra-tile"
            data-selected={active}
            data-challenge={challenge.id}
            style={{ '--i': index } as React.CSSProperties}
            onClick={(event: MouseEvent) => onSelect(challenge.id, event.detail > 0)}
            onKeyDown={(event) => onKeyDown(event, index)}
          >
            <span className="ra-tile-art" aria-hidden="true">
              {challenge.art.map((src) => <img key={src} src={src} alt="" width={512} height={512} loading="lazy" decoding="async" draggable={false} />)}
            </span>
            <span className="ra-tile-body">
              <DifficultyPill difficulty={challenge.difficulty} />
              <span className="ra-tile-name">
                {title}
                {active && <motion.i layoutId="ra-tile-line" className="ra-tile-line" transition={{ type: 'spring', stiffness: 520, damping: 42, mass: 0.7 }} />}
              </span>
              <span className="ra-tile-meta">{challengeMeta(challenge)}</span>
            </span>
          </button>
        );
      })}
    </div>
  );
}
