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
- World art comes from the sheet in `src/client/truck/art`, built by `tools/build-art.py` from CC0 packs. Add pictures there, and only ones under CC0. The truck, the cargo and the animals stay drawn by code, as their shapes are the physics shapes.

## Interface

- UI text is plain, complete sentences. No middots or slashes as separators, no ALL-CAPS outside in-world signs, and messages name the piece ("The small carton broke.").
- Accessibility is the floor: touch targets of at least 44 px, visible focus, the whole game playable from the keyboard, and no flashing faster than three times a second.
- Controls belong to a phase (packing, driving, result). Don't show buttons that do nothing in the current phase.

## Checks

- `npm run type-check`, `npm run lint` and `npm test` must pass.
- `npm run preview` serves the built client at http://localhost:5199/ (home screen) and /game.html, with the web leaderboard on a memory store, for a browser check at 375 px and 1280 px wide. Check the home screen at 375×320 and 700×320 too: that is its size as a card in the Reddit feed.
- `DESIGN.md` holds the visual system. New UI uses its tokens.

Docs: https://developers.reddit.com/docs/llms.txt
