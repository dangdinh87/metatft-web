import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { metatftApiPlugin } from './server/apiPlugin';

export default defineConfig({
  envPrefix: 'VITE_',
  plugins: [react(), tailwindcss(), metatftApiPlugin()],
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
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
          // Bundled set datasets (tft-set18.json, tft-set19.json) + generated comps
          if (/tft-set\d+\.json|meta-comps-set\d+|src\/data\/metaComps/.test(id)) {
            return 'tft-dataset';
          }
        },
      },
    },
  },
});
