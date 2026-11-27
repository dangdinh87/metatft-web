import React from 'react';
import { ChampPortrait, type ChampPortraitProps } from '../common/ChampPortrait';

export type UnitAvatarProps = ChampPortraitProps;

export const UnitAvatar: React.FC<UnitAvatarProps> = (props) => {
  return <ChampPortrait {...props} />;
};
