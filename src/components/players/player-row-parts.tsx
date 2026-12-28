import React from 'react';
import { profileIconUrl } from '../../lib/riot/profile-icon-url';

/** A player's Riot profile icon; an empty fill of the same size while it has none. */
export const PlayerIcon: React.FC<{ iconId?: number; className?: string }> = ({ iconId, className = 'h-8 w-8 rounded-[8px]' }) =>
  iconId !== undefined ? (
    <img src={profileIconUrl(iconId)} alt="" loading="lazy" className={`${className} shrink-0 bg-[#111318] object-cover`} />
  ) : (
    <span aria-hidden="true" className={`${className} shrink-0 bg-[#262A34]`} />
  );

/**
 * "Tên#TAG" on one line: the name reads first, the tag is quiet (and the part a narrow line cuts). `stack`
 * puts the tag under the name below that breakpoint, where the cell is too narrow for both.
 */
const STACK = {
  sm: { name: 'max-sm:block max-sm:truncate', tag: 'max-sm:block max-sm:truncate max-sm:text-[11px] max-sm:leading-[14px]' },
  lg: { name: 'max-lg:block max-lg:truncate', tag: 'max-lg:block max-lg:truncate max-lg:text-[11px] max-lg:leading-[14px]' },
};
export const RiotIdText: React.FC<{ riotId: string; stack?: keyof typeof STACK }> = ({ riotId, stack }) => {
  const cut = riotId.lastIndexOf('#');
  if (cut < 1) return <>{riotId}</>;
  return (
    <>
      <span className={stack && STACK[stack].name}>{riotId.slice(0, cut)}</span>
      <span className={`font-normal text-[#848B98] ${stack ? STACK[stack].tag : ''}`}>
        {riotId.slice(cut)}
      </span>
    </>
  );
};
