import { defineConfig } from 'vite';
import { devvit } from '@devvit/start/vite';

export default defineConfig(({ mode }) => ({
  // `vite build --mode test` exposes the game on window for automated play-testing.
  define: { __TEST_HOOKS__: JSON.stringify(mode === 'test') },
  plugins: [
    devvit({
      client: {
        build: {
          chunkSizeWarningLimit: 2000,
        },
      },
    }),
  ],
}));
