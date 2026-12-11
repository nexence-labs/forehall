import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

const source = (name: string) =>
    fileURLToPath(new URL(`./packages/${name}/src/index.ts`, import.meta.url));

// One config for the workspace. Run with `pnpm test`, which is one worker
// (Dhash's resource guard allows Vitest only with --maxWorkers=1).
export default defineConfig({
    test: {
        include: [
            'packages/*/src/**/*.test.{ts,tsx}',
            'scripts/**/*.test.ts',
            // The starter's plain helpers (no Laravel or Vite needed).
            'starter/resources/js/lib/**/*.test.ts',
            // Starter components that import only by relative path.
            'starter/resources/js/components/**/*.test.tsx',
        ],
        environment: 'node',
    },
    // Tests read the packages' source, not their dist: CI runs the unit
    // tests before it builds the packages, and a stale local dist would
    // test old code.
    resolve: {
        alias: {
            '@forehall/presence': source('presence'),
            '@forehall/space': source('space'),
        },
    },
});
