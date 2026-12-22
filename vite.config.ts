import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import { createHash } from 'node:crypto';
import {defineConfig} from 'vite';

export default defineConfig(() => {
  return {
    plugins: [
      react(),
      tailwindcss(),
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(import.meta.dirname, 'dist');
          const srcAssets = path.resolve(import.meta.dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
          const iphoneDir = path.join(distDir, 'iphone');
          fs.mkdirSync(iphoneDir, { recursive: true });
          const html = fs.readFileSync(path.join(distDir, 'index.html'), 'utf8')
            .replace('/manifest.webmanifest', '/iphone/manifest.webmanifest')
            .replace(/<link rel="(?:apple-touch-icon|icon)"[^>]*>/g, (tag) => tag.includes('apple-touch-icon')
              ? '<link rel="apple-touch-icon" href="/iphone/syro-waves.png" />'
              : '<link rel="icon" type="image/png" href="/iphone/syro-waves.png" />')
            .replace('</head>', '  <meta name="apple-mobile-web-app-capable" content="yes" />\n  </head>');
          fs.writeFileSync(path.join(iphoneDir, 'index.html'), html);

          // Static hosts need a real entry for older Home Screen shortcuts.
          const mobileDir = path.join(distDir, 'mobile');
          fs.mkdirSync(mobileDir, { recursive: true });
          fs.writeFileSync(path.join(mobileDir, 'index.html'), html);

          const assetUrls = ['/iphone/', '/iphone/manifest.webmanifest', '/iphone/syro-waves.png', '/syro-icon.png', '/syro-icon.svg'];
          for (const directory of ['assets', 'src/assets/images']) {
            const assetDir = path.join(distDir, directory);
            if (fs.existsSync(assetDir)) {
              assetUrls.push(...fs.readdirSync(assetDir).sort().map((file) => `/${directory}/${file}`));
            }
          }
          const worker = fs.readFileSync(path.resolve(import.meta.dirname, 'cloud/iphone-service-worker.js'), 'utf8');
          const hash = createHash('sha256').update(worker);
          for (const url of assetUrls) {
            const file = url === '/iphone/' ? 'iphone/index.html' : url.slice(1);
            hash.update(fs.readFileSync(path.join(distDir, file)));
          }
          fs.writeFileSync(path.join(iphoneDir, 'sw.js'),
            `const CACHE = 'syro-iphone-${hash.digest('hex').slice(0, 16)}';\nconst ASSETS = ${JSON.stringify(assetUrls)};\n${worker}`);
        },
      },
    ],
    resolve: {
      alias: {
        '@': path.resolve(import.meta.dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
