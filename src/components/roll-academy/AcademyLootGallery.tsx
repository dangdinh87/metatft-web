import { useEffect, useState, type CSSProperties } from 'react';
import { tx } from '../../lib/i18n/tx';
import { academyLootRestAt, getAcademyLootPose, type ArenaLootDrop } from '../../lib/roll-academy/arena-loot';
import { AcademyGroundLoot, AcademyLootArt } from './AcademyLootArt';
import { LOOT_APPEARANCES, type AcademyLootAppearance } from './academy-loot-appearance';
import { prefersReducedMotion } from './academy-motion';
import './academy-loot-gallery.css';

const CATALOG = Object.keys(LOOT_APPEARANCES) as (keyof typeof LOOT_APPEARANCES)[];
const previewDrop: ArenaLootDrop = {
  id: 'gallery', kind: 'orb', origin: { x: 0, y: 0 }, position: { x: 35, y: 16 }, spawnAtMs: 0, restAtMs: academyLootRestAt(0),
};
const previewDuration = 1440;

function LootSample({ appearance }: { appearance: keyof typeof LOOT_APPEARANCES }) {
  const [replay, setReplay] = useState(0);
  const [frame, setFrame] = useState(previewDuration);
  const definition = LOOT_APPEARANCES[appearance];
  const isChoice = definition.shape !== 'orb';
  const motion = !prefersReducedMotion();

  useEffect(() => {
    if (!replay || !motion) return;
    const start = performance.now();
    let id: number;
    const advance = (now: number) => {
      const elapsed = Math.min(previewDuration, now - start);
      setFrame(elapsed);
      if (elapsed < previewDuration) id = requestAnimationFrame(advance);
    };
    id = requestAnimationFrame(advance);
    return () => cancelAnimationFrame(id);
  }, [replay, motion]);

  const pose = getAcademyLootPose(previewDrop, frame);
  const phase = frame >= 1100 && frame < 1340 ? 'collecting' : frame >= 1340 && frame < previewDuration ? 'collected' : pose.phase;
  const style = {
    '--loot-accent': definition.glow,
    '--loot-height': `${pose.height * .82}px`,
    '--preview-x': `${pose.position.x - previewDrop.position.x}px`,
    '--preview-y': `${pose.position.y - previewDrop.position.y}px`,
  } as CSSProperties;

  return <article className="rag-card" data-gallery-loot={appearance}>
    <h2>{tx(definition.en, definition.vi)}</h2>
    <div className="rag-forms">
      <div className="rag-ground">
        <div className="ra3-arena-play" data-motion={motion}>
          <div className="ra3-drop rag-sample" data-loot-appearance={appearance} data-loot-preview-phase={motion ? phase : 'resting'}
            data-phase={motion ? phase : 'resting'} data-loot-interaction={isChoice ? 'choice' : 'reward'} style={style}>
            <span className="ra3-drop-shadow" aria-hidden="true" />
            <span className="ra3-drop-button" aria-hidden="true"><AcademyGroundLoot appearance={appearance} /></span>
          </div>
        </div>
        <span>{tx('On the ground', 'Trên sân')}</span>
      </div>
      <div className="rag-item">
        <AcademyLootArt appearance={appearance as AcademyLootAppearance} form="inventory" />
        <span>{isChoice ? tx('Item mark', 'Biểu trưng vật phẩm') : tx('Reference mark', 'Biểu trưng tham chiếu')}</span>
      </div>
    </div>
    <footer><span>{isChoice ? tx('Activation preview', 'Xem hiệu ứng mở') : tx('Pickup preview', 'Xem hiệu ứng nhặt')}</span>
      <button type="button" data-loot-replay onClick={() => setReplay(version => version + 1)} disabled={!motion}>{tx('Replay', 'Phát lại')}</button>
    </footer>
  </article>;
}

export default function AcademyLootGallery() {
  return <section className="ra-page rag-page" data-loot-gallery>
    <header>
      <h1 className="font-tft-display">{tx('Loot Gallery', 'Thư viện chiến lợi phẩm')}</h1>
      <p>{tx('Development preview for Academy ground art and item marks.', 'Bản xem thử dành cho phát triển, gồm hình trên sân và biểu trưng vật phẩm của Academy.')}</p>
    </header>
    <div className="rag-grid">{CATALOG.map(appearance => <LootSample key={appearance} appearance={appearance} />)}</div>
  </section>;
}
