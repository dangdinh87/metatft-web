import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { metatftApiPlugin } from './server/apiPlugin';
import { assetGalleryPlugin } from './server/assetGalleryPlugin';
import { slimChampionManifests } from './server/slim-champion-manifest-plugin';

/**
 * The app stylesheet must not block first paint: until React mounts, the screen is the boot splash,
 * which is styled inline in index.html. Turn Vite's `<link rel="stylesheet">` into a high-priority
 * preload that becomes a stylesheet on load (noscript keeps it for no-JS readers and crawlers).
 * main.tsx waits for the sheet before rendering, so the app never shows unstyled.
 */
function nonBlockingCss(): Plugin {
  return {
    name: 'metatft-non-blocking-css',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler(html) {
        return html.replace(
          /<link rel="stylesheet" crossorigin href="([^"]+\.css)">/g,
          (_m, href: string) =>
            `<link rel="preload" as="style" crossorigin href="${href}" data-app-css onload="this.onload=null;this.rel='stylesheet'">` +
            `<noscript><link rel="stylesheet" crossorigin href="${href}"></noscript>`
        );
      },
    },
  };
}

type ModuleInfoLookup = (id: string) => { isEntry: boolean; importers: readonly string[] } | null;
const staticFromEntry = new Map<string, boolean>();

/** True when a chain of static imports leads from the app entry to this module. */
function isStaticFromEntry(id: string, getModuleInfo: ModuleInfoLookup, seen = new Set<string>()): boolean {
  const known = staticFromEntry.get(id);
  if (known !== undefined) return known;
  if (seen.has(id)) return false; // cycle: decided by the other paths
  seen.add(id);
  const info = getModuleInfo(id);
  const result = !!info && (info.isEntry || info.importers.some((importer) => isStaticFromEntry(importer, getModuleInfo, seen)));
  staticFromEntry.set(id, result);
  return result;
}

export default defineConfig({
  envPrefix: 'VITE_',
  plugins: [slimChampionManifests(), react(), tailwindcss(), assetGalleryPlugin(), metatftApiPlugin(), nonBlockingCss()],
  build: {
    // es2022 for top-level await: gameData.ts waits for a lazily loaded set's chunk at startup
    target: 'es2022',
    // Set datasets are one JSON each (~780 KB raw / ~140 KB gzip for the live set); app chunks stay far below
    chunkSizeWarningLimit: 900,
    rollupOptions: {
      output: {
        manualChunks(id, { getModuleInfo }) {
          if (
            id.includes('node_modules/react-dom') ||
            id.includes('node_modules/react/') ||
            id.includes('node_modules/scheduler')
          ) {
            return 'vendor-react';
          }
          if (id.includes('node_modules/framer-motion') || id.includes('node_modules/motion-')) {
            return 'vendor-motion';
          }
          // One chunk per set (dataset JSON + comps), so a page loads only the set it shows.
          // The live set is a static import (first load); other sets are fetched on demand.
          const setFile = id.match(/(?:tft-set|meta-comps-set)(\d+)/);
          if (setFile) return `dataset-set${setFile[1]}`;
          // Everything the entry imports statically loads on every first visit anyway. Left alone,
          // Rollup split it by which lazy pages also use each module: ~40 chunks of 1-3 KB, each a
          // round trip, queued for seconds on a slow phone network after the big files were done.
          // One chunk instead; code only lazy pages use still splits per page.
          if (!/\.css($|\?)/.test(id) && isStaticFromEntry(id, getModuleInfo)) return 'app-core';
        },
      },
    },
  },
});
