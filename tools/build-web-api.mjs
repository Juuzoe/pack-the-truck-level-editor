// Bundles the web build's leaderboard API (src/server/web/entry.ts) into one Node ES module,
// dist/web/api.mjs, with Hono and the shared game code inside it. `npm run preview` serves it
// on a memory store, and tools/vercel-output.mjs wraps it as the site's Vercel function.
import { build } from 'vite';

await build({
  configFile: false,
  logLevel: 'warn',
  build: {
    ssr: 'src/server/web/entry.ts',
    outDir: 'dist/web',
    emptyOutDir: true,
    target: 'node22',
    minify: false,
    rollupOptions: { output: { format: 'es', entryFileNames: 'api.mjs' } },
  },
  ssr: { target: 'node', noExternal: true },
});
