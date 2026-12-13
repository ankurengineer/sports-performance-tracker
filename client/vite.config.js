import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

/** After a build, writes the list of output files and a content hash into sw.js. */
function serviceWorkerPrecache() {
  let outDir;
  return {
    name: 'spt-sw-precache',
    apply: 'build',
    configResolved(config) { outDir = resolve(config.root, config.build.outDir); },
    closeBundle() {
      const files = readdirSync(outDir, { recursive: true, withFileTypes: true })
        .filter((e) => e.isFile())
        .map((e) => relative(outDir, join(e.parentPath, e.name)).replaceAll('\\', '/'))
        // Store screenshots are only for install dialogs; .woff is a legacy fallback.
        .filter((f) => f !== 'sw.js' && !f.startsWith('screenshots/') && !f.startsWith('.') && !f.endsWith('.woff'))
        .sort();
      const template = readFileSync(join(outDir, 'sw.js'), 'utf8');
      const hash = createHash('sha256').update(template);
      for (const f of files) hash.update(f).update(readFileSync(join(outDir, f)));
      writeFileSync(join(outDir, 'sw.js'), template
        .replace("'__VERSION__'", JSON.stringify(hash.digest('hex').slice(0, 12)))
        .replace('self.__PRECACHE__ || []', JSON.stringify(files.map((f) => `/${f}`))));
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), serviceWorkerPrecache()],
  server: { port: 5173, proxy: { '/api': 'http://127.0.0.1:4000' }, fs: { allow: ['..'] } },
  build: { chunkSizeWarningLimit: 800 },
});
