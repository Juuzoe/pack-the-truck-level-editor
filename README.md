# Pack the Truck

A physics packing game for Reddit, built with Devvit Web for Reddit's Game of the Day hackathon.

Load a moving-day haul into a side-on truck with an open back, then drive it over a bumpy road and see what arrives. Each of the 12 deliveries uses a different truck. Seven carry an animal, from a rabbit to an elephant, and one carries a bomb that goes off on a hard hit.

Every delivered piece scores up to 100 points, less any damage. Each delivery has its own leaderboard in the Reddit post. Outside Reddit the game keeps your best scores in the browser.

## Playing

In the Reddit feed the post shows a small splash card, and the game opens full screen from it. Pick a piece, tap inside the truck to place it, and drag to adjust. Q and R rotate the selected piece and Delete takes it out.

The game also works from the keyboard alone. Focus the truck, press Enter to place a piece, move it with the arrow keys (Shift for small steps), and press Enter again to drop it. Escape cancels, and [ and ] select pieces already loaded.

## Developing

You need Node 24 or newer.

| Command | What it does |
| --- | --- |
| `npm run login` | Log the Devvit CLI into your Reddit account (once) |
| `npm run dev` | Playtest live on a test subreddit (`devvit playtest`) |
| `npm run preview` | Build, then play locally without Reddit at http://localhost:5199/game.html |
| `npm test` | Unit tests for scoring and result validation |
| `npm run type-check` | TypeScript check for client, server and shared code |
| `npm run lint` | ESLint |
| `npm run deploy` | Type-check, lint, test and upload a new app version |
| `npm run launch` | Deploy and submit the app for review |

The client is Phaser 4 with its built-in Matter.js physics, bundled by Vite. The server is a small Hono app on Devvit, and leaderboards are Redis sorted sets. `vercel.json` publishes the client alone as a web demo, where leaderboards are switched off.

```
src/shared/            level data, scoring rules and API types, used by both sides
src/client/
  splash.*             the card shown in the Reddit feed
  game.*               the full-screen game page and Phaser setup
  truck/
    TruckScene.ts      fixed 60 Hz physics step, pointer and keyboard input
    delivery.ts        one delivery: phases, the drive, damage, scoring
    fixtures.ts        the truck bed and its interior features
    road.ts            road shape and the truck's pose on it
    packer.ts          Auto-pack
    editor.ts          placing pieces by pointer or keyboard
    shapes.ts          cargo collision shapes, drawing and inventory icons
    animals.ts         animal behaviour and animation
    painter.ts         canvas-style drawing on Phaser Graphics
    hud.ts             status, inventory, controls and the result card
    leaderboard.ts     the leaderboard dialog
    api.ts             server calls with timeouts and offline handling
    storage.ts         personal bests in localStorage
src/server/            Hono routes: leaderboard, score, post menu, install trigger
tools/serve.mjs        static server for `npm run preview`
```

The game began as a single-file prototype written with HTML and matter-js. Its physics, levels and tuning carry over unchanged.
