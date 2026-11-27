import React from 'react';
import { HexBoard, type HexBoardProps } from '../common/HexBoard';

export type HexBoard4x7Props = HexBoardProps;

export const HexBoard4x7: React.FC<HexBoard4x7Props> = (props) => {
  return <HexBoard {...props} />;
};
