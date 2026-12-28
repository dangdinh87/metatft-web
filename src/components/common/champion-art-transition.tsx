/**
 * The champion's art flies from its tile on /champions into the top of the champion page (React's ViewTransition, a
 * browser View Transition underneath). Both ends wrap the same art in this; every other page change animates nothing.
 * Page switches already run in startTransition (App.tsx). Browsers without View Transitions, reduced motion and the
 * Back button swap at once.
 */
import React, { ViewTransition } from 'react';

export const ChampionArtTransition: React.FC<{ champId: string; children: React.ReactNode }> = ({ champId, children }) => (
  <ViewTransition name={`champ-art-${champId}`} share="champ-art" enter="none" exit="none" update="none" default="none">
    {children}
  </ViewTransition>
);
