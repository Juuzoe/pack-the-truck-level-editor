This is a Devvit Web game that runs inside a Reddit post. See README.md for the layout and commands.

## Stack

- Client: Phaser 4 (with its bundled Matter.js 0.20 physics) and Vite. Runs in an iframe on reddit.com.
- Server: Hono on Devvit's Node runtime. Use `redis`, `reddit` and `context` from `@devvit/web/server`.
- Shared: `src/shared` holds level data, scoring and API types. It must stay free of DOM and Node APIs, and its relative imports use the `.ts` extension so Node's test runner can load them.

## Rules

- Use `navigateTo` from `@devvit/web/client` instead of `window.location`, and `showToast` or `showForm` instead of `window.alert`. No inline scripts in HTML files.
- Every menu or form endpoint needs a matching entry in `devvit.json`.
- The client must work without the server: the web build has none, so every `/api` call goes through `src/client/truck/api.ts`, which handles timeouts, offline and "no server".
- Check JSON from the network with the guards in `src/shared/api.ts`. Don't cast.
- Prefer type aliases over interfaces and named exports over default exports.
- The physics tuning comes from the original prototype. Change it on purpose, not as a side effect of a refactor.

## Interface

- UI text is plain, complete sentences. No middots or slashes as separators, no ALL-CAPS outside in-world signs, and messages name the piece ("The small carton broke.").
- Accessibility is the floor: touch targets of at least 44 px, visible focus, the whole game playable from the keyboard, and no flashing faster than three times a second.
- Controls belong to a phase (packing, driving, result). Don't show buttons that do nothing in the current phase.

## Checks

- `npm run type-check`, `npm run lint` and `npm test` must pass.
- `npm run preview` serves the built client at http://localhost:5199/game.html for a browser check at 375 px and 1280 px wide.

Docs: https://developers.reddit.com/docs/llms.txt
