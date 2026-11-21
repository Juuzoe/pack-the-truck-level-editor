import { getRequestListener } from '@hono/node-server';
import { createWebApp } from './app';
import { memoryCounter } from './limit';
import { memoryStore } from './memory';
import { counterFromEnv, storeFromEnv } from './upstash';

/**
 * The web build's API as a Node request handler. `tools/build-web-api.mjs` bundles this file
 * into the Vercel function and into `dist/web/api.mjs` for `npm run preview`.
 */

/** The Vercel function: the project's Upstash database, once one is connected. */
export default getRequestListener(createWebApp(storeFromEnv(process.env), counterFromEnv(process.env) ?? memoryCounter()).fetch);

/** For local play: the same API on a store that lives in memory. */
export const localHandler = () => getRequestListener(createWebApp(memoryStore(), memoryCounter()).fetch);
