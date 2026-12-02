import { defineConfig } from 'vitest/config';

// One config for the workspace. Run with `pnpm test`, which is one worker
// (Dhash's resource guard allows Vitest only with --maxWorkers=1).
export default defineConfig({
    test: {
        include: [
            'packages/*/src/**/*.test.{ts,tsx}',
            'scripts/**/*.test.ts',
            // The starter's plain helpers (no Laravel or Vite needed).
            'starter/resources/js/lib/**/*.test.ts',
        ],
        environment: 'node',
    },
});
