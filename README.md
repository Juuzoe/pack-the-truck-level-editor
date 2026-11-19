# Pack the Truck

A physics packing game for Reddit, built with Devvit Web for Reddit's Game of the Day hackathon.

Load a moving-day haul into a side-on truck with an open back, then drive it over a bumpy road and see what arrives. Each of the 23 deliveries uses a different truck. Three deliveries are special missions: get a wedding cake there in one piece, keep all four of Daisy the duck's ducklings on board, and don't crack a glass aquarium full of fish. Twelve carry animals, from a rabbit to an elephant, and the second carries five at once. The last three bring Bruno the gorilla, who drums his chest on hard bumps and shakes the cargo around him, Gus the goose, who flaps when scared and can flutter right out, and Luna the cat, who pounces up onto the stacks. One carries a bomb that goes off on a hard hit. Every delivery offers an optional special bonus worth 150 points, including ice, glass, statues, gravity orbs, animals and mission objects. Ordinary bonus blocks have been removed.

The animals have names (Cody the elephant, Toby the giraffe) and react to the ride by size: small ones wobble, squash and leap on bumps, while big ones barely sway and shake the bed when they step. An animal is no shelf: anything put on its back slides off. They hide their faces behind their paws on hard bumps, panic with their mouths open near the open back and yelp when they fall out, but they never get hurt: they land on the road and run after the truck, offended. Cargo that falls out is less lucky: small boxes hop and tumble along the road, while fragile pieces and heavy ones like the wardrobe can smash. Those that arrive dance. Mo the sloth sleeps until something lands on it or the truck shakes hard, then climbs the stacks or throws cargo out. Every piece is made of something (cardboard, wood, metal, fabric, glass, ceramic, stone, ice) that sets how it grips, bounces and breaks, and these are the starting values in Item settings: heavy stacks crush cartons, soft pieces cushion falls, upright suitcases and bicycles roll on their wheels, wind on open trucks pushes whatever sticks up above the cab, and broken pieces scatter debris. The same load always gives the same ride, so Try again is a fair rematch. Some routes have a traffic light that makes the truck brake hard and pull away fast, and an oil bottle that breaks leaves a slippery puddle. Sound can be switched off in the header.

In the Reddit post, every best score keeps a recording of the ride that others can watch from the leaderboard. After a delivery the passengers leave reviews of the ride, and the closest call is called out ("Close call: Toby the giraffe held on 3 pixels from the edge."). The result card also shows how often other drivers in the subreddit lost the same pieces, how you rank against them, how much the subreddit has delivered together, and a button to post your result as a comment.

Delivered pieces score by their size multiplied by remaining condition. At the end of the route the camera zooms onto the truck and counts the cargo: the small pieces tick past together in about a second, then each big one gets its own turn after a short pause, the most valuable counted slowest, with damage colours. The Item settings button during packing edits weight, score, size, health, damage, friction, animal forces and bomb effects. Settings persist in this browser. Custom runs have separate local bests and do not enter the standard leaderboard. Size-based scores use a new leaderboard version. Each delivery has its own leaderboard in the Reddit post. Outside Reddit the game keeps your best scores in the browser.

## Playing

In the Reddit feed the post shows a small splash card, and the game opens full screen from it. Pick a piece, tap inside the truck to place it, and drag any loaded piece to move it. R turns the piece under the pointer (or the selected one) a quarter turn to the right and Q to the left (with Shift, a small step), in any keyboard layout, and a right-click or Delete takes it back out. A piece that has settled stays put while you think. Auto-pack lays long pieces flat, keeps cargo off the animals and, where it can, off fragile pieces, and of the layouts that fit it keeps the one with the least stacked high by the open back.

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

The client is Phaser 4 with its built-in Matter.js physics, bundled by Vite. The server is a small Hono app on Devvit, and leaderboards are Redis sorted sets. `vercel.json` publishes the client alone as a web demo at https://pack-the-truck.vercel.app, where leaderboards are switched off. Vercel deploys every push to `main` once type-check, lint and tests pass, and gives other branches a preview link.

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


## Special cargo and route planning

Every fresh delivery opens a full route preview with the actual hills, bumps, slow zones, any traffic light, and the delivery depot. View route opens it again while packing. A physical depot and finish sign mark the end of the drive.

Ice cubes have the lowest friction. Glass panels shatter on their first driving impact. Statues are compact, extremely heavy dynamic cargo: they can slide and topple while driving. Contained gravity orbs gently pull nearby movable cargo. Four extra deliveries introduce these items after the existing sixteen.

Glue is a placement tool, supplied only on selected deliveries, with two or three applications by default. Select Bonus glue in the cargo inventory and tap cargo or the floor to coat it. Keyboard players can select cargo, press G, then Enter; with nothing selected Enter coats the centre of the floor. Coatings increase contact grip, remain visible, survive repacking retries and appear in replays. Auto-pack starts a fresh load and refills the glue.

All cargo, bonus variants and the glue tool appear in Item settings. Alongside the existing values, testing controls include an optional lock to the truck, first-impact breakage, orb radius and strength, glue applications, contact grip and patch radius. Custom settings keep scores separate from the competitive leaderboard. Animals move a little more, have no behaviour labels above their heads, and crouch and lean back for 0.8 seconds before pushing.

Each delivery has its own road profile. The first is almost flat; later routes mix long climbs, raised summits, valleys and trains of small hills. Bulky animal loads and fragile missions receive smoother routes. Glue is supplied on deliveries 4, 6, 11, 14, 17 and 20 only. Its testing application setting scales the per-delivery allowance. Road signs and previews use the same profile as driving. Route changes use a new leaderboard and personal-best version.

Balance update: gravity orbs (black holes), including bonus variants, default to zero points and 75% less pull strength (0.00003). Their attraction radius stays unchanged. Levels 9–20 carry more cargo, rising to 13–15 required pieces in the final four deliveries. Item testing overrides remain editable; old unchanged orb defaults migrate to the new balance. Scores use a fresh leaderboard version.

Glue is now the optional bonus helper on its selected routes, replacing their bonus cargo slot. It appears in the cargo inventory, is never required to start driving, and awards no points. Statues are about 32% smaller, weigh 60 instead of 1.2, and move normally under physics rather than locking to the truck. Item testing settings can still override weight and locking.
