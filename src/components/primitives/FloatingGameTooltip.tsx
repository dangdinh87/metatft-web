import React from 'react';
import {
  AugmentTooltipTrigger,
  type AugmentTooltipTriggerProps,
  ChampionTooltipTrigger,
  type ChampionTooltipTriggerProps,
  ItemTooltipTrigger,
  type ItemTooltipTriggerProps,
  TooltipDepthContext,
  TraitTooltipTrigger,
  type TraitTooltipTriggerProps,
} from '../common/TftTooltip';

export {
  AugmentTooltipTrigger,
  ChampionTooltipTrigger,
  ItemTooltipTrigger,
  TooltipDepthContext,
  TraitTooltipTrigger,
};

export type {
  AugmentTooltipTriggerProps,
  ChampionTooltipTriggerProps,
  ItemTooltipTriggerProps,
  TraitTooltipTriggerProps,
};

export type FloatingGameTooltipProps =
  | ({ kind: 'champion' } & ChampionTooltipTriggerProps)
  | ({ kind: 'item' } & ItemTooltipTriggerProps)
  | ({ kind: 'trait' } & TraitTooltipTriggerProps)
  | ({ kind: 'augment' } & AugmentTooltipTriggerProps);

export const FloatingGameTooltip: React.FC<FloatingGameTooltipProps> = (props) => {
  switch (props.kind) {
    case 'champion': {
      const { kind: _kind, ...rest } = props;
      return <ChampionTooltipTrigger {...rest} />;
    }
    case 'item': {
      const { kind: _kind, ...rest } = props;
      return <ItemTooltipTrigger {...rest} />;
    }
    case 'trait': {
      const { kind: _kind, ...rest } = props;
      return <TraitTooltipTrigger {...rest} />;
    }
    case 'augment': {
      const { kind: _kind, ...rest } = props;
      return <AugmentTooltipTrigger {...rest} />;
    }
  }
};
