This is a Devvit Web game that runs inside a Reddit post. See README.md for the layout and commands.

## Stack

- Client: Phaser 4 (with its bundled Matter.js 0.20 physics) and Vite. Runs in an iframe on reddit.com.
- Server: Hono on Devvit's Node runtime. Use `redis`, `reddit` and `context` from `@devvit/web/server`.
- Shared: `src/shared` holds level data, scoring and API types. It must stay free of DOM and Node APIs, and its relative imports use the `.ts` extension so Node's test runner can load them.

## Rules

- Use `navigateTo` from `@devvit/web/client` instead of `window.location`, and `showToast` or `showForm` instead of `window.alert`. No inline scripts in HTML files.
- Every menu or form endpoint needs a matching entry in `devvit.json`.
- The client must work without the server: a static copy has none, and the Vercel one may have no database yet, so every `/api` call goes through `src/client/truck/api.ts`, which handles timeouts, offline and "no server".
- Leaderboard logic lives in `src/server/core` and talks to the `Store` type, never to Devvit's `redis` directly, so the Reddit server (`routes/api.ts`) and the web API (`server/web/`) share it. Web names never get a u/ prefix: use `handleOf`.
- Check JSON from the network with the guards in `src/shared/api.ts`. Don't cast.
- Prefer type aliases over interfaces and named exports over default exports.
- The physics tuning comes from the original prototype. Change it on purpose, not as a side effect of a refactor.
- World art comes from the sheets in `src/client/truck/art/scenes`, one for each world, built by `tools/build-scenes.py` from CC0 packs. Add pictures there, and only ones under CC0. The far pictures of the town and the pyramids are the exception: no pack has good ones, so the tool draws them itself. The truck, the cargo and the animals stay drawn by code, as their shapes are the physics shapes.
- A world is its entry in `src/client/truck/scenes.ts`, and its name is in `src/shared/scenes.ts`. It only changes the look, the road's surface included: the line the wheels run on is the same in every world. Give a world only things that belong in it, standing on the ground, and draw what stands by the road with the `Brush` in `scene-things.ts`, which draws it in the world's own manner. A shape with a very pointed corner gets no line round it (`Brush.flat`): the renderer's line sticks out far past such a corner.
- The home screen is the green hills. After changing how the farm's things are drawn, run `node tools/build-home-art.mjs`.
- The game has four animals: the crocodile, sloth, sheep and tortoise (`ANIMALS` in `src/shared/items.ts`). They are traced from the team's own picture, `tools/art/animals-still.webp`, by `tools/trace-animals.py`. It writes their parts, joints and collision bodies to `src/client/truck/art/animal-cutouts.ts`. Standing still they must match that picture exactly, so change the picture or its rig in the script and run it again; never edit its output. The picture and the script also have an elephant, which the game does not use. Their movement is in `src/client/truck/animal-art.ts`.
- Player levels and drafts made before 7 December 2026 can name animals the game no longer has. `parseCustomSpec` swaps each for a kept one by `RETIRED_ANIMALS` in `src/shared/items.ts`, so keep that map.

## Interface

- UI text is plain, complete sentences. No middots or slashes as separators, no ALL-CAPS outside in-world signs, and messages name the piece ("The small carton broke.").
- Accessibility is the floor: touch targets of at least 44 px, visible focus, the whole game playable from the keyboard, and no flashing faster than three times a second.
- Controls belong to a phase (packing, driving, result). Don't show buttons that do nothing in the current phase.

## Checks

- `npm run type-check`, `npm run lint` and `npm test` must pass.
- `npm run preview` serves the built client at http://localhost:5199/ (home screen) and /game.html, with the web leaderboard on a memory store, for a browser check at 375 px and 1280 px wide. Check the home screen at 375×320 and 700×320 too: that is its size as a card in the Reddit feed.
- `DESIGN.md` holds the visual system. New UI uses its tokens.

Docs: https://developers.reddit.com/docs/llms.txt
