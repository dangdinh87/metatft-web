import React, { useEffect } from 'react';
import { motion } from 'framer-motion';
import type { BoardUnit, StatsRegion } from '../../types/tft';
import { AugmentDetailPage } from './AugmentDetailPage';
import { ChampionDetailView } from './ChampionDetailView';
import { CompDetailPage } from './CompDetailPage';
import { ItemDetailPage } from './ItemDetailPage';
import { TraitDetailPage } from './TraitDetailPage';
import type { DetailPageCommonProps, DetailRoute } from './detailTypes';
import { DetailLiveLoadingFrame } from './detail-live-loading';
import { scrollBehavior } from '../../lib/ui/scroll-behavior';

export * from './detailTypes';

export interface EntityDetailRouterProps {
  route: DetailRoute;
  region: StatsRegion;
  rankFilter: string;
  onNavigateDetail: (r: DetailRoute) => void;
  onBack: () => void;
  onOpenInBuilder: (units: BoardUnit[], title?: string) => void;
}

export const EntityDetailRouter: React.FC<EntityDetailRouterProps> = ({
  route,
  region,
  rankFilter,
  onNavigateDetail,
  onBack,
  onOpenInBuilder,
}) => {
  useEffect(() => {
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: scrollBehavior() });
    }
  }, [route.kind, route.id]);

  const commonProps: DetailPageCommonProps = {
    id: route.id,
    region,
    rankFilter,
    onNavigateDetail,
    onBack,
    onOpenInBuilder,
  };

  return (
    <motion.div
      key={`${route.kind}:${route.id}`}
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
      className="will-change-transform"
    >
      <DetailLiveLoadingFrame>
      {route.kind === 'comp' && <CompDetailPage {...commonProps} />}
      {route.kind === 'unit' && <ChampionDetailView {...commonProps} />}
      {route.kind === 'item' && <ItemDetailPage {...commonProps} />}
      {route.kind === 'trait' && <TraitDetailPage {...commonProps} />}
      {route.kind === 'augment' && <AugmentDetailPage {...commonProps} />}
      </DetailLiveLoadingFrame>
    </motion.div>
  );
};
