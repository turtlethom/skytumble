import { appendFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';

/**
 * The frame log (2026-12-15): with the frame-rate readout open (F) on the dev server, the game posts its late
 * frames here and they're appended to perf.log at the project's root, for Claude to read without anything copied.
 */
function perfLog(): Plugin {
  const file = fileURLToPath(new URL('./perf.log', import.meta.url));
  return {
    name: 'perf-log',
    configureServer(server) {
      server.middlewares.use('/__perflog', (req, res) => {
        let body = '';
        req.on('data', (chunk) => (body += chunk));
        req.on('end', () => {
          appendFileSync(file, body.endsWith('\n') ? body : body + '\n');
          res.statusCode = 204;
          res.end();
        });
      });
    },
  };
}

export default defineConfig({
  // Relative base so the build works from any static host path (GitHub Pages, itch.io).
  base: './',
  plugins: [perfLog()],
  worker: { format: 'es' },
  // Tests read the stylesheet as text (tests/map.test.ts); without this it arrives empty.
  test: { css: { include: [/style\.css/] } },
  build: {
    rollupOptions: {
      // The game, plus the level index used for playtesting.
      input: {
        main: fileURLToPath(new URL('./index.html', import.meta.url)),
        levels: fileURLToPath(new URL('./levels.html', import.meta.url)),
      },
    },
  },
});
