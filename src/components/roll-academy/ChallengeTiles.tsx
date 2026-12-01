import { useRef, useState, type CSSProperties, type KeyboardEvent } from 'react';
import { tx } from '../../lib/i18n/tx';
import { ChevronIcon } from '../common/ui-icons';
import { CHALLENGES, challengeMeta, challengeText, type ChallengeDef, type ChallengeId } from './challenge-catalog';
import { DifficultyPill } from './challenge-pills';
import { useTileTilt } from './challenge-tilt';

export type TileCue = 'hover' | 'press';

/**
 * One tile: a static hit area around a card that tilts, lifts and slides its layers on hover or keyboard focus
 * (see challenge-tilt.ts for the pointer part; the keyboard / reduced-motion states are plain CSS).
 */
function ChallengeTile({ challenge, index, tabbable, onOpen, onFocusTile, onKeyDown, onCue, tileRef }: {
  challenge: ChallengeDef;
  index: number;
  tabbable: boolean;
  onOpen: (id: ChallengeId, opener: HTMLElement) => void;
  onFocusTile: (index: number) => void;
  onKeyDown: (event: KeyboardEvent<HTMLButtonElement>, index: number) => void;
  onCue?: (cue: TileCue) => void;
  tileRef: (node: HTMLButtonElement | null) => void;
}) {
  const root = useRef<HTMLButtonElement | null>(null);
  const card = useRef<HTMLSpanElement>(null);
  const art = useRef<HTMLSpanElement>(null);
  const body = useRef<HTMLSpanElement>(null);
  const sheen = useRef<HTMLElement>(null);
  useTileTilt({ root, card, art, body, sheen }, () => onCue?.('hover'), () => onCue?.('press'));
  const { title } = challengeText(challenge.id);

  return (
    <button
      ref={(node) => { root.current = node; tileRef(node); }}
      type="button"
      className="ra-tile"
      aria-label={title}
      aria-haspopup="dialog"
      tabIndex={tabbable ? 0 : -1}
      data-challenge={challenge.id}
      style={{ '--i': index } as CSSProperties}
      onClick={(event) => onOpen(challenge.id, event.currentTarget)}
      onFocus={() => onFocusTile(index)}
      onKeyDown={(event) => onKeyDown(event, index)}
    >
      <span className="ra-tile-card" ref={card}>
        <span className="ra-tile-art" aria-hidden="true" ref={art}>
          {challenge.art.map((src) => <img key={src} src={src} alt="" width={512} height={512} loading="lazy" decoding="async" draggable={false} />)}
        </span>
        <i className="ra-tile-sheen" aria-hidden="true" ref={sheen} />
        <span className="ra-tile-body" ref={body}>
          <DifficultyPill difficulty={challenge.difficulty} />
          <span className="ra-tile-name">{title}</span>
          <span className="ra-tile-reveal" aria-hidden="true">
            <span className="ra-tile-meta">{challengeMeta(challenge)}</span>
            <span className="ra-tile-go">{tx('Play', 'Chơi')}<ChevronIcon direction="right" className="size-3.5" /></span>
          </span>
        </span>
      </span>
    </button>
  );
}

/**
 * The five challenge tiles. Arrow keys move focus between them (one tab stop); Enter or a click opens the setup
 * modal for that challenge.
 */
export function ChallengeTiles({ onOpen, onCue }: {
  onOpen: (id: ChallengeId, opener: HTMLElement) => void;
  onCue?: (cue: TileCue) => void;
}) {
  const tiles = useRef<(HTMLButtonElement | null)[]>([]);
  const [current, setCurrent] = useState(0);

  const go = (index: number) => {
    const next = (index + CHALLENGES.length) % CHALLENGES.length;
    setCurrent(next);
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
      default: return;
    }
    event.preventDefault();
  };

  return (
    <div className="ra-tiles" role="group" aria-label={tx('Challenges', 'Thử thách')}>
      {CHALLENGES.map((challenge, index) => (
        <ChallengeTile
          key={challenge.id}
          challenge={challenge}
          index={index}
          tabbable={index === current}
          onOpen={onOpen}
          onFocusTile={setCurrent}
          onKeyDown={onKeyDown}
          onCue={onCue}
          tileRef={(node) => { tiles.current[index] = node; }}
        />
      ))}
    </div>
  );
}
