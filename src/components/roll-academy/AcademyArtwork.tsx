import { useState, type CSSProperties } from 'react';
import { getCostColor } from '../../data/gameData';
import { getAcademyAsset, hasAcademyAssetFailed, markAcademyAssetFailed, type AcademyAssetType } from '../../lib/roll-academy/academy-assets';
import type { AcademyRules } from '../../lib/roll-academy/types';

export function artworkStyle(id: string, cost = 1) {
  const sum = [...id].reduce((hash, value) => (Math.imul(hash, 31) + value.charCodeAt(0)) >>> 0, 0);
  return { '--unit-hue': sum % 360, '--unit-type': sum % 4, '--rarity': getCostColor(cost).border } as CSSProperties;
}

export function AcademyAssetImage({ url, onFailure }: { url: string | undefined; onFailure?: () => void }) {
  const [failed, setFailed] = useState(false);
  return url && !failed && !hasAcademyAssetFailed(url) ? <img draggable={false} alt="" src={url} onError={() => {
    markAcademyAssetFailed(url);
    setFailed(true);
    onFailure?.();
  }} /> : null;
}

export function AcademyArtwork({ rules, id, cost, type, className = '' }: {
  rules: AcademyRules;
  id: string;
  cost?: number;
  type: AcademyAssetType;
  className?: string;
}) {
  const asset = getAcademyAsset(rules.setNumber, rules.patch, id, type);
  const url = asset?.url;
  const [failedUrl, setFailedUrl] = useState<string>();
  const failed = Boolean(url && (failedUrl === url || hasAcademyAssetFailed(url)));
  const channel = !failed && asset && 'channel' in asset ? asset.channel : undefined;
  const isPbe = channel === 'pbe';
  return (
    <span className={`ra2-unit-art ${className}`} aria-hidden="true" style={artworkStyle(id, cost)}
      data-champion-asset-status={failed ? 'invalid' : isPbe ? 'provisional' : asset ? 'verified' : 'missing'}
      data-champion-asset-channel={channel} data-champion-api-id={id}>
      <span className="ra2-sigil"><i /><i /><i /></span>
      <AcademyAssetImage key={url} url={url} onFailure={() => setFailedUrl(url)} />
      {isPbe && <small className="ra2-art-pbe">PBE</small>}
    </span>
  );
}
