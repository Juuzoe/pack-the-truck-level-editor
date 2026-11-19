// Lays the web build out in Vercel's Build Output API format (.vercel/output), so one deploy
// carries the static game and the leaderboard API as a Node function. Run after `vite build`
// and tools/build-web-api.mjs; `npm run build:vercel` does all three.
// Spec: https://vercel.com/docs/build-output-api/v3
import { cp, mkdir, rm, writeFile } from 'node:fs/promises';

const out = '.vercel/output';
const fn = `${out}/functions/api.func`;

await rm(out, { recursive: true, force: true });
await mkdir(fn, { recursive: true });
await cp('dist/client', `${out}/static`, { recursive: true });
await cp('dist/web/api.mjs', `${fn}/index.mjs`);

await writeFile(
  `${fn}/.vc-config.json`,
  JSON.stringify({ runtime: 'nodejs22.x', handler: 'index.mjs', launcherType: 'Nodejs', shouldAddHelpers: false }, null, 2)
);

await writeFile(
  `${out}/config.json`,
  JSON.stringify(
    {
      version: 3,
      routes: [
        // The home screen is the front door; the game itself is /game.html.
        { src: '^/$', dest: '/splash.html' },
        { handle: 'filesystem' },
        { src: '^/api/.*$', dest: '/api' },
      ],
    },
    null,
    2
  )
);

console.log('Vercel output written to .vercel/output');
