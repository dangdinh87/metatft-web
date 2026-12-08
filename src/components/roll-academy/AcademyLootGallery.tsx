import { useEffect, useId, useState, type CSSProperties } from 'react';
import { tx } from '../../lib/i18n/tx';
import { academyLootRestAt, getAcademyLootPose, type ArenaLootDrop } from '../../lib/roll-academy/arena-loot';
import { AcademyGroundLoot, AcademyLootArt } from './AcademyLootArt';
import { LOOT_APPEARANCES, lootPalette, type AcademyLootAppearance } from './academy-loot-appearance';
import { prefersReducedMotion } from './academy-motion';
import './academy-loot-gallery.css';

const CATALOG = [...Object.keys(LOOT_APPEARANCES), 'training-crate'] as AcademyLootAppearance[];
const FIRSTHAND_VOD = 'https://www.youtube.com/watch?v=vB1WPy7olgY';
const ORB_REFERENCE = 'https://tftflow.com/tables/set19/stage-loot-orbs';
const PBE_REFERENCE = 'https://explore.communitydragon.org/tft/19.1.0/';
const CHEST_REFERENCE = 'https://ddragon.leagueoflegends.com/cdn/16.23.1/data/en_US/tft-item.json';
const previewDrop: ArenaLootDrop = {
  id: 'gallery', kind: 'orb', origin: { x: 0, y: 0 }, position: { x: 35, y: 16 }, spawnAtMs: 0, restAtMs: academyLootRestAt(0),
};
const previewDuration = 1440;

function LootSample({ appearance }: { appearance: AcademyLootAppearance }) {
  const [replay, setReplay] = useState(0);
  const [frame, setFrame] = useState(previewDuration);
  const [referenceUrl, setReferenceUrl] = useState<string>();
  const fieldId = useId();
  const definition = lootPalette(appearance);
  const isCrate = appearance === 'training-crate';
  const isChoice = definition.shape !== 'orb' && !isCrate;
  const reference = isCrate ? FIRSTHAND_VOD
    : definition.shape === 'orb' ? ORB_REFERENCE : definition.shape === 'anvil' ? PBE_REFERENCE : CHEST_REFERENCE;
  const referenceLabel = isCrate ? tx('Live VOD index', 'Video Live tham khảo')
    : definition.shape === 'orb' ? tx('Community thumbnails', 'Ảnh thu nhỏ cộng đồng')
      : definition.shape === 'anvil' ? tx('PBE texture index', 'Chỉ mục texture PBE') : tx('Riot inventory catalog', 'Danh mục icon Riot');
  const motion = !prefersReducedMotion();

  useEffect(() => () => { if (referenceUrl) URL.revokeObjectURL(referenceUrl); }, [referenceUrl]);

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
    <h2>{isCrate ? tx('Loot Chest · practice crate', 'Hộp loot · hòm luyện tập') : tx(definition.en, definition.vi)}</h2>
    <div className="rag-forms">
      <div className="rag-ground">
        <div className="ra3-arena-play" data-motion={motion}>
          <div className="ra3-drop rag-sample" data-loot-appearance={appearance} data-loot-preview-phase={motion ? phase : 'resting'}
            data-phase={motion ? phase : 'resting'} data-loot-interaction={isChoice ? 'choice' : 'reward'}
            data-loot-nearby={motion && frame >= 820 && frame < 1100 ? '' : undefined} style={style}>
            <span className="ra3-drop-shadow" aria-hidden="true" />
            <span className="ra3-drop-button" aria-hidden="true"><AcademyGroundLoot appearance={appearance} /></span>
          </div>
        </div>
        <span>{tx('On the ground', 'Trên sân')}</span>
      </div>
      <div className="rag-item" data-loot-reference-preview>
        {referenceUrl ? <img src={referenceUrl} alt={tx('Local comparison image', 'Ảnh đối chiếu local')} />
          : <AcademyLootArt appearance={appearance} form="inventory" />}
        <span>{referenceUrl ? tx('Local reference', 'Ảnh tham chiếu local') : tx('Academy item mark', 'Biểu trưng Academy')}</span>
      </div>
    </div>
    <footer><span>{isChoice ? tx('Activation preview', 'Xem hiệu ứng mở') : tx('Pickup preview', 'Xem hiệu ứng nhặt')}</span>
      <button type="button" data-loot-replay onClick={() => setReplay(version => version + 1)} disabled={!motion}>{tx('Replay', 'Phát lại')}</button>
    </footer>
    <div className="rag-reference">
      <a data-loot-reference-link href={reference} target="_blank" rel="noreferrer">{referenceLabel}</a>
      <label htmlFor={fieldId}>{tx('Choose reference image', 'Chọn ảnh tham chiếu')}</label>
      <input id={fieldId} className="ra2-sr" type="file" accept="image/png,image/jpeg,image/webp" onChange={event => {
        const image = event.currentTarget.files?.[0];
        if (image) setReferenceUrl(URL.createObjectURL(image));
        event.currentTarget.value = '';
      }} />
      {referenceUrl && <button type="button" onClick={() => setReferenceUrl(undefined)}>{tx('Clear', 'Bỏ ảnh')}</button>}
    </div>
  </article>;
}

export default function AcademyLootGallery() {
  return <section className="ra-page rag-page" data-loot-gallery>
    <header>
      <h1 className="font-tft-display">{tx('Loot Gallery', 'Thư viện chiến lợi phẩm')}</h1>
      <p>{tx('Preview ground art and item marks. Use a source link or choose a local image for side-by-side comparison.',
        'Xem hình trên sân và biểu trưng đồ. Mở liên kết nguồn hoặc chọn ảnh trên máy để đối chiếu cạnh nhau.')}</p>
    </header>
    <div className="rag-grid">{CATALOG.map(appearance => <LootSample key={appearance} appearance={appearance} />)}</div>
  </section>;
}
