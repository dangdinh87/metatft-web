import type { Plugin } from 'vite';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import previewManifest from '../src/lib/champion-assets/pbe-manifest.json';
import { validateChampionAsset, type ChampionAsset } from '../src/lib/champion-assets/registry';

const galleryPath = '/__dev/asset-gallery';

const html = `<!doctype html>
<html lang="vi">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <meta name="color-scheme" content="dark" />
    <meta name="robots" content="noindex, nofollow" />
    <title>Asset Gallery · MetaTFT</title>
  </head>
  <body>
    <main id="asset-gallery"></main>
    <noscript>Bật JavaScript để mở Asset Gallery.</noscript>
    <script type="module" src="/src/dev/asset-gallery.ts"></script>
  </body>
</html>`;

export function assetGalleryPlugin(): Plugin {
  return {
    name: 'metatft-dev-asset-gallery',
    apply: 'serve',
    configureServer(server) {
      const previewAssets = new Map((previewManifest.entries as ChampionAsset[])
        .filter(asset => asset.channel === 'pbe' && !validateChampionAsset(asset)).map(asset => [asset.url, asset]));
      server.middlewares.use(async (request, response, next) => {
        const path = request.url?.split('?', 1)[0] ?? '';
        if (!path.startsWith('/__dev/champion-art/') || (request.method !== 'GET' && request.method !== 'HEAD')) return next();
        const asset = previewAssets.get(path);
        const filename = asset?.url.split('/').at(-1);
        try {
          if (asset && filename) {
            const bytes = await readFile(join(server.config.root, '.cache/champion-assets/preview', filename));
            if (createHash('sha256').update(bytes).digest('hex') === asset.sha256) {
              response.setHeader('Content-Type', filename.endsWith('.webp') ? 'image/webp' : 'image/png');
              response.setHeader('Content-Length', bytes.length);
              response.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
              response.setHeader('X-Robots-Tag', 'noindex, nofollow');
              response.end(request.method === 'HEAD' ? undefined : bytes);
              return;
            }
          }
        } catch { /* An absent or unreadable preview cache remains unavailable. */ }
        response.statusCode = 404;
        response.setHeader('Cache-Control', 'no-store');
        response.end();
      });
      server.middlewares.use((request, response, next) => {
        const path = request.url?.split('?', 1)[0];
        if ((path !== galleryPath && path !== `${galleryPath}/`) ||
            (request.method !== 'GET' && request.method !== 'HEAD')) {
          next();
          return;
        }

        response.setHeader('Content-Type', 'text/html; charset=utf-8');
        response.setHeader('Cache-Control', 'no-store');
        response.setHeader('X-Robots-Tag', 'noindex, nofollow');
        response.end(request.method === 'HEAD' ? undefined : html);
      });
    },
  };
}
