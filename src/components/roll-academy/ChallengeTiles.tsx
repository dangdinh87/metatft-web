import { useRef, useState, type CSSProperties, type KeyboardEvent } from 'react';
import { tx } from '../../lib/i18n/tx';
import type { AcademyDifficulty } from '../../lib/roll-academy/types';
import { ChevronIcon } from '../common/ui-icons';
import { CHALLENGES, challengeMeta, challengeText, type ChallengeId } from './challenge-catalog';
import { DifficultyPill } from './challenge-pills';
import { useTileTilt } from './challenge-tilt';

export type TileCue = 'hover' | 'press';

/** What one art tile shows. Roll-only challenges and realistic scenarios both render through this. */
export interface ArtTileSpec {
  id: string;
  title: string;
  meta: string;
  difficulty: AcademyDifficulty;
  /** Riot champion art (512px, official), one image or a left|right split. */
  art: readonly string[];
  /** Vertical focus (%) of the art: where the face sits. */
  artFocus?: number;
  /** Data attribute that names the tile (tests and analytics select on it). */
  dataKey: 'challenge' | 'realistic-preset';
}

/**
 * One tile: a static hit area around a card that tilts, lifts and slides its layers on hover or keyboard focus
 * (see challenge-tilt.ts for the pointer part; the keyboard / reduced-motion states are plain CSS).
 */
function ArtTile({ tile, index, tabbable, onOpen, onFocusTile, onKeyDown, onCue, tileRef }: {
  tile: ArtTileSpec;
  index: number;
  tabbable: boolean;
  onOpen: (id: string, opener: HTMLElement) => void;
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

  return (
    <button
      ref={(node) => { root.current = node; tileRef(node); }}
      type="button"
      className="ra-tile"
      aria-label={tile.title}
      aria-haspopup="dialog"
      tabIndex={tabbable ? 0 : -1}
      {...{ [`data-${tile.dataKey}`]: tile.id }}
      style={{ '--i': index, '--tile-focus': `${tile.artFocus ?? 22}%` } as CSSProperties}
      onClick={(event) => onOpen(tile.id, event.currentTarget)}
      onFocus={() => onFocusTile(index)}
      onKeyDown={(event) => onKeyDown(event, index)}
    >
      <span className="ra-tile-card" ref={card}>
        <span className="ra-tile-art" aria-hidden="true" ref={art}>
          {tile.art.map((src) => <img key={src} src={src} alt="" width={512} height={512} loading="lazy" decoding="async" draggable={false} />)}
        </span>
        <i className="ra-tile-sheen" aria-hidden="true" ref={sheen} />
        <span className="ra-tile-body" ref={body}>
          <DifficultyPill difficulty={tile.difficulty} />
          <span className="ra-tile-name">{tile.title}</span>
          <span className="ra-tile-reveal" aria-hidden="true">
            <span className="ra-tile-meta">{tile.meta}</span>
            <span className="ra-tile-go">{tx('Play', 'Chơi')}<ChevronIcon direction="right" className="size-3.5" /></span>
          </span>
        </span>
      </span>
    </button>
  );
}

/**
 * A row of art tiles. Arrow keys move focus between them (one tab stop); Enter or a click opens the setup modal
 * for that tile.
 */
export function ArtTiles({ tiles, label, variant, onOpen, onCue }: {
  tiles: readonly ArtTileSpec[];
  label: string;
  /** "wide" = landscape tiles, four to a row, for the longer realistic list. */
  variant?: 'wide';
  onOpen: (id: string, opener: HTMLElement) => void;
  onCue?: (cue: TileCue) => void;
}) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const [current, setCurrent] = useState(0);

  const go = (index: number) => {
    const next = (index + tiles.length) % tiles.length;
    setCurrent(next);
    refs.current[next]?.focus();
  };

  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    switch (event.key) {
      case 'ArrowRight':
      case 'ArrowDown': go(index + 1); break;
      case 'ArrowLeft':
      case 'ArrowUp': go(index - 1); break;
      case 'Home': go(0); break;
      case 'End': go(tiles.length - 1); break;
      default: return;
    }
    event.preventDefault();
  };

  return (
    <div className="ra-tiles" data-variant={variant} role="group" aria-label={label}>
      {tiles.map((tile, index) => (
        <ArtTile
          key={tile.id}
          tile={tile}
          index={index}
          tabbable={index === current}
          onOpen={onOpen}
          onFocusTile={setCurrent}
          onKeyDown={onKeyDown}
          onCue={onCue}
          tileRef={(node) => { refs.current[index] = node; }}
        />
      ))}
    </div>
  );
}

const CHALLENGE_TILES: readonly ArtTileSpec[] = CHALLENGES.map((challenge) => ({
  id: challenge.id,
  get title() { return challengeText(challenge.id).title; },
  get meta() { return challengeMeta(challenge); },
  difficulty: challenge.difficulty,
  art: challenge.art,
  dataKey: 'challenge',
}));

/** The five roll-only challenge tiles. */
export function ChallengeTiles({ onOpen, onCue }: {
  onOpen: (id: ChallengeId, opener: HTMLElement) => void;
  onCue?: (cue: TileCue) => void;
}) {
  return <ArtTiles tiles={CHALLENGE_TILES} label={tx('Challenges', 'Thử thách')}
    onOpen={(id, opener) => onOpen(id as ChallengeId, opener)} onCue={onCue} />;
}
